'use strict';
const { test, expect } = require('@playwright/test');

// Arturo 2026-12-27 : Mon profil header desktop inactif.
// Clic, Entrée et Espace ouvrent le profil connecté, même pendant
// la vérification de session ; Se connecter ouvre la connexion.
const user = { id: 'u-test', firstName: 'Test', lastName: 'Chef', role: 'member', moderationStatus: 'approved' };
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET,POST,OPTIONS', 'access-control-allow-headers': 'authorization,content-type' };

async function connected(page, sessionPending) {
  await page.setViewportSize({ width: 2560, height: 1080 });
  await page.addInitScript((u) => {
    localStorage.setItem('chefcompass-token', 'jeton-test');
    localStorage.setItem('chefcompass-user', JSON.stringify(u));
    localStorage.setItem('chefcompass-lang', 'fr');
  }, user);
  await page.route(/\/auth\/session$/, async (r) => {
    if (sessionPending) await new Promise(() => {});
    await r.fulfill({ json: { user }, headers: cors });
  });
  await page.route(/\/notifications$/, (r) => r.fulfill({ json: { unreadCount: 0, notifications: [], preferences: { mutedCategories: [], soundEnabled: false } }, headers: cors }));
  await page.route(/\/profile$/, (r) => r.fulfill({ json: { ...user, bio: 'Chef test', specialties: ['Test'], verified: true }, headers: cors }));
  await page.route(/\/recipes\/mine$/, (r) => r.fulfill({ json: [], headers: cors }));
}

test('Mon profil desktop : clic pendant vérification session, aucun overlay', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium-desktop', 'viewport piloté par le test');
  await connected(page, true);
  await page.goto('/recipes');
  await page.waitForFunction(() => !document.documentElement.classList.contains('cc-launching'));
  const profile = page.locator('header .nav-myprofile a[href="/mon-profil"]');
  await expect(profile).toBeVisible();
  const hit = await profile.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return !!top && (top === el || el.contains(top));
  });
  expect(hit).toBe(true);
  await profile.click();
  await expect(page).toHaveURL(/\/mon-profil$/);
});

test('Mon profil desktop : Entrée et Espace ouvrent le profil', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium-desktop', 'viewport piloté par le test');
  await connected(page, false);
  for (const key of ['Enter', 'Space']) {
    await page.goto('/recipes');
    await page.waitForFunction(() => !document.documentElement.classList.contains('cc-launching'));
    const profile = page.locator('header .nav-myprofile a[href="/mon-profil"]');
    await expect(profile).toBeVisible();
    await profile.focus();
    await page.keyboard.press(key);
    await expect(page).toHaveURL(/\/mon-profil$/);
  }
});

test('Se connecter desktop : clic et Espace ouvrent la connexion', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium-desktop', 'viewport piloté par le test');
  await page.setViewportSize({ width: 2560, height: 1080 });
  await page.addInitScript(() => localStorage.setItem('chefcompass-lang', 'fr'));
  for (const action of ['click', 'Space']) {
    await page.goto('/recipes');
    await page.waitForFunction(() => !document.documentElement.classList.contains('cc-launching'));
    const login = page.locator('header .nav-tab--login');
    await expect(login).toBeVisible();
    if (action === 'click') await login.click();
    else { await login.focus(); await page.keyboard.press('Space'); }
    await expect(page.locator('.modal-dialog input[type="email"]').first()).toBeVisible();
    await page.keyboard.press('Escape');
  }
});

test('Mon profil mobile 390 : tap intact', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium-desktop', 'viewport piloté par le test');
  await connected(page, false);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/recipes');
  const profile = page.locator('header .nav-myprofile a[href="/mon-profil"]');
  await expect(profile).toBeVisible();
  await profile.click();
  await expect(page).toHaveURL(/\/mon-profil$/);
});
