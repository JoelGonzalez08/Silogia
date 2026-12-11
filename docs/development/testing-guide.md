# Guía de Pruebas y CI Local (`Silogia-v2`)

Para evitar bloqueos de facturación/método de pago en GitHub Actions sobre repositorios privados, la verificación continua se ejecuta localmente antes de subir cambios o desplegar.

---

## 1. Script Integral de Verificación (`verify.ps1` / `verify.sh`)

Desde la raíz del monorepo:

```powershell
# Windows (PowerShell): secrets check + pytest + typecheck + eslint + next build
powershell -ExecutionPolicy Bypass -File .\scripts\verify.ps1

# Incluir suite E2E completa con Playwright (Chromium headless)
powershell -ExecutionPolicy Bypass -File .\scripts\verify.ps1 -E2E
```

```bash
# Linux / macOS
./scripts/verify.sh
RUN_E2E=1 ./scripts/verify.sh
```

---

## 2. Activar Hook Automático `pre-push`

```bash
git config core.hooksPath .githooks
```

A partir de ese momento, cada `git push` ejecuta `.githooks/pre-push` (chequeo de secretos + `pytest` + `typecheck` + `eslint` con `-SkipBuild` para ser rápido). Si alguna verificación falla, el push se cancela.

---

## 3. Pruebas Backend (`pytest`)

```powershell
$env:PRELOAD_NLP_MODELS = "false"
python -m pytest apps/api/tests -v
```

Las pruebas usan SQLite en memoria e incluyen:
- `test_security_idor.py`: control de acceso IDOR, tokens SHA-256, rate limit, SHA-256 del modelo CRF y Basic Auth de `/docs`.
- `test_conversations_and_paragraphs.py`: unicidad de `is_final` por sección, soft delete, stats admin y métricas por párrafo.
- `test_nlp_and_llm.py`: caché acotada en `features.py`, single-call `AsyncOpenAI` Structured Outputs y modo determinista `E2E_TEST_MODE`.
- `test_phase4_features.py`: `apply_suggestion`, filtros/paginación admin, consolidación de documento final (`.md`/`.docx`/`.pdf`) y cambio propio de contraseña.

---

## 4. Pruebas End-to-End (`Playwright`)

Los tests E2E en `apps/web/e2e/` levantan automáticamente un servidor FastAPI aislado en el puerto `8010` (`apps/api/scripts/run_e2e_server.py` con `E2E_TEST_MODE=true` y BD temporal en `.e2e-temp/`) y el frontend Next.js en el puerto `3010`.

```bash
cd apps/web
npm run test:e2e
```

Flujos cubiertos:
- `auth.spec.ts`: login con cookie `HttpOnly` (sin token en `localStorage`), recarga y logout.
- `analyzer.spec.ts`: análisis completo, clic en `Aplicar en editor`, banner `Re-analizar` y diff en historial de versiones.
- `final-document.spec.ts`: orden académico de secciones `is_final` en `/document` y descarga `.md`/`.docx`/`.pdf`.
- `profile.spec.ts`: cambio de contraseña propia desde `/profile` y re-login.
- `admin.spec.ts`: aislamiento de estudiante en `/admin` y gestión de dashboard/usuarios por superadmin.
