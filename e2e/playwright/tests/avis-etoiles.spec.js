// Étoiles note + suppression commentaire (mock API) : tap 44px sans
// overlay, confirmation en ligne, suppression réelle côté front.
'use strict';
const { test, expect } = require('@playwright/test');
test('fiche recette : étoiles tappables, commentaire supprimable', async ({ page }) => {
  const user = { id: 'u-test', firstName: 'Test', role: 'member', moderationStatus: 'approved' };
  await page.addInitScript((u) => {
    localStorage.setItem('chefcompass-token', 'jeton-test');
    localStorage.setItem('chefcompass-user', JSON.stringify(u));
    localStorage.setItem('chefcompass-lang', 'fr');
  }, user);
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS', 'access-control-allow-headers': 'authorization,content-type' };
  const fulfill = (r, json) => r.request().method() === 'OPTIONS' ? r.fulfill({ status: 204, headers: cors }) : r.fulfill({ json, headers: cors });
  await page.route(/\/auth\/session$/, (r) => fulfill(r, { user }));
  await page.route(/\/recipes\/[^/]+\/comments$/, (r) => fulfill(r, [
    { id: 'c1', userId: 'u-test', authorName: 'Test', content: 'Mon commentaire test', rating: 0, date: new Date().toISOString() },
  ]));
  let deleted = false; let ratingDeleted = false;
  await page.route(/\/recipes\/[^/]+\/rating$/, (r) => { ratingDeleted = r.request().method() === 'DELETE'; return fulfill(r, { ok: true, deletedRating: ratingDeleted, ratingSummary: { average: ratingDeleted ? 0 : 4, count: ratingDeleted ? 0 : 1, myRating: ratingDeleted ? 0 : 4 } }); });
  await page.route(/\/comments\/c1$/, (r) => { deleted = r.request().method() === 'DELETE'; return fulfill(r, { ok: true, deleted: 'c1', ratingSummary: { average: 0, count: 0, myRating: 0 } }); });
  await page.goto('/recipes');
  const card = page.locator('app-card-recipes .card_link').first();
  await expect(card).toBeVisible();
  await card.click();
  const stars = page.locator('.recipe_comments--star-btn');
  await expect(stars).toHaveCount(5);
  await stars.nth(3).scrollIntoViewIfNeeded(); await page.waitForTimeout(300);
  const box = await stars.nth(3).boundingBox();
  expect(box.width).toBeGreaterThanOrEqual(44); expect(box.height).toBeGreaterThanOrEqual(44);
  const hit = await stars.nth(3).evaluate((el) => { const b = el.getBoundingClientRect(); const h = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return !!h && (h === el || el.contains(h)); });
  expect(hit, 'aucun overlay sur les étoiles').toBeTruthy();
  await stars.nth(3).click();
  await expect(stars.nth(3)).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByText('Mon commentaire test')).toBeVisible();
  await page.getByRole('button', { name: 'Supprimer ma note', exact: true }).click();
  await expect(page.getByText('Supprimer ma note ?', { exact: true })).toBeVisible();
  const ratingText = await page.locator('.comment_actions__rating').boundingBox();
  const confirmBox = await page.locator('.comment_actions__confirm').boundingBox();
  expect(confirmBox.y).toBeGreaterThanOrEqual(ratingText.y + ratingText.height - 1);
  await page.getByRole('button', { name: 'Oui, supprimer', exact: true }).click();
  await expect(page.locator('.comment_actions__rating')).toHaveCount(0);
  await expect(stars.nth(3)).toHaveAttribute('aria-checked', 'false');
  expect(ratingDeleted).toBeTruthy();
  await page.getByRole('button', { name: 'Supprimer', exact: true }).first().click();
  await page.getByRole('button', { name: /Oui, supprimer|Yes, delete/ }).click();
  await expect(page.getByText('Mon commentaire test')).toHaveCount(0);
  expect(deleted).toBeTruthy();
});
