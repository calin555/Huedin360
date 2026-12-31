import { expect, test, type Page } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';

// Rulează cu Supabase real, pornit local (`supabase start`). Pasul din interiorul Google nu poate fi automatizat; se verifică cererea trimisă.
const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '', mail = process.env.E2E_MAIL_URL ?? '';
test.skip(!/127\.0\.0\.1|localhost/.test(url) || !mail, 'cere Supabase local');
test.use({ geolocation: { latitude: 46.8672, longitude: 23.0345 }, permissions: ['geolocation'] });

async function emailLogin(page: Page, email: string) {
  await page.getByLabel('Email').fill(email); await page.getByRole('button', { name: 'Trimite linkul' }).click();
  await expect(page.getByText('Verifică emailul')).toBeVisible();
  let link = '';
  await expect.poll(async () => {
    const { messages } = await (await fetch(`${mail}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`)).json() as { messages: { ID: string }[] }; if (!messages?.length) return false;
    const m = await (await fetch(`${mail}/api/v1/message/${messages[0]!.ID}`)).json() as { HTML: string }; link = /href="([^"]*\/auth\/v1\/verify[^"]*)"/.exec(m.HTML)?.[1]?.replaceAll('&amp;', '&') ?? ''; return !!link;
  }, { timeout: 20_000 }).toBe(true);
  await page.goto(link);
}
test('fără cont se văd harta, sesizările, statisticile, investițiile și alertele', async ({ page }) => {
  for (const p of ['', '/sesizari', '/statistici', '/investitii', '/alerte']) { expect((await page.goto(`/huedin${p}`))?.status()).toBe(200); expect(page.url()).not.toContain('autentificare'); }
});
test('Google: PKCE, permisiuni minime, sesizarea rămâne completată', async ({ page }) => {
  let authorize: URL | null = null, google: URL | null = null;
  page.on('request', (r) => { if (r.url().includes('/auth/v1/authorize')) authorize = new URL(r.url()); if (r.url().startsWith('https://accounts.google.com/o/oauth2/')) google ??= new URL(r.url()); });
  await page.goto('/huedin/raporteaza'); await page.getByText('Iluminat', { exact: false }).first().click(); await page.locator('textarea').fill('Bec ars lângă școală');
  await page.getByRole('button', { name: 'Intră în cont ca să publici' }).click();
  await page.getByRole('button', { name: 'Continuă cu Google' }).click(); await expect.poll(() => google !== null, { timeout: 15_000 }).toBe(true);
  const a = authorize as unknown as URL, g = google as unknown as URL;
  expect(a.searchParams.get('code_challenge_method')?.toLowerCase()).toBe('s256'); expect(a.searchParams.get('code_challenge')).toBeTruthy();
  expect(a.searchParams.get('redirect_to')).toContain('/auth/callback?via=google&next=');
  expect(g.searchParams.get('response_type')).toBe('code'); expect(g.searchParams.get('redirect_uri')).toMatch(/\/auth\/v1\/callback$/); expect(g.searchParams.get('client_secret')).toBeNull();
  for (const s of g.searchParams.get('scope')!.split(' ')) expect(['openid', 'email', 'profile', 'https://www.googleapis.com/auth/userinfo.email', 'https://www.googleapis.com/auth/userinfo.profile']).toContain(s);
  await page.waitForLoadState(); await page.goto('/huedin/raporteaza?continua=1'); await expect(page.locator('textarea')).toHaveValue('Bec ars lângă școală');
});
test('renunțarea la Google și codurile false nu creează sesiune', async ({ page }) => {
  await page.goto('/auth/callback?error=access_denied&via=google&next=/huedin/statistici'); await expect(page.getByText('Ai renunțat la autentificarea cu Google')).toBeVisible(); expect(page.url()).toContain('next=%2Fhuedin%2Fstatistici');
  await page.goto('/auth/callback?code=fals&via=google&next=/%09/evil.example'); await expect(page.getByText('Autentificarea cu Google nu a reușit')).toBeVisible(); expect(new URL(page.url()).searchParams.get('next')).toBe('/');
  await page.goto('/profil'); expect(page.url()).toContain('/autentificare');
});
test('cont real: revenire, publicare, date pentru petiție, ieșire și ștergere', async ({ page }) => {
  const db = createClient(url, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } }), email = `e2e-${Date.now()}@example.com`;
  // Același tip de cont ca după Google: email confirmat și numele în metadate.
  const made = await db.auth.admin.createUser({ email, email_confirm: true, user_metadata: { full_name: 'Ioana Exemplu', role: 'super_admin' } }); expect(made.error).toBeNull(); const id = made.data.user!.id;
  await page.goto('/huedin/raporteaza'); await page.getByText('Iluminat', { exact: false }).first().click(); await page.locator('textarea').fill('Stâlp fără lumină'); await page.getByRole('button', { name: 'Intră în cont ca să publici' }).click();
  await emailLogin(page, email); await expect(page).toHaveURL(/raporteaza\?continua=1/); await expect(page.locator('textarea')).toHaveValue('Stâlp fără lumină');
  const session = (await page.context().cookies()).filter((c) => c.name.includes('auth-token')); expect(session.length).toBeGreaterThan(0); expect(session.every((c) => c.secure && c.sameSite === 'Lax')).toBe(true);
  await page.getByRole('button', { name: 'Publică sesizarea' }).click(); await expect(page).toHaveURL(/nou=1/, { timeout: 20_000 }); expect(await page.locator('main').innerText()).not.toContain('Ioana'); expect(await page.content()).not.toContain(email);
  await page.goto('/admin'); expect(await page.locator('body').innerText()).not.toContain('Moderare');
  const { data: rep } = await db.from('reports').select('public_id').eq('author_id', id).single();
  await page.goto(`/huedin/sesizari/${rep!.public_id}/petitie`); await page.getByRole('button', { name: /^Generează (petiție oficială|din nou)$/ }).click(); await expect(page.getByLabel('Nume și prenume')).toHaveValue('Ioana Exemplu'); await expect(page.getByText('Preluat din contul Google')).toBeVisible();
  await page.goto('/profil'); await page.getByRole('button', { name: 'Completează' }).click(); await page.getByLabel('Nume și prenume').fill('Ioana Maria Exemplu'); await page.getByLabel(/Adresa de corespondență/).fill('Str. Test nr. 1'); await page.getByLabel('Localitatea', { exact: true }).fill('Huedin'); await page.getByLabel(/Telefon/).fill('0740 000 000');
  await page.getByLabel(/Confirm că datele/).check(); await page.getByRole('button', { name: 'Salvează', exact: true }).first().click(); await expect(page.getByText('Str. Test nr. 1, Huedin')).toBeVisible();
  await page.goto(`/huedin/sesizari/${rep!.public_id}/petitie`); await page.getByRole('button', { name: /^Generează (petiție oficială|din nou)$/ }).click(); await expect(page.getByLabel('Nume și prenume')).toHaveValue('Ioana Maria Exemplu'); await expect(page.getByLabel(/Telefon/)).toHaveValue('0740 000 000');
  await page.goto('/profil'); await page.getByRole('button', { name: 'Ieși din cont' }).click(); await expect(page).not.toHaveURL(/profil/); await page.goto('/profil'); expect(page.url()).toContain('/autentificare');
  await emailLogin(page, email); await expect(page).toHaveURL(/\/profil$/); await page.getByRole('button', { name: 'Șterge contul definitiv' }).click(); await page.getByLabel(/Scrie ȘTERGE/).fill('ȘTERGE'); await page.getByRole('button', { name: 'Șterge contul definitiv' }).click(); await expect(page).not.toHaveURL(/profil/);
  expect((await db.auth.admin.getUserById(id)).data.user).toBeNull(); expect((await db.from('citizen_details').select('user_id').eq('user_id', id)).data).toEqual([]);
});
