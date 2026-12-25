// Favoris mobile : swipe horizontal gauche/droite, recette à recette.
// Favoris invités locaux seulement (localStorage), aucun compte, aucune écriture serveur.
'use strict';
const { test, expect } = require('@playwright/test');

test('favoris mobile : swipe gauche puis droite, tap et vertical préservés', async ({ page }) => {
  const vp = page.viewportSize();
  test.skip(!vp || vp.width > 900, 'mobile/tablette tactile seulement');

  await page.goto('/');
  // Deux recettes réelles d'une même catégorie, en favoris invités locaux.
  const res = await page.request.get('/assets/data/recipes.json');
  const data = await res.json();
  const list = Array.isArray(data) ? data : (data.recipes || []);
  const byCat = {};
  for (const x of list) {
    const cat = x.recipe_type || x.category?.categoryName || '';
    (byCat[cat] = byCat[cat] || []).push(x.recipe_id ?? x.id);
  }
  const ids = (Object.values(byCat).find((g) => g.length >= 2) || []).slice(0, 3);
  await page.evaluate((ids) =>
    localStorage.setItem('chefcompass-favorites-guest', JSON.stringify(ids)), ids);
  expect(ids.length, 'au moins deux favoris de test').toBeGreaterThanOrEqual(2);

  await page.goto('/favourites');
  const rail = page.locator('app-favorites .allrecipes_container > .infinite-scroll').first();
  await expect(rail).toBeVisible();
  await expect(rail.locator('app-card-recipes')).toHaveCount(ids.length);
  await rail.scrollIntoViewIfNeeded();

  // Geste réaliste : événements étalés sur plusieurs frames, comme un
  // vrai doigt. L'ancien envoi synchrone des 5 pointermove + pointerup
  // dans le même tick rendait le résultat dépendant de l'ordonnancement
  // rAF (flaky en CI lente : snap perturbé, retry qui dépassait d'une carte).
  const swipe = async (dx, dy) => {
    const start = await rail.evaluate((el) => {
      const link = el.querySelector('app-card-recipes .card_link') ||
                   el.querySelector('app-card-recipes');
      const r = link.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + Math.min(120, r.height / 2) };
    });
    const fire = (type, cx, cy) => page.evaluate(([type, cx, cy]) => {
      const scroller = document.querySelector('app-favorites .allrecipes_container > .infinite-scroll');
      const link = scroller.querySelector('app-card-recipes .card_link') ||
                   scroller.querySelector('app-card-recipes');
      link.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true,
        pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: cx, clientY: cy }));
    }, [type, cx, cy]);
    await fire('pointerdown', start.x, start.y);
    for (let i = 1; i <= 5; i++) {
      await fire('pointermove', start.x + dx * i / 5, start.y + dy * i / 5);
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    }
    await fire('pointerup', start.x + dx, start.y + dy);
  };

  const scrollLeft = () => rail.evaluate((el) => el.scrollLeft);
  const counter = page.locator('app-favorites .carousel-counter').first();
  expect(await scrollLeft()).toBeLessThan(5);

  // Swipe vers la gauche = recette suivante, exactement une carte.
  await swipe(-160, 0);
  await expect.poll(scrollLeft, { timeout: 8000 }).toBeGreaterThan(100);
  await expect(counter).toContainText('2 /', { timeout: 8000 });
  // Attendre la fin du snap avant de mesurer (animation 260 ms).
  await expect.poll(async () => {
    const a = await scrollLeft(); await page.waitForTimeout(150);
    return Math.abs(await scrollLeft() - a);
  }, { timeout: 8000 }).toBeLessThan(2);
  const apresGauche = await scrollLeft();

  // Geste vertical : ne change pas de recette (scroll page libre).
  await swipe(0, -160);
  await page.waitForTimeout(500);
  expect(Math.abs(await scrollLeft() - apresGauche)).toBeLessThan(5);
  await expect(counter).toContainText('2 /');

  // Swipe vers la droite = retour à la recette précédente.
  await swipe(160, 0);
  await expect.poll(scrollLeft, { timeout: 8000 }).toBeLessThan(5);
  await expect(counter).toContainText('1 /', { timeout: 8000 });

  // Tap simple sur la carte = ouverture de la recette.
  await page.waitForTimeout(700); // fin de la suppression du clic post-swipe
  await rail.locator('app-card-recipes .card_link').first().click();
  await expect(page).toHaveURL(/favourites\/.+|recipes\/.+/);
});
