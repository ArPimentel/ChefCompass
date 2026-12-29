'use strict';
const { test, expect } = require('@playwright/test');

// Fiche recette : Éditer/Supprimer seulement connecté ET propriétaire.
// En invité, la navigation dit « Se connecter » et aucun bouton
// d'édition ne doit apparaître, même si la recette est locale.
const recipe = {
  id: 987654, recipeName: 'Pabellon test', recipeSlug: 'pabellon-test',
  category: { categoryName: 'Main dish' }, country: { countryName: 'Venezuela' },
  prepTime: 30, cookTime: 60, price: 0, servings: 4, imageUrl: '',
  description: 'Recette de test.', allergens: [], diets: [],
  steps: [{ stepNumber: 1, description: 'Cuire.' }],
  ingredientRecipes: [], author: 'Camille Martin', ownerId: 'u-owner',
};
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS', 'access-control-allow-headers': 'authorization,content-type' };

async function open(page, lang, user) {
  await page.addInitScript(([l, r, u]) => {
    localStorage.setItem('chefcompass-lang', l);
    localStorage.setItem('chefcompass-local-recipes', JSON.stringify([r]));
    if (u) {
      localStorage.setItem('chefcompass-token', 'jeton-test');
      localStorage.setItem('chefcompass-user', JSON.stringify(u));
    }
  }, [lang, recipe, user]);
  await page.route('**/assets/data/recipes.json*', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
  await page.route(/\/auth\/session$/, (route) => route.request().method() === 'OPTIONS'
    ? route.fulfill({ status: 204, headers: cors })
    : route.fulfill({ json: { ok: true, user }, headers: cors }));
  await page.route(/\/notifications$/, (route) => route.fulfill({ json: { unreadCount: 0, notifications: [] }, headers: cors }));
  await page.goto('/recipes/pabellon-test');
  await expect(page.locator('h1.title')).toBeVisible();
}

for (const lang of ['fr', 'en', 'es']) {
  test(`recette ${lang} invité : aucun Éditer/Supprimer, nav Se connecter`, async ({ page }) => {
    await open(page, lang, null);
    await expect(page.locator('.recipe_own-actions')).toHaveCount(0);
    await expect(page.locator('.nav-tab--login')).toHaveCount(1);
  });
  test(`recette ${lang} propriétaire connecté : Éditer/Supprimer visibles`, async ({ page }) => {
    await open(page, lang, { id: 'u-owner', firstName: 'Camille', lastName: 'Martin', role: 'member', moderationStatus: 'approved' });
    await expect(page.locator('.recipe_edit-btn')).toBeVisible();
    await expect(page.locator('.recipe_delete-btn')).toBeVisible();
    await expect(page.locator('.nav-tab--login')).toHaveCount(0);
  });
  test(`recette ${lang} autre membre connecté : aucun Éditer/Supprimer`, async ({ page }) => {
    await open(page, lang, { id: 'u-autre', firstName: 'Alex', lastName: 'Test', role: 'member', moderationStatus: 'approved' });
    await expect(page.locator('.recipe_own-actions')).toHaveCount(0);
    await expect(page.locator('.nav-tab--login')).toHaveCount(0);
  });
}
