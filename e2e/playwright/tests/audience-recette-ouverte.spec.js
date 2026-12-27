'use strict';
const { test, expect } = require('@playwright/test');

// Une ouverture par un navigateur de test ne doit jamais gonfler
// le compteur Audience de production.
test('audience : fiche recette ouverte en test non comptée', async ({ page }) => {
  let audienceCalls = 0;
  await page.route(/\/audience\/events$/, async (route) => {
    audienceCalls++;
    await route.fulfill({
      status: 202,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify({ ok: true }),
    });
  });
  await page.goto('/recipes/guacamole');
  await expect(page.locator('h1.title')).toContainText(/guacamole/i);
  await page.waitForTimeout(700);
  expect(audienceCalls).toBe(0);
});
