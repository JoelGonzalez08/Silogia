"""Security, IDOR, session hashing, revocation, and rate-limit tests (Phase 1)."""
import os
import tempfile

import pytest

from app.core.auth import hash_token
from app.models.models import Conversation, SessionToken
from app.services.argument_service import verify_file_integrity


def _login_headers(client, username: str, password: str = "Password123!"):
    resp = client.post(
        "/api/users/login",
        json={"username": username, "password": password},
    )
    assert resp.status_code == 200, resp.text
    token = resp.json()["token"]
    return {"Authorization": f"Bearer {token}"}, resp


def test_idor_user_endpoints_require_auth_and_ownership(client, create_user):
    alice = create_user("alice", "alice@uni.edu")
    bob = create_user("bob", "bob@uni.edu")

    # Anonymous requests blocked
    assert client.get(f"/api/users/{alice.id}").status_code == 401
    assert client.get(f"/api/users/{alice.id}/conversations").status_code == 401
    assert client.delete(f"/api/users/{alice.id}").status_code == 401

    # Bob cannot read or delete Alice
    bob_headers, _ = _login_headers(client, "bob")
    assert client.get(f"/api/users/{alice.id}", headers=bob_headers).status_code == 403
    assert client.get(f"/api/users/{alice.id}/conversations", headers=bob_headers).status_code == 403
    assert client.delete(f"/api/users/{alice.id}", headers=bob_headers).status_code == 403

    # Alice can read her own profile
    alice_headers, _ = _login_headers(client, "alice")
    me_resp = client.get(f"/api/users/{alice.id}", headers=alice_headers)
    assert me_resp.status_code == 200
    assert me_resp.json()["username"] == "alice"

    # Bob remains untouched
    assert client.get(f"/api/users/{bob.id}", headers=bob_headers).status_code == 200


def test_idor_arguments_legacy_endpoints_protected(client, create_user, db_session):
    alice = create_user("alice2", "alice2@uni.edu")
    create_user("bob2", "bob2@uni.edu")

    convo = Conversation(user_id=alice.id, title="Privada de Alice", section_type="introducción")
    db_session.add(convo)
    db_session.commit()
    db_session.refresh(convo)

    # Unauthenticated blocked
    assert client.get("/api/arguments/history").status_code == 401
    assert client.get(f"/api/arguments/conversation/{convo.id}/messages").status_code == 401
    assert client.delete(f"/api/arguments/conversation/{convo.id}").status_code == 401

    # Bob cannot read or delete Alice's conversation
    bob_headers, _ = _login_headers(client, "bob2")
    hist = client.get("/api/arguments/history", headers=bob_headers)
    assert hist.status_code == 200
    assert hist.json() == []
    assert (
        client.get(f"/api/arguments/conversation/{convo.id}/messages", headers=bob_headers).status_code
        == 404
    )
    assert (
        client.delete(f"/api/arguments/conversation/{convo.id}", headers=bob_headers).status_code
        == 404
    )


def test_session_tokens_are_hashed_and_revoked_on_admin_actions(client, create_user, db_session):
    student = create_user("student1", "student1@uni.edu")
    create_user("superadmin", "admin@uni.edu", is_superadmin=True)

    student_headers, login_resp = _login_headers(client, "student1")
    raw_token = login_resp.json()["token"]

    # Cookie HttpOnly set on login
    assert "silogia_session" in login_resp.cookies

    # DB stores SHA-256 hash, never the raw token
    stored = db_session.query(SessionToken).filter(SessionToken.user_id == student.id).first()
    assert stored is not None
    assert stored.token != raw_token
    assert stored.token == hash_token(raw_token)

    # Admin resets student's password -> previous token must be revoked
    admin_headers, _ = _login_headers(client, "superadmin")
    reset_resp = client.patch(
        f"/api/admin/users/{student.id}/password",
        headers=admin_headers,
        json={"password": "NewSecurePassword123!"},
    )
    assert reset_resp.status_code == 200
    assert client.get("/api/users/me", headers=student_headers).status_code == 401

    # Re-login with new password and then deactivate -> token revoked + full UserResponse returned
    new_headers, _ = _login_headers(client, "student1", "NewSecurePassword123!")
    deact_resp = client.patch(
        f"/api/admin/users/{student.id}/activate",
        headers=admin_headers,
        json={"is_active": False},
    )
    assert deact_resp.status_code == 200
    assert deact_resp.json()["username"] == "student1"
    assert deact_resp.json()["is_active"] is False
    assert client.get("/api/users/me", headers=new_headers).status_code == 401


def test_text_max_length_and_login_rate_limit(client, create_user):
    create_user("ratelimit_user", "rl@uni.edu")
    headers, _ = _login_headers(client, "ratelimit_user")

    # Oversized text rejected with 422
    huge_text = "a" * 15001
    resp = client.post(
        "/api/arguments/complete-analysis",
        headers=headers,
        json={"text": huge_text},
    )
    assert resp.status_code == 422

    # Exceeding login rate limit (10/minute) triggers 429
    statuses = []
    for _ in range(11):
        r = client.post(
            "/api/users/login",
            json={"username": "ratelimit_user", "password": "wrong"},
        )
        statuses.append(r.status_code)
    assert 429 in statuses


def test_crf_hash_verification_rejects_tampered_file():
    with tempfile.NamedTemporaryFile(delete=False) as tmp:
        tmp.write(b"tampered model bytes")
        tmp_path = tmp.name
    try:
        with pytest.raises(ValueError, match="Integridad comprometida"):
            verify_file_integrity(tmp_path, "0" * 64)
    finally:
        if os.path.exists(tmp_path):
            os.remove(tmp_path)


def test_docs_basic_auth_protection(client):
    assert client.get("/docs").status_code == 401
    ok = client.get("/docs", auth=("admin", "test-docs-secret"))
    assert ok.status_code == 200
