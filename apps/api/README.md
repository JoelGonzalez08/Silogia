# Silogia API (`apps/api`)

**API REST en FastAPI para análisis argumentativo en español académico (CRF + Stanza + spaCy + `AsyncOpenAI` Structured Outputs) y consolidación documental.**

---

## Características Principales

- **Extracción de componentes (`argument_service.py`):** Modelo CRF preentrenado (`crf_model_fold_3_7.pkl`, verificado con SHA-256 antes de cargar), tokenización y lematización con Stanza/spaCy, caché acotada en `features.py` y ejecución no bloqueante (`asyncio.to_thread`).
- **Retroalimentación con `AsyncOpenAI` (`llm_service.py`):** Llamada única estructurada (`gpt-4o-mini` por defecto) que genera evaluación global de coherencia y propuestas de reescritura (`suggested_rewrite`) con respaldo ante fallos.
- **Evaluación por párrafo y documento final:** Cálculo heurístico de densidad y fuerza (`paragraph_service.py`), marcado de versiones finales por sección y exportación a **Markdown**, **Word (`.docx`)** y **PDF** (`document_export_service.py`).
- **Seguridad:** Sesiones con tokens hasheados en SHA-256 y cookies `HttpOnly`, control de propiedad estricto (anti-IDOR), rate limiting (`slowapi`), validación con Pydantic v2 y auditoría administrativa (`AdminActionLog`).
- **Base de datos:** PostgreSQL 16 en producción vía SQLAlchemy 2.0 + Alembic (`001`–`004`), con compatibilidad SQLite para pruebas locales (`pytest` y `E2E_TEST_MODE`).

---

## Stack Principal

- **FastAPI `0.115.6`** + **Uvicorn**
- **SQLAlchemy `2.0.36`** + **Alembic** + **`psycopg[binary]`**
- **ML / NLP:** `sklearn-crfsuite`, `stanza`, `spacy` (`es_core_news_sm`), `scikit-learn`, `sentiment-analysis-spanish`
- **LLM & Export:** `openai` (`AsyncOpenAI`), `python-docx`, `reportlab`, `pandas`, `openpyxl`, `matplotlib`, `seaborn`
- **Seguridad:** `passlib[bcrypt]`, `slowapi`, `pydantic[email]`

---

## Ejecución y Pruebas en Local

```bash
cd apps/api
python -m venv .venv
# Windows: .venv\Scripts\activate
# Linux/macOS: source .venv/bin/activate

pip install -r requirements.txt
python -m spacy download es_core_news_sm
python -c "import stanza; stanza.download('es', processors='tokenize,pos,lemma')"

cp .env.example .env
# Configura API_KEY (OpenAI) y DATABASE_URL

alembic upgrade head
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

Para ejecutar pruebas unitarias e integración sin precargar Stanza:

```powershell
$env:PRELOAD_NLP_MODELS = "false"
python -m pytest tests -v
```

Consulta la documentación completa de endpoints en [docs/api/endpoints.md](../../docs/api/endpoints.md) y el esquema en [docs/architecture/database-schema.md](../../docs/architecture/database-schema.md).

---

## Autores

- **Joel David González Barros** (Universidad Tecnológica de Bolívar)
- **Dr. Jesús Miguel García-Gorrostieta** (Universidad de la Sierra)
- **Dr. Aurelio López-López** (INAOE)
- **Dr. Samuel González-López** (TecNM Campus Nogales)

Licencia MIT — ver [LICENSE](LICENSE).
