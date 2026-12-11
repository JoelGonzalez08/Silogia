# Arquitectura General — Silogia v2

## 1. Visión General

**Silogia v2** es una plataforma web full-stack orientada al análisis y fortalecimiento automático de argumentos en textos académicos en español. Combina tres niveles de análisis complementarios:

1. **Extracción lingüística (CRF + PLN):** Modelo **Conditional Random Fields** (`sklearn-crfsuite`) apoyado por **Stanza** (tokenización, POS y lemas), **spaCy** y **sentiment-analysis-spanish**, optimizado con inicialización lazy thread-safe, caché acotada (`lru_cache`) y ejecución no bloqueante (`asyncio.to_thread`).
2. **Retroalimentación pedagógica con IA (`AsyncOpenAI` Structured Outputs):** Una sola llamada asíncrona tipada con Pydantic (`gpt-4o-mini` por defecto) evalúa la coherencia global respecto a la sección académica del documento y propone diagnósticos y reescrituras accionables (`suggested_rewrite`) aplicables en el editor.
3. **Evaluación heurística y consolidación documental:** Cálculo de densidad argumentativa y puntaje por párrafo (`0–100`), comparación evolutiva entre versiones y consolidación de secciones definitivas (`is_final`) en un documento exportable a **Markdown**, **Word (`.docx`)** y **PDF**.

---

## 2. Capas Tecnológicas

- **Frontend (`apps/web`):** Next.js 16.2 (`App Router` + Turbopack + `output: 'standalone'`), React 18, TypeScript, TailwindCSS, shadcn/ui + Radix UI, Recharts y editor enriquecido **Tiptap** con marcas interactivas bidireccionales.
- **Backend (`apps/api`):** FastAPI + Uvicorn + SQLAlchemy 2.0 + Alembic + Pydantic v2, rate limiting (`slowapi`), exportación (`python-docx`, `reportlab`, `openpyxl`, `matplotlib`/`seaborn`) y modo determinista `E2E_TEST_MODE` para pruebas automatizadas.
- **Base de Datos:** **PostgreSQL 16** como motor principal de producción (con soporte SQLite en memoria/archivo para pruebas unitarias y E2E).
- **Proxy Inverso (`Caddy`):** Terminación TLS automática con Let's Encrypt y enrutamiento unificado bajo un mismo origen (`/api/*` + frontend), permitiendo sesiones basadas en cookies **`HttpOnly`**.

## 3. Diagrama de Despliegue (Docker Compose)

```mermaid
flowchart TD
    User["Usuario / Navegador Web"] -->|HTTPS 443| Proxy["Caddy Reverse Proxy (TLS Auto)"]

    subgraph Host["Servidor Docker (Network: silogia-net)"]
        Proxy -->|"/ y /_next/*"| Web["Contenedor Frontend (Next.js 16 Standalone)"]
        Proxy -->|"/api/* y /health"| Api["Contenedor Backend (FastAPI + Uvicorn)"]
        Web -.->|"Rewrites internos"| Api
        Api -->|"SQLAlchemy + psycopg"| DB[("PostgreSQL 16")]
        Api -->|"Precarga en Lifespan"| NLP["CRF (.pkl) + Stanza + spaCy"]
        DB --- VolDB[("Volumen pgdata")]
        Api --- VolModels[("Volumen modelos NLP")]
    end

    Api -->|"HTTPS AsyncOpenAI"| OpenAI["OpenAI API (Structured Outputs)"]
```

## 4. Estructura Detallada

### Frontend (`apps/web`)
- **`src/app/`**:
  - Rutas de usuario: `/` (portada), `/login`, `/register`, `/analyzer` (editor + análisis iterativo), `/history` (historial agrupado por sección), `/document` (Documento Final Consolidado), `/profile` (perfil académico + cambio de contraseña), `/help`, `/contact`.
  - Panel de superadministración (`/admin/layout.tsx`): `/admin` (KPIs y gráfica), `/admin/users` (búsqueda, filtros, paginación y detalle), `/admin/reports` (PDF/Excel), `/admin/audit` (bitácora paginada).
- **`src/components/app/`**: `ArgumentAnalyzer`, `TiptapEditor`, `ComponentsPanel`, `SuggestionsPanel` (coherencia global + *Aplicar en editor*), `ParagraphEvaluation`, `ConversationBar`, `VersionHistorySheet` (deltas + diff por palabras), `HistoryList`, `SidebarNav`.
- **`src/contexts/auth-context.tsx`**: Gestión de sesión mediante cookie `HttpOnly` (`credentials: 'include'`) sin almacenar tokens en `localStorage`.
- **`src/lib/`**: `api-client.ts`, `admin-api-client.ts`, `analysis-utils.ts` (parseo, reemplazo en ProseMirror, resaltados bidireccionales, LCS word diff) y `types.ts`.

### Backend (`apps/api`)
- **`app/api/routers/`**: `users.py`, `conversations.py`, `arguments.py`, `admin.py`.
- **`app/services/`**:
  - `argument_service.py`: Verificación SHA-256 del `.pkl`, precarga thread-safe de CRF + Stanza y wrappers `asyncio.to_thread`.
  - `llm_service.py`: `AsyncOpenAI` (`client.chat.completions.parse`) con `ArgumentFeedbackOutput` y fallback seguro.
  - `paragraph_service.py`: Segmentación por párrafos, densidad y puntaje de fuerza argumentativa (`0–100`).
  - `document_export_service.py`: Consolidación de conversaciones `is_final` en orden académico y exportación a `.md`, `.docx` y `.pdf`.
  - `report_service.py`: Reportes administrativos multi-hoja en Excel (`.xlsx`) y PDF analítico con gráficas.
  - `audit_service.py`: Registro y consulta paginada de acciones administrativas (`AdminActionLog`).
- **`app/repositories/`**: `AnalysisRepository` para persistencia transaccional y consultas sin N+1.
- **`app/core/`**: `auth.py` (bcrypt + tokens SHA-256 + cookies `HttpOnly`), `database.py`, `rate_limit.py` (`slowapi`).
