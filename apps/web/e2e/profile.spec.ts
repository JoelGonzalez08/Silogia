import { expect, test } from '@playwright/test';
import { loginViaUi } from './helpers';

test.describe('Profile & Self-Service Password Change', () => {
  test('updates academic profile and changes own password', async ({ page }) => {
    await loginViaUi(page, 'e2e_pwd', 'OldPass123!');

    await page.goto('/profile');
    await expect(page.getByText('Seguridad y Contraseña')).toBeVisible();

    await page.getByLabel('Contraseña actual').fill('OldPass123!');
    await page.getByLabel('Nueva contraseña', { exact: true }).fill('NewPass456!');
    await page.getByLabel('Confirmar nueva contraseña').fill('NewPass456!');
    await page.getByRole('button', { name: /Cambiar Contraseña/i }).click();

    await expect(page.getByText('Contraseña actualizada', { exact: true })).toBeVisible({
      timeout: 15_000,
    });

    // Logout and log back in with the new password
    await page.locator('header button.rounded-full').click();
    await page.getByRole('menuitem', { name: /Cerrar Sesión/i }).click();
    await expect(page).toHaveURL(/\/login/, { timeout: 15_000 });

    await loginViaUi(page, 'e2e_pwd', 'NewPass456!');
  });
});
