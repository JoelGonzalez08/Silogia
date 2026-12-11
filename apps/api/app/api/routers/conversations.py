"""
Conversation management endpoints
"""
from datetime import datetime
import io
from typing import List, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session, selectinload

from app.api.routers.users import get_current_user
from app.core.database import get_db
from app.models.models import Analysis, Conversation, Message
from app.schemas.schemas import (
    AnalysisWithComponents,
    ConversationCreate,
    ConversationResponse,
    ConversationUpdate,
    ConversationWithMessages,
    FinalDocumentResponse,
    MessageResponse,
)
from app.services.document_export_service import (
    build_final_document_data,
    export_final_document_docx,
    export_final_document_markdown,
    export_final_document_pdf,
)

router = APIRouter(prefix="/api/conversations", tags=["conversations"])


def _get_user_conversation(
    db: Session,
    conversation_id: int,
    user_id: int,
) -> Conversation:
    conversation = (
        db.query(Conversation)
        .filter(
            Conversation.id == conversation_id,
            Conversation.user_id == user_id,
            Conversation.is_deleted == False,  # noqa: E712
        )
        .first()
    )
    if not conversation:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Conversation not found",
        )
    return conversation


@router.post("", response_model=ConversationResponse, status_code=status.HTTP_201_CREATED)
async def create_conversation(
    conversation: ConversationCreate,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    """Create a new conversation"""
    new_conversation = Conversation(
        user_id=current_user.id,
        title=conversation.title or "Nueva Conversación",
        section_type=conversation.section_type,
    )
    db.add(new_conversation)
    db.commit()
    db.refresh(new_conversation)
    return new_conversation


@router.get("", response_model=List[ConversationResponse])
async def list_conversations(
    skip: int = 0,
    limit: int = 50,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    """List all active (non-deleted) conversations for current user"""
    return (
        db.query(Conversation)
        .filter(
            Conversation.user_id == current_user.id,
            Conversation.is_deleted == False,  # noqa: E712
        )
        .order_by(Conversation.updated_at.desc())
        .offset(skip)
        .limit(limit)
        .all()
    )


@router.get("/final-document", response_model=FinalDocumentResponse)
async def get_final_document(
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    """Return user's final-marked conversations consolidated in academic section order."""
    return build_final_document_data(db=db, user_id=current_user.id)


@router.get("/final-document/export")
async def export_final_document(
    format: Literal["md", "docx", "pdf"] = Query("docx"),
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    """Export user's consolidated final document as Markdown, Word (.docx), or PDF."""
    doc_data = build_final_document_data(db=db, user_id=current_user.id)
    if not doc_data.sections:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No tienes secciones marcadas como versión final para exportar",
        )

    date_slug = datetime.utcnow().strftime("%Y-%m-%d")
    if format == "md":
        content_bytes = export_final_document_markdown(doc_data, current_user)
        media_type = "text/markdown; charset=utf-8"
        filename = f"silogia-documento-final-{date_slug}.md"
    elif format == "pdf":
        content_bytes = export_final_document_pdf(doc_data, current_user)
        media_type = "application/pdf"
        filename = f"silogia-documento-final-{date_slug}.pdf"
    else:
        content_bytes = export_final_document_docx(doc_data, current_user)
        media_type = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        filename = f"silogia-documento-final-{date_slug}.docx"

    return StreamingResponse(
        io.BytesIO(content_bytes),
        media_type=media_type,
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/{conversation_id}", response_model=ConversationWithMessages)
async def get_conversation(
    conversation_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    """Get a conversation with its messages"""
    return _get_user_conversation(db, conversation_id, current_user.id)


@router.put("/{conversation_id}", response_model=ConversationResponse)
async def update_conversation(
    conversation_id: int,
    conversation_update: ConversationUpdate,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    """Update conversation title or section_type"""
    conversation = _get_user_conversation(db, conversation_id, current_user.id)

    if conversation_update.title is not None:
        conversation.title = conversation_update.title
        conversation.updated_at = datetime.utcnow()
    if conversation_update.section_type is not None:
        conversation.section_type = conversation_update.section_type
        conversation.updated_at = datetime.utcnow()

    db.commit()
    db.refresh(conversation)
    return conversation


@router.delete("/{conversation_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_conversation(
    conversation_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    """Soft-delete a conversation so it is excluded from history and admin reports."""
    conversation = _get_user_conversation(db, conversation_id, current_user.id)

    conversation.is_deleted = True
    conversation.deleted_at = datetime.utcnow()
    conversation.is_final = 0
    conversation.updated_at = datetime.utcnow()
    db.commit()
    return None


@router.get("/{conversation_id}/messages", response_model=List[MessageResponse])
async def get_conversation_messages(
    conversation_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    """Get all messages in a conversation"""
    _get_user_conversation(db, conversation_id, current_user.id)

    return (
        db.query(Message)
        .filter(Message.conversation_id == conversation_id)
        .order_by(Message.created_at.asc())
        .all()
    )


@router.get("/{conversation_id}/analyses", response_model=List[AnalysisWithComponents])
async def get_conversation_analyses(
    conversation_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    """Get all analyses for a conversation with components, paragraphs, and suggestions"""
    _get_user_conversation(db, conversation_id, current_user.id)

    analyses = (
        db.query(Analysis)
        .join(Message)
        .options(
            selectinload(Analysis.components),
            selectinload(Analysis.paragraphs),
            selectinload(Analysis.llm_communications),
        )
        .filter(Message.conversation_id == conversation_id)
        .order_by(Analysis.created_at.desc())
        .all()
    )

    result = []
    for analysis in analyses:
        components_by_id = {comp.id: comp for comp in analysis.components}
        suggestions_data = []
        for suggestion in analysis.llm_communications:
            component = (
                components_by_id.get(suggestion.component_id)
                if suggestion.component_id
                else None
            )
            suggestions_data.append(
                {
                    "id": suggestion.id,
                    "analysis_id": suggestion.analysis_id,
                    "component_id": suggestion.component_id,
                    "suggestion_text": suggestion.suggestion_text,
                    "explanation": suggestion.explanation,
                    "suggested_rewrite": suggestion.suggested_rewrite,
                    "original_text": suggestion.original_text,
                    "applied": suggestion.applied,
                    "llm_model": suggestion.llm_model,
                    "created_at": suggestion.created_at,
                    "component_type": (
                        component.component_type.value.lower() if component else None
                    ),
                }
            )

        result.append(
            {
                "id": analysis.id,
                "message_id": analysis.message_id,
                "spec": analysis.spec,
                "total_premises": analysis.total_premises,
                "total_conclusions": analysis.total_conclusions,
                "is_final": bool(analysis.is_final),
                "analyzed_at": analysis.analyzed_at,
                "created_at": analysis.created_at,
                "components": analysis.components,
                "paragraphs": analysis.paragraphs,
                "suggestions": suggestions_data,
            }
        )

    return result


@router.patch("/{conversation_id}/analyses/{analysis_id}/final", response_model=dict)
async def toggle_analysis_final(
    conversation_id: int,
    analysis_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    """Toggle the is_final flag on an analysis. Only one analysis per conversation can be final."""
    _get_user_conversation(db, conversation_id, current_user.id)

    analysis = (
        db.query(Analysis)
        .join(Message)
        .filter(
            Analysis.id == analysis_id,
            Message.conversation_id == conversation_id,
        )
        .first()
    )

    if not analysis:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Analysis not found",
        )

    if analysis.is_final:
        analysis.is_final = 0
    else:
        all_analyses = (
            db.query(Analysis)
            .join(Message)
            .filter(Message.conversation_id == conversation_id)
            .all()
        )
        for a in all_analyses:
            a.is_final = 0
        analysis.is_final = 1

    db.commit()
    return {"id": analysis.id, "is_final": bool(analysis.is_final)}


@router.patch("/{conversation_id}/final", response_model=dict)
async def toggle_conversation_final(
    conversation_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    """Toggle is_final on a conversation, keeping at most one final per user section_type."""
    conversation = _get_user_conversation(db, conversation_id, current_user.id)

    if conversation.is_final:
        conversation.is_final = 0
    else:
        target_section = (conversation.section_type or "").strip().lower()
        user_conversations = (
            db.query(Conversation)
            .filter(
                Conversation.user_id == current_user.id,
                Conversation.is_deleted == False,  # noqa: E712
                Conversation.id != conversation.id,
            )
            .all()
        )
        for other in user_conversations:
            other_section = (other.section_type or "").strip().lower()
            if other_section == target_section and other.is_final:
                other.is_final = 0
        conversation.is_final = 1

    db.commit()
    return {"id": conversation.id, "is_final": bool(conversation.is_final)}
