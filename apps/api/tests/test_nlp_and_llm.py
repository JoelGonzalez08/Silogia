"""Unit and integration tests for Phase 3 NLP optimization and AsyncOpenAI Structured Outputs."""
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest

from app.api.routers import arguments as arguments_router
from app.models.models import Conversation, LLMCommunication
from app.schemas.schemas import ArgumentComponent, ArgumentSuggestion
from app.services.argument_service import argument_service
from app.services.llm_service import (
    ArgumentFeedbackOutput,
    ComponentSuggestionOutput,
    LLMService,
)
from app.utils import features


def _login_headers(client, username: str, password: str = "Password123!"):
    resp = client.post(
        "/api/users/login",
        json={"username": username, "password": password},
    )
    assert resp.status_code == 200, resp.text
    return {"Authorization": f"Bearer {resp.json()['token']}"}


def test_features_single_pass_and_bounded_cache(monkeypatch):
    features._cached_sentiment.cache_clear()
    features._cached_lemma.cache_clear()

    sentiment_calls = {"count": 0}
    lemma_calls = {"count": 0}

    class FakeSentiment:
        def sentiment(self, text):
            sentiment_calls["count"] += 1
            return 0.5

    class FakeToken:
        def __init__(self, text):
            self.lemma_ = text.lower()

    def fake_nlp(text):
        lemma_calls["count"] += 1
        return [FakeToken(text)]

    monkeypatch.setattr(features, "_get_sentiment", lambda: FakeSentiment())
    monkeypatch.setattr(features, "_get_spacy_nlp", lambda: fake_nlp)

    sentence = [
        ("La", "DET", None),
        ("educación", "NOUN", None),
        ("mejora", "VERB", None),
        ("la", "DET", None),  # repeated lowercase -> hits sentiment cache
        ("sociedad", "NOUN", None),
    ]

    result_batch = features.sent2features(
        sentence, ventana=3, incluir_sentimiento=True, lemma=True
    )
    assert len(result_batch) == 5
    assert result_batch[0]["+1:token.lower()"] == "educación"
    assert result_batch[1]["bigrama_prev"] == "la_educación"
    assert result_batch[1]["trigrama_center"] == "la_educación_mejora"

    # Sentiment is cached by lowercase -> 4 unique lowercase tokens ('la', 'educación', 'mejora', 'sociedad')
    assert sentiment_calls["count"] == 4
    # Lemma is cached per token string -> 5 unique surface strings ('La' vs 'la')
    assert lemma_calls["count"] == 5

    # Second call with same tokens must hit lru_cache 100% (0 additional calls)
    result_direct = [
        features.caracteristicas(sentence, i, 3, True, True)
        for i in range(len(sentence))
    ]
    assert result_batch == result_direct
    assert sentiment_calls["count"] == 4
    assert lemma_calls["count"] == 5


@pytest.mark.anyio
async def test_llm_service_single_structured_call_and_fallback():
    service = LLMService(api_key="sk-test", model="gpt-4o-mini")

    parsed_payload = ArgumentFeedbackOutput(
        overall_coherence="La premisa respalda adecuadamente la conclusión mediante un conector causal.",
        suggestions=[
            ComponentSuggestionOutput(
                component_index=0,
                diagnosis="Añadir evidencia cuantitativa",
                explanation="Respalda la afirmación con cifras de estudios recientes.",
                suggested_rewrite="Según datos de la OCDE, la educación superior impulsa la innovación.",
            ),
            ComponentSuggestionOutput(
                component_index=1,
                diagnosis="Precisar el alcance",
                explanation="Especifica a qué nivel educativo se dirige la propuesta.",
                suggested_rewrite="Por lo tanto, debemos incrementar el presupuesto en universidades públicas.",
            ),
        ],
    )

    mock_parse = AsyncMock(
        return_value=SimpleNamespace(
            choices=[SimpleNamespace(message=SimpleNamespace(parsed=parsed_payload))]
        )
    )
    service.client = SimpleNamespace(
        chat=SimpleNamespace(completions=SimpleNamespace(parse=mock_parse))
    )

    premises = [ArgumentComponent(type="premise", text="La educación impulsa la innovación.", tokens=[])]
    conclusions = [ArgumentComponent(type="conclusion", text="Debemos invertir más.", tokens=[])]

    suggestions, coherence = await service.generate_feedback_for_analysis(
        premises=premises,
        conclusions=conclusions,
        full_text="La educación impulsa la innovación. Por lo tanto, debemos invertir más.",
        section_type="Justificación",
    )

    # Single LLM call instead of 2 sequential calls
    assert mock_parse.await_count == 1
    assert coherence is not None and "conector causal" in coherence
    assert len(suggestions) == 2
    assert suggestions[0].component_type == "premise"
    assert suggestions[0].suggested_rewrite.startswith("Según datos")
    assert suggestions[1].component_type == "conclusion"
    assert suggestions[1].llm_model == "gpt-4o-mini"

    # Graceful fallback on OpenAI failure
    failing_parse = AsyncMock(side_effect=RuntimeError("API timeout"))
    service.client = SimpleNamespace(
        chat=SimpleNamespace(completions=SimpleNamespace(parse=failing_parse))
    )
    s_err, c_err = await service.generate_feedback_for_analysis(premises, conclusions)
    assert s_err == []
    assert c_err is None


def test_complete_analysis_persists_rewrite_and_skips_llm_on_404(
    client, create_user, db_session, monkeypatch
):
    user = create_user("nlp_user", "nlp@uni.edu")
    headers = _login_headers(client, "nlp_user")

    convo = Conversation(user_id=user.id, title="Tesis", section_type="Metodología")
    db_session.add(convo)
    db_session.commit()
    db_session.refresh(convo)

    fake_premises = [
        ArgumentComponent(
            type="premise",
            text="El muestreo estratificado reduce el sesgo de selección en poblaciones heterogéneas",
            start_pos=0,
            end_pos=82,
            tokens=["El", "muestreo"],
        )
    ]
    fake_conclusions = [
        ArgumentComponent(
            type="conclusion",
            text="aplicaremos este diseño en la recolección de datos",
            start_pos=96,
            end_pos=146,
            tokens=["aplicaremos", "este"],
        )
    ]

    async def fake_extract(_text: str):
        return fake_premises, fake_conclusions

    mock_feedback = AsyncMock(
        return_value=(
            [
                ArgumentSuggestion(
                    component_type="premise",
                    original_text=fake_premises[0].text,
                    suggestion="Definir estratos",
                    explanation="Indica las variables de estratificación.",
                    suggested_rewrite="El muestreo estratificado por facultad reduce el sesgo.",
                    applied=False,
                    llm_model="gpt-4o-mini",
                )
            ],
            "Coherencia sólida para la sección Metodología.",
        )
    )

    monkeypatch.setattr(argument_service, "extract_components_async", fake_extract)
    monkeypatch.setattr(arguments_router.llm_service, "generate_feedback_for_analysis", mock_feedback)

    # 1. Invalid conversation_id returns 404 BEFORE calling LLM
    bad = client.post(
        "/api/arguments/complete-analysis",
        headers=headers,
        json={"conversation_id": 99999, "text": "Texto de prueba suficientemente largo."},
    )
    assert bad.status_code == 404
    assert mock_feedback.await_count == 0

    # 2. Valid request runs async NLP + 1 LLM call + persists suggested_rewrite & overall_coherence
    text = (
        "El muestreo estratificado reduce el sesgo de selección en poblaciones heterogéneas. "
        "Por lo tanto, aplicaremos este diseño en la recolección de datos."
    )
    ok = client.post(
        "/api/arguments/complete-analysis",
        headers=headers,
        json={"conversation_id": convo.id, "text": text},
    )
    assert ok.status_code == 200, ok.text
    body = ok.json()
    assert body["overall_coherence"] == "Coherencia sólida para la sección Metodología."
    assert body["suggestions"][0]["suggested_rewrite"] == "El muestreo estratificado por facultad reduce el sesgo."
    assert mock_feedback.await_count == 1
    assert mock_feedback.await_args.kwargs["section_type"] == "Metodología"

    # Verify DB persistence and retrieval via /api/conversations/{id}/analyses
    stored = db_session.query(LLMCommunication).first()
    assert stored is not None
    assert stored.suggested_rewrite == "El muestreo estratificado por facultad reduce el sesgo."
    assert stored.llm_model == "gpt-4o-mini"

    hist = client.get(f"/api/conversations/{convo.id}/analyses", headers=headers)
    assert hist.status_code == 200
    assert hist.json()[0]["suggestions"][0]["suggested_rewrite"] == "El muestreo estratificado por facultad reduce el sesgo."


def test_e2e_test_mode_deterministic_pipeline(client, create_user, monkeypatch):
    monkeypatch.setenv("E2E_TEST_MODE", "true")
    create_user("e2e_unit", "e2e_unit@example.edu")
    headers = _login_headers(client, "e2e_unit")

    resp = client.post(
        "/api/arguments/complete-analysis",
        headers=headers,
        json={
            "text": (
                "La alfabetización informacional mejora el pensamiento crítico universitario. "
                "Por lo tanto, debe integrarse de forma transversal en el currículo."
            )
        },
    )
    assert resp.status_code == 200, resp.text
    data = resp.json()
    assert data["total_premises"] >= 1
    assert data["total_conclusions"] >= 1
    assert data["overall_coherence"] is not None
    assert len(data["suggestions"]) == data["total_premises"] + data["total_conclusions"]
    assert data["suggestions"][0]["id"] is not None
    assert data["suggestions"][0]["suggested_rewrite"] is not None

