"""
Document consolidation & export service for user final academic documents (.md, .docx, .pdf).
"""
from datetime import datetime
import io
import json
from typing import Dict, List, Optional, Tuple
from xml.sax.saxutils import escape

from docx import Document
from docx.shared import Pt
from reportlab.lib import colors
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer
from sqlalchemy.orm import Session, selectinload

from app.models.models import Analysis, Conversation, Message, User
from app.schemas.schemas import (
    FinalDocumentResponse,
    FinalDocumentSection,
    FinalDocumentSummary,
)

SECTION_CATALOG: List[Tuple[str, str]] = [
    ("introducción", "Introducción"),
    ("planteamiento del problema", "Planteamiento del problema"),
    ("justificación", "Justificación"),
    ("objetivos", "Objetivos"),
    ("antecedentes", "Antecedentes"),
    ("marco teórico", "Marco teórico"),
    ("metodología", "Metodología"),
    ("desarrollo", "Desarrollo"),
    ("conclusiones", "Conclusiones"),
]

_SECTION_ORDER: Dict[str, int] = {key: idx for idx, (key, _) in enumerate(SECTION_CATALOG)}
_SECTION_LABELS: Dict[str, str] = dict(SECTION_CATALOG)


def _normalize_section(section_type: Optional[str]) -> str:
    return (section_type or "").strip().lower()


def _extract_text_from_analysis_or_message(
    analysis: Optional[Analysis],
    message: Optional[Message],
) -> str:
    if analysis and analysis.spec:
        try:
            spec = json.loads(analysis.spec)
            if isinstance(spec, dict):
                original = spec.get("original_text") or spec.get("text")
                if isinstance(original, str) and original.strip():
                    return original.strip()
        except Exception:
            pass
    if message and message.content:
        return message.content.strip()
    return ""


def build_final_document_data(db: Session, user_id: int) -> FinalDocumentResponse:
    """Collect all user conversations marked is_final=True in academic section order."""
    conversations = (
        db.query(Conversation)
        .options(
            selectinload(Conversation.messages)
            .selectinload(Message.analyses)
            .selectinload(Analysis.paragraphs)
        )
        .filter(
            Conversation.user_id == user_id,
            Conversation.is_deleted == False,  # noqa: E712
            Conversation.is_final == True,  # noqa: E712
        )
        .all()
    )

    sections: List[FinalDocumentSection] = []
    present_keys = set()
    strength_scores: List[float] = []
    total_words = 0
    total_premises = 0
    total_conclusions = 0

    def _sort_key(conv: Conversation) -> Tuple[int, str, int]:
        norm = _normalize_section(conv.section_type)
        order = _SECTION_ORDER.get(norm, len(SECTION_CATALOG))
        return (order, norm, conv.id)

    for conv in sorted(conversations, key=_sort_key):
        norm = _normalize_section(conv.section_type)
        if norm in _SECTION_ORDER:
            present_keys.add(norm)
        label = _SECTION_LABELS.get(norm) or (conv.section_type or "").strip() or "Sin sección"

        user_messages = [m for m in conv.messages if (m.role or "").lower() == "user"]
        user_messages.sort(key=lambda m: m.created_at or datetime.min)

        chosen_analysis: Optional[Analysis] = None
        chosen_message: Optional[Message] = None

        # Prefer the analysis explicitly marked is_final; fallback to most recent analysis
        all_pairs: List[Tuple[Analysis, Message]] = []
        for msg in user_messages:
            for an in msg.analyses:
                all_pairs.append((an, msg))

        final_pairs = [pair for pair in all_pairs if bool(pair[0].is_final)]
        if final_pairs:
            final_pairs.sort(key=lambda p: p[0].created_at or datetime.min, reverse=True)
            chosen_analysis, chosen_message = final_pairs[0]
        elif all_pairs:
            all_pairs.sort(key=lambda p: p[0].created_at or datetime.min, reverse=True)
            chosen_analysis, chosen_message = all_pairs[0]
        elif user_messages:
            chosen_message = user_messages[-1]

        text = _extract_text_from_analysis_or_message(chosen_analysis, chosen_message)
        words = len(text.split()) if text else 0
        premises_count = int(chosen_analysis.total_premises or 0) if chosen_analysis else 0
        conclusions_count = int(chosen_analysis.total_conclusions or 0) if chosen_analysis else 0

        avg_strength: Optional[float] = None
        if chosen_analysis and chosen_analysis.paragraphs:
            scores = [float(p.strength_score) for p in chosen_analysis.paragraphs]
            if scores:
                avg_strength = round(sum(scores) / len(scores), 1)
                strength_scores.extend(scores)

        total_words += words
        total_premises += premises_count
        total_conclusions += conclusions_count

        sections.append(
            FinalDocumentSection(
                conversation_id=conv.id,
                title=conv.title,
                section_type=conv.section_type,
                section_label=label,
                analysis_id=chosen_analysis.id if chosen_analysis else None,
                is_final_analysis=bool(chosen_analysis.is_final) if chosen_analysis else False,
                text=text,
                word_count=words,
                total_premises=premises_count,
                total_conclusions=conclusions_count,
                avg_strength_score=avg_strength,
                updated_at=conv.updated_at or conv.created_at,
            )
        )

    missing_sections = [
        label for key, label in SECTION_CATALOG if key not in present_keys
    ]

    overall_strength = (
        round(sum(strength_scores) / len(strength_scores), 1) if strength_scores else None
    )

    return FinalDocumentResponse(
        sections=sections,
        missing_sections=missing_sections,
        summary=FinalDocumentSummary(
            total_sections=len(sections),
            expected_sections=len(SECTION_CATALOG),
            total_words=total_words,
            total_premises=total_premises,
            total_conclusions=total_conclusions,
            avg_strength_score=overall_strength,
        ),
    )


def export_final_document_markdown(doc_data: FinalDocumentResponse, user: User) -> bytes:
    """Render consolidated final sections as clean UTF-8 Markdown."""
    author = user.full_name or user.username
    lines = [
        "# Documento Final Consolidado — Silogia",
        "",
        f"**Autor:** {author}",
        f"**Fecha de exportación:** {datetime.utcnow().strftime('%Y-%m-%d %H:%M UTC')}",
        (
            f"**Resumen:** {doc_data.summary.total_sections} secciones • "
            f"{doc_data.summary.total_words} palabras • "
            f"{doc_data.summary.total_premises} premisas • "
            f"{doc_data.summary.total_conclusions} conclusiones"
        ),
        "",
        "---",
        "",
    ]

    for sec in doc_data.sections:
        lines.append(f"## {sec.section_label}")
        if sec.title and sec.title.strip().lower() != sec.section_label.lower():
            lines.append(f"*{sec.title}*")
            lines.append("")
        lines.append(sec.text or "_Sin contenido redactado._")
        lines.append("")

    return "\n".join(lines).encode("utf-8")


def export_final_document_docx(doc_data: FinalDocumentResponse, user: User) -> bytes:
    """Render consolidated final sections into a formatted Word (.docx) document."""
    document = Document()
    normal_style = document.styles["Normal"]
    normal_style.font.name = "Calibri"
    normal_style.font.size = Pt(11)

    document.add_heading("Documento Final Consolidado", level=0)
    meta = document.add_paragraph()
    meta.add_run(f"Autor: {user.full_name or user.username}\n").bold = True
    if user.universidad:
        meta.add_run(f"Institución: {user.universidad}\n")
    meta.add_run(f"Generado con Silogia v2 — {datetime.utcnow().strftime('%Y-%m-%d')}")

    for sec in doc_data.sections:
        document.add_heading(sec.section_label, level=1)
        if sec.title and sec.title.strip().lower() != sec.section_label.lower():
            subtitle = document.add_paragraph()
            run = subtitle.add_run(sec.title)
            run.italic = True

        body_text = sec.text or "(Sin contenido redactado)"
        for para in body_text.split("\n\n"):
            cleaned = para.strip()
            if cleaned:
                document.add_paragraph(cleaned)

    document.add_page_break()
    document.add_heading("Resumen Argumentativo (Silogia)", level=1)
    summary = doc_data.summary
    document.add_paragraph(
        f"Secciones consolidadas: {summary.total_sections} de {summary.expected_sections} | "
        f"Palabras totales: {summary.total_words} | "
        f"Premisas: {summary.total_premises} | Conclusiones: {summary.total_conclusions}"
    )

    buffer = io.BytesIO()
    document.save(buffer)
    return buffer.getvalue()


def export_final_document_pdf(doc_data: FinalDocumentResponse, user: User) -> bytes:
    """Render consolidated final sections into a formatted PDF via ReportLab."""
    buffer = io.BytesIO()
    pdf = SimpleDocTemplate(
        buffer,
        pagesize=letter,
        topMargin=0.75 * inch,
        bottomMargin=0.75 * inch,
        leftMargin=0.85 * inch,
        rightMargin=0.85 * inch,
    )

    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "DocTitle",
        parent=styles["Heading1"],
        fontSize=20,
        textColor=colors.HexColor("#1e3a8a"),
        spaceAfter=10,
    )
    section_style = ParagraphStyle(
        "SectionTitle",
        parent=styles["Heading2"],
        fontSize=14,
        textColor=colors.HexColor("#2563eb"),
        spaceBefore=14,
        spaceAfter=6,
    )
    meta_style = ParagraphStyle(
        "MetaText",
        parent=styles["Normal"],
        fontSize=9.5,
        textColor=colors.HexColor("#475569"),
        spaceAfter=12,
    )
    body_style = ParagraphStyle(
        "BodyText",
        parent=styles["Normal"],
        fontSize=10.5,
        leading=15,
        spaceAfter=8,
    )

    elements = [
        Paragraph("Documento Final Consolidado", title_style),
        Paragraph(
            escape(
                f"Autor: {user.full_name or user.username} | "
                f"Secciones: {doc_data.summary.total_sections}/{doc_data.summary.expected_sections} | "
                f"Palabras: {doc_data.summary.total_words} | "
                f"Premisas: {doc_data.summary.total_premises} | "
                f"Conclusiones: {doc_data.summary.total_conclusions}"
            ),
            meta_style,
        ),
        Spacer(1, 0.1 * inch),
    ]

    for sec in doc_data.sections:
        elements.append(Paragraph(escape(sec.section_label), section_style))
        if sec.title and sec.title.strip().lower() != sec.section_label.lower():
            elements.append(Paragraph(f"<i>{escape(sec.title)}</i>", meta_style))

        body_text = sec.text or "(Sin contenido redactado)"
        for para in body_text.split("\n\n"):
            cleaned = para.strip()
            if cleaned:
                elements.append(Paragraph(escape(cleaned).replace("\n", "<br/>"), body_style))

    pdf.build(elements)
    return buffer.getvalue()
