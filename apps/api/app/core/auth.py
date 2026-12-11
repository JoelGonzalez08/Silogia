"""
Authentication utilities
"""
from datetime import datetime, timedelta
import hashlib
import os
import secrets
from passlib.context import CryptContext

# Password hashing context
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

SESSION_COOKIE_NAME = os.getenv("SESSION_COOKIE_NAME", "silogia_session")
COOKIE_SECURE = os.getenv("COOKIE_SECURE", "false").lower() == "true"
SESSION_DAYS = 7


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verify a password against a hash"""
    return pwd_context.verify(plain_password, hashed_password)


def get_password_hash(password: str) -> str:
    """Hash a password"""
    return pwd_context.hash(password)


def generate_token() -> str:
    """Generate a secure random token"""
    return secrets.token_urlsafe(32)


def hash_token(raw_token: str) -> str:
    """Hash a session token with SHA-256 before storing or querying in DB"""
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def create_expiration_time(days: int = SESSION_DAYS) -> datetime:
    """Create expiration datetime"""
    return datetime.utcnow() + timedelta(days=days)
