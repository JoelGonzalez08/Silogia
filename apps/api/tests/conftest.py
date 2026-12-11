"""
Pytest fixtures for Silogia v2 API security and integration tests.
Uses an isolated in-memory SQLite database with StaticPool.
"""
import os
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

# Configure environment before importing app/main
os.environ["CORS_ORIGINS"] = "http://localhost:9002"
os.environ["DATABASE_URL"] = "sqlite://"
os.environ["RATE_LIMIT_ENABLED"] = "true"
os.environ["PRELOAD_NLP_MODELS"] = "false"
os.environ["DOCS_ENABLED"] = "true"
os.environ["DOCS_USERNAME"] = "admin"
os.environ["DOCS_PASSWORD"] = "test-docs-secret"

API_ROOT = Path(__file__).resolve().parent.parent
if str(API_ROOT) not in sys.path:
    sys.path.insert(0, str(API_ROOT))

import app.core.database as db_module  # noqa: E402
from app.core.auth import get_password_hash  # noqa: E402
from app.core.rate_limit import limiter  # noqa: E402
from app.models.models import Base, User  # noqa: E402
from main import app  # noqa: E402


TEST_ENGINE = create_engine(
    "sqlite://",
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
)
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=TEST_ENGINE)

# Redirect module-level engine/SessionLocal used in lifespan/init_db
db_module.engine = TEST_ENGINE
db_module.SessionLocal = TestingSessionLocal


def override_get_db():
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()


app.dependency_overrides[db_module.get_db] = override_get_db


@pytest.fixture(autouse=True)
def reset_database_and_limiter():
    Base.metadata.drop_all(bind=TEST_ENGINE)
    Base.metadata.create_all(bind=TEST_ENGINE)
    if hasattr(limiter, "_storage") and limiter._storage is not None:
        limiter._storage.reset()
    yield
    Base.metadata.drop_all(bind=TEST_ENGINE)


@pytest.fixture
def db_session():
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()


@pytest.fixture
def client():
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture
def create_user(db_session):
    def _create(
        username: str,
        email: str,
        password: str = "Password123!",
        is_superadmin: bool = False,
        is_active: bool = True,
    ) -> User:
        user = User(
            username=username,
            email=email,
            password_hash=get_password_hash(password),
            full_name=f"Test {username}",
            is_superadmin=is_superadmin,
            is_active=is_active,
            email_verified=False,
        )
        db_session.add(user)
        db_session.commit()
        db_session.refresh(user)
        return user

    return _create
