# Esquema de Base de Datos y Migración a PostgreSQL

## 1. Modelo Entidad-Relación (ER)

```mermaid
erDiagram
    USERS ||--o{ SESSION_TOKENS : "posee"
    USERS ||--o{ CONVERSATIONS : "crea"
    USERS ||--o{ ADMIN_ACTION_LOGS : "ejecuta o recibe"
    CONVERSATIONS ||--o{ MESSAGES : "contiene"
    MESSAGES ||--o{ ANALYSES : "genera"
    ANALYSES ||--o{ ARGUMENT_COMPONENTS : "identifica"
    ANALYSES ||--o{ PARAGRAPH_ANALYSES : "evalua"
    ANALYSES ||--o{ LLM_COMMUNICATIONS : "registra"
    ARGUMENT_COMPONENTS ||--o{ LLM_COMMUNICATIONS : "recibe sugerencia"

    USERS {
        int id PK
        string email UK
        string username UK
        string password_hash
        boolean is_active
        boolean is_superadmin
        boolean email_verified
        string universidad
        string carrera
        string semestre
    }

    SESSION_TOKENS {
        int id PK
        int user_id FK
        string token_sha256 UK
        datetime expires_at
        datetime created_at
    }

    CONVERSATIONS {
        int id PK
        int user_id FK
        string title
        string section_type
        boolean is_final
        boolean is_deleted
        datetime deleted_at
        datetime created_at
        datetime updated_at
    }

    MESSAGES {
        int id PK
        int conversation_id FK
        enum role
        text content
        datetime created_at
    }

    ANALYSES {
        int id PK
        int message_id FK
        text spec
        int total_premises
        int total_conclusions
        int is_final
        datetime analyzed_at
    }

    ARGUMENT_COMPONENTS {
        int id PK
        int analysis_id FK
        enum component_type
        text text
        text tokens
        int start_pos
        int end_pos
        int sequence_order
    }

    PARAGRAPH_ANALYSES {
        int id PK
        int analysis_id FK
        text text
        string strength
        int premises_count
        int conclusions_count
        int word_count
        float density
        int strength_score
        text recommendation
        int sequence_order
    }

    LLM_COMMUNICATIONS {
        int id PK
        int analysis_id FK
        int component_id FK
        text suggestion_text
        text explanation
        text suggested_rewrite
        text original_text
        boolean applied
        string llm_model
    }

    ADMIN_ACTION_LOGS {
        int id PK
        int admin_id FK
        int target_user_id FK
        string action_type
        text details
        text reason
        string ip_address
        datetime created_at
    }
```

## 2. Migraciones con Alembic

Las migraciones viven en `apps/api/alembic/versions/`:
- `001_add_is_superadmin.py`: Agrega `is_superadmin` a `users` de forma idempotente y compatible con PostgreSQL (`sa.false()`).
- `002_sync_legacy_schema.py`: Crea tablas faltantes y sincroniza columnas faltantes en bases heredadas usando defaults compatibles con PostgreSQL y SQLite.
- `003_postgres_enhancements.py`: Agrega `is_deleted` y `deleted_at` en `conversations` e índices de rendimiento (`conversations(user_id, is_deleted)` y relaciones frecuentes).
- `004_fase3_llm_rewrite.py`: Agrega la columna `suggested_rewrite` (`Text`, nullable) en `llm_communications` para almacenar propuestas concretas de reescritura generadas por IA.

### Comandos útiles
```bash
cd apps/api
# Aplicar migraciones
alembic upgrade head

# Crear nueva migración tras editar app/models/models.py
alembic revision --autogenerate -m "descripcion_del_cambio"
```

## 3. Migrar Datos Existentes desde SQLite (`silogia.db`) a PostgreSQL

Si ya tienes usuarios, conversaciones y análisis en un archivo `silogia.db` de producción:

1. Levanta únicamente el contenedor de PostgreSQL y aplica las migraciones:
   ```bash
   docker compose up -d postgres
   docker compose run --rm api alembic upgrade head
   ```
2. Copia `silogia.db` a `apps/api/silogia.db` (sin subirlo a Git) y ejecuta el script de migración:
   ```bash
   docker compose run --rm -v "$(pwd)/apps/api/silogia.db:/app/silogia.db:ro" api \
     python scripts/migrate_sqlite_to_postgres.py \
     --sqlite sqlite:///./silogia.db \
     --postgres "postgresql+psycopg://silogia:${POSTGRES_PASSWORD}@postgres:5432/silogia"
   ```
3. Verifica en PostgreSQL que los conteos por tabla coincidan y que las secuencias (`id`) hayan quedado sincronizadas.
