"""Functional tests for conversations, soft delete, admin stats, paragraphs, and empty reports."""
from app.services import report_service
from app.services.paragraph_service import analyze_paragraphs
from app.schemas.schemas import ArgumentComponent


def _login(client, username: str, password: str = "Password123!"):
    resp = client.post("/api/users/login", json={"username": username, "password": password})
    assert resp.status_code == 200
    return {"Authorization": f"Bearer {resp.json()['token']}"}


def test_conversation_final_uniqueness_and_soft_delete(client, create_user):
    create_user("author", "author@uni.edu")
    create_user("admin_u", "admin_u@uni.edu", is_superadmin=True)
    headers = _login(client, "author")
    admin_headers = _login(client, "admin_u")

    c1 = client.post(
        "/api/conversations",
        headers=headers,
        json={"title": "Intro v1", "section_type": "Introducción"},
    ).json()
    c2 = client.post(
        "/api/conversations",
        headers=headers,
        json={"title": "Intro v2", "section_type": "introducción"},
    ).json()

    # Mark c1 final, then c2 final -> c1 must automatically unmark
    assert client.patch(f"/api/conversations/{c1['id']}/final", headers=headers).json()["is_final"] is True
    assert client.patch(f"/api/conversations/{c2['id']}/final", headers=headers).json()["is_final"] is True

    listed = client.get("/api/conversations", headers=headers).json()
    by_id = {c["id"]: c for c in listed}
    assert by_id[c1["id"]]["is_final"] is False
    assert by_id[c2["id"]]["is_final"] is True

    # Soft delete c2 -> disappears from list and admin dashboard stats
    del_resp = client.delete(f"/api/conversations/{c2['id']}", headers=headers)
    assert del_resp.status_code == 204
    listed_after = client.get("/api/conversations", headers=headers).json()
    assert [c["id"] for c in listed_after] == [c1["id"]]

    stats = client.get("/api/admin/dashboard/stats", headers=admin_headers).json()
    assert stats["total_conversations"] == 1
    assert stats["total_users"] == 2


def test_admin_get_user_detail(client, create_user):
    student = create_user("stud", "stud@uni.edu")
    create_user("adm", "adm@uni.edu", is_superadmin=True)
    admin_headers = _login(client, "adm")

    resp = client.get(f"/api/admin/users/{student.id}", headers=admin_headers)
    assert resp.status_code == 200
    assert resp.json()["email"] == "stud@uni.edu"


def test_paragraph_service_scoring():
    text = (
        "La educación superior impulsa la innovación científica en el país y reduce la brecha tecnológica. "
        "Por lo tanto, es indispensable incrementar la inversión en laboratorios universitarios."
    )
    premises = [
        ArgumentComponent(
            type="premise",
            text="La educación superior impulsa la innovación científica en el país",
            start_pos=0,
            end_pos=66,
            tokens=[],
        )
    ]
    conclusions = [
        ArgumentComponent(
            type="conclusion",
            text="es indispensable incrementar la inversión en laboratorios universitarios",
            start_pos=112,
            end_pos=184,
            tokens=[],
        )
    ]
    result = analyze_paragraphs(text, premises, conclusions)
    assert len(result) == 1
    assert result[0].premises_count == 1
    assert result[0].conclusions_count == 1
    assert result[0].strength_score >= 45


def test_empty_database_reports_do_not_crash(db_session):
    pdf_bytes, content_type, filename = report_service.generate_student_report_pdf(db_session)
    assert content_type == "application/pdf"
    assert filename.endswith(".pdf")
    assert len(pdf_bytes) > 100

    xlsx_bytes, x_type, x_name = report_service.generate_student_report_excel(db_session)
    assert "spreadsheetml" in x_type
    assert x_name.endswith(".xlsx")
    assert len(xlsx_bytes) > 100
