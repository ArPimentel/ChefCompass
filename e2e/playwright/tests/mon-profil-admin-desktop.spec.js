'use strict';
const { test, expect } = require('@playwright/test');
const user = { id: 'u-admin', firstName: 'Arturo', lastName: 'Pimentel', role: 'admin', moderationStatus: 'approved' };
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET,POST,OPTIONS', 'access-control-allow-headers': 'authorization,content-type' };
for (const width of [2560, 1920]) {
  test(`Mon profil admin desktop ${width} : clic réel, aucun overlay`, async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'chromium-desktop', 'viewport piloté');
    await page.setViewportSize({ width, height: 1080 });
    await page.addInitScript((u) => {
      localStorage.setItem('chefcompass-token', 'jeton-test');
      localStorage.setItem('chefcompass-user', JSON.stringify(u));
      localStorage.setItem('chefcompass-lang', 'fr');
    }, user);
    await page.route(/\/auth\/session$/, (r) => r.fulfill({ json: { user }, headers: cors }));
    await page.route(/\/notifications$/, (r) => r.fulfill({ json: { unreadCount: 0, notifications: [], preferences: { mutedCategories: [], soundEnabled: false } }, headers: cors }));
    await page.route(/\/profile$/, (r) => r.fulfill({ json: { ...user, bio: 'Admin test', specialties: ['Test'], verified: true }, headers: cors }));
    await page.route(/\/recipes\/mine$/, (r) => r.fulfill({ json: [], headers: cors }));
    await page.goto('/recipes');
    await page.waitForFunction(() => !document.documentElement.classList.contains('cc-launching'));
    const profile = page.locator('header .nav-myprofile a[href="/mon-profil"]');
    await expect(profile).toBeVisible();
    const diag = await profile.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return { rect: { x: r.x, y: r.y, w: r.width, h: r.height }, top: top ? top.tagName + '.' + top.className : null, hit: !!top && (top === el || el.contains(top)), vw: innerWidth };
    });
    console.log('DIAG', width, JSON.stringify(diag));
    await page.screenshot({ path: `test-results/mon-profil-admin-${width}.png` });
    expect(diag.hit).toBe(true);
    await profile.click();
    await expect(page).toHaveURL(/\/mon-profil$/);
  });
}
