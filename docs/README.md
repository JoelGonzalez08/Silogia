# Documentación de Silogia

Índice de la documentación técnica, arquitectónica y de investigación de **Silogia**.

## Mapa de Documentación

| Área | Documento | Descripción |
| :--- | :--- | :--- |
| **Arquitectura** | [architecture/overview.md](architecture/overview.md) | Visión general del sistema, capas tecnológicas y diagramas. |
| **Arquitectura** | [architecture/nlp-pipeline.md](architecture/nlp-pipeline.md) | Pipeline CRF (CATyPI), Stanza/spaCy, caché de rasgos, evaluación por párrafo e integración `AsyncOpenAI`. |
| **Arquitectura** | [architecture/database-schema.md](architecture/database-schema.md) | Modelo Entidad-Relación, migraciones Alembic y soporte PostgreSQL 16 / SQLite. |
| **Decisiones (ADR)** | [adr/README.md](adr/README.md) | Decisiones arquitectónicas principales (PostgreSQL, Docker, Monorepo, estrategia de repos y CI local). |
| **API** | [api/endpoints.md](api/endpoints.md) | Referencia completa de endpoints REST, autenticación con cookies `HttpOnly` y exportación documental. |
| **Desarrollo** | [development/local-setup.md](development/local-setup.md) | Cómo levantar el entorno en Docker Compose o de forma nativa. |
| **Desarrollo** | [development/testing-guide.md](development/testing-guide.md) | Cómo ejecutar `pytest`, `verify.ps1`, ESLint, `typecheck` y pruebas E2E con Playwright. |
| **Investigación** | [research/catypi-and-methodology.md](research/catypi-and-methodology.md) | Programa Delfín, corpus CATyPI, métricas heurísticas, autores y citación BibTeX. |
