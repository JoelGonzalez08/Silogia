<div align="center">

# Silogia

**Plataforma inteligente para el análisis, fortalecimiento y consolidación de argumentos académicos en español (CRF + PLN + LLM)**

[![Next.js](https://img.shields.io/badge/Next.js-16.2-000000?logo=next.js)](https://nextjs.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.115-009688?logo=fastapi)](https://fastapi.tiangolo.com/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![OpenAI](https://img.shields.io/badge/OpenAI-Structured_Outputs-412991?logo=openai)](https://openai.com/)
[![Playwright](https://img.shields.io/badge/Playwright-E2E-2EAD33?logo=playwright)](https://playwright.dev/)

[Características](#-características-principales) •
[Arquitectura](#-arquitectura) •
[Inicio Rápido](#-puesta-en-marcha-rápida) •
[Documentación](#-documentación) •
[Autores](#-autores-e-investigadores) •
[Citación](#-cómo-citar)

</div>

---

## Descripción

**Silogia** nace en el marco del **Programa Delfín** y la investigación en minería de argumentación sobre el corpus académico **CATyPI** (*Corpus de Argumentos de Tesis y Propuestas de Investigación*). Su propósito es ayudar a estudiantes universitarios, docentes e investigadores a detectar la estructura lógica de sus borradores en español, recibir retroalimentación contextual por sección académica y consolidar documentos completos con mayor rigor argumentativo.

---

## Características Principales (`v2.0.0`)

- **Detección automática de premisas y conclusiones:** Modelo **CRF** (`sklearn-crfsuite`, incluido en `apps/api/crf_model_fold_3_7.pkl`) sobre rasgos lingüísticos extraídos con **Stanza**, **spaCy** (`es_core_news_sm`) y **sentiment-analysis-spanish**.
- **Retroalimentación estructurada con `AsyncOpenAI`:** Evaluación global de coherencia (`overall_coherence`) y sugerencias tipadas por componente con propuesta de reescritura (`suggested_rewrite`) adaptada a la sección del documento (*Introducción, Planteamiento del problema, Justificación, Objetivos, Marco teórico, Metodología, Desarrollo, Conclusiones*).
- **Ciclo interactivo en editor Tiptap:**
  - Resaltado visual y clic bidireccional entre el texto en el editor y las tarjetas de componentes/sugerencias.
  - Botón **Aplicar en editor** (con estado persistido en base de datos y opción de revertir) y aviso proactivo para **Re-analizar** tras editar.
- **Evaluación argumentativa por párrafo:** Métricas de densidad, puntaje `0–100` y recomendaciones por nivel (*débil*, *moderada*, *fuerte*, *muy fuerte*).
- **Evolución y Documento Final Consolidado (`/document`):** Historial versionado con deltas entre iteraciones, comparador textual palabra por palabra y ensamblado de secciones definitivas exportable a **Markdown (`.md`)**, **Word (`.docx`)** y **PDF**.
- **Panel de administración académica:** Métricas de uso en tiempo real, filtros y paginación de participantes, bitácora de auditoría y reportes exportables en **Excel (`.xlsx`)** y **PDF**.

---

## Arquitectura

```mermaid
flowchart LR
    Editor["Next.js 16 + Tiptap Editor"] -->|"POST /api/arguments/complete-analysis"| API["FastAPI (Async)"]
    API -->|"asyncio.to_thread"| NLP["Stanza + spaCy + CRF (.pkl)"]
    API -->|"Structured Outputs"| LLM["AsyncOpenAI (gpt-4o-mini)"]
    API -->|"Heurística"| Para["Evaluación por Párrafos"]
    API -->|"SQLAlchemy + Alembic"| DB[("PostgreSQL 16 / SQLite")]
    API -->|"Exportación"| Doc["Markdown / DOCX / PDF"]
```

```text
Silogia/
├── apps/
│   ├── web/                # Frontend Next.js 16 + React 18 + Tailwind + Tiptap + Playwright E2E
│   └── api/                # Backend FastAPI + SQLAlchemy + Alembic + Stanza/CRF + AsyncOpenAI
├── docs/                   # Arquitectura, referencia API, metodología CATyPI y guías
├── docker-compose.yml      # Orquestación Docker (PostgreSQL 16 + API + Web)
├── docker-compose.dev.yml  # Override de desarrollo local
├── CHANGELOG.md            # Historial de versiones
└── .env.example            # Plantilla de variables de entorno
```

---

## Puesta en Marcha Rápida

### Opción 1: Docker Compose (Recomendado)

```bash
cp .env.example .env
# Edita .env con tu API_KEY de OpenAI y POSTGRES_PASSWORD

docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build
```

- **Frontend:** `http://localhost:9002`
- **Backend API:** `http://localhost:8000`
- **Swagger UI:** `http://localhost:8000/docs`

### Opción 2: Desarrollo Nativo y Pruebas

Consulta las guías paso a paso en:
- [Guía de Desarrollo Local](docs/development/local-setup.md)
- [Guía de Pruebas (`pytest`, ESLint, `typecheck` y Playwright E2E)](docs/development/testing-guide.md)

---

## Documentación

- [Índice de Documentación](docs/README.md)
- [Arquitectura General del Sistema](docs/architecture/overview.md)
- [Pipeline NLP (CRF + Stanza + AsyncOpenAI)](docs/architecture/nlp-pipeline.md)
- [Esquema de Base de Datos y Migraciones](docs/architecture/database-schema.md)
- [Referencia de la API REST](docs/api/endpoints.md)
- [Metodología, Corpus CATyPI y Fórmulas Heurísticas](docs/research/catypi-and-methodology.md)
- [Decisiones Arquitectónicas (ADR)](docs/adr/README.md)

---

## 👥 Autores e Investigadores

| Nombre | Institución | Ubicación | Correo |
| :--- | :--- | :--- | :--- |
| **Joel David González Barros** | Universidad Tecnológica de Bolívar | Cartagena de Indias, Colombia | `joegonzalez@utb.edu.co` |
| **Dr. Jesús Miguel García-Gorrostieta** | Universidad de la Sierra | Sonora, México | `jgarcia@unisierra.edu.mx` |
| **Dr. Aurelio López-López** | Instituto Nacional de Astrofísica, Óptica y Electrónica (INAOE) | Puebla, México | `allopez@inaoep.mx` |
| **Dr. Samuel González-López** | Tecnológico Nacional de México Campus Nogales | Nogales, Sonora, México | `samuel.gl@nogales.tecnm.mx` |

---

## Cómo Citar

Si utilizas **Silogia** o su arquitectura en investigaciones académicas, por favor cita a sus autores:

```bibtex
@software{silogia_v2_2026,
  author       = {González Barros, Joel David and García-Gorrostieta, Jesús Miguel and López-López, Aurelio and González-López, Samuel},
  title        = {Silogia v2: Plataforma de Análisis y Mejora de Argumentos Académicos en Español},
  year         = {2026},
  version      = {2.0.0},
  url          = {https://github.com/JoelGonzalez08/Silogia}
}
```
