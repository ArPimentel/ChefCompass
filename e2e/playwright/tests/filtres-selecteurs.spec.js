// Sélecteurs de filtres personnalisés (plus de menu natif gris) :
// Recettes + Favoris, mobile 390/412 clair/sombre, retour Android.
'use strict';
const { test, expect } = require('@playwright/test');

async function noHorizontalOverflow(page) {
  const overflow = await page.evaluate(() =>
    Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(1);
}

for (const width of [390, 412]) for (const dark of [false, true]) test(`filtres Recettes et Favoris ${width}px ${dark ? 'sombre' : 'clair'} : sélecteurs Chefs’ Compass, retour en deux temps`, async ({ page }) => {
  const vp = page.viewportSize();
  test.skip(!vp || vp.width > 900, 'mobile seulement');

  await page.goto('/');
  const res = await page.request.get('/assets/data/recipes.json');
  const data = await res.json();
  const list = Array.isArray(data) ? data : (data.recipes || []);
  const appetizer = list.find((x) => x.recipe_type === 'Appetizer');
  const main = list.find((x) => x.recipe_type === 'MainDish');
  await page.evaluate((ids) => {
    localStorage.setItem('chefcompass-favorites-guest', JSON.stringify(ids));
    localStorage.setItem('chefcompass-lang', 'fr');
  }, [appetizer.recipe_id, main.recipe_id]);

  {
    {
      await page.setViewportSize({ width, height: 844 });
      await page.goto('/recipes');
      await page.evaluate((isDark) => {
        localStorage.setItem('chefcompass-dark', isDark ? '1' : '0');
        localStorage.setItem('chefcompass-lang', 'fr');
      }, dark);
      await page.reload();

      await page.locator('.search_burger--button').click();
      const panel = page.locator('.search_burger--nav');
      await expect(panel).toBeVisible();
      await expect(panel.locator('select')).toHaveCount(0);
      await expect(panel.locator('app-filter-select')).toHaveCount(7);
      await expect(panel.locator('.filters_clear')).toHaveText('Tout effacer');
      await expect(panel).not.toContainText('Tout —');
      const trigger = panel.locator('app-filter-select').nth(3).locator('.cc-select__trigger');
      await expect(trigger).toContainText('Temps maximum');
      await expect(trigger).toContainText('Tout');
      expect((await trigger.boundingBox()).height).toBeGreaterThanOrEqual(44);

      await trigger.click();
      const option = panel.locator('.cc-select__option', { hasText: 'Jusqu’à 30 min' });
      await expect(option).toBeVisible();
      expect((await option.boundingBox()).height).toBeGreaterThanOrEqual(44);
      await option.click();
      await expect(panel.locator('.cc-select__list')).toHaveCount(0);
      await expect(panel.locator('.filters_count')).toHaveText('1');
      await noHorizontalOverflow(page);

      // Retour Android : d'abord la liste, ensuite le panneau.
      await trigger.click();
      await expect(panel.locator('.cc-select__list')).toBeVisible();
      await page.goBack();
      await expect(panel.locator('.cc-select__list')).toHaveCount(0);
      await expect(panel).toBeVisible();
      await page.goBack();
      await expect(panel).toHaveCount(0);
      await expect(page).toHaveURL(/\/recipes$/);

      // Favoris : bouton visible à côté de la recherche + vrais filtres.
      await page.goto('/favourites');
      const search = page.locator('.favorites-search');
      const open = page.locator('.favorites-filters__open');
      await expect(search).toBeVisible();
      await expect(open).toBeVisible();
      const searchBox = await search.boundingBox();
      const openBox = await open.boundingBox();
      expect(Math.abs(searchBox.y - openBox.y)).toBeLessThan(4);
      expect(openBox.height).toBeGreaterThanOrEqual(44);
      await expect(page.locator('.allrecipes--title', { hasText: 'Entrées' })).toBeVisible();

      await open.click();
      const favPanel = page.locator('.favorites-filters__panel');
      await expect(favPanel).toBeVisible();
      await expect(favPanel.locator('select')).toHaveCount(0);
      await expect(favPanel.locator('app-filter-select')).toHaveCount(5);
      await expect(favPanel.locator('.favorites-filters__clear')).toHaveText('Tout effacer');
      await favPanel.locator('app-filter-select').first().locator('.cc-select__trigger').click();
      await favPanel.locator('.cc-select__option', { hasText: 'Entrées' }).click();
      await expect(favPanel.locator('.favorites-filters__apply')).toContainText('(1)');
      await favPanel.locator('.favorites-filters__apply').click();
      await expect(favPanel).toHaveCount(0);
      await expect(open.locator('.favorites-filters__badge')).toHaveText('1');
      await expect(page.locator('app-favorites app-card-recipes')).toHaveCount(1);
      await noHorizontalOverflow(page);

      await open.click();
      await favPanel.locator('.favorites-filters__clear').click();
      await expect(favPanel.locator('.favorites-filters__apply')).not.toContainText('(1)');
      await favPanel.locator('.favorites-filters__apply').click();
      await expect(open.locator('.favorites-filters__badge')).toHaveCount(0);
    }
  }
});

test('filtres Recettes ordinateur : sélecteurs personnalisés sans débordement', async ({ page }) => {
  const vp = page.viewportSize();
  test.skip(!vp || vp.width < 641, 'ordinateur seulement');
  await page.goto('/recipes');
  await page.locator('.search_burger--button').click();
  const panel = page.locator('.search_burger--nav');
  await expect(panel).toBeVisible();
  await expect(panel.locator('select')).toHaveCount(0);
  await expect(panel.locator('app-filter-select')).toHaveCount(7);
  await panel.locator('app-filter-select').nth(3).locator('.cc-select__trigger').click();
  await expect(panel.locator('.cc-select__list')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(panel.locator('.cc-select__list')).toHaveCount(0);
  await expect(panel).toBeVisible();
  await noHorizontalOverflow(page);
});
