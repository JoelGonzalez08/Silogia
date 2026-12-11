"""
Admin router - endpoints for superadmin tasks (password reset, activate/deactivate, reports, stats)
"""
from datetime import datetime
import io
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from fastapi.responses import StreamingResponse
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from app.api.routers.users import get_current_user
from app.core.auth import get_password_hash
from app.core.database import get_db
from app.models.models import Analysis, Conversation, Message, SessionToken, User
from app.schemas.schemas import (
    ActivatePayload,
    AdminUserResponse,
    AdminUsersListResponse,
    PasswordChangePayload,
    UserResponse,
)
from app.services import audit_service, report_service

router = APIRouter()


async def get_current_admin_user(
    current_user: User = Depends(get_current_user),
) -> User:
    """Require superadmin privileges on top of standard session authentication."""
    if not getattr(current_user, "is_superadmin", False):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin privileges required",
        )
    return current_user


@router.get("/dashboard/stats", tags=["admin"])
async def admin_dashboard_stats(
    admin: User = Depends(get_current_admin_user),
    db: Session = Depends(get_db),
):
    """Return real-time platform metrics for the admin dashboard."""
    today_start = datetime.utcnow().replace(hour=0, minute=0, second=0, microsecond=0)

    total_users = db.query(User).count()
    active_users = db.query(User).filter(User.is_active == True).count()  # noqa: E712
    total_conversations = (
        db.query(Conversation).filter(Conversation.is_deleted == False).count()  # noqa: E712
    )
    total_analyses = (
        db.query(Analysis)
        .join(Message, Analysis.message_id == Message.id)
        .join(Conversation, Message.conversation_id == Conversation.id)
        .filter(Conversation.is_deleted == False)  # noqa: E712
        .count()
    )
    new_users_today = db.query(User).filter(User.created_at >= today_start).count()
    new_conversations_today = (
        db.query(Conversation)
        .filter(
            Conversation.is_deleted == False,  # noqa: E712
            Conversation.created_at >= today_start,
        )
        .count()
    )

    return {
        "total_users": total_users,
        "active_users": active_users,
        "total_conversations": total_conversations,
        "total_analyses": total_analyses,
        "new_users_today": new_users_today,
        "new_conversations_today": new_conversations_today,
    }


@router.patch("/users/{user_id}/password", tags=["admin"])
@router.put("/users/{user_id}/password", tags=["admin"])
async def admin_change_password(
    user_id: int,
    payload: PasswordChangePayload,
    request: Request,
    admin: User = Depends(get_current_admin_user),
    db: Session = Depends(get_db),
):
    """Change a user's password (admin only) and revoke their active sessions."""
    new_password = payload.password
    reason = payload.reason

    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

    user.password_hash = get_password_hash(new_password)
    user.updated_at = datetime.utcnow()

    # Invalidate all existing sessions for this user
    db.query(SessionToken).filter(SessionToken.user_id == user_id).delete(
        synchronize_session=False
    )

    db.commit()
    db.refresh(user)

    ip_address = request.client.host if request.client else None
    audit_service.log_admin_action(
        db=db,
        admin=admin,
        target_user_id=user_id,
        action_type="password_reset",
        reason=reason,
        details={
            "performed_by": admin.username,
            "target_user_id": user_id,
            "note": "admin_password_reset_sessions_revoked",
        },
        ip_address=ip_address,
    )

    return {"message": "password updated", "user_id": user.id}


@router.patch("/users/{user_id}/activate", response_model=UserResponse, tags=["admin"])
@router.put("/users/{user_id}/activate", response_model=UserResponse, tags=["admin"])
async def admin_set_active(
    user_id: int,
    payload: ActivatePayload,
    request: Request,
    admin: User = Depends(get_current_admin_user),
    db: Session = Depends(get_db),
):
    """Activate or deactivate a user and revoke active sessions when deactivating."""
    is_active = bool(payload.is_active)
    reason = payload.reason

    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

    if user.id == admin.id and not is_active:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot deactivate your own superadmin account",
        )

    user.is_active = is_active
    user.updated_at = datetime.utcnow()

    if not is_active:
        db.query(SessionToken).filter(SessionToken.user_id == user_id).delete(
            synchronize_session=False
        )

    db.commit()
    db.refresh(user)

    ip_address = request.client.host if request.client else None
    action_type = "activate" if is_active else "deactivate"
    audit_service.log_admin_action(
        db=db,
        admin=admin,
        target_user_id=user_id,
        action_type=action_type,
        reason=reason,
        details={
            "performed_by": admin.username,
            "target_user_id": user_id,
            "is_active": is_active,
        },
        ip_address=ip_address,
    )

    return user


@router.get("/users", response_model=AdminUsersListResponse, tags=["admin"])
async def admin_list_users(
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=100),
    q: Optional[str] = Query(None),
    is_active: Optional[bool] = Query(None),
    is_superadmin: Optional[bool] = Query(None),
    universidad: Optional[str] = Query(None),
    admin: User = Depends(get_current_admin_user),
    db: Session = Depends(get_db),
):
    """List users with optional search/status/role/university filters and conversation counts."""
    query = db.query(User)

    if q and q.strip():
        like = f"%{q.strip()}%"
        query = query.filter(
            or_(
                User.username.ilike(like),
                User.email.ilike(like),
                User.full_name.ilike(like),
                User.universidad.ilike(like),
                User.carrera.ilike(like),
            )
        )
    if is_active is not None:
        query = query.filter(User.is_active == is_active)
    if is_superadmin is not None:
        query = query.filter(User.is_superadmin == is_superadmin)
    if universidad and universidad.strip():
        query = query.filter(User.universidad.ilike(f"%{universidad.strip()}%"))

    total = query.count()
    users = query.order_by(User.created_at.desc()).offset(skip).limit(limit).all()

    conv_counts = {}
    if users:
        user_ids = [u.id for u in users]
        rows = (
            db.query(Conversation.user_id, func.count(Conversation.id))
            .filter(
                Conversation.is_deleted == False,  # noqa: E712
                Conversation.user_id.in_(user_ids),
            )
            .group_by(Conversation.user_id)
            .all()
        )
        conv_counts = {uid: count for uid, count in rows}

    enriched = []
    for u in users:
        item = AdminUserResponse.model_validate(u)
        item.total_conversations = conv_counts.get(u.id, 0)
        enriched.append(item)

    return AdminUsersListResponse(
        users=enriched,
        total=total,
        skip=skip,
        limit=limit,
    )


@router.get("/users/{user_id}", response_model=AdminUserResponse, tags=["admin"])
async def admin_get_user(
    user_id: int,
    admin: User = Depends(get_current_admin_user),
    db: Session = Depends(get_db),
):
    """Get user detail by ID (admin only)."""
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    item = AdminUserResponse.model_validate(user)
    item.total_conversations = (
        db.query(Conversation)
        .filter(
            Conversation.user_id == user_id,
            Conversation.is_deleted == False,  # noqa: E712
        )
        .count()
    )
    return item


@router.get("/reports/students-pdf", tags=["admin"])
async def admin_students_pdf_report(
    admin: User = Depends(get_current_admin_user),
    db: Session = Depends(get_db),
):
    """Generate comprehensive PDF report with student analytics, charts, and metrics."""
    try:
        data_bytes, content_type, filename = report_service.generate_student_report_pdf(db=db)
    except Exception as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e))

    return StreamingResponse(
        io.BytesIO(data_bytes),
        media_type=content_type,
        headers={"Content-Disposition": f"attachment; filename={filename}"},
    )


@router.get("/reports/students-excel", tags=["admin"])
async def admin_students_excel_report(
    admin: User = Depends(get_current_admin_user),
    db: Session = Depends(get_db),
):
    """Generate Excel report with student analytics (multiple sheets)."""
    try:
        data_bytes, content_type, filename = report_service.generate_student_report_excel(db=db)
    except Exception as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e))

    return StreamingResponse(
        io.BytesIO(data_bytes),
        media_type=content_type,
        headers={"Content-Disposition": f"attachment; filename={filename}"},
    )


# ============================================================================
# AUDIT ENDPOINTS
# ============================================================================


@router.get("/audit/actions", tags=["admin", "audit"])
async def get_audit_logs(
    admin_id: Optional[int] = Query(None),
    target_user_id: Optional[int] = Query(None),
    action_type: Optional[str] = Query(None),
    limit: int = Query(100, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    admin: User = Depends(get_current_admin_user),
    db: Session = Depends(get_db),
):
    """Get audit logs for admin actions with total count and optional filtering."""
    total = audit_service.count_admin_actions(
        db=db,
        admin_id=admin_id,
        target_user_id=target_user_id,
        action_type=action_type,
    )
    logs = audit_service.get_admin_actions(
        db=db,
        admin_id=admin_id,
        target_user_id=target_user_id,
        action_type=action_type,
        limit=limit,
        offset=offset,
    )

    actions = [
        {
            "id": log.id,
            "admin_id": log.admin_id,
            "admin_username": log.admin.username if log.admin else "unknown",
            "target_user_id": log.target_user_id,
            "target_username": log.target_user.username if log.target_user else "unknown",
            "action_type": log.action_type,
            "reason": log.reason,
            "ip_address": log.ip_address,
            "created_at": log.created_at.isoformat(),
        }
        for log in logs
    ]

    return {
        "actions": actions,
        "total": total,
        "limit": limit,
        "offset": offset,
    }


@router.get("/audit/user/{user_id}", tags=["admin", "audit"])
async def get_user_audit_report(
    user_id: int,
    admin: User = Depends(get_current_admin_user),
    db: Session = Depends(get_db),
):
    """Get full audit report for a specific user (all actions performed on them)."""
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

    report = audit_service.get_audit_report(db=db, target_user_id=user_id)

    enriched_actions = []
    for action in report["actions"]:
        admin_user = db.query(User).filter(User.id == action["admin_id"]).first()
        action["admin_username"] = admin_user.username if admin_user else "unknown"
        enriched_actions.append(action)

    report["actions"] = enriched_actions
    return report
