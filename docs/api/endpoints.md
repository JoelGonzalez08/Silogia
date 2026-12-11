# Referencia de la API (`apps/api`)

Base URL en producción detrás de Caddy: `https://tu-dominio/api/...`  
Base URL local directa: `http://localhost:8000/api/...`

> [!NOTE]
> La documentación interactiva (`/docs`, `/redoc`, `/openapi.json`) está deshabilitada por defecto en producción (`DOCS_ENABLED=false`). Si se habilita, requiere Basic Auth (`DOCS_USERNAME` / `DOCS_PASSWORD`) verificado con `secrets.compare_digest`.

---

## 1. Salud del Servicio
| Método | Ruta | Auth | Descripción |
| :--- | :--- | :--- | :--- |
| `GET` | `/` | No | Estado general y versión de la API |
| `GET` | `/health` | No | Healthcheck usado por Docker/Caddy |

## 2. Usuarios y Autenticación (`/api/users`)
Las sesiones usan cookies `HttpOnly` (`silogia_session`) y header `Authorization: Bearer <token>`; los tokens se almacenan como hash SHA-256 en `session_tokens`.

| Método | Ruta | Auth | Descripción |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/users/register` | No | Registro de usuario con perfil académico (`5/hour`) |
| `POST` | `/api/users/login` | No | Autenticación (email o username, `10/minute`); emite cookie + `SessionTokenResponse` |
| `POST` | `/api/users/logout` | Cookie / Bearer | Invalida sesión actual y limpia cookie |
| `GET` | `/api/users/me` | Cookie / Bearer | Perfil del usuario autenticado |
| `PUT` | `/api/users/me` | Cookie / Bearer | Actualiza datos personales/académicos del usuario |
| `POST` | `/api/users/me/change-password` | Cookie / Bearer | Cambia contraseña propia verificando la actual y revoca otras sesiones |
| `GET` | `/api/users/{user_id}` | Dueño o Admin | Detalle de usuario |
| `GET` | `/api/users/{user_id}/conversations` | Dueño o Admin | Conversaciones activas de un usuario |
| `DELETE` | `/api/users/{user_id}` | Dueño o Admin | Elimina usuario (protege último superadmin activo) |

## 3. Conversaciones, Versiones y Documento Final (`/api/conversations`)
| Método | Ruta | Auth | Descripción |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/conversations` | Cookie / Bearer | Lista conversaciones activas (`is_deleted=false`) del usuario ordenadas por `updated_at` |
| `POST` | `/api/conversations` | Cookie / Bearer | Crea nueva conversación (`title`, `section_type`) |
| `GET` | `/api/conversations/final-document` | Cookie / Bearer | Consolida conversaciones `is_final=true` en orden académico (`SECTION_CATALOG`) |
| `GET` | `/api/conversations/final-document/export` | Cookie / Bearer | Exporta documento final en `format=md|docx|pdf` |
| `GET` | `/api/conversations/{id}` | Cookie / Bearer | Obtiene conversación con sus mensajes |
| `PUT` | `/api/conversations/{id}` | Cookie / Bearer | Actualiza `title` o `section_type` |
| `DELETE` | `/api/conversations/{id}` | Cookie / Bearer | Soft-delete (`is_deleted=true`, `deleted_at`) |
| `GET` | `/api/conversations/{id}/messages` | Cookie / Bearer | Mensajes de la conversación |
| `GET` | `/api/conversations/{id}/analyses` | Cookie / Bearer | Análisis con componentes, párrafos y sugerencias (`suggested_rewrite`, `applied`) |
| `PATCH` | `/api/conversations/{id}/final` | Cookie / Bearer | Marca/desmarca la conversación como versión final (única por `section_type` del usuario) |
| `PATCH` | `/api/conversations/{id}/analyses/{analysis_id}/final` | Cookie / Bearer | Marca un análisis específico como final (único por conversación) |

## 4. Análisis de Argumentos (`/api/arguments`)
| Método | Ruta | Auth | Descripción |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/arguments/complete-analysis` | Cookie / Bearer | Pipeline completo (`15/minute`): CRF + `AsyncOpenAI` Structured Output + Párrafos + Persistencia |
| `POST` | `/api/arguments/analyze-paragraphs` | Cookie / Bearer | CRF + Análisis por párrafos (`20/minute`, sin OpenAI) |
| `GET` | `/api/arguments/analysis/{analysis_id}` | Cookie / Bearer | Obtiene análisis por ID verificando dueño |
| `GET` | `/api/arguments/message/{message_id}/analysis` | Cookie / Bearer | Último análisis de un mensaje verificando dueño |
| `PATCH` | `/api/arguments/suggestions/{suggestion_id}/apply` | Cookie / Bearer | Marca `applied=true|false` en una sugerencia verificando propiedad |
| `POST` | `/api/arguments/analyze` | Cookie / Bearer | Endpoint legado de análisis en texto plano |
| `POST` | `/api/arguments/recommendations` | Cookie / Bearer | Endpoint legado de recomendaciones generales |

## 5. Administración y Auditoría (`/api/admin`) — Requiere `is_superadmin=true`
| Método | Ruta | Descripción |
| :--- | :--- | :--- |
| `GET` | `/api/admin/dashboard/stats` | Métricas globales en tiempo real (usuarios, activos, conversaciones, análisis, hoy) |
| `GET` | `/api/admin/users` | Lista paginada con filtros (`skip`, `limit`, `q`, `is_active`, `is_superadmin`, `universidad`) y `total_conversations` |
| `GET` | `/api/admin/users/{user_id}` | Detalle completo de usuario con conteo de conversaciones |
| `PATCH/PUT` | `/api/admin/users/{user_id}/password` | Cambia contraseña de un usuario, revoca sesiones y registra auditoría |
| `PATCH/PUT` | `/api/admin/users/{user_id}/activate` | Activa/desactiva cuenta, revoca sesiones al desactivar y registra auditoría |
| `GET` | `/api/admin/reports/students-pdf` | Descarga reporte analítico completo en PDF |
| `GET` | `/api/admin/reports/students-excel` | Descarga reporte multi-hoja en Excel (`.xlsx`) |
| `GET` | `/api/admin/audit/actions` | Bitácora paginada (`limit`, `offset`, `admin_id`, `target_user_id`, `action_type`) con `total` |
| `GET` | `/api/admin/audit/user/{user_id}` | Reporte de auditoría de un usuario específico |
