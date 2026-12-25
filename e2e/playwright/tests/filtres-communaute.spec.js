'use strict';
const { test, expect } = require('@playwright/test');
test('filtres Communauté ordinateur : sélection, appliquer, réinitialiser', async ({ page }) => {
  const vp = page.viewportSize(); test.skip(!vp || vp.width < 641, 'ordinateur seulement');
  await page.goto('/community');
  const open = page.locator('.creation-filters__open');
  await expect(open).toBeVisible(); await open.click();
  const panel = page.locator('.creation-filters__panel');
  await expect(panel).toBeVisible();
  const option = panel.locator('.creation-option').first();
  await expect(option).toBeVisible(); await option.click();
  await expect(option).toHaveAttribute('aria-pressed', 'true');
  await panel.locator('.creation-filters__apply').click();
  await expect(panel).toHaveCount(0);
  await expect(page.locator('.creation-filters__badge')).toHaveText('1');
  await page.locator('.creation-filters__reset').first().click();
  await expect(page.locator('.creation-filters__badge')).toHaveCount(0);
});
