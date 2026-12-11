# Registro de Decisiones de Arquitectura (ADR)

## ADR-01: Migración de SQLite a PostgreSQL 16
- **Estado:** Implementado y validado.
- **Contexto:** SQLite bloquea escrituras concurrentes durante ráfagas de análisis (`complete-analysis` inserta en múltiples tablas por petición) e impide escalar múltiples workers de Uvicorn sin contención.
- **Decisión:** Adoptar PostgreSQL 16 en contenedor Docker con volumen persistente `pgdata` y backups diarios con `pg_dump`. Se mantiene compatibilidad SQLite únicamente para pruebas unitarias y E2E en local.

## ADR-02: Dockerización Completa para Despliegue en VPS
- **Estado:** Implementado y validado en entorno local Docker.
- **Contexto:** El backend combina Python 3.11, PyTorch (vía Stanza), spaCy (`es_core_news_sm`), `sklearn-crfsuite`, ReportLab, `python-docx` y Matplotlib; el frontend usa Next.js 16. Instalar todo manualmente en el sistema anfitrión dificulta actualizaciones y reproducibilidad.
- **Decisión:** Orquestar `postgres`, `api`, `web` y `caddy` en `docker-compose.yml`, instalando PyTorch CPU-only en el Dockerfile del backend y predescargando los modelos de Stanza y spaCy en tiempo de build.

## ADR-03: Unificación en Monorepo (`Silogia-v2`)
- **Estado:** Implementado.
- **Contexto:** Mantener frontend y backend en repositorios separados provocaba desalineaciones entre contratos Pydantic y clientes TypeScript y fragmentaba la infraestructura Docker.
- **Decisión:** Consolidar ambos repositorios bajo `apps/web` y `apps/api`, preservando su historial y centralizando `docker-compose.yml`, `infra/`, `scripts/` y `docs/`.

## ADR-04: Repositorio Privado de Producción vs. Repositorio Público con Releases
- **Estado:** Implementado (`Silogia-v2` privado + `scripts/export_public_release.ps1` para `Silogia` público).
- **Contexto:** El proyecto combina investigación académica (Programa Delfín / CATyPI) con operación real que maneja cuentas de estudiantes y configuración sensible de servidor.
- **Decisión:** Mantener `Silogia-v2` como repositorio privado para producción y publicar `Silogia` como repositorio público sanitizado orientado a documentación, citabilidad y releases versionadas (`v2.0.0`).

## ADR-05: CI Local y Despliegue Directo vía Deploy Key SSH
- **Estado:** Implementado.
- **Contexto:** Ejecutar GitHub Actions en repositorios privados puede quedar bloqueado por restricciones de facturación/método de pago y consume tiempo reinstalando PyTorch/Stanza en cada commit.
- **Decisión:** Ejecutar verificación local mediante `scripts/verify.ps1` / `scripts/verify.sh` y hook `.githooks/pre-push` (`pytest`, `tsc --noEmit`, `eslint .`, `next build` y Playwright E2E con `E2E_TEST_MODE=true`), desplegando al VPS directamente mediante `infra/scripts/deploy.sh` con Deploy Key SSH de solo lectura.
