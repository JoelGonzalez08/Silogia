from app.api.routers import arguments as arguments_router
from app.core.auth import create_expiration_time, get_password_hash, hash_token, verify_password
from app.models.models import (
    Analysis,
    ComponentType,
    Conversation,
    LLMCommunication,
    Message,
    ParagraphAnalysisDB,
    SessionToken,
    User,
)


def _make_user_and_token(db_session, username: str, *, is_superadmin: bool = False, universidad: str = "UNAM"):
    user = User(
        email=f"{username}@example.edu",
        username=username,
        full_name=f"User {username}",
        password_hash=get_password_hash("Password123"),
        is_active=True,
        is_superadmin=is_superadmin,
        email_verified=True,
        universidad=universidad,
    )
    db_session.add(user)
    db_session.flush()
    raw_token = f"tok-{username}"
    db_session.add(
        SessionToken(
            user_id=user.id,
            token=hash_token(raw_token),
            expires_at=create_expiration_time(),
        )
    )
    db_session.commit()
    return user, {"Authorization": f"Bearer {raw_token}"}


def test_apply_suggestion_ownership_and_toggle(client, db_session):
    owner, owner_headers = _make_user_and_token(db_session, "p4_owner")
    other, other_headers = _make_user_and_token(db_session, "p4_other")

    convo = Conversation(user_id=owner.id, title="Sec", section_type="introducción")
    db_session.add(convo)
    db_session.flush()

    msg = Message(conversation_id=convo.id, role="user", content="Texto original")
    db_session.add(msg)
    db_session.flush()

    analysis = Analysis(message_id=msg.id, total_premises=1, total_conclusions=0)
    db_session.add(analysis)
    db_session.flush()

    suggestion = LLMCommunication(
        analysis_id=analysis.id,
        suggestion_text="Mejorar claridad",
        explanation="Falta precisión",
        suggested_rewrite="Texto mejorado",
        original_text="Texto original",
        applied=False,
        llm_model="gpt-4o-mini",
    )
    db_session.add(suggestion)
    db_session.commit()

    # Other user cannot apply
    forbidden = client.patch(
        f"/api/arguments/suggestions/{suggestion.id}/apply",
        headers=other_headers,
        json={"applied": True},
    )
    assert forbidden.status_code == 403

    # Missing suggestion returns 404
    missing = client.patch(
        "/api/arguments/suggestions/99999/apply",
        headers=owner_headers,
        json={"applied": True},
    )
    assert missing.status_code == 404

    # Owner can apply and revert
    ok = client.patch(
        f"/api/arguments/suggestions/{suggestion.id}/apply",
        headers=owner_headers,
        json={"applied": True},
    )
    assert ok.status_code == 200
    assert ok.json()["applied"] is True

    reverted = client.patch(
        f"/api/arguments/suggestions/{suggestion.id}/apply",
        headers=owner_headers,
        json={"applied": False},
    )
    assert reverted.status_code == 200
    assert reverted.json()["applied"] is False


def test_admin_users_filters_and_total_conversations(client, db_session):
    _, admin_headers = _make_user_and_token(db_session, "p4_admin", is_superadmin=True, universidad="UNAM")
    u1, _ = _make_user_and_token(db_session, "ana_ml", universidad="ITESM")
    u2, _ = _make_user_and_token(db_session, "carlos_nlp", universidad="UNAM")
    u2.is_active = False

    db_session.add(Conversation(user_id=u1.id, title="Conv 1", is_deleted=False))
    db_session.add(Conversation(user_id=u1.id, title="Conv deleted", is_deleted=True))
    db_session.commit()

    res = client.get("/api/admin/users?q=ana&is_active=true", headers=admin_headers)
    assert res.status_code == 200
    data = res.json()
    assert data["total"] == 1
    assert data["users"][0]["username"] == "ana_ml"
    assert data["users"][0]["total_conversations"] == 1

    inactive = client.get("/api/admin/users?is_active=false", headers=admin_headers)
    assert inactive.status_code == 200
    assert inactive.json()["total"] == 1
    assert inactive.json()["users"][0]["username"] == "carlos_nlp"


def test_final_document_ordering_and_exports(client, db_session):
    user, headers = _make_user_and_token(db_session, "p4_doc_author")

    # Empty export fails cleanly
    empty_export = client.get("/api/conversations/final-document/export?format=docx", headers=headers)
    assert empty_export.status_code == 400

    # Create final conversations out of order + 1 deleted + 1 non-final
    c_conc = Conversation(user_id=user.id, title="Cierre", section_type="conclusiones", is_final=1)
    c_intro = Conversation(user_id=user.id, title="Inicio", section_type="introducción", is_final=1)
    c_draft = Conversation(user_id=user.id, title="Borrador", section_type="metodología", is_final=0)
    c_del = Conversation(user_id=user.id, title="Eliminado", section_type="objetivos", is_final=1, is_deleted=True)
    db_session.add_all([c_conc, c_intro, c_draft, c_del])
    db_session.flush()

    m_conc = Message(conversation_id=c_conc.id, role="user", content="En conclusión, el modelo funciona.")
    m_intro = Message(conversation_id=c_intro.id, role="user", content="El presente trabajo aborda la argumentación.")
    db_session.add_all([m_conc, m_intro])
    db_session.flush()

    a_intro = Analysis(message_id=m_intro.id, total_premises=2, total_conclusions=1, is_final=1)
    a_conc = Analysis(message_id=m_conc.id, total_premises=1, total_conclusions=1, is_final=1)
    db_session.add_all([a_intro, a_conc])
    db_session.flush()

    db_session.add(
        ParagraphAnalysisDB(
            analysis_id=a_intro.id,
            text="El presente trabajo aborda la argumentación.",
            strength="fuerte",
            premises_count=2,
            conclusions_count=1,
            word_count=6,
            density=0.5,
            strength_score=80,
            sequence_order=0,
        )
    )
    db_session.commit()

    doc_res = client.get("/api/conversations/final-document", headers=headers)
    assert doc_res.status_code == 200
    payload = doc_res.json()
    assert [s["section_type"] for s in payload["sections"]] == ["introducción", "conclusiones"]
    assert payload["summary"]["total_sections"] == 2
    assert payload["summary"]["total_premises"] == 3
    assert payload["summary"]["avg_strength_score"] == 80.0
    assert "Metodología" in payload["missing_sections"]

    md_res = client.get("/api/conversations/final-document/export?format=md", headers=headers)
    assert md_res.status_code == 200
    assert "## Introducción" in md_res.text

    docx_res = client.get("/api/conversations/final-document/export?format=docx", headers=headers)
    assert docx_res.status_code == 200
    assert docx_res.content[:2] == b"PK"

    pdf_res = client.get("/api/conversations/final-document/export?format=pdf", headers=headers)
    assert pdf_res.status_code == 200
    assert pdf_res.content[:4] == b"%PDF"


def test_self_change_password_and_session_revocation(client, db_session):
    user, headers = _make_user_and_token(db_session, "p4_selfpwd")
    # Add a second session token representing another device
    other_session = SessionToken(
        user_id=user.id,
        token=hash_token("other-device-tok"),
        expires_at=create_expiration_time(),
    )
    db_session.add(other_session)
    db_session.commit()

    wrong = client.post(
        "/api/users/me/change-password",
        headers=headers,
        json={"current_password": "WrongPassword", "new_password": "NewPassword123"},
    )
    assert wrong.status_code == 400

    ok = client.post(
        "/api/users/me/change-password",
        headers=headers,
        json={"current_password": "Password123", "new_password": "NewPassword123"},
    )
    assert ok.status_code == 200

    db_session.refresh(user)
    assert verify_password("NewPassword123", user.password_hash)

    # Current session remains valid, other device session was revoked
    me_current = client.get("/api/users/me", headers=headers)
    assert me_current.status_code == 200
    me_other = client.get("/api/users/me", headers={"Authorization": "Bearer other-device-tok"})
    assert me_other.status_code == 401
