'use strict';
const { test, expect } = require('@playwright/test');

// Arturo 2026-12-26 : ordinateur grand écran 2560×1080 + réseaux sociaux.
// Géométrie vérifiée en vrai navigateur : colonne 1680, bannières pleine
// colonne, un seul accès filtres près de la recherche, logo + nom,
// carte invité centrée, Instagram/Facebook footer + À propos.
async function open(page, path, width, height, dark) {
  await page.setViewportSize({ width, height });
  await page.addInitScript((d) => {
    localStorage.setItem('chefcompass-lang', 'fr');
    localStorage.setItem('chefcompass-dark', d ? '1' : '0');
  }, dark);
  await page.goto(path);
  await page.waitForTimeout(900);
}
async function box(page, selector) {
  const el = page.locator(selector).first();
  await expect(el).toBeVisible();
  return el.boundingBox();
}

test('grand écran 2560/1440 clair/sombre + mobile 390 intact', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium-desktop', 'viewport piloté par le test');
  for (const dark of [true, false]) {
    // Recettes 2560 : bannière = colonne 1680, titre entier, pas de
    // bouton Filtrer isolé, accès filtres unique près de la recherche.
    await open(page, '/recipes', 2560, 1080, dark);
    const banner = await box(page, 'app-all-recipes section.taste-banner');
    expect(Math.round(banner.width)).toBe(1680);
    expect(Math.abs(banner.x + banner.width / 2 - 1275)).toBeLessThan(4); // centré, scrollbar comprise
    const question = page.locator('.taste-question');
    await expect(question).toContainText('envie de quoi');
    const qBox = await question.boundingBox();
    expect(qBox.height).toBeLessThan(120); // « ? » jamais seul sur sa ligne géante
    await expect(page.locator('app-all-recipes .creation-filters__open')).toBeHidden();
    await expect(page.locator('header .search_burger--button')).toBeVisible();
    const brand = await box(page, 'header .brand-name');
    expect(brand.width).toBeGreaterThan(120);
    const logoSrc = await page.locator('header .nav-logo').getAttribute('src');
    expect(logoSrc).toContain('transparent');
    await page.screenshot({ path: `test-results/grand-ecran-recettes-${dark ? 'sombre' : 'clair'}.png` });

    // Communauté 2560 : hero pleine colonne, stats sans démo, invité centré.
    await open(page, '/community', 2560, 1080, dark);
    const hero = await box(page, 'app-community .community_hero');
    expect(Math.round(hero.width)).toBe(1680);
    await expect(page.locator('.community_stats li:visible')).toHaveCount(3);
    const gate = await box(page, 'app-community .guest-gate');
    expect(Math.round(gate.width)).toBe(920);
    expect(Math.abs(gate.x + gate.width / 2 - 1275)).toBeLessThan(4);
    const tabs = await box(page, 'app-community .community_tabs');
    expect(Math.abs(tabs.x + tabs.width / 2 - 1275)).toBeLessThan(4);
    await page.screenshot({ path: `test-results/grand-ecran-communaute-${dark ? 'sombre' : 'clair'}.png` });

    // Fiche recette : bannière image + titre recette, aucun slogan.
    await open(page, '/recipes/guacamole', 2560, 1080, dark);
    const detail = page.locator('app-single-recipe .page-banner--detail');
    await expect(detail).toBeVisible();
    await expect(page.locator('h1.title')).toContainText(/guacamole/i);
    await expect(detail).not.toContainText('assiette qui reste');
    const detailBox = await detail.boundingBox();
    expect(Math.round(detailBox.width)).toBe(1680);
    const commentGate = await box(page, 'app-single-recipe .comment_guest-gate');
    expect(Math.round(commentGate.width)).toBe(920);
    expect(Math.abs(commentGate.x + commentGate.width / 2 - 1275)).toBeLessThan(4);

    // Accueil : logo + nom + Cook now espacé.
    await open(page, '/', 2560, 1080, dark);
    await expect(page.locator('header .brand-name')).toBeVisible();
    const cook = await box(page, 'header .home-cook-now');
    const name = await box(page, 'header .brand-name');
    expect(cook.x - (name.x + name.width)).toBeGreaterThanOrEqual(12);
  }

  // 1440 : colonne = écran - marges, bannière pleine colonne.
  await open(page, '/recipes', 1440, 900, true);
  const banner1440 = await box(page, 'app-all-recipes section.taste-banner');
  expect(Math.round(banner1440.width)).toBe(1344);
  await expect(page.locator('app-all-recipes .creation-filters__open')).toBeHidden();

  // Mobile 390 intact : bouton Filtrer page visible, réseaux footer visibles.
  await open(page, '/recipes', 390, 844, true);
  await expect(page.locator('app-all-recipes .creation-filters__open')).toBeVisible();
  await page.locator('footer .footer-mobile-icons').scrollIntoViewIfNeeded();
  await expect(page.locator('footer .footer-mobile-icons a[href*="instagram.com/chefscompass.lille"]')).toBeVisible();
  await expect(page.locator('footer .footer-mobile-icons a[href*="facebook.com/profile.php?id=61598260462452"]')).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});

test('réseaux sociaux footer + À propos, nouvel onglet', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium-desktop', 'viewport piloté par le test');
  await open(page, '/about', 2560, 1080, true);
  for (const scope of ['footer .content .footer-social', '.about-social']) {
    const insta = page.locator(`${scope} a[href="https://www.instagram.com/chefscompass.lille"]`);
    const fb = page.locator(`${scope} a[href="https://www.facebook.com/profile.php?id=61598260462452"]`);
    await expect(insta).toBeVisible();
    await expect(fb).toBeVisible();
    await expect(insta).toHaveAttribute('target', '_blank');
    await expect(insta).toHaveAttribute('rel', /noopener/);
    await expect(fb).toHaveAttribute('target', '_blank');
    await expect(fb).toHaveAttribute('rel', /noopener/);
    await expect(insta).toContainText('@chefscompass.lille');
  }
  await expect(page.locator('.about-social h2')).toContainText('Suivre Chefs’ Compass');
  await page.screenshot({ path: 'test-results/grand-ecran-a-propos-sombre.png', fullPage: true });
});

test('partage liste de courses : portions, quantités, lien ancre, cases conservées', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium-desktop', 'viewport piloté par le test');
  const user = { id: 'u-test', firstName: 'Test', role: 'member', moderationStatus: 'approved' };
  for (const [width, height] of [[2560, 1080], [390, 844]]) {
    await page.setViewportSize({ width, height });
    await page.addInitScript((u) => {
      localStorage.setItem('chefcompass-token', 'jeton-test');
      localStorage.setItem('chefcompass-user', JSON.stringify(u));
      localStorage.setItem('chefcompass-lang', 'fr');
      // Desktop sans partage natif : le repli copie doit prendre le relais.
      Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
      window.__copied = '';
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText: async (t) => { window.__copied = t; } }, configurable: true,
      });
    }, user);
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET,POST,OPTIONS', 'access-control-allow-headers': 'authorization,content-type' };
    await page.route(/\/auth\/session$/, (r) => r.fulfill({ json: { user }, headers: cors }));
    await page.goto('/recipes/guacamole');
    const plus = page.getByRole('button', { name: /Augmenter|Increase/ });
    await plus.scrollIntoViewIfNeeded();
    const before = Number(await page.locator('.servings-control strong').innerText());
    await plus.click(); await plus.click();
    await expect(page.locator('.servings-control strong')).toHaveText(String(before + 2));
    // Case ingrédient cochée, conservée après navigation.
    const firstBox = page.locator('.ingredients-checklist input[type="checkbox"]').first();
    await firstBox.check();
    await page.getByRole('button', { name: 'Partager la liste de courses' }).click();
    await expect(page.locator('.ingredients-share-feedback')).toContainText('Copié');
    const copied = await page.evaluate(() => window.__copied);
    expect(copied).toContain(`(${before + 2} portions)`);
    expect(copied).toContain(`?portions=${before + 2}#ingredients`);
    expect(copied).toMatch(/- .+ : /); // quantités recalculées dans le texte
    // Navigation aller-retour : case toujours cochée.
    await page.goto('/recipes');
    await page.goto('/recipes/guacamole');
    await expect(page.locator('.ingredients-checklist input[type="checkbox"]').first()).toBeChecked();
    // Lien partagé : portions appliquées + chute pile sur les ingrédients.
    await page.goto(`/recipes/guacamole?portions=${before + 2}#ingredients`);
    await expect(page.locator('.servings-control strong')).toHaveText(String(before + 2));
    await page.waitForTimeout(700);
    const top = await page.evaluate(() => document.getElementById('ingredients').getBoundingClientRect().top);
    expect(top).toBeGreaterThanOrEqual(60);
    expect(top).toBeLessThan(220);
    await page.unrouteAll({ behavior: 'wait' }).catch(() => {});
  }
});
