'use strict';
const { test, expect } = require('@playwright/test');

function luminance(rgb) {
  const values = rgb.match(/[\d.]+/g).slice(0, 3).map(Number).map((v) => {
    const x = v / 255;
    return x <= .03928 ? x / 12.92 : Math.pow((x + .055) / 1.055, 2.4);
  });
  return .2126 * values[0] + .7152 * values[1] + .0722 * values[2];
}
function contrast(a, b) {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m);
  return (x + .05) / (y + .05);
}

test('footer contrasté, action traduite et nom du logo lisible', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium-mobile', 'mobile ciblé');
  const labels = { fr: 'Cuisine maintenant', en: 'Cook now', es: 'Cocina ahora' };
  for (const [lang, label] of Object.entries(labels)) {
    await page.addInitScript((l) => localStorage.setItem('chefcompass-lang', l), lang);
    await page.goto('/');
    await expect(page.locator('.home-cook-now')).toHaveText(label);
  }

  for (const dark of [false, true]) {
    await page.addInitScript((d) => {
      localStorage.setItem('chefcompass-lang', 'fr');
      localStorage.setItem('chefcompass-dark', d ? '1' : '0');
    }, dark);
    for (const path of ['/', '/recipes', '/community', '/about']) {
      await page.goto(path);
      await page.waitForTimeout(2200);
      const colors = await page.locator('app-footer .content').evaluate((content) => {
        const selectors = ['.footer-social a', '.footer-social small', '.footer p',
          '.footer-link', '.footer-contact', '.about-link', '.settings-toggle'];
        return {
          background: getComputedStyle(content).backgroundColor,
          texts: selectors.map((s) => getComputedStyle(content.querySelector(s)).color),
        };
      });
      for (const color of colors.texts) {
        expect(contrast(color, colors.background), `${path} sombre=${dark} ${color}`).toBeGreaterThan(7);
      }
    }
  }

  await page.goto('/');
  await page.waitForTimeout(2200);
  const logo = await page.locator('app-logo-and-greeting svg').evaluate((svg) => {
    const box = (el) => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; };
    return {
      chef: box(svg.querySelectorAll('.path')[3]),
      s: box(svg.querySelector('.path_s')),
      compass: box(svg.querySelector('.path2')),
    };
  });
  expect(logo.s.x).toBeGreaterThan(logo.chef.x);
  expect(logo.s.x + logo.s.w).toBeLessThan(logo.compass.x + logo.compass.w);
  expect(Math.abs((logo.s.y + logo.s.h) - (logo.compass.y + logo.compass.h))).toBeLessThan(35);
});
