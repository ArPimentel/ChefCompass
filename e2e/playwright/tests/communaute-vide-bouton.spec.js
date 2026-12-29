'use strict';
const { test, expect } = require('@playwright/test');

// État vide Communauté (capture Arturo, ES) : le bouton orange
// « Ver todas las recetas » chevauchait le texte « compartir una »
// et son libellé orange sur orange était illisible. Le bouton doit
// rester sous le texte, espacé, avec un libellé blanc, dans les
// 3 langues, clair et sombre, mobile et ordinateur.
for (const lang of ['fr', 'en', 'es']) {
  for (const dark of [false, true]) {
    test(`communauté vide ${lang} ${dark ? 'sombre' : 'clair'} : bouton espacé, texte blanc`, async ({ page }) => {
      await page.addInitScript(([l, d]) => {
        localStorage.setItem('chefcompass-lang', l);
        localStorage.setItem('chefcompass-dark', d ? '1' : '0');
      }, [lang, dark]);
      // Aucune création membre : l'état vide s'affiche.
      await page.route('**/assets/data/recipes.json*', (route) =>
        route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
      await page.route('**/api/**', async (route) => {
        const url = route.request().url();
        if (url.includes('/recipes') || url.includes('/profiles') || url.includes('/community')) {
          return route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
        }
        return route.continue();
      });
      await page.goto('/community');
      const empty = page.locator('.community_empty');
      await expect(empty).toBeVisible();
      const btn = empty.locator('.community_filter-reset-btn');
      await expect(btn).toBeVisible();
      const geo = await empty.evaluate((el) => {
        const p = el.querySelector('p').getBoundingClientRect();
        const a = el.querySelector('.community_filter-reset-btn');
        const b = a.getBoundingClientRect();
        const cs = getComputedStyle(a);
        return { pBottom: p.bottom, bTop: b.top, bHeight: b.height, color: cs.color, display: cs.display };
      });
      expect(geo.bTop - geo.pBottom).toBeGreaterThanOrEqual(12);
      expect(geo.bHeight).toBeGreaterThanOrEqual(44);
      expect(geo.color).toBe('rgb(255, 255, 255)');
      expect(['flex', 'inline-flex']).toContain(geo.display);
    });
  }
}
