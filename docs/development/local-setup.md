# Guía de Desarrollo Local

Puedes trabajar en **Silogia v2** mediante Docker Compose (recomendado para paridad con PostgreSQL) o ejecutando ambos servicios de forma nativa.

---

## Opción 1: Docker Compose (Desarrollo)

```bash
cp .env.example .env
# Configura API_KEY y POSTGRES_PASSWORD en .env

docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build
```

Servicios disponibles (mapeados en `docker-compose.dev.yml`):
- **Frontend:** `http://localhost:9002`
- **Backend API:** `http://localhost:8000`
- **Swagger Docs:** `http://localhost:8000/docs` (protegido con Basic Auth cuando `DOCS_ENABLED=true`)
- **PostgreSQL:** `localhost:5432`

---

## Opción 2: Ejecución Nativa (Sin Docker)

### Backend (`apps/api`)
```bash
cd apps/api
python -m venv .venv
# Windows: .venv\Scripts\activate
# Linux/macOS: source .venv/bin/activate

pip install -r requirements.txt
python -m spacy download es_core_news_sm
python -c "import stanza; stanza.download('es', processors='tokenize,pos,lemma')"

cp .env.example .env
# Define API_KEY, CORS_ORIGINS=http://localhost:9002 y DATABASE_URL

alembic upgrade head
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

### Frontend (`apps/web`)
```bash
cd apps/web
npm install
npm run dev
```

El frontend correrá en `http://localhost:9002` y redirigirá `/api/*` hacia `http://localhost:8000` mediante `next.config.ts` (manteniendo cookies `HttpOnly` en el mismo origen).

---

## Verificación de Calidad y Pruebas

Para ejecutar el chequeo completo (`pytest`, `typecheck`, `eslint`, `build` y opcionalmente E2E con Playwright), consulta [testing-guide.md](testing-guide.md) o corre desde la raíz:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\verify.ps1
```
