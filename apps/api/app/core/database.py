"""
Database configuration and session management
Supports PostgreSQL (recommended for production) and SQLite (local fallback)
"""
from sqlalchemy import create_engine, event
from sqlalchemy.orm import declarative_base, sessionmaker
import os


def normalize_database_url(raw_url: str) -> str:
    """Normalize PostgreSQL URLs to use the psycopg v3 SQLAlchemy dialect."""
    if raw_url.startswith("postgres://"):
        return raw_url.replace("postgres://", "postgresql+psycopg://", 1)
    if raw_url.startswith("postgresql://"):
        return raw_url.replace("postgresql://", "postgresql+psycopg://", 1)
    return raw_url


DATABASE_URL = normalize_database_url(
    os.getenv("DATABASE_URL", "sqlite:///./silogia.db")
)

is_sqlite = DATABASE_URL.startswith("sqlite")

engine_kwargs = (
    {"connect_args": {"check_same_thread": False}}
    if is_sqlite
    else {
        "pool_pre_ping": True,
        "pool_size": int(os.getenv("DB_POOL_SIZE", "10")),
        "max_overflow": int(os.getenv("DB_MAX_OVERFLOW", "20")),
    }
)

engine = create_engine(DATABASE_URL, **engine_kwargs)

if is_sqlite:
    @event.listens_for(engine, "connect")
    def _set_sqlite_pragmas(dbapi_connection, _connection_record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.execute("PRAGMA journal_mode=WAL")
        cursor.close()

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()


def get_db():
    """Dependency to get database session"""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db():
    """Initialize database - create all tables if running without Alembic"""
    from app.models.models import (  # noqa: F401
        User,
        SessionToken,
        Conversation,
        Message,
        Analysis,
        ArgumentComponent,
        ParagraphAnalysisDB,
        LLMCommunication,
        AdminActionLog,
    )

    Base.metadata.create_all(bind=engine)
    print("Database initialized successfully")
