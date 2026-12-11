import { expect, test } from '@playwright/test';
import { loginViaUi } from './helpers';

test.describe('Admin Access Control, Dashboard & Users Management', () => {
  test('blocks standard student from /admin and lets superadmin manage dashboard & users', async ({
    page,
  }) => {
    await loginViaUi(page, 'e2e_student', 'StudentPass123!');
    await page.goto('/admin');
    await expect(page).toHaveURL(/\/$/, { timeout: 15_000 });

    // Logout student and log in as admin
    await page.locator('header button.rounded-full').click();
    await page.getByRole('menuitem', { name: /Cerrar Sesión/i }).click();
    await expect(page).toHaveURL(/\/login/, { timeout: 15_000 });

    await loginViaUi(page, 'e2e_admin', 'AdminPass123!');
    await page.goto('/admin');

    await expect(page.getByText('Silogia Admin')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText('Usuarios Totales')).toBeVisible();

    await page.getByRole('link', { name: 'Usuarios' }).first().click();
    await expect(page).toHaveURL(/\/admin\/users/);
    await expect(page.getByText('@e2e_student')).toBeVisible({ timeout: 15_000 });

    await page.getByPlaceholder(/Buscar por usuario/i).fill('e2e_student');
    await expect(page.getByText('@e2e_student')).toBeVisible();
  });
});
