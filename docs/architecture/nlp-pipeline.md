# Pipeline de PLN, CRF e IA

## 1. Flujo Optimizado de Análisis (`/api/arguments/complete-analysis`)

```mermaid
sequenceDiagram
    participant C as Cliente Next.js
    participant R as Router arguments.py
    participant A as ArgumentAnalysisService (ThreadPool)
    participant L as LLMService (AsyncOpenAI)
    participant P as ParagraphService
    participant DB as Repository / DB

    C->>R: POST /complete-analysis (text, conversation_id)
    R->>DB: Valida conversacion y obtiene section_type
    R->>A: await extract_components_async(text)
    A->>A: Stanza (tokenize,pos,lemma) -> features single-pass -> CRF
    A-->>R: premises, conclusions (start_pos, end_pos, tokens)
    R->>L: await generate_feedback_for_analysis(premises, conclusions, text, section_type)
    L-->>R: suggestions (con suggested_rewrite) + overall_coherence
    R->>P: analyze_paragraphs(text, premises, conclusions)
    P-->>R: ParagraphAnalysis[]
    R->>DB: Transaccion unica (Message, Analysis, Components, Paragraphs, LLMCommunications)
    DB-->>R: Commit
    R-->>C: CompleteAnalysisResponse
```

## 2. Extracción de Componentes Argumentativos (CRF)

- **Archivo principal:** `apps/api/app/services/argument_service.py`
- **Modelo serializado:** `apps/api/crf_model_fold_3_7.pkl` (`sklearn-crfsuite`, verificado por SHA-256 antes de `joblib.load`).
- **Precarga y concurrencia:** Los modelos (CRF, Stanza `tokenize,pos,lemma`, spaCy `es_core_news_sm` y `sentiment-analysis-spanish`) se precargan en el `lifespan` de FastAPI (`PRELOAD_NLP_MODELS=true`) y la inferencia se ejecuta en `asyncio.to_thread` protegida con locks para no bloquear el event loop.
- **Etiquetas BIO:** Premisas (`B-P`, `I-P`), Conclusiones (`B-C`, `I-C`), Otros (`O`).
- **Features lingüísticas (`apps/api/app/utils/features.py`):**
  - Léxicas y morfológicas del token (`lower`, `upper`, prefijos/sufijos de 1–3 chars, longitud, dígitos, guiones).
  - Categoría gramatical (`upos` de Stanza).
  - Lematización (`spaCy` `es_core_news_sm`) y sentimiento (`sentiment-analysis-spanish`) precomputados en **una sola pasada por oración** con `lru_cache(maxsize=20000)` acotado y thread-safe.
  - Ventana contextual (`ventana=3`, tokens `-3..+3`), bigramas y trigramas centrales.

## 3. Retroalimentación Generativa (`llm_service.py`)

- **Cliente:** `AsyncOpenAI` (`OPENAI_MODEL`, por defecto `gpt-4o-mini`, con timeout configurable vía `OPENAI_TIMEOUT=25.0`).
- **Structured Outputs en 1 llamada:** Envía el contexto completo del texto, la `section_type` y la lista indexada de componentes para devolver en una única petición:
  - `overall_coherence`: evaluación global de coherencia lógica entre premisas y conclusiones.
  - `suggestions`: diagnóstico corto, explicación práctica (máx. 2 oraciones) y `suggested_rewrite` (propuesta concreta de reescritura persistida en `llm_communications.suggested_rewrite`).
- **Resiliencia:** Si OpenAI falla o excede el timeout, el pipeline devuelve el análisis CRF y la evaluación por párrafos sin abortar la petición.

## 4. Evaluación por Párrafo (`paragraph_service.py`)

Los párrafos se dividen por doble salto de línea (`\n\n`) filtrando fragmentos menores a 10 palabras. Para cada párrafo:
- **Densidad argumentativa:** $\text{densidad} = \frac{\text{premisas} + \text{conclusiones}}{\text{palabras}}$
- **Puntaje base (`0–100`):** `+15` por premisa, `+20` por conclusión, `+20` si `densidad > 0.15`, `+10` si hay balance (`premisas > 0` y `conclusiones > 0`), `-5` por cada 50 palabras si no hay ningún componente.
- **Clasificación:** `muy fuerte` (`>= 70`), `fuerte` (`50–69`), `moderada` (`30–49`), `débil` (`< 30`).
