param(
    [switch]$SkipBuild,
    [switch]$E2E
)

$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent $PSScriptRoot
$WebDir = Join-Path $RepoRoot "apps\web"
$ApiTests = Join-Path $RepoRoot "apps\api\tests"

function Resolve-PythonExe {
    $candidates = @(
        (Join-Path $RepoRoot "apps\api\.venv\Scripts\python.exe"),
        (Join-Path (Split-Path -Parent $RepoRoot) "Analizador-Argumentos-v2-Backend\.venv\Scripts\python.exe")
    )
    foreach ($candidate in $candidates) {
        if (Test-Path $candidate) { return $candidate }
    }
    $cmd = Get-Command python -ErrorAction SilentlyContinue
    if ($cmd) { return $cmd.Source }
    throw "No se encontró intérprete Python (.venv ni python global)."
}

Write-Host "==> [1/5] Verificando secretos y archivos sensibles trackeados..." -ForegroundColor Cyan
$tracked = git -C $RepoRoot ls-files
$forbiddenPatterns = @('^\.env$', '^\.env\.prod', '\.db$', '\.sqlite$', '\.pem$', '\.key$')
$violations = @()
foreach ($file in $tracked) {
    foreach ($pat in $forbiddenPatterns) {
        if ($file -match $pat) { $violations += $file }
    }
}
if ($violations.Count -gt 0) {
    Write-Error ("Archivos sensibles trackeados en Git: " + ($violations -join ", "))
}

Write-Host "==> [2/5] Ejecutando suite pytest del backend..." -ForegroundColor Cyan
$pythonExe = Resolve-PythonExe
$env:PRELOAD_NLP_MODELS = "false"
& $pythonExe -m pytest $ApiTests -v
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "==> [3/5] Ejecutando TypeScript typecheck..." -ForegroundColor Cyan
npm --prefix $WebDir run typecheck
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "==> [4/5] Ejecutando ESLint en apps/web..." -ForegroundColor Cyan
npm --prefix $WebDir run lint
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

if (-not $SkipBuild) {
    Write-Host "==> [5/5] Ejecutando build de producción Next.js..." -ForegroundColor Cyan
    npm --prefix $WebDir run build
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
} else {
    Write-Host "==> [5/5] Build omitido (-SkipBuild)." -ForegroundColor Yellow
}

if ($E2E) {
    Write-Host "==> [E2E] Ejecutando pruebas Playwright..." -ForegroundColor Cyan
    npm --prefix $WebDir run test:e2e
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

Write-Host "`nVerificación local completada con éxito." -ForegroundColor Green
