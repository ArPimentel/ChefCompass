// Notifications connecté (mock API, aucun vrai compte) : retour, Filtrer,
// chips et ouverture d'une notification doivent répondre au tactile.
// Régression iPhone 2026-12-25 : panneau visible, touches mortes.
'use strict';
const { test, expect } = require('@playwright/test');

test('notifications mobile connecté : retour, filtrer et item cliquables', async ({ page }) => {
  const vp = page.viewportSize();
  test.skip(!vp || vp.width > 900, 'mobile/tablette tactile seulement');

  const user = { id: 'u-test', email: 'test@example.com', firstName: 'Test', role: 'member', moderationStatus: 'approved' };
  await page.addInitScript((u) => {
    localStorage.setItem('chefcompass-token', 'jeton-test');
    localStorage.setItem('authToken', 'jeton-test');
    localStorage.setItem('chefcompass-user', JSON.stringify(u));
    localStorage.setItem('chefcompass-lang', 'fr');
  }, user);

  const now = new Date().toISOString();
  // API cross-origin (Render) : sans en-têtes CORS, le navigateur bloque
  // la réponse mockée et le panneau reste à 0 item (échec CI).
  const cors = {
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
    'access-control-allow-headers': 'authorization,content-type',
  };
  const fulfill = (r, json) => r.request().method() === 'OPTIONS'
    ? r.fulfill({ status: 204, headers: cors })
    : r.fulfill({ json, headers: cors });
  await page.route(/\/auth\/session$/, (r) => fulfill(r, { user }));
  await page.route(/\/notifications$/, (r) => fulfill(r, {
    unreadCount: 2,
    preferences: { mutedCategories: [], soundEnabled: false, soundVolume: 0, vibrationEnabled: false },
    notifications: [
      { id: 'n1', type: 'message-received', actorName: 'Marie Test', actorId: 'u2', conversationId: 'c1', read: false, createdAt: now },
      { id: 'n2', type: 'profile-unbanned', read: false, createdAt: now },
      { id: 'orphan', type: 'message-received', actorName: 'Chef not found', actorId: 'gone', conversationId: 'gone', read: false, createdAt: now },
    ],
  }));
  await page.route(/\/notifications\/[^/]+\/read$/, (r) => fulfill(r, { ok: true }));
  await page.route(/\/notifications\/read-all$/, (r) => fulfill(r, { ok: true }));
  await page.route(/\/notifications\/preferences$/, (r) => fulfill(r, { ok: true, unreadCount: 2 }));
  await page.route(/\/conversations$/, (r) => fulfill(r, [
    { id: 'c1', status: 'approved', otherName: 'Marie Test', otherDeleted: false },
  ]));

  // Session validée avant de toucher la cloche : sinon refresh()
  // voit un invité (checking) et vide la liste.
  const sessionOk = page.waitForResponse(/\/auth\/session$/);
  await page.goto('/recipes');
  await sessionOk;
  const cloche = page.locator('app-notifications-bell .bell-btn').first();
  await expect(cloche).toBeVisible();
  await cloche.tap();

  const panneau = page.locator('app-notifications-bell .bell-panel');
  await expect(panneau).toBeVisible();
  await expect(panneau.locator('.bell-item')).toHaveCount(2);
  await expect(panneau).not.toContainText('Chef not found');
  await page.waitForTimeout(450); // fin animation d'entrée du panneau
  // Menu … : à droite, centré verticalement sur sa ligne, 44px tactile.
  const menuBox = await panneau.locator('.bell-more').first().boundingBox();
  const rowBox = await panneau.locator('.bell-row').first().boundingBox();
  expect(menuBox.width).toBeGreaterThanOrEqual(44);
  expect(menuBox.height).toBeGreaterThanOrEqual(44);
  expect(menuBox.x + menuBox.width).toBeGreaterThan(rowBox.x + rowBox.width - 12);
  expect(Math.abs((menuBox.y + menuBox.height / 2) - (rowBox.y + rowBox.height / 2))).toBeLessThan(3);
  await panneau.locator('.bell-more').first().tap();
  await expect(panneau.locator('.bell-menu')).toBeVisible();
  await panneau.locator('.bell-more').first().tap();
  await expect(panneau.locator('.bell-menu')).toHaveCount(0);

  // Aucun élément étranger ne doit recouvrir les boutons (cause du bug).
  for (const sel of ['.bell-back', '.bell-filter-btn', '.bell-item']) {
    const dessus = await panneau.locator(sel).first().evaluate((el) => {
      const b = el.getBoundingClientRect();
      const hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
      return !!hit && (hit === el || el.contains(hit));
    });
    expect(dessus, sel + ' doit recevoir la touche').toBeTruthy();
  }

  // Filtrer ouvre les réglages.
  await panneau.locator('.bell-filter-btn').tap();
  await expect(panneau.locator('.bell-settings')).toBeVisible();
  await panneau.locator('.bell-filter-btn').tap();
  await expect(panneau.locator('.bell-settings')).toHaveCount(0);

  // Chip Messages : seule la notification message reste.
  await panneau.locator('.bell-chip', { hasText: 'Messages' }).tap();
  await expect(panneau.locator('.bell-item')).toHaveCount(1);

  // Retour ferme le panneau.
  await panneau.locator('.bell-back').tap();
  await expect(panneau).toHaveCount(0);

  // Rouvrir et ouvrir la notification message -> discussion.
  await cloche.tap();
  await expect(panneau).toBeVisible();
  await page.waitForTimeout(500); // fin animation d'entrée (tap WebKit)
  await panneau.locator('.bell-item').first().tap();
  await expect(page).toHaveURL(/conversations/);
});


test('notifications sombre : clic sur chat supprimé retourne à la liste', async ({ page }) => {
  const vp = page.viewportSize();
  test.skip(!vp || vp.width > 900, 'mobile/tablette tactile seulement');
  const user = { id: 'u-test', email: 'test@example.com', firstName: 'Test', role: 'member', moderationStatus: 'approved' };
  await page.addInitScript((u) => {
    localStorage.setItem('chefcompass-token', 'jeton-test');
    localStorage.setItem('authToken', 'jeton-test');
    localStorage.setItem('chefcompass-user', JSON.stringify(u));
    localStorage.setItem('chefcompass-lang', 'fr');
    localStorage.setItem('chefcompass-dark', '1');
  }, user);
  const cors = {
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
    'access-control-allow-headers': 'authorization,content-type',
  };
  const fulfill = (r, json) => r.request().method() === 'OPTIONS'
    ? r.fulfill({ status: 204, headers: cors })
    : r.fulfill({ json, headers: cors });
  await page.route(/\/auth\/session$/, (r) => fulfill(r, { user }));
  await page.route(/\/notifications$/, (r) => fulfill(r, {
    unreadCount: 1,
    preferences: { mutedCategories: [], soundEnabled: false, soundVolume: 0, vibrationEnabled: false },
    notifications: [
      { id: 'stale', type: 'message-received', actorName: 'Marie Test', actorId: 'u2', conversationId: 'deleted-chat', read: false, createdAt: new Date().toISOString() },
    ],
  }));
  await page.route(/\/notifications\/[^/]+$/, (r) => fulfill(r, { ok: true, unreadCount: 0 }));
  await page.route(/\/conversations$/, (r) => fulfill(r, []));
  const sessionOk = page.waitForResponse(/\/auth\/session$/);
  await page.goto('/recipes');
  await sessionOk;
  await expect(page.locator('body.dark-mode')).toHaveCount(1);
  const cloche = page.locator('app-notifications-bell .bell-btn').first();
  await cloche.tap();
  const panneau = page.locator('app-notifications-bell .bell-panel');
  await expect(panneau.locator('.bell-item')).toHaveCount(1);
  await page.waitForTimeout(450);
  await panneau.locator('.bell-item').first().tap();
  await expect(page).toHaveURL(/\/conversations$/);
  await expect(page.locator('body')).not.toContainText('Chef not found');
});
