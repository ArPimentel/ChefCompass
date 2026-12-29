'use strict';
const { test, expect } = require('@playwright/test');

// Carte « connexion requise » de /add-recipe (anonyme) : le titre et le
// texte doivent rester lisibles en clair comme en sombre, dans les
// 3 langues, en mobile 390. Contraste mesuré >= 4,5:1.
function luminance([r, g, b]) {
  const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
function ratio(a, b) {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}
const rgb = (s) => s.match(/\d+/g).slice(0, 3).map(Number);

for (const lang of ['fr', 'en', 'es']) {
  for (const dark of [false, true]) {
    test(`ajout recette anonyme ${lang} ${dark ? 'sombre' : 'clair'} : carte lisible mobile 390`, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.addInitScript(([l, d]) => {
        localStorage.setItem('chefcompass-lang', l);
        localStorage.setItem('chefcompass-dark', d ? '1' : '0');
      }, [lang, dark]);
      await page.goto('/add-recipe');
      const card = page.locator('.auth-required');
      await expect(card).toBeVisible();
      const m = await card.evaluate((el) => {
        const cs = getComputedStyle(el);
        return {
          bg: cs.backgroundColor,
          h2: getComputedStyle(el.querySelector('h2')).color,
          p: getComputedStyle(el.querySelector('p')).color,
          width: el.getBoundingClientRect().width,
        };
      });
      if (process.env.CC_CAPTURE_DIR && lang === 'es') {
        await page.waitForTimeout(3200); // écran de lancement retiré
        await card.scrollIntoViewIfNeeded();
        await page.screenshot({ path: `${process.env.CC_CAPTURE_DIR}/ajout-recette-${dark ? 'sombre' : 'clair'}-390.png` });
      }
      expect(ratio(rgb(m.h2), rgb(m.bg))).toBeGreaterThanOrEqual(4.5);
      expect(ratio(rgb(m.p), rgb(m.bg))).toBeGreaterThanOrEqual(4.5);
      expect(m.width).toBeLessThanOrEqual(390);
    });
  }
}
