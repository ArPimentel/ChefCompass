'use strict';
const { test, expect } = require('@playwright/test');
test('filtres Communauté ordinateur : sélection, appliquer, réinitialiser', async ({ page }) => {
  const vp = page.viewportSize(); test.skip(!vp || vp.width < 641, 'ordinateur seulement');
  await page.goto('/community');
  const open = page.locator('.creation-filters__open');
  await expect(open).toBeVisible(); await open.click();
  const panel = page.locator('.creation-filters__panel');
  await expect(panel).toBeVisible();
  const option = panel.locator('.creation-option').first();
  await expect(option).toBeVisible(); await option.click();
  await expect(option).toHaveAttribute('aria-pressed', 'true');
  await panel.locator('.creation-filters__apply').click();
  await expect(panel).toHaveCount(0);
  await expect(page.locator('.creation-filters__badge')).toHaveText('1');
  await page.locator('.creation-filters__reset').first().click();
  await expect(page.locator('.creation-filters__badge')).toHaveCount(0);
});

// Mobile clair/sombre : Appliquer reste en Communauté (aucun clic fantôme
// vers la carte dessous), compteur exact, retour Android, scroll stable,
// intro entière, titres en phrase normale, geste scroll sans sélection.
async function touchSwipe(page, locator, dy = -140) {
  await locator.scrollIntoViewIfNeeded();
  await page.waitForTimeout(200);
  const box = await locator.boundingBox();
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  if (page.context().browser()?.browserType().name() !== 'chromium') {
    await page.evaluate(([x, y, dy]) => {
      const el = document.elementFromPoint(x, y) || document.body;
      const opts = (cy) => ({ bubbles: true, cancelable: true, pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: x, clientY: cy });
      el.dispatchEvent(new PointerEvent('pointerdown', opts(y)));
      for (let i = 1; i <= 6; i++) el.dispatchEvent(new PointerEvent('pointermove', opts(y + (dy * i) / 6)));
      el.dispatchEvent(new PointerEvent('pointerup', opts(y + dy)));
    }, [x, y, dy]);
    await page.waitForTimeout(250); return;
  }
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] });
  for (let i = 1; i <= 6; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y + (dy * i) / 6, id: 1 }] });
    await page.waitForTimeout(30);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(250);
}

for (const dark of [false, true]) {
  test(`filtres Communauté mobile ${dark ? 'sombre' : 'clair'} : appliquer sans navigation, scroll sans sélection`, async ({ page }) => {
    const vp = page.viewportSize();
    test.skip(!vp || vp.width > 900, 'mobile tactile seulement');
    await page.addInitScript((d) => {
      localStorage.setItem('chefcompass-lang', 'fr');
      localStorage.setItem('chefcompass-dark', d ? '1' : '0');
    }, dark);
    await page.setViewportSize({ width: dark ? 412 : 390, height: 844 });
    await page.goto('/community');
    await expect(page.locator('.community_card').first()).toBeVisible();

    // Intro entière dans le viewport, aucun débordement horizontal.
    const intro = await page.locator('.community_intro').evaluate((el) => {
      const b = el.getBoundingClientRect();
      return { left: b.left, right: b.right, viewport: innerWidth, doc: document.documentElement.scrollWidth };
    });
    expect(intro.left).toBeGreaterThanOrEqual(0);
    expect(intro.right).toBeLessThanOrEqual(intro.viewport + 1);
    expect(intro.doc).toBeLessThanOrEqual(intro.viewport + 1);

    // Titre phrase normale, jamais « Gâteau Au Chocolat ».
    const titles = await page.locator('.community_card h2').allInnerTexts();
    expect(titles).not.toContain('Gâteau Au Chocolat');
    const transform = await page.locator('.community_card h2').first()
      .evaluate((el) => getComputedStyle(el).textTransform);
    expect(transform).toBe('none');

    // Geste scroll sur une carte : aucune ouverture de recette.
    const card = page.locator('.community_card-link').first();
    await card.scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    await touchSwipe(page, card);
    await expect(page).toHaveURL(/\/community/);

    const open = page.locator('.creation-filters__open');
    await open.scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    const scrollBefore = await page.evaluate(() => window.scrollY);
    await open.tap();
    const panel = page.locator('.creation-filters__panel');
    await expect(panel).toBeVisible();

    const breakfast = panel.locator('.creation-option', { hasText: 'Petits-déjeuners' });
    await expect(breakfast).toBeVisible();
    await expect(breakfast).toContainText(/[1-9]\d*\s*$/);
    await page.waitForTimeout(500);
    // Geste scroll sur l'option : pas de sélection.
    await touchSwipe(page, breakfast, -90);
    await expect(breakfast).toHaveAttribute('aria-pressed', 'false');
    await expect(panel).toBeVisible();
    // Tap net : sélection.
    await breakfast.tap();
    await expect(breakfast).toHaveAttribute('aria-pressed', 'true');

    const apply = panel.locator('.creation-filters__apply');
    const label = await apply.innerText();
    const expected = Number((label.match(/\((\d+)\)/) || [])[1]);
    expect(expected).toBeGreaterThan(0);
    await apply.tap();
    await expect(panel).toHaveCount(0);
    // Reste Communauté liste filtrée, compteur exact, position stable.
    await expect(page).toHaveURL(/\/community/);
    await expect(page.locator('.creation-filters__badge')).toHaveText('1');
    await expect(page.locator('.community_card')).toHaveCount(expected);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(scrollBefore);

    // Retour Android : ferme seulement les filtres.
    await open.tap();
    await expect(panel).toBeVisible();
    await page.goBack();
    await expect(panel).toHaveCount(0);
    await expect(page).toHaveURL(/\/community/);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(scrollBefore);
  });
}

test('fiche publique session admin : aucune suppression admin', async ({ page }) => {
  const vp = page.viewportSize();
  test.skip(!vp || vp.width > 900, 'mobile tactile seulement');
  const user = { id: 'admin-test', firstName: 'Admin', role: 'admin', moderationStatus: 'approved' };
  await page.addInitScript((u) => {
    localStorage.setItem('chefcompass-token', 'jeton-test');
    localStorage.setItem('chefcompass-user', JSON.stringify(u));
    localStorage.setItem('chefcompass-lang', 'fr');
  }, user);
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS', 'access-control-allow-headers': 'authorization,content-type' };
  const fulfill = (r, json) => r.request().method() === 'OPTIONS'
    ? r.fulfill({ status: 204, headers: cors }) : r.fulfill({ json, headers: cors });
  await page.route(/\/auth\/session$/, (r) => fulfill(r, { user }));
  await page.route(/\/recipes\/[^/]+\/comments$/, (r) => fulfill(r, []));
  await page.route(/\/notifications$/, (r) => fulfill(r, { unreadCount: 0, notifications: [] }));
  await page.goto('/recipes/scrambled-eggs');
  await expect(page.locator('h1.title')).toBeVisible();
  await expect(page.getByRole('button', { name: /Supprimer la recette \(admin\)|Delete recipe \(admin\)/ })).toHaveCount(0);
});
