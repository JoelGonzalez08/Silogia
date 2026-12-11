# Changelog — Silogia v2

## [v2.0.0] - 2026-12-11

### Fase 0 — Unificación y Documentación
- Consolidación del frontend (`apps/web`), backend (`apps/api`), infraestructura (`infra/`) y documentación (`docs/`) en el monorepo `Silogia-v2`.

### Fase 1 — Seguridad y Corrección de Bugs
- Cierre de brechas IDOR en `/api/users` y `/api/arguments` con validación estricta de ownership y rol superadmin.
- Sesiones con tokens hasheados en SHA-256 (`session_tokens`), cookies `HttpOnly` (`silogia_session`) y revocación en acciones administrativas.
- Rate limiting (`slowapi`), límite de longitud de texto (`15,000` chars), verificación SHA-256 del modelo CRF antes de deserializar y comparación constante en Basic Auth de `/docs`.
- Corrección de cálculo de posiciones de componentes, borrado lógico (`is_deleted`), unicidad de versión final por sección y tipado estricto en TypeScript.

### Fase 2 — PostgreSQL 16 y Dockerización
- Contenedores optimizados para `postgres`, `api` (PyTorch CPU-only + Stanza/spaCy precargados), `web` (Next.js standalone) y `caddy` (HTTPS automático).
- Corrección de migraciones Alembic (`001`–`003`) para PostgreSQL 16 y script `migrate_sqlite_to_postgres.py`.

### Fase 3 — Optimización NLP y `AsyncOpenAI` Structured Outputs
- Inicialización lazy thread-safe, `lru_cache(maxsize=20000)` y precomputación en una sola pasada en `features.py`.
- Precarga en `lifespan` (`PRELOAD_NLP_MODELS`) e inferencia no bloqueante vía `asyncio.to_thread`.
- Consolidación de sugerencias IA en una única llamada `AsyncOpenAI` con Pydantic Structured Outputs (`overall_coherence` + `suggested_rewrite`) y migración `004_fase3_llm_rewrite`.

### Fase 4 — Experiencia UI/UX y Documento Final Consolidado
- Layout administrativo (`/admin/layout.tsx`), dashboard con KPIs reales + gráfica, tabla de usuarios con filtros server-side/paginación/detalle y auditoría paginada.
- Ciclo iterativo en editor Tiptap: clic bidireccional Editor ↔ Paneles, vista de `overall_coherence`, botón **Aplicar en editor** (`PATCH /api/arguments/suggestions/{id}/apply`), banner **Re-analizar** y comparador de evolución/diff entre versiones.
- Vista `/document` (**Documento Final Consolidado**) con exportación directa a `.md`, `.docx` y `.pdf`, más cambio propio de contraseña en `/profile`.

### Fase 5 — Testing E2E, CI Local y Releases
- Scripts locales `verify.ps1` / `verify.sh`, hook `.githooks/pre-push` y reparación de ESLint para Next.js 16.
- Suite E2E con Playwright cubriendo Auth, Analizador, Documento Final, Perfil y Panel Admin.
- Script `infra/scripts/deploy.sh` para VPS Contabo con Deploy Key SSH y `scripts/export_public_release.ps1` para el repositorio público `Silogia`.
