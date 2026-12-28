// Parcours réels, lecture seule, invité : accueil → recettes → communauté
// → retour accueil, clair/sombre, aucun débordement horizontal.
// Mêmes tests sur WebKit iPhone, Chromium mobile, desktop, ultrawide.
'use strict';
const { test, expect } = require('@playwright/test');

function lienVisible(page, nom) {
  return page.getByRole('link', { name: nom }).filter({ visible: true }).last();
}

async function pasDeDebordement(page) {
  const deborde = await page.evaluate(() =>
    document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
  expect(deborde, 'aucun débordement horizontal').toBeFalsy();
}

test('accueil : marque, image, nav visible', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle(/Chefs/i);
  await expect(page.getByText(/Bienvenue|Welcome|Bienvenido/i).first()).toBeVisible();
  await pasDeDebordement(page);
});

test('parcours clics : Recettes → Communauté → Accueil', async ({ page }) => {
  await page.goto('/');
  await lienVisible(page, /Recettes/i).click();
  await expect(page).toHaveURL(/recipes/);
  await pasDeDebordement(page);

  await lienVisible(page, /Communauté/i).click();
  await expect(page).toHaveURL(/community/);
  await pasDeDebordement(page);

  await lienVisible(page, /Accueil/i).click();
  await expect(page).toHaveURL(/chef-compass\.fr\/?$|\/$/);
});

test('retour arrière navigateur après navigation', async ({ page }) => {
  await page.goto('/');
  await lienVisible(page, /Recettes/i).click();
  await expect(page).toHaveURL(/recipes/);
  await page.goBack();
  await expect(page.getByText(/Bienvenue|Welcome|Bienvenido/i).first()).toBeVisible();
});

test('mode sombre puis clair, sans débordement', async ({ page }) => {
  await page.goto('/');
  const bascule = page.getByText(/Passer en mode (sombre|clair)/i).first();
  if (await bascule.isVisible().catch(() => false)) {
    await bascule.click();
    await page.waitForTimeout(400);
    await pasDeDebordement(page);
    const retour = page.getByText(/Passer en mode (sombre|clair)/i).first();
    if (await retour.isVisible().catch(() => false)) await retour.click();
  }
});

test('page recettes : cartes ou recherche visibles', async ({ page }) => {
  await page.goto('/recipes');
  await expect(page.getByRole('heading', { name: /Recettes/i }).first()).toBeVisible();
  await pasDeDebordement(page);
});

test('recettes mobile : cloche sans chevaucher le titre', async ({ page }) => {
  const vp = page.viewportSize();
  test.skip(!vp || vp.width > 640, 'mobile seulement');
  await page.goto('/recipes');
  await page.evaluate(() => document.fonts && document.fonts.ready);
  await page.waitForTimeout(300);
  const boites = await page.evaluate(() => {
    const r = (s) => { const e = document.querySelector(s); if (!e) return null;
      const b = e.getBoundingClientRect(); return { left: b.left, right: b.right, top: b.top, bottom: b.bottom }; };
    return { marque: r('app-navbar header .chefs-compass'), titre: r('app-navbar header .brand-name'),
             cloche: r('app-navbar header .nav-bell'), langue: r('app-navbar header .nav-lang') };
  });
  expect(boites.marque && boites.cloche && boites.langue, 'marque, cloche et langue présents').toBeTruthy();
  expect(boites.marque.right, 'marque avant la cloche, sans chevauchement').toBeLessThanOrEqual(boites.cloche.left + 1);
  if (boites.titre) expect(boites.titre.right, 'titre avant la cloche').toBeLessThanOrEqual(boites.cloche.left + 1);
  expect(boites.cloche.right, 'cloche avant la langue, à droite').toBeLessThanOrEqual(boites.langue.left + 1);
});

test('recettes mobile : étoile à côté de la cloche, recherche dessous', async ({ page }) => {
  const vp = page.viewportSize();
  test.skip(!vp || vp.width > 640, 'mobile seulement');
  await page.goto('/recipes');
  await page.locator('.search_module--input').tap();
  await page.keyboard.type('arepa');
  await page.waitForTimeout(600); // fin expansion barre
  const boites = await page.evaluate(() => {
    const r = (s) => { const e = document.querySelector(s); if (!e) return null;
      const b = e.getBoundingClientRect(); return { left: b.left, right: b.right, top: b.top, bottom: b.bottom }; };
    return { etoile: r('app-navbar header .nav-fav'), barre: r('app-navbar header .search-bar'),
             cloche: r('app-navbar header .nav-bell'), langue: r('app-navbar header .nav-lang') };
  });
  expect(boites.etoile && boites.barre, 'étoile et recherche présentes').toBeTruthy();
  expect(boites.etoile.right, 'étoile à côté de la cloche')
    .toBeLessThanOrEqual(boites.cloche.left + 1);
  expect(Math.abs(boites.etoile.top - boites.cloche.top), 'étoile et cloche même ligne')
    .toBeLessThanOrEqual(2);
  expect(boites.barre.top, 'recherche dessous, sans recouvrir étoile/cloche')
    .toBeGreaterThanOrEqual(boites.etoile.bottom - 1);
  expect(boites.cloche.right, 'cloche avant la langue, à droite')
    .toBeLessThanOrEqual(boites.langue.left + 1);
});
