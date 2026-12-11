import { expect, type Page } from '@playwright/test';

export async function loginViaUi(page: Page, username: string, password: string) {
  await page.goto('/login');
  await page.getByLabel('Email o Usuario').fill(username);
  await page.getByLabel('Contraseña').fill(password);
  await page.getByRole('button', { name: 'Iniciar Sesión' }).click();
  await expect(page).toHaveURL(/\/analyzer/, { timeout: 20_000 });
}
