'use strict';
const { test, expect } = require('@playwright/test');
// Arturo 2026-12-29 : /recipes desktop, cartes coupées à droite,
// marge gauche forte, grille asymétrique, deux écrous en en-tête.
test('Recettes desktop : grille symétrique, aucune carte coupée, un seul écrou', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium-desktop', 'viewport piloté par le test');
  await page.addInitScript(() => localStorage.setItem('chefcompass-lang', 'es'));
  for (const width of [2560, 1920, 1440]) {
    await page.setViewportSize({ width, height: 1080 });
    await page.goto('/recipes');
    await page.waitForFunction(() => !document.documentElement.classList.contains('cc-launching'));
    const cards = page.locator('app-all-recipes app-card-recipes .card');
    await expect(cards.first()).toBeVisible();
    const m = await page.evaluate(() => {
      const els = [...document.querySelectorAll('app-all-recipes app-card-recipes .card')];
      const rects = els.map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0);
      const gears = [...document.querySelectorAll('app-navbar header lucide-icon[name="settings"]')]
        .filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && getComputedStyle(e).visibility !== 'hidden'; });
      return {
        vw: innerWidth,
        scrollW: document.documentElement.scrollWidth,
        firstLeft: Math.min(...rects.map((r) => r.left)),
        lastRight: Math.max(...rects.map((r) => r.right)),
        cut: rects.filter((r) => r.right > innerWidth + 1 || r.left < -1).length,
        gears: gears.length,
      };
    });
    console.log('RECIPES', width, JSON.stringify(m));
    if (process.env.CC_SHOT) await page.screenshot({ path: process.env.CC_SHOT + '-' + width + '.png' });
    expect(m.cut, 'cartes coupées à ' + width).toBe(0);
    expect(Math.abs(m.firstLeft - (m.vw - m.lastRight)), 'marges symétriques à ' + width).toBeLessThanOrEqual(48);
    expect(m.gears, 'un seul écrou paramètres à ' + width).toBeLessThanOrEqual(1);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/recipes');
  await page.waitForFunction(() => !document.documentElement.classList.contains('cc-launching'));
  await expect(page.locator('app-all-recipes app-card-recipes .card').first()).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});
