import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, devices } from '@playwright/test';

const repoRoot = path.resolve(__dirname, '..', '..');
const apiDir = path.join(repoRoot, 'apps', 'api');

function resolvePythonBin(): string {
  if (process.env.PYTHON_BIN) return process.env.PYTHON_BIN;
  const candidates = [
    path.join(apiDir, '.venv', 'Scripts', 'python.exe'),
    path.join(apiDir, '.venv', 'bin', 'python'),
    path.resolve(repoRoot, '..', 'Analizador-Argumentos-v2-Backend', '.venv', 'Scripts', 'python.exe'),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return process.platform === 'win32' ? 'python' : 'python3';
}

const pythonBin = resolvePythonBin();
const apiPort = process.env.E2E_API_PORT || '8010';
const webPort = process.env.E2E_WEB_PORT || '3010';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 45_000,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: `http://127.0.0.1:${webPort}`,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: [
    {
      command: `"${pythonBin}" "${path.join(apiDir, 'scripts', 'run_e2e_server.py')}"`,
      cwd: apiDir,
      url: `http://127.0.0.1:${apiPort}/health`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        ...process.env,
        E2E_API_PORT: apiPort,
      },
    },
    {
      command: `npx next dev -p ${webPort} -H 127.0.0.1`,
      cwd: __dirname,
      url: `http://127.0.0.1:${webPort}/login`,
      reuseExistingServer: false,
      timeout: 120_000,
      env: {
        ...process.env,
        INTERNAL_API_URL: `http://127.0.0.1:${apiPort}`,
        NEXT_PUBLIC_API_URL: '',
      },
    },
  ],
});
