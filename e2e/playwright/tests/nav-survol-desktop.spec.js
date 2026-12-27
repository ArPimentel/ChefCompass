'use strict';
const { test, expect } = require('@playwright/test');

test('Accueil grand écran : un seul fond au survol, clair et sombre', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium-desktop', 'viewport piloté par le test');
  for (const dark of [false, true]) {
    await page.setViewportSize({ width: 2560, height: 1080 });
    await page.addInitScript((d) => {
      localStorage.setItem('chefcompass-lang', 'fr');
      localStorage.setItem('chefcompass-dark', d ? '1' : '0');
    }, dark);
    await page.goto('/');
    const home = page.locator('header .links_menu .nav-tab--home');
    await expect(home).toBeVisible();
    await expect(home).toHaveClass(/nav-tab--active/);
    await home.hover();
    const styles = await home.evaluate((el) => {
      const parent = getComputedStyle(el);
      const children = [...el.querySelectorAll('*')].map((child) => {
        const style = getComputedStyle(child);
        return { backgroundColor: style.backgroundColor, boxShadow: style.boxShadow };
      });
      return { backgroundColor: parent.backgroundColor, filter: parent.filter, children };
    });
    expect(styles.backgroundColor).not.toBe('rgba(0, 0, 0, 0)');
    expect(styles.filter).toBe('none');
    expect(styles.children.length).toBeGreaterThan(0);
    for (const child of styles.children) {
      expect(child.backgroundColor).toBe('rgba(0, 0, 0, 0)');
      expect(child.boxShadow).toBe('none');
    }
  }

  // Mobile intact : bouton Accueil toujours visible et tactile.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const mobileHome = page.locator('header .links_menu .nav-tab--home');
  await expect(mobileHome).toBeVisible();
  const mobileBox = await mobileHome.boundingBox();
  expect(mobileBox.width).toBeGreaterThan(44);
  expect(mobileBox.height).toBeGreaterThanOrEqual(44);
});
