const { test, expect } = require('@playwright/test');

// Boutons langues sur mobile (iPhone WebKit + Pixel Chromium via les
// projets de playwright.config.js), sur toutes les sections principales.
for (const route of ['/', '/recipes', '/community', '/profile']) {
  test(`langues mobile ${route}`, async ({ page }) => {
    await page.goto(route);
    const trigger = page.locator('.lang-trigger').first();
    await expect(trigger).toBeVisible({ timeout: 15000 });
    await trigger.click();
    const menu = page.locator('.lang-menu');
    await expect(menu).toBeVisible();
    await menu.locator('button', { hasText: 'ES' }).first().click();
    await expect(trigger).toContainText('ES');
    await trigger.click();
    await expect(menu).toBeVisible();
    await menu.locator('button', { hasText: 'FR' }).first().click();
    await expect(trigger).toContainText('FR');
  });
}
