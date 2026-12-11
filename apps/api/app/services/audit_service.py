"""
Audit service - Log admin actions for compliance and security
"""
import json
from datetime import datetime
from typing import Optional
from sqlalchemy.orm import Session
from app.models.models import AdminActionLog, User


def log_admin_action(
    db: Session,
    admin: User,
    target_user_id: int,
    action_type: str,
    reason: Optional[str] = None,
    details: Optional[dict] = None,
    ip_address: Optional[str] = None
) -> AdminActionLog:
    """
    Log an admin action for auditing purposes.
    
    Args:
        db: Database session
        admin: The admin user performing the action
        target_user_id: ID of the user being affected
        action_type: Type of action (password_reset, activate, deactivate, promote, demote)
        reason: Optional reason for the action
        details: Optional dict with additional details (will be JSON serialized)
        ip_address: Optional IP address of the request
    
    Returns:
        AdminActionLog record
    """
    
    details_json = json.dumps(details) if details else None
    
    log = AdminActionLog(
        admin_id=admin.id,
        target_user_id=target_user_id,
        action_type=action_type,
        reason=reason,
        details=details_json,
        ip_address=ip_address,
        created_at=datetime.utcnow()
    )
    
    db.add(log)
    db.commit()
    db.refresh(log)
    
    return log


def _build_audit_query(
    db: Session,
    admin_id: Optional[int] = None,
    target_user_id: Optional[int] = None,
    action_type: Optional[str] = None,
):
    query = db.query(AdminActionLog)

    if admin_id:
        query = query.filter(AdminActionLog.admin_id == admin_id)
    if target_user_id:
        query = query.filter(AdminActionLog.target_user_id == target_user_id)
    if action_type:
        query = query.filter(AdminActionLog.action_type == action_type)

    return query


def count_admin_actions(
    db: Session,
    admin_id: Optional[int] = None,
    target_user_id: Optional[int] = None,
    action_type: Optional[str] = None,
) -> int:
    """Count total admin action logs matching optional filters."""
    return _build_audit_query(
        db=db,
        admin_id=admin_id,
        target_user_id=target_user_id,
        action_type=action_type,
    ).count()


def get_admin_actions(
    db: Session,
    admin_id: Optional[int] = None,
    target_user_id: Optional[int] = None,
    action_type: Optional[str] = None,
    limit: int = 100,
    offset: int = 0
) -> list:
    """
    Retrieve admin action logs with optional filtering.
    """
    return (
        _build_audit_query(
            db=db,
            admin_id=admin_id,
            target_user_id=target_user_id,
            action_type=action_type,
        )
        .order_by(AdminActionLog.created_at.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )


def get_audit_report(
    db: Session,
    target_user_id: int
) -> dict:
    """
    Get full audit report for a specific user.
    
    Returns:
        Dict with action history and summary
    """
    
    logs = (
        db.query(AdminActionLog)
        .filter(AdminActionLog.target_user_id == target_user_id)
        .order_by(AdminActionLog.created_at.desc())
        .all()
    )
    
    action_counts = {}
    for log in logs:
        action_counts[log.action_type] = action_counts.get(log.action_type, 0) + 1
    
    return {
        "target_user_id": target_user_id,
        "total_actions": len(logs),
        "action_summary": action_counts,
        "actions": [
            {
                "id": log.id,
                "admin_id": log.admin_id,
                "action_type": log.action_type,
                "reason": log.reason,
                "created_at": log.created_at.isoformat(),
                "ip_address": log.ip_address
            }
            for log in logs
        ]
    }
