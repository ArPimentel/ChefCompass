// Onglets TEST réservés admin/compte test : Recettes, Favoris, Communauté.
'use strict';
const { test, expect } = require('@playwright/test');

const cors = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS', 'access-control-allow-headers': 'authorization,content-type' };
const fulfill = (r, json) => r.request().method() === 'OPTIONS'
  ? r.fulfill({ status: 204, headers: cors }) : r.fulfill({ json, headers: cors });
const recipe = (id, name, isTestRecipe) => ({
  id, recipe_id: id, recipe_name: name, description: 'Recette de contrôle complète.',
  recipe_type: 'MainDishes', country_of_origin: 'France', prep_time: 10, cook_time: 20,
  servings: 4, price: 8, ingredients: ['Farine: 200 g'], steps: ['Mélanger puis cuire.'],
  moderationStatus: 'approved', isTestRecipe, ownerId: isTestRecipe ? 'test-user' : 'real-user',
  author: isTestRecipe ? 'Testeur TEST' : 'Chef Réel',
});
const profile = (id, firstName, isTestProfile) => ({
  id, firstName, lastName: isTestProfile ? 'TEST' : 'Réel', role: 'user',
  moderationStatus: 'approved', profilePaused: false, online: false, isTestProfile,
  bio: 'Profil de contrôle avec une biographie suffisamment longue pour être visible.',
  specialties: ['Cuisine'], photo: null,
});

test('onglets recettes, favoris et profils TEST seulement pour compte test', async ({ page }) => {
  const user = { id: 'test-user', firstName: 'Testeur', lastName: 'TEST', role: 'user', moderationStatus: 'approved', isTestProfile: true };
  await page.addInitScript((u) => {
    localStorage.setItem('chefcompass-lang', 'fr');
    localStorage.setItem('chefcompass-token', 'jeton-test');
    localStorage.setItem('chefcompass-user', JSON.stringify(u));
  }, user);
  await page.route(/onrender\.com\/auth\/session$/, (r) => fulfill(r, { ok: true, user }));
  await page.route(/onrender\.com\/profile$/, (r) => fulfill(r, { ...user, bio: 'Profil test de contrôle suffisamment long.', specialties: ['Cuisine'], verified: true }));
  await page.route(/onrender\.com\/notifications$/, (r) => fulfill(r, { unreadCount: 0, notifications: [], preferences: { mutedCategories: [], soundEnabled: false } }));
  await page.route(/onrender\.com\/conversations$/, (r) => fulfill(r, []));
  await page.route(/onrender\.com\/recipes\/mine$/, (r) => fulfill(r, []));
  await page.route(/onrender\.com\/favorites$/, (r) => fulfill(r, ['101', '102']));
  await page.route(/onrender\.com\/community\/profiles/, (r) => fulfill(r, {
    profiles: [profile('real-user', 'Chef', false), profile('test-user', 'Testeur', true)],
    total: 2, limit: 20, offset: 0, hasMore: false,
  }));
  await page.route(/onrender\.com\/recipes$/, (r) => fulfill(r, [
    recipe('101', 'Plat Réel Contrôle', false),
    recipe('102', 'Plat Test Contrôle', true),
  ]));

  await page.goto('/recipes');
  await expect(page.getByRole('button', { name: 'Recettes réelles' })).toBeVisible();
  await expect(page.getByText('Plat Réel Contrôle')).toBeVisible();
  await expect(page.getByText('Plat Test Contrôle')).toHaveCount(0);
  await page.getByRole('button', { name: 'Recettes test' }).click();
  await expect(page.getByText('Plat Test Contrôle')).toBeVisible();
  await expect(page.getByText('TEST', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('Plat Réel Contrôle')).toHaveCount(0);

  await page.goto('/favourites');
  await expect(page.getByRole('button', { name: 'Recettes test' })).toBeVisible();
  await expect(page.getByText('Plat Réel Contrôle')).toBeVisible();
  await page.getByRole('button', { name: 'Recettes test' }).click();
  await expect(page.getByText('Plat Test Contrôle')).toBeVisible();
  await expect(page.getByText('Plat Réel Contrôle')).toHaveCount(0);

  await page.goto('/community');
  await expect(page.getByRole('button', { name: 'Profils test' })).toBeVisible();
  await expect(page.getByText('Chef Réel', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Profils test' }).click();
  await expect(page.getByText('Testeur TEST', { exact: true })).toBeVisible();
  await expect(page.getByText('TEST', { exact: true }).first()).toBeVisible();
});

test('public réel : aucun onglet TEST', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('chefcompass-lang', 'fr'));
  await page.route(/onrender\.com\/community\/profiles/, (r) => fulfill(r, { profiles: [profile('real-user', 'Chef', false)], total: 1, limit: 20, offset: 0, hasMore: false }));
  await page.route(/onrender\.com\/recipes$/, (r) => fulfill(r, [recipe('101', 'Plat Réel Contrôle', false)]));
  await page.goto('/recipes');
  await expect(page.getByText('Plat Réel Contrôle')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Recettes test' })).toHaveCount(0);
  await page.goto('/community');
  await expect(page.getByRole('button', { name: 'Profils test' })).toHaveCount(0);
});
