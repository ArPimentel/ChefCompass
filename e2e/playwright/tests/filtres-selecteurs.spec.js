// Sélecteurs de filtres personnalisés (plus de menu natif gris) :
// Recettes + Favoris, mobile 390/412 clair/sombre, retour Android.
'use strict';
const { test, expect } = require('@playwright/test');

async function tapCenter(page, locator) {
  await locator.scrollIntoViewIfNeeded();
  const box = await locator.boundingBox();
  expect(box, 'zone tactile visible').not.toBeNull();
  expect(box.height).toBeGreaterThanOrEqual(44);
  const hit = await locator.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    const top = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
    return !!top && (top === element || element.contains(top));
  });
  expect(hit, 'centre réellement touchable, sans couche dessus').toBe(true);
  if (await page.evaluate(() => navigator.maxTouchPoints > 0)) {
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  } else {
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  }
}

async function scrollOptionIntoList(page, option) {
  await option.evaluate((element) => {
    const list = element.closest('.cc-select__list');
    list.scrollTop = Math.max(0, element.offsetTop - 96);
  });
  await page.waitForTimeout(120);
}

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
      // Pays : taps réels, multi-choix et option atteinte après scroll.
      const country = panel.locator('app-filter-select').nth(0);
      await tapCenter(page, country.locator('.cc-select__trigger'));
      const afghanistan = country.locator('.cc-select__option', { hasText: 'Afghanistan' });
      await tapCenter(page, afghanistan);
      await expect(country.locator('.cc-select__list')).toBeVisible();
      await expect(afghanistan).toHaveAttribute('aria-selected', 'true');
      await expect(panel.locator('.filters_count')).toHaveText('1');
      await country.locator('.cc-select__list').evaluate((list) => { list.scrollTop += 480; });
      await page.waitForTimeout(150);
      await expect(panel.locator('.filters_count')).toHaveText('1');
      const france = country.locator('.cc-select__option', { hasText: /^France✓?$/ });
      await scrollOptionIntoList(page, france);
      await tapCenter(page, france);
      await expect(france).toHaveAttribute('aria-selected', 'true');
      await expect(panel.locator('.filters_count')).toHaveText('2');
      await page.goBack();
      await expect(country.locator('.cc-select__list')).toHaveCount(0);
      await expect(panel).toBeVisible();

      // Allergènes et Régimes : même sélection tactile multi-choix.
      const allergens = panel.locator('app-filter-select').nth(1);
      await tapCenter(page, allergens.locator('.cc-select__trigger'));
      await tapCenter(page, allergens.locator('.cc-select__option', { hasText: 'Produits laitiers' }));
      await tapCenter(page, allergens.locator('.cc-select__option', { hasText: /^Gluten$/ }));
      await expect(panel.locator('.filters_count')).toHaveText('4');
      await page.goBack();
      await expect(allergens.locator('.cc-select__list')).toHaveCount(0);
      await expect(panel).toBeVisible();

      const diets = panel.locator('app-filter-select').nth(2);
      await tapCenter(page, diets.locator('.cc-select__trigger'));
      await tapCenter(page, diets.locator('.cc-select__option', { hasText: /^végan$/ }));
      await tapCenter(page, diets.locator('.cc-select__option', { hasText: /^végétarien$/ }));
      await expect(panel.locator('.filters_count')).toHaveText('6');
      await page.goBack();
      await expect(diets.locator('.cc-select__list')).toHaveCount(0);
      await expect(panel).toBeVisible();

      const trigger = panel.locator('app-filter-select').nth(3).locator('.cc-select__trigger');
      await expect(trigger).toContainText('Temps maximum');
      await expect(trigger).toContainText('Tout');
      expect((await trigger.boundingBox()).height).toBeGreaterThanOrEqual(44);

      await tapCenter(page, trigger);
      const option = panel.locator('.cc-select__option', { hasText: 'Jusqu’à 30 min' });
      await expect(option).toBeVisible();
      await tapCenter(page, option);
      await expect(panel.locator('.cc-select__list')).toHaveCount(0);
      await expect(panel.locator('.filters_count')).toHaveText('7');
      await noHorizontalOverflow(page);

      // Retour Android : d'abord la liste, ensuite le panneau.
      await tapCenter(page, trigger);
      await expect(panel.locator('.cc-select__list')).toBeVisible();
      await page.goBack();
      await expect(panel.locator('.cc-select__list')).toHaveCount(0);
      await expect(panel).toBeVisible();

      // Appliquer : rester sur la liste Recettes filtrée.
      await tapCenter(page, panel.locator('.filters_apply'));
      await expect(panel).toHaveCount(0);
      await expect(page).toHaveURL(/\/recipes$/);
      await expect(page.locator('.search_filter-badge')).toHaveText('7');
      await expect(page.locator('app-all-recipes')).toBeVisible();

      // Rouvrir puis retour : le panneau se ferme sans quitter Recettes.
      await page.locator('.search_burger--button').click();
      await expect(panel).toBeVisible();
      await page.goBack();
      await expect(panel).toHaveCount(0);
      await expect(page).toHaveURL(/\/recipes$/);

      // Favoris : bouton visible à côté de la recherche + vrais filtres.
      await page.goto('/favourites');
      // Attendre la fin de l'écran de lancement : mesurer pendant son
      // fondu laisse la page bouger entre deux boundingBox() séparés.
      await expect(page.locator('#cc-launch')).toHaveCount(0, { timeout: 10000 });
      const search = page.locator('.favorites-search');
      const open = page.locator('.favorites-filters__open');
      await expect(search).toBeVisible();
      await expect(open).toBeVisible();
      // Mesurer les deux boîtes dans le même instant du navigateur :
      // aucun décalage de mise en page ne peut fausser l'écart.
      const measureTools = () => page.evaluate(() => {
        const s = document.querySelector('.favorites-search').getBoundingClientRect();
        const o = document.querySelector('.favorites-filters__open').getBoundingClientRect();
        return { gap: Math.abs(s.y - o.y), openHeight: o.height };
      });
      await expect.poll(async () => (await measureTools()).gap).toBeLessThan(4);
      expect((await measureTools()).openHeight).toBeGreaterThanOrEqual(44);
      await expect(page.locator('.allrecipes--title', { hasText: 'Entrées' })).toBeVisible();

      await open.click();
      const favPanel = page.locator('.favorites-filters__panel');
      await expect(favPanel).toBeVisible();
      // L'ouverture du panneau ne doit pas désaligner la ligne d'outils.
      await expect.poll(async () => (await measureTools()).gap).toBeLessThan(4);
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
  const country = panel.locator('app-filter-select').nth(0);
  await country.locator('.cc-select__trigger').click();
  await country.locator('.cc-select__option', { hasText: 'Afghanistan' }).click();
  await expect(panel.locator('.filters_count')).toHaveText('1');
  await page.keyboard.press('Escape');
  await expect(country.locator('.cc-select__list')).toHaveCount(0);
  await expect(panel).toBeVisible();
  await panel.locator('app-filter-select').nth(3).locator('.cc-select__trigger').click();
  await expect(panel.locator('.cc-select__list')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(panel.locator('.cc-select__list')).toHaveCount(0);
  await expect(panel).toBeVisible();
  await noHorizontalOverflow(page);
});
