// Boucle Compléter mon profil -> Se connecter -> retour vide (2026-12-25).
// Invité sur /mon-profil, connexion mockée pending incomplet : le
// formulaire doit se remplir (prénom/nom), pas de boucle, un seul
// onglet actif, modale fermée après changement de section.
'use strict';
const { test, expect } = require('@playwright/test');

test('compléter mon profil : connexion puis formulaire rempli, pas de boucle', async ({ page }) => {
  const user = { id: 'u-pending', email: 'pending@example.com', firstName: 'Arturo', lastName: 'Pimentel', role: 'member', moderationStatus: 'pending' };
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS', 'access-control-allow-headers': 'authorization,content-type' };
  const fulfill = (r, json) => r.request().method() === 'OPTIONS' ? r.fulfill({ status: 204, headers: cors }) : r.fulfill({ json, headers: cors });
  await page.addInitScript(() => localStorage.setItem('chefcompass-lang', 'fr'));
  await page.route(/\/auth\/login$/, (r) => fulfill(r, { token: 'jeton-test', user }));
  await page.route(/\/auth\/session$/, (r) => fulfill(r, { ok: true, user }));
  await page.route(/\/profile$/, (r) => fulfill(r, { ...user, bio: '', specialties: [], verified: true, hasPassword: false }));
  await page.route(/\/notifications$/, (r) => fulfill(r, { unreadCount: 0, notifications: [], preferences: { mutedCategories: [], soundEnabled: false } }));
  await page.route(/\/recipes\/mine$/, (r) => fulfill(r, []));

  await page.goto('/mon-profil');
  const loginBtn = page.locator('main.my-profile > button.btn--primary').first();
  await expect(loginBtn).toBeVisible();
  await loginBtn.click();

  const modal = page.locator('.modal-dialog');
  await expect(modal.locator('input[type="email"]').first()).toBeVisible();
  await modal.locator('input[type="email"]').first().fill('pending@example.com');
  await modal.locator('input[type="password"]').first().fill('motdepasse-test');
  await modal.locator('button[type="submit"]').first().click();

  // Formulaire rempli, bouton Se connecter disparu : pas de boucle.
  await expect(page.locator('#profile-first-name')).toHaveValue('Arturo', { timeout: 15000 });
  await expect(page.locator('#profile-last-name')).toHaveValue('Pimentel');
  await expect(loginBtn).toHaveCount(0);
  await expect(page.locator('.modal-dialog')).toHaveCount(0);

  // Changement de section : un seul onglet actif, aucune modale.
  await page.goto('/recipes');
  await expect(page.locator('.modal-dialog')).toHaveCount(0);
  const actifs = page.locator('app-navbar .nav-tab--active');
  await expect(actifs).toHaveCount(1);
});
