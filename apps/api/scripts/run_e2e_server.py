"""
Isolated FastAPI server launcher for Playwright E2E tests.
Seeds deterministic test users in a fresh SQLite DB and runs uvicorn with E2E_TEST_MODE=true.
"""
import os
import pathlib
import sys

API_DIR = pathlib.Path(__file__).resolve().parents[1]
REPO_ROOT = API_DIR.parents[1]
E2E_DB_PATH = REPO_ROOT / ".e2e-temp" / "e2e_silogia.db"
E2E_DB_PATH.parent.mkdir(parents=True, exist_ok=True)
if E2E_DB_PATH.exists():
    E2E_DB_PATH.unlink()

os.environ["DATABASE_URL"] = f"sqlite:///{E2E_DB_PATH.as_posix()}"
os.environ["PRELOAD_NLP_MODELS"] = "false"
os.environ["E2E_TEST_MODE"] = "true"
os.environ["RATE_LIMIT_ENABLED"] = "false"
os.environ["COOKIE_SECURE"] = "false"
os.environ["CORS_ORIGINS"] = "http://127.0.0.1:3010,http://localhost:3010"

sys.path.insert(0, str(API_DIR))

from app.core.auth import get_password_hash  # noqa: E402
from app.core.database import SessionLocal, init_db  # noqa: E402
from app.models.models import User  # noqa: E402


def seed_e2e_users():
    init_db()
    db = SessionLocal()
    try:
        users = [
            User(
                email="e2e_student@uni.edu",
                username="e2e_student",
                full_name="Estudiante E2E",
                password_hash=get_password_hash("StudentPass123!"),
                is_active=True,
                is_superadmin=False,
                email_verified=True,
                universidad="BUAP",
                carrera="Ingeniería en Computación",
            ),
            User(
                email="e2e_admin@uni.edu",
                username="e2e_admin",
                full_name="Admin E2E",
                password_hash=get_password_hash("AdminPass123!"),
                is_active=True,
                is_superadmin=True,
                email_verified=True,
                universidad="UTB",
            ),
            User(
                email="e2e_pwd@uni.edu",
                username="e2e_pwd",
                full_name="Password Self E2E",
                password_hash=get_password_hash("OldPass123!"),
                is_active=True,
                is_superadmin=False,
                email_verified=True,
                universidad="UNAM",
            ),
        ]
        db.add_all(users)
        db.commit()
    finally:
        db.close()


if __name__ == "__main__":
    import uvicorn

    seed_e2e_users()
    port = int(os.getenv("E2E_API_PORT", "8010"))
    uvicorn.run("main:app", host="127.0.0.1", port=port, log_level="warning")
