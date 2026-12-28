'use strict';
const { test, expect } = require('@playwright/test');

// Grand écran : actions header espacées avec admin, footer opaque.
const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET,POST,OPTIONS',
  'access-control-allow-headers': 'authorization,content-type',
};
const admin = { id: 'admin-test', firstName: 'Admin', role: 'admin', moderationStatus: 'approved' };

async function open(page, width, height, dark, lang = 'fr') {
  await page.setViewportSize({ width, height });
  await page.addInitScript(({ d, l, u }) => {
    localStorage.setItem('chefcompass-lang', l);
    localStorage.setItem('chefcompass-dark', d ? '1' : '0');
    localStorage.setItem('chefcompass-token', 'jeton-test');
    localStorage.setItem('chefcompass-user', JSON.stringify(u));
  }, { d: dark, l: lang, u: admin });
  await page.route(/\/auth\/session$/, (r) => r.fulfill({ json: { user: admin }, headers: cors }));
  await page.route(/\/notifications(\?.*)?$/, (r) => r.fulfill({ json: [], headers: cors }));
  await page.goto('/');
  await page.waitForTimeout(900);
}

function overlaps(a, b) {
  return a.x < b.x + b.width - 1 && a.x + a.width > b.x + 1 &&
    a.y < b.y + b.height - 1 && a.y + a.height > b.y + 1;
}

test('header admin + footer opaques 1025 à 2560, clair/sombre', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium-desktop', 'viewport piloté par le test');
  test.setTimeout(240_000);

  for (const [width, height] of [[1025, 800], [1440, 900], [1920, 1080], [2560, 1080]]) {
    for (const dark of [false, true]) {
      await open(page, width, height, dark);
      await expect(page.locator('header .home-cook-now')).toHaveText('Cuisine maintenant');

      const selectors = {
        brand: 'header .chefs-compass',
        cook: 'header .home-cook-now',
        links: 'header .links_menu',
        favourites: 'header .nav-fav',
        admin: 'header .nav-admin-gear',
        theme: 'header .nav-theme',
        social: 'header .nav-social',
        bell: 'header .nav-bell',
        lang: 'header .nav-lang',
      };
      const boxes = {};
      for (const [name, selector] of Object.entries(selectors)) {
        const el = page.locator(selector).first();
        if (await el.isVisible().catch(() => false)) boxes[name] = await el.boundingBox();
      }
      for (const name of ['cook', 'links', 'favourites', 'admin', 'theme', 'social', 'bell', 'lang']) {
        expect(boxes[name], `${name} visible ${width}`).toBeTruthy();
        expect(boxes[name].x, `${name} gauche ${width}`).toBeGreaterThanOrEqual(0);
        expect(boxes[name].x + boxes[name].width, `${name} droite ${width}`).toBeLessThanOrEqual(width + 1);
      }
      const order = ['favourites', 'admin', 'theme', 'social', 'bell', 'lang'];
      for (let i = 1; i < order.length; i++) {
        expect(boxes[order[i]].x - (boxes[order[i - 1]].x + boxes[order[i - 1]].width),
          `espace ${order[i - 1]}/${order[i]} ${width} sombre=${dark}`).toBeGreaterThanOrEqual(4);
      }
      const names = Object.keys(boxes);
      for (let i = 0; i < names.length; i++) {
        for (let j = i + 1; j < names.length; j++) {
          expect(overlaps(boxes[names[i]], boxes[names[j]]),
            `${names[i]} / ${names[j]} ${width} sombre=${dark}`).toBe(false);
        }
      }

      const footer = page.locator('app-footer footer .content');
      await footer.scrollIntoViewIfNeeded();
      await expect(footer).toBeVisible();
      for (const text of ['Instagram', 'Facebook', 'Confidentialité', 'Contactez-nous', 'À propos']) {
        await expect(footer).toContainText(text);
      }
      const footerStyle = await footer.evaluate((el) => {
        const s = getComputedStyle(el);
        return { background: s.backgroundColor, color: s.color };
      });
      expect(footerStyle.background).not.toMatch(/rgba\([^)]*,\s*0(?:\.\d+)?\)/);
      expect(footerStyle.background).toBe(dark ? 'rgb(36, 26, 20)' : 'rgb(255, 248, 241)');
      expect(footerStyle.color).toBe(dark ? 'rgb(243, 233, 223)' : 'rgb(59, 42, 32)');
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow).toBeLessThanOrEqual(1);
      await page.unrouteAll({ behavior: 'wait' }).catch(() => {});
    }
  }

  await open(page, 1440, 900, false, 'en');
  await expect(page.locator('header .home-cook-now')).toHaveText('Cook now');
  await page.unrouteAll({ behavior: 'wait' }).catch(() => {});
  await open(page, 1440, 900, false, 'es');
  await expect(page.locator('header .home-cook-now')).toHaveText('Cocina ahora');
  await page.unrouteAll({ behavior: 'wait' }).catch(() => {});

  // Mobile intact : réseaux header masqués, footer opaque.
  await open(page, 390, 844, false);
  await expect(page.locator('header .nav-social')).toBeHidden();
  const mobileFooter = page.locator('app-footer footer .footer-mobile');
  await mobileFooter.scrollIntoViewIfNeeded();
  await expect(mobileFooter).toBeVisible();
  expect(await mobileFooter.evaluate((el) => getComputedStyle(el).backgroundColor))
    .toBe('rgb(255, 248, 241)');
});
