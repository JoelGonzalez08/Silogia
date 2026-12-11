"""
Users router - endpoints for user management and session authentication
"""
from datetime import datetime
from typing import List, Optional

from fastapi import APIRouter, Cookie, Depends, Header, HTTPException, Request, Response, status
from sqlalchemy.orm import Session

from app.core.auth import (
    COOKIE_SECURE,
    SESSION_COOKIE_NAME,
    SESSION_DAYS,
    create_expiration_time,
    generate_token,
    get_password_hash,
    hash_token,
    verify_password,
)
from app.core.database import get_db
from app.core.rate_limit import limiter
from app.models.models import Conversation, SessionToken, User
from app.schemas.schemas import (
    ConversationResponse,
    MessageResponseGeneric,
    SelfPasswordChangePayload,
    SessionTokenResponse,
    UserCreate,
    UserLogin,
    UserResponse,
    UserUpdate,
)

router = APIRouter()


def _extract_raw_token(
    authorization: Optional[str],
    session_cookie: Optional[str],
) -> Optional[str]:
    """Extract raw session token from Bearer Authorization header or HttpOnly cookie."""
    if authorization and authorization.lower().startswith("bearer "):
        token = authorization.split(" ", 1)[1].strip()
        if token:
            return token
    if session_cookie:
        return session_cookie.strip() or None
    return None


async def get_current_user(
    authorization: Optional[str] = Header(default=None, alias="Authorization"),
    session_cookie: Optional[str] = Cookie(default=None, alias=SESSION_COOKIE_NAME),
    db: Session = Depends(get_db),
) -> User:
    """Resolve authenticated user from Authorization Bearer header or HttpOnly cookie."""
    raw_token = _extract_raw_token(authorization, session_cookie)
    if not raw_token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Not authenticated",
        )

    token_hash = hash_token(raw_token)
    session = db.query(SessionToken).filter(SessionToken.token == token_hash).first()

    if not session:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token",
        )

    if session.is_expired:
        db.delete(session)
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token",
        )

    user = db.query(User).filter(User.id == session.user_id).first()

    if not user or not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User not found or inactive",
        )

    return user


@router.post("/register", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
@limiter.limit("5/hour")
async def register_user(
    request: Request,
    user: UserCreate,
    db: Session = Depends(get_db),
):
    """Register a new user"""
    existing_user = db.query(User).filter(
        (User.email == user.email) | (User.username == user.username)
    ).first()

    if existing_user:
        if existing_user.email == user.email:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Email already registered",
            )
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Username already taken",
        )

    hashed_password = get_password_hash(user.password)

    db_user = User(
        email=user.email,
        username=user.username,
        full_name=user.full_name,
        avatar_url=user.avatar_url,
        bio=user.bio,
        country=user.country,
        profession=user.profession,
        universidad=user.universidad,
        curso=user.curso,
        edad=user.edad,
        carrera=user.carrera,
        semestre=user.semestre,
        experiencia_previa=user.experiencia_previa,
        password_hash=hashed_password,
    )

    db.add(db_user)
    db.commit()
    db.refresh(db_user)

    return db_user


@router.post("/login", response_model=SessionTokenResponse)
@limiter.limit("10/minute")
async def login_user(
    request: Request,
    response: Response,
    credentials: UserLogin,
    db: Session = Depends(get_db),
):
    """Login user, create hashed session token, and set HttpOnly session cookie."""
    user = db.query(User).filter(
        (User.username == credentials.username) | (User.email == credentials.username)
    ).first()

    if not user or not verify_password(credentials.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid username/email or password",
        )

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User account is inactive",
        )

    # Opportunistic cleanup of expired sessions for this user
    db.query(SessionToken).filter(
        SessionToken.user_id == user.id,
        SessionToken.expires_at < datetime.utcnow(),
    ).delete(synchronize_session=False)

    raw_token = generate_token()
    expires_at = create_expiration_time(days=SESSION_DAYS)

    session = SessionToken(
        user_id=user.id,
        token=hash_token(raw_token),
        expires_at=expires_at,
    )

    db.add(session)
    db.commit()
    db.refresh(session)

    response.set_cookie(
        key=SESSION_COOKIE_NAME,
        value=raw_token,
        httponly=True,
        samesite="lax",
        secure=COOKIE_SECURE,
        max_age=SESSION_DAYS * 24 * 3600,
        path="/",
    )

    return SessionTokenResponse(
        token=raw_token,
        expires_at=expires_at,
        user=UserResponse.model_validate(user),
    )


@router.post("/logout")
async def logout_user(
    response: Response,
    current_user: User = Depends(get_current_user),
    authorization: Optional[str] = Header(default=None, alias="Authorization"),
    session_cookie: Optional[str] = Cookie(default=None, alias=SESSION_COOKIE_NAME),
    db: Session = Depends(get_db),
):
    """Logout user, invalidate session token, and clear cookie."""
    raw_token = _extract_raw_token(authorization, session_cookie)
    if raw_token:
        session = db.query(SessionToken).filter(
            SessionToken.token == hash_token(raw_token)
        ).first()
        if session:
            db.delete(session)
            db.commit()

    response.delete_cookie(key=SESSION_COOKIE_NAME, path="/")
    return {"message": "Logged out successfully"}


@router.get("/me", response_model=UserResponse)
async def get_current_user_info(
    current_user: User = Depends(get_current_user),
):
    """Get current user information"""
    return current_user


@router.post("/me/change-password", response_model=MessageResponseGeneric)
async def change_own_password(
    payload: SelfPasswordChangePayload,
    authorization: Optional[str] = Header(default=None, alias="Authorization"),
    session_cookie: Optional[str] = Cookie(default=None, alias=SESSION_COOKIE_NAME),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Allow an authenticated user to change their own password and revoke other sessions."""
    if not verify_password(payload.current_password, current_user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="La contraseña actual es incorrecta",
        )

    if payload.current_password == payload.new_password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="La nueva contraseña debe ser diferente a la actual",
        )

    current_user.password_hash = get_password_hash(payload.new_password)
    current_user.updated_at = datetime.utcnow()

    raw_token = _extract_raw_token(authorization, session_cookie)
    revoke_query = db.query(SessionToken).filter(SessionToken.user_id == current_user.id)
    if raw_token:
        revoke_query = revoke_query.filter(SessionToken.token != hash_token(raw_token))
    revoke_query.delete(synchronize_session=False)

    db.commit()

    return MessageResponseGeneric(
        message="Contraseña actualizada correctamente",
        success=True,
    )


@router.put("/me", response_model=UserResponse)
async def update_current_user(
    user_update: UserUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Update current user profile"""
    for field in (
        "full_name",
        "avatar_url",
        "bio",
        "country",
        "profession",
        "universidad",
        "curso",
        "edad",
        "carrera",
        "semestre",
        "experiencia_previa",
    ):
        value = getattr(user_update, field)
        if value is not None:
            setattr(current_user, field, value)

    current_user.updated_at = datetime.utcnow()

    db.commit()
    db.refresh(current_user)

    return current_user


@router.post("/me/change-password", response_model=MessageResponseGeneric)
async def change_own_password(
    payload: SelfPasswordChangePayload,
    authorization: Optional[str] = Header(default=None, alias="Authorization"),
    session_cookie: Optional[str] = Cookie(default=None, alias=SESSION_COOKIE_NAME),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Allow an authenticated user to change their own password and revoke other sessions."""
    if not verify_password(payload.current_password, current_user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="La contraseña actual es incorrecta",
        )

    if payload.current_password == payload.new_password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="La nueva contraseña debe ser diferente a la actual",
        )

    current_user.password_hash = get_password_hash(payload.new_password)
    current_user.updated_at = datetime.utcnow()

    raw_token = _extract_raw_token(authorization, session_cookie)
    revoke_query = db.query(SessionToken).filter(SessionToken.user_id == current_user.id)
    if raw_token:
        revoke_query = revoke_query.filter(SessionToken.token != hash_token(raw_token))
    revoke_query.delete(synchronize_session=False)

    db.commit()

    return MessageResponseGeneric(
        message="Contraseña actualizada correctamente",
        success=True,
    )


@router.get("/{user_id}", response_model=UserResponse)
async def get_user(
    user_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Get user by ID (owner or superadmin only)."""
    if current_user.id != user_id and not current_user.is_superadmin:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Not authorized to access this user",
        )

    user = db.query(User).filter(User.id == user_id).first()

    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found",
        )

    return user


@router.get("/{user_id}/conversations", response_model=List[ConversationResponse])
async def get_user_conversations(
    user_id: int,
    skip: int = 0,
    limit: int = 20,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Get user's conversations (owner or superadmin only)."""
    if current_user.id != user_id and not current_user.is_superadmin:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Not authorized to access these conversations",
        )

    user = db.query(User).filter(User.id == user_id).first()

    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found",
        )

    conversations = (
        db.query(Conversation)
        .filter(
            Conversation.user_id == user_id,
            Conversation.is_deleted == False,  # noqa: E712
        )
        .order_by(Conversation.created_at.desc())
        .offset(skip)
        .limit(limit)
        .all()
    )

    return conversations


@router.delete("/{user_id}", response_model=MessageResponseGeneric)
async def delete_user(
    user_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Delete a user and all related data (owner or superadmin only)."""
    if current_user.id != user_id and not current_user.is_superadmin:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Not authorized to delete this user",
        )

    user = db.query(User).filter(User.id == user_id).first()

    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found",
        )

    if user.is_superadmin and user.is_active:
        active_superadmins = (
            db.query(User)
            .filter(User.is_superadmin == True, User.is_active == True)  # noqa: E712
            .count()
        )
        if active_superadmins <= 1:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Cannot delete the last active superadmin",
            )

    db.delete(user)
    db.commit()

    return MessageResponseGeneric(
        message="User deleted successfully",
        success=True,
    )
