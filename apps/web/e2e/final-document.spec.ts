import { expect, test } from '@playwright/test';
import { loginViaUi } from './helpers';

test.describe('Final Consolidated Document & Export', () => {
  test('orders final sections academically and exports MD, DOCX, and PDF', async ({ page }) => {
    await loginViaUi(page, 'e2e_student', 'StudentPass123!');

    // Seed two final conversations out of order using the authenticated browser context
    const cConc = await page.request.post('/api/conversations', {
      data: { title: 'Cierre Tesis', section_type: 'conclusiones' },
    });
    expect(cConc.ok()).toBeTruthy();
    const convConc = await cConc.json();

    const cIntro = await page.request.post('/api/conversations', {
      data: { title: 'Apertura Tesis', section_type: 'introducción' },
    });
    expect(cIntro.ok()).toBeTruthy();
    const convIntro = await cIntro.json();

    await page.request.post('/api/arguments/complete-analysis', {
      data: {
        conversation_id: convConc.id,
        text: 'Por lo tanto, el enfoque propuesto optimiza la calidad argumentativa.',
      },
    });
    await page.request.post('/api/arguments/complete-analysis', {
      data: {
        conversation_id: convIntro.id,
        text: 'La escritura académica requiere claridad lógica. Por lo tanto, este estudio analiza su estructura.',
      },
    });

    await page.request.patch(`/api/conversations/${convConc.id}/final`);
    await page.request.patch(`/api/conversations/${convIntro.id}/final`);

    await page.goto('/document');
    await expect(page.getByRole('heading', { name: /Documento Final Consolidado/i })).toBeVisible();
    await expect(page.getByText('Apertura Tesis')).toBeVisible();
    await expect(page.getByText('Cierre Tesis')).toBeVisible();

    // Verify academic ordering: Apertura (Introducción) appears before Cierre (Conclusiones)
    const bodyText = await page.locator('main').innerText();
    expect(bodyText.indexOf('Apertura Tesis')).toBeLessThan(bodyText.indexOf('Cierre Tesis'));

    // Verify export endpoints return valid binary formats
    const mdRes = await page.request.get('/api/conversations/final-document/export?format=md');
    expect(mdRes.status()).toBe(200);
    expect(await mdRes.text()).toContain('## Introducción');

    const docxRes = await page.request.get('/api/conversations/final-document/export?format=docx');
    expect(docxRes.status()).toBe(200);
    expect((await docxRes.body()).subarray(0, 2).toString()).toBe('PK');

    const pdfRes = await page.request.get('/api/conversations/final-document/export?format=pdf');
    expect(pdfRes.status()).toBe(200);
    expect((await pdfRes.body()).subarray(0, 4).toString()).toBe('%PDF');
  });
});
