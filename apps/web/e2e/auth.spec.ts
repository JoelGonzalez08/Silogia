import { expect, test } from '@playwright/test';
import { loginViaUi } from './helpers';

test.describe('Authentication & HttpOnly Session Lifecycle', () => {
  test('logs in with HttpOnly cookie, persists on reload, and logs out', async ({ page }) => {
    await loginViaUi(page, 'e2e_student', 'StudentPass123!');

    // Token must NOT leak into localStorage
    const storedToken = await page.evaluate(() => window.localStorage.getItem('auth_token'));
    expect(storedToken).toBeNull();

    // Reload keeps authenticated analyzer access
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Analizador de Argumentos' })).toBeVisible();

    // Logout via header user menu
    await page.locator('header button.rounded-full').click();
    await page.getByRole('menuitem', { name: /Cerrar Sesión/i }).click();
    await expect(page).toHaveURL(/\/login/, { timeout: 15_000 });
  });
});
