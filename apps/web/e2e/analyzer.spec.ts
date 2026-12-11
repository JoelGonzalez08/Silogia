import { expect, test } from '@playwright/test';
import { loginViaUi } from './helpers';

test.describe('Iterative Argument Analyzer & Version Comparison', () => {
  test('analyzes text, applies suggestion rewrite, re-analyzes, and diffs versions', async ({ page }) => {
    await loginViaUi(page, 'e2e_student', 'StudentPass123!');

    const editor = page.locator('.ProseMirror');
    await expect(editor).toBeVisible();

    const sampleText =
      'La lectura crítica fortalece la comprensión metodológica en pregrado. Por lo tanto, los seminarios deben incluir análisis argumentativo.';
    await editor.click();
    await editor.fill(sampleText);

    await page.getByRole('button', { name: 'Analizar', exact: true }).click();

    await expect(page.getByText('Coherencia Global del Texto')).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole('button', { name: /Aplicar en editor/i }).first()).toBeVisible();

    // Apply first suggestion into Tiptap editor
    await page.getByRole('button', { name: /Aplicar en editor/i }).first().click();

    await expect(page.getByText('Aplicada').first()).toBeVisible();
    await expect(page.getByText(/Texto modificado desde el último análisis/i)).toBeVisible();

    // Re-analyze to create Version 2
    await page.getByRole('button', { name: 'Re-analizar' }).click();
    await expect(page.getByText(/Texto modificado desde el último análisis/i)).toBeHidden({
      timeout: 20_000,
    });

    // Open Version History and compare v1 vs v2
    await page.getByRole('button', { name: /Versiones/i }).click();
    await expect(page.getByText('Historial de Versiones')).toBeVisible();
    await expect(page.getByText('Versión 2')).toBeVisible();

    await page.getByRole('button', { name: 'Comparar' }).first().click();
    await expect(page.getByText(/Evolución: Versión 1/i)).toBeVisible();
    await expect(page.getByText('Cambios en el texto')).toBeVisible();
  });
});
