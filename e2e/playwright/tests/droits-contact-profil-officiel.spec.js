'use strict';
const { test, expect } = require('@playwright/test');

// Droits membre selon approbation, profil officiel sans demande de
// connexion, lien Contactez-nous dans le footer.
async function setup(page, user, lang, dark) {
  await page.setViewportSize({ width: 412, height: 915 });
  await page.addInitScript(({ u, l, d }) => {
    localStorage.setItem('chefcompass-token', 'jeton-test');
    localStorage.setItem('chefcompass-user', JSON.stringify(u));
    localStorage.setItem('chefcompass-lang', l);
    localStorage.setItem('chefcompass-dark', d ? '1' : '0');
  }, { u: user, l: lang, d: dark });
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS', 'access-control-allow-headers': 'authorization,content-type' };
  const fulfill = (r, json) => r.request().method() === 'OPTIONS'
    ? r.fulfill({ status: 204, headers: cors })
    : r.fulfill({ json, headers: cors });
  await page.route(/\/auth\/session$/, (r) => fulfill(r, { ok: true, user }));
  await page.route(/\/profile$/, (r) => fulfill(r, { ...user, bio: 'Une bio de membre suffisamment longue.', specialties: ['Cuisine maison'], verified: true }));
  await page.route(/\/community\/profiles/, (r) => fulfill(r, { profiles: [], total: 0, hasMore: false }));
  await page.route(/\/conversations$/, (r) => fulfill(r, []));
  await page.route(/\/notifications$/, (r) => fulfill(r, { unreadCount: 0, notifications: [], preferences: { mutedCategories: [], soundEnabled: false } }));
  await page.route(/\/recipes\/[^/]+\/comments$/, (r) => fulfill(r, []));
  await page.route(/\/favorites$/, (r) => fulfill(r, []));
}

async function openFirstRecipe(page) {
  await page.goto('/recipes');
  await expect(page.locator('#cc-launch')).toHaveCount(0, { timeout: 15000 });
  const card = page.locator('app-card-recipes .card_link').first();
  await expect(card).toBeVisible();
  await card.click();
  await expect(page.locator('.recipe_comments')).toBeVisible();
}

test('membre approuvé : commenter et noter, profil officiel sans connexion, contact footer', async ({ page }) => {
  const user = { id: 'u-approved', email: 'approved@example.com', firstName: 'Test', lastName: 'Membre', role: 'user', moderationStatus: 'approved' };
  await setup(page, user, 'fr', true);
  await openFirstRecipe(page);
  await expect(page.locator('.recipe_comments--star-btn')).toHaveCount(5);
  await expect(page.locator('#comment')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Publier mon commentaire' })).toBeVisible();

  await page.goto('/profile/Chefs%E2%80%99%20Compass');
  await expect(page.locator('#cc-launch')).toHaveCount(0, { timeout: 15000 });
  await expect(page.getByText('Profil officiel')).toBeVisible();
  await expect(page.locator('.profile_connect-btn')).toHaveCount(0);
  await expect(page.getByText(/Se connecter avec Chefs/)).toHaveCount(0);

  const contact = page.locator('app-footer .footer-contact:visible');
  await contact.scrollIntoViewIfNeeded();
  await expect(contact).toBeVisible();
  await expect(contact).toHaveAttribute('href', '/contact');
  await expect(contact).toHaveAttribute('aria-label', 'Contactez-nous');
  const box = await contact.boundingBox();
  expect(box.height).toBeGreaterThanOrEqual(44);
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(413);
});

test('membre en attente : droits verrouillés clairement, contact en anglais', async ({ page }) => {
  const user = { id: 'u-pending', email: 'pending@example.com', firstName: 'Test', lastName: 'Pending', role: 'user', moderationStatus: 'pending' };
  await setup(page, user, 'en', false);
  await openFirstRecipe(page);
  await expect(page.locator('.recipe_comments--star-btn')).toHaveCount(0);
  await expect(page.locator('#comment')).toHaveCount(0);
  await expect(page.getByText(/awaiting approval: comments unlock/)).toBeVisible();
  const contact = page.locator('app-footer .footer-contact:visible');
  await contact.scrollIntoViewIfNeeded();
  await expect(contact).toHaveAttribute('aria-label', 'Contact us');
});

test('admin test : commentaire et note invisibles non comptés, contact en espagnol', async ({ page }) => {
  const user = { id: 'u-admin', email: 'admin@example.com', firstName: 'Chefs’', lastName: 'Compass', role: 'admin', moderationStatus: 'approved' };
  await setup(page, user, 'es', true);
  await openFirstRecipe(page);
  await expect(page.locator('.recipe_comments--star-btn')).toHaveCount(5);
  await expect(page.locator('#comment')).toBeVisible();
  await expect(page.getByText(/Prueba admin|Test admin/)).toBeVisible();
  const contact = page.locator('app-footer .footer-contact:visible');
  await contact.scrollIntoViewIfNeeded();
  await expect(contact).toHaveAttribute('aria-label', 'Contáctanos');
});
