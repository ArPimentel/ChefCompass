'use strict';
const { test, expect } = require('@playwright/test');

const cors = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'POST,OPTIONS', 'access-control-allow-headers': 'authorization,content-type' };

const cases = [
  { lang: 'fr', dark: false, cta: 'Teste et donne ton avis', found: 'Oui, facilement', back: 'Peut-être', send: 'Envoyer mon avis', sent: 'Merci, ton avis est envoyé !' },
  { lang: 'en', dark: true, cta: 'Test it and tell me what you think', found: 'Yes, easily', back: 'Maybe', send: 'Send my feedback', sent: 'Thank you, your feedback has been sent!' },
  { lang: 'es', dark: false, cta: 'Pruébala y dame tu opinión', found: 'Sí, fácilmente', back: 'Quizás', send: 'Enviar mi opinión', sent: '¡Gracias, tu opinión se ha enviado!' },
];

for (const c of cases) {
  test(`bêta : accueil vers avis envoyé ${c.lang}`, async ({ page }) => {
    await page.addInitScript(({ lang, dark }) => {
      localStorage.setItem('chefcompass-lang', lang);
      localStorage.setItem('chefcompass-dark', dark ? '1' : '0');
    }, c);
    const payloads = [];
    await page.route(/\/contact$/, async (route) => {
      const method = route.request().method();
      if (method === 'OPTIONS') { await route.fulfill({ status: 204, headers: cors }); return; }
      if (method !== 'POST') { await route.continue(); return; }
      payloads.push(route.request().postDataJSON());
      await route.fulfill({ status: 201, json: { ok: true }, headers: cors });
    });
    await page.goto('/');
    await expect(page.locator('#cc-launch')).toHaveCount(0, { timeout: 15000 });
    await page.getByRole('link', { name: c.cta }).click();
    await expect(page).toHaveURL(/\/beta$/);

    // Sans réponses : message d'erreur, aucun envoi.
    await page.getByRole('button', { name: c.send }).click();
    await expect(page.getByRole('alert')).toBeVisible();
    expect(payloads).toHaveLength(0);

    await page.getByText(c.found, { exact: true }).click();
    await page.getByText(c.back, { exact: true }).click();
    await page.locator('#beta-blocked').fill('Le filtre pays');
    await page.locator('#beta-name').fill('Test Bêta');
    await page.locator('#beta-email').fill('test@example.com');
    await page.getByRole('button', { name: c.send }).click();
    await expect(page.getByText(c.sent)).toBeVisible();
    expect(payloads).toHaveLength(1);
    expect(payloads[0]).toMatchObject({ name: 'Test Bêta', email: 'test@example.com', lang: c.lang });
    expect(payloads[0].message).toContain('Le filtre pays');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  });
}

test('footer accueil desktop : aucun lien superposé ni hors écran', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium-desktop', 'viewport piloté par le test');
  for (const width of [1024, 1280, 1366, 1440, 1920]) {
    await page.setViewportSize({ width, height: 768 });
    await page.goto('/');
    await expect(page.locator('#cc-launch')).toHaveCount(0, { timeout: 15000 });
    const boxes = await page.locator('app-footer footer .content').locator('a, button, p').evaluateAll(
      (els) => els.map((el) => { const r = el.getBoundingClientRect(); return { t: el.textContent.trim(), x: r.x, y: r.y, r: r.right, b: r.bottom }; }));
    for (const [i, a] of boxes.entries()) {
      expect(a.b, `${a.t} dans l'écran ${width}`).toBeLessThanOrEqual(769);
      for (const b of boxes.slice(i + 1)) {
        const hit = a.x < b.r - 1 && a.r > b.x + 1 && a.y < b.b - 1 && a.b > b.y + 1;
        expect(hit, `${a.t} / ${b.t} ${width}`).toBe(false);
      }
    }
  }
});

test('API endormie : bandeau de réveil, puis vraies recettes sans recharger', async ({ page }) => {
  let awake = false;
  await page.route('https://chefcompass-api-upc4.onrender.com/**', async (route) => {
    const url = new URL(route.request().url());
    if (route.request().method() === 'OPTIONS') { await route.fulfill({ status: 204, headers: cors }); return; }
    if (!awake) { await route.abort(); return; }
    if (url.pathname === '/health') { await route.fulfill({ json: { ok: true }, headers: cors }); return; }
    if (url.pathname === '/recipes') {
      await route.fulfill({ json: [{ id: 'r1', recipe_id: 1, recipe_name: 'Recette du serveur', imgUrl: '', moderationStatus: 'approved' }], headers: cors });
      return;
    }
    await route.fulfill({ status: 404, json: {}, headers: cors });
  });
  await page.addInitScript(() => localStorage.setItem('chefcompass-lang', 'fr'));
  await page.goto('/beta');
  const banner = page.getByText('Notre serveur se réveille');
  await expect(banner).toBeVisible({ timeout: 15000 });
  awake = true;
  await expect(banner).toHaveCount(0, { timeout: 20000 });
  await expect(page.getByText('Problème de connexion')).toHaveCount(0);
  const width = await page.locator('.contact-page').evaluate((el) => el.getBoundingClientRect().width);
  expect(width).toBeLessThanOrEqual(761);
});
