import { expect, test } from '@playwright/test';

const city = process.env.E2E_CITY ?? 'huedin';
test('harta reală se încarcă, cu tile-uri', async ({ page }) => {
  await page.goto(`/${city}`);
  await expect(page.locator('.leaflet-container')).toBeVisible();
  await expect(page.locator('img.leaflet-tile-loaded').first()).toBeVisible({ timeout: 15_000 });
});
test('raportarea cere autentificare abia la publicare', async ({ page }) => {
  await page.goto(`/${city}/raporteaza`);
  await page.getByText('Gropi în asfalt').click();
  await expect(page.locator('.leaflet-container')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Intră în cont ca să publici' })).toBeVisible();
});
for (const p of ['sesizari', 'comunitate', 'statistici', 'transparenta', 'alerte', 'investitii', 'raport-saptamanal']) test(`pagina ${p} răspunde și nu depășește lățimea`, async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message));
  expect((await page.goto(`/${city}/${p}`))?.status()).toBe(200);
  await expect(page.locator('h1')).toBeVisible();
  expect(await page.locator('main').evaluate((m) => m.scrollWidth - m.clientWidth)).toBeLessThanOrEqual(0);
  expect(errors).toEqual([]);
});
test('scrierile cross-site sunt respinse', async ({ request }) => {
  expect((await request.post('/api/account/delete', { headers: { origin: 'https://alt-site.ro' }, data: {} })).status()).toBe(403);
});
