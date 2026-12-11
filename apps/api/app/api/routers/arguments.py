"""
Arguments router - endpoints for argument analysis
"""
from datetime import datetime
import os
import traceback
from typing import List

from dotenv import load_dotenv
from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session, selectinload

from app.api.routers.users import get_current_user
from app.core.database import get_db
from app.core.rate_limit import limiter
from app.models.models import Analysis, ArgumentComponent as ArgumentComponentDB, Conversation, LLMCommunication, Message
from app.repositories.analysis_repository import AnalysisRepository
from app.schemas.schemas import (
    AnalysisRequest,
    AnalysisResponseLegacy,
    AnalysisWithComponents,
    CompleteAnalysisResponse,
    ConversationResponse,
    LLMSuggestionResponse,
    MessageResponse,
    RecommendationRequest,
    RecommendationResponse,
    SuggestionApplyPayload,
)
from app.services.argument_service import argument_service
from app.services.llm_service import LLMService
from app.services.paragraph_service import analyze_paragraphs

load_dotenv()

API_KEY = os.getenv("API_KEY") or os.getenv("OPENAI_API_KEY")
llm_service = LLMService(api_key=API_KEY)

router = APIRouter()


@router.post("/analyze", response_model=AnalysisResponseLegacy)
@limiter.limit("20/minute")
async def analyze_argument(
    request: Request,
    payload: AnalysisRequest,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    """
    Analyze argumentative text to identify premises and conclusions using CRF model.
    Requires authentication. Creates a conversation, message, and analysis.
    """
    try:
        repo = AnalysisRepository(db)

        texto = payload.text.strip()
        if not texto:
            raise HTTPException(400, "El campo 'text' no puede estar vacío.")

        premises_list, conclusions_list = await argument_service.extract_simple_components_async(texto)

        analysis_result = "Análisis del texto:\n\n"
        if premises_list:
            analysis_result += "Premisas identificadas:\n"
            for i, p in enumerate(premises_list, 1):
                analysis_result += f"{i}. {p}\n"
        else:
            analysis_result += "No se identificaron premisas claras.\n"

        analysis_result += "\n"
        if conclusions_list:
            analysis_result += "Conclusiones identificadas:\n"
            for i, c in enumerate(conclusions_list, 1):
                analysis_result += f"{i}. {c}\n"
        else:
            analysis_result += "No se identificaron conclusiones claras.\n"

        if payload.conversation_id:
            conversation = repo.get_conversation(payload.conversation_id, current_user.id)
            if not conversation:
                raise HTTPException(status_code=404, detail="Conversation not found")
        else:
            conversation = repo.create_conversation(
                user_id=current_user.id,
                title=f"Análisis: {texto[:30]}...",
            )

        message = repo.create_message(conversation.id, texto)
        analysis = repo.create_simple_analysis(message.id, analysis_result)

        repo.commit()
        repo.refresh(analysis)

        return AnalysisResponseLegacy(
            analysis=analysis_result,
            message_id=message.id,
            analysis_id=analysis.id,
        )
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        print(f"Error in analyze_argument: {e}")
        traceback.print_exc()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Error analyzing text: {str(e)}",
        )


@router.post("/recommendations", response_model=RecommendationResponse)
@limiter.limit("20/minute")
async def get_recommendations(
    request: Request,
    payload: RecommendationRequest,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    """
    Generate recommendations to improve argumentative text using OpenAI.
    Requires authentication. First analyzes with CRF, then generates recommendations.
    """
    try:
        repo = AnalysisRepository(db)

        texto = payload.text.strip()
        if not texto:
            raise HTTPException(400, "El campo 'text' no puede estar vacío.")

        premises, conclusions = await argument_service.extract_simple_components_async(texto)
        recommendations_text = await llm_service.generate_general_recommendations(premises, conclusions)

        if payload.conversation_id:
            conversation = repo.get_conversation(payload.conversation_id, current_user.id)
            if not conversation:
                raise HTTPException(status_code=404, detail="Conversation not found")
        else:
            conversation = repo.create_conversation(
                user_id=current_user.id,
                title=f"Recomendaciones: {texto[:30]}...",
            )

        message = repo.create_message(conversation.id, texto)
        analysis = repo.create_simple_analysis(message.id, recommendations_text)

        repo.commit()
        repo.refresh(analysis)

        return RecommendationResponse(
            recommendations=recommendations_text,
            message_id=message.id,
            analysis_id=analysis.id,
        )
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        print(f"Error in get_recommendations: {e}")
        traceback.print_exc()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Error generating recommendations: {str(e)}",
        )


@router.get("/history", response_model=List[ConversationResponse], deprecated=True)
async def get_conversations_history(
    skip: int = 0,
    limit: int = 10,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    """Get list of active conversations for the current user."""
    return (
        db.query(Conversation)
        .filter(
            Conversation.user_id == current_user.id,
            Conversation.is_deleted == False,  # noqa: E712
        )
        .order_by(Conversation.created_at.desc())
        .offset(skip)
        .limit(limit)
        .all()
    )


@router.get(
    "/conversation/{conversation_id}/messages",
    response_model=List[MessageResponse],
    deprecated=True,
)
async def get_conversation_messages(
    conversation_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    """Get all messages in a conversation owned by the current user."""
    conversation = (
        db.query(Conversation)
        .filter(
            Conversation.id == conversation_id,
            Conversation.user_id == current_user.id,
            Conversation.is_deleted == False,  # noqa: E712
        )
        .first()
    )

    if not conversation:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Conversation not found",
        )

    return (
        db.query(Message)
        .filter(Message.conversation_id == conversation_id)
        .order_by(Message.created_at.asc())
        .all()
    )


@router.delete("/conversation/{conversation_id}", deprecated=True)
async def delete_conversation(
    conversation_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    """Soft-delete a conversation owned by the current user."""
    conversation = (
        db.query(Conversation)
        .filter(
            Conversation.id == conversation_id,
            Conversation.user_id == current_user.id,
            Conversation.is_deleted == False,  # noqa: E712
        )
        .first()
    )

    if not conversation:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Conversation not found",
        )

    conversation.is_deleted = True
    conversation.deleted_at = datetime.utcnow()
    conversation.is_final = 0
    conversation.updated_at = datetime.utcnow()
    db.commit()

    return {"message": "Conversation deleted successfully"}


@router.post("/complete-analysis", response_model=CompleteAnalysisResponse)
@limiter.limit("15/minute")
async def complete_analysis(
    request: Request,
    payload: AnalysisRequest,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    """
    Complete argument analysis: CRF extraction + OpenAI suggestions + Paragraph analysis.
    Returns structured premises, conclusions, suggestions, and paragraph analysis.
    """
    try:
        repo = AnalysisRepository(db)

        texto = payload.text.strip()
        if not texto:
            raise HTTPException(400, "El campo 'text' no puede estar vacío.")

        # Validate/resolve conversation before spending NLP/LLM compute
        if payload.conversation_id:
            conversation = repo.get_conversation(payload.conversation_id, current_user.id)
            if not conversation:
                raise HTTPException(status_code=404, detail="Conversation not found")
        else:
            conversation = repo.create_conversation(
                user_id=current_user.id,
                title=f"Análisis: {texto[:30]}...",
            )

        premises, conclusions = await argument_service.extract_components_async(texto)
        suggestions, overall_coherence = await llm_service.generate_feedback_for_analysis(
            premises=premises,
            conclusions=conclusions,
            full_text=texto,
            section_type=conversation.section_type,
        )
        paragraph_analysis = analyze_paragraphs(texto, premises, conclusions)

        message = repo.create_message(conversation.id, texto)
        analysis = repo.create_analysis(
            message_id=message.id,
            premises=premises,
            conclusions=conclusions,
            suggestions=suggestions,
            paragraph_analysis=paragraph_analysis,
            overall_coherence=overall_coherence,
        )

        repo.save_components(analysis.id, premises, conclusions)
        if suggestions:
            repo.save_suggestions(analysis.id, suggestions)
        if paragraph_analysis:
            repo.save_paragraph_analysis(analysis.id, paragraph_analysis)

        repo.commit()
        repo.refresh(analysis)

        return CompleteAnalysisResponse(
            premises=premises,
            conclusions=conclusions,
            suggestions=suggestions,
            overall_coherence=overall_coherence,
            paragraph_analysis=paragraph_analysis,
            message_id=message.id,
            analysis_id=analysis.id,
            analyzed_at=datetime.utcnow(),
            total_premises=len(premises),
            total_conclusions=len(conclusions),
        )

    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        print(f"Error in complete_analysis: {e}")
        traceback.print_exc()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Error analyzing text: {str(e)}",
        )


@router.post("/analyze-paragraphs", response_model=CompleteAnalysisResponse)
@limiter.limit("20/minute")
async def analyze_text_by_paragraphs(
    request: Request,
    payload: AnalysisRequest,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    """
    Specialized endpoint for paragraph-level analysis.
    """
    try:
        repo = AnalysisRepository(db)

        texto = payload.text.strip()
        if not texto:
            raise HTTPException(400, "El campo 'text' no puede estar vacío.")

        premises, conclusions = await argument_service.extract_components_async(texto)
        paragraph_analysis = analyze_paragraphs(texto, premises, conclusions)

        if payload.conversation_id:
            conversation = repo.get_conversation(payload.conversation_id, current_user.id)
            if not conversation:
                raise HTTPException(status_code=404, detail="Conversation not found")
        else:
            conversation = repo.create_conversation(
                user_id=current_user.id,
                title=f"Análisis por párrafos: {texto[:30]}...",
            )

        message = repo.create_message(conversation.id, texto)
        analysis = repo.create_analysis(
            message_id=message.id,
            premises=premises,
            conclusions=conclusions,
            paragraph_analysis=paragraph_analysis,
        )

        repo.save_components(analysis.id, premises, conclusions)
        if paragraph_analysis:
            repo.save_paragraph_analysis(analysis.id, paragraph_analysis)

        repo.commit()
        repo.refresh(analysis)

        return CompleteAnalysisResponse(
            premises=premises,
            conclusions=conclusions,
            suggestions=[],
            paragraph_analysis=paragraph_analysis,
            message_id=message.id,
            analysis_id=analysis.id,
            analyzed_at=datetime.utcnow(),
            total_premises=len(premises),
            total_conclusions=len(conclusions),
        )

    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        print(f"Error in analyze_text_by_paragraphs: {e}")
        traceback.print_exc()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Error analyzing text by paragraphs: {str(e)}",
        )


@router.get("/analysis/{analysis_id}", response_model=AnalysisWithComponents)
async def get_analysis_by_id(
    analysis_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    """Retrieve a complete analysis by ID including components, paragraphs, and suggestions."""
    try:
        analysis = (
            db.query(Analysis)
            .options(
                selectinload(Analysis.components),
                selectinload(Analysis.paragraphs),
                selectinload(Analysis.llm_communications),
            )
            .filter(Analysis.id == analysis_id)
            .first()
        )

        if not analysis:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Analysis not found",
            )

        message = db.query(Message).filter(Message.id == analysis.message_id).first()
        conversation = (
            db.query(Conversation).filter(Conversation.id == message.conversation_id).first()
            if message
            else None
        )
        if not conversation or conversation.is_deleted or conversation.user_id != current_user.id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Access denied to this analysis",
            )

        return analysis

    except HTTPException:
        raise
    except Exception as e:
        print(f"Error retrieving analysis: {e}")
        traceback.print_exc()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Error retrieving analysis: {str(e)}",
        )


@router.get("/message/{message_id}/analysis", response_model=AnalysisWithComponents)
async def get_analysis_by_message(
    message_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    """Retrieve the most recent analysis for a message including components and paragraphs."""
    try:
        message = db.query(Message).filter(Message.id == message_id).first()

        if not message:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Message not found",
            )

        conversation = (
            db.query(Conversation).filter(Conversation.id == message.conversation_id).first()
        )
        if not conversation or conversation.is_deleted or conversation.user_id != current_user.id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Access denied to this message",
            )

        analysis = (
            db.query(Analysis)
            .options(
                selectinload(Analysis.components),
                selectinload(Analysis.paragraphs),
                selectinload(Analysis.llm_communications),
            )
            .filter(Analysis.message_id == message_id)
            .order_by(Analysis.created_at.desc())
            .first()
        )

        if not analysis:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="No analysis found for this message",
            )

        return analysis

    except HTTPException:
        raise
    except Exception as e:
        print(f"Error retrieving analysis: {e}")
        traceback.print_exc()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Error retrieving analysis: {str(e)}",
        )


@router.patch("/suggestions/{suggestion_id}/apply", response_model=LLMSuggestionResponse)
async def apply_suggestion(
    suggestion_id: int,
    payload: SuggestionApplyPayload,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    """Mark an LLM suggestion as applied (or reverted) after verifying conversation ownership."""
    suggestion = (
        db.query(LLMCommunication)
        .filter(LLMCommunication.id == suggestion_id)
        .first()
    )
    if not suggestion:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Suggestion not found",
        )

    analysis = db.query(Analysis).filter(Analysis.id == suggestion.analysis_id).first()
    message = (
        db.query(Message).filter(Message.id == analysis.message_id).first()
        if analysis
        else None
    )
    conversation = (
        db.query(Conversation).filter(Conversation.id == message.conversation_id).first()
        if message
        else None
    )
    if not conversation or conversation.is_deleted or conversation.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied to this suggestion",
        )

    suggestion.applied = bool(payload.applied)
    db.commit()
    db.refresh(suggestion)

    component_type = None
    if suggestion.component_id:
        component = (
            db.query(ArgumentComponentDB)
            .filter(ArgumentComponentDB.id == suggestion.component_id)
            .first()
        )
        if component:
            component_type = component.component_type.value.lower()

    return LLMSuggestionResponse(
        id=suggestion.id,
        analysis_id=suggestion.analysis_id,
        component_id=suggestion.component_id,
        suggestion_text=suggestion.suggestion_text or "",
        explanation=suggestion.explanation or "",
        suggested_rewrite=suggestion.suggested_rewrite,
        original_text=suggestion.original_text,
        applied=bool(suggestion.applied),
        llm_model=suggestion.llm_model,
        created_at=suggestion.created_at,
        component_type=component_type,
    )
