'use strict';
const { test, expect } = require('@playwright/test');

test('empêcher la sélection du texte interface et garder les champs', async ({ page }) => {
  await page.goto('/contact');
  await expect(page.locator('#cc-launch')).toHaveCount(0, { timeout: 15000 });
  const heading = page.getByRole('heading', { name: 'Contactez-nous' });
  await expect(heading).toBeVisible();
  expect(await heading.evaluate((el) => getComputedStyle(el).userSelect)).toBe('none');
  const message = page.locator('#contact-message');
  expect(await message.evaluate((el) => getComputedStyle(el).userSelect)).toBe('text');
  await message.fill('Texte modifiable');
  await expect(message).toHaveValue('Texte modifiable');
});
