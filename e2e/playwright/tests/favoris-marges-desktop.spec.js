'use strict';
const { test, expect } = require('@playwright/test');
// Arturo 2026-12-29 : Favoris desktop, texte collé au bord des cartes.
test('Favoris desktop : marges internes cartes >= 20px, mobile inchangé', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium-desktop', 'viewport piloté par le test');
  await page.addInitScript(() => {
    localStorage.setItem('chefcompass-lang', 'fr');
    localStorage.setItem('chefcompass-favorites', JSON.stringify([1, 2, 3, 4]));
  });
  for (const width of [2560, 1920]) {
    await page.setViewportSize({ width, height: 1080 });
    await page.goto('/favourites');
    await page.waitForFunction(() => !document.documentElement.classList.contains('cc-launching'));
    const info = page.locator('app-favorites app-card-recipes .card_information').first();
    await expect(info).toBeVisible();
    const pad = await info.evaluate((el) => {
      const cs = getComputedStyle(el);
      return { left: parseFloat(cs.paddingLeft), right: parseFloat(cs.paddingRight), bottom: parseFloat(cs.paddingBottom) };
    });
    expect(pad.left).toBeGreaterThanOrEqual(20);
    expect(pad.right).toBeGreaterThanOrEqual(20);
    expect(pad.bottom).toBeGreaterThanOrEqual(20);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/favourites');
    await page.waitForFunction(() => !document.documentElement.classList.contains('cc-launching'));
  const info = page.locator('app-favorites app-card-recipes .card_information').first();
  await expect(info).toBeVisible();
  const left = await info.evaluate((el) => parseFloat(getComputedStyle(el).paddingLeft));
  expect(left).toBeLessThan(20);
});
