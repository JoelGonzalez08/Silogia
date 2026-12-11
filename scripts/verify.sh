#!/usr/bin/env bash
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WEB_DIR="$REPO_ROOT/apps/web"
API_TESTS="$REPO_ROOT/apps/api/tests"
SKIP_BUILD="${SKIP_BUILD:-0}"
RUN_E2E="${RUN_E2E:-0}"

resolve_python() {
  if [[ -x "$REPO_ROOT/apps/api/.venv/bin/python" ]]; then
    echo "$REPO_ROOT/apps/api/.venv/bin/python"
  elif command -v python3 >/dev/null 2>&1; then
    command -v python3
  else
    command -v python
  fi
}

echo "==> [1/5] Verificando secretos y archivos sensibles trackeados..."
if git -C "$REPO_ROOT" ls-files | grep -E '(^|/)\.env(\.prod)?$|\.(db|sqlite|pem|key)$' >/dev/null; then
  echo "ERROR: Hay archivos sensibles trackeados en Git."
  exit 1
fi

echo "==> [2/5] Ejecutando suite pytest del backend..."
PYTHON_BIN="$(resolve_python)"
PRELOAD_NLP_MODELS=false "$PYTHON_BIN" -m pytest "$API_TESTS" -v

echo "==> [3/5] Ejecutando TypeScript typecheck..."
npm --prefix "$WEB_DIR" run typecheck

echo "==> [4/5] Ejecutando ESLint en apps/web..."
npm --prefix "$WEB_DIR" run lint

if [[ "$SKIP_BUILD" != "1" ]]; then
  echo "==> [5/5] Ejecutando build de producción Next.js..."
  npm --prefix "$WEB_DIR" run build
else
  echo "==> [5/5] Build omitido (SKIP_BUILD=1)."
fi

if [[ "$RUN_E2E" == "1" ]]; then
  echo "==> [E2E] Ejecutando pruebas Playwright..."
  npm --prefix "$WEB_DIR" run test:e2e
fi

echo "Verificación local completada con éxito."
