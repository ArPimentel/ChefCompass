'use strict';
const { test, expect } = require('@playwright/test');

// Centrer les lettres du footer, placer les icônes réseaux à droite.
async function open(page, path, width, dark) {
  await page.setViewportSize({ width, height: 844 });
  await page.addInitScript((d) => {
    localStorage.setItem('chefcompass-lang', 'fr');
    localStorage.setItem('chefcompass-dark', d ? '1' : '0');
  }, dark);
  await page.goto(path);
  await page.waitForTimeout(900);
  for (let i = 0; i < 12; i++) {
    await page.evaluate(() =>
      window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));
    await page.waitForTimeout(250);
    const settled = await page.evaluate(() => {
      const footer = document.querySelector('app-footer footer').getBoundingClientRect();
      const nav = document.querySelector('app-navbar header .links_menu').getBoundingClientRect();
      return footer.bottom <= nav.top + 1;
    });
    if (settled) break;
  }
}

function overlaps(a, b) {
  return a.x < b.x + b.width - 1 && a.x + a.width > b.x + 1 &&
    a.y < b.y + b.height - 1 && a.y + a.height > b.y + 1;
}

test('footer mobile lettres centrées icônes à droite sans chevauchement', async ({ page }, testInfo) => {
  test.setTimeout(240_000);
  test.skip(testInfo.project.name !== 'chromium-desktop', 'viewport piloté par le test');
  const selectors = {
    instagram: 'app-footer .footer-social a[href*="instagram.com"]',
    facebook: 'app-footer .footer-social a[href*="facebook.com"]',
    copyright: 'app-footer .footer p',
    about: 'app-footer .about-link',
    theme: 'app-footer .settings-toggle',
  };

  for (const width of [390, 412]) {
    for (const dark of [false, true]) {
      for (const path of ['/', '/recipes', '/add-recipe', '/community', '/mon-profil', '/favourites', '/about']) {
        await open(page, path, width, dark);
        const boxes = {};
        for (const [name, selector] of Object.entries(selectors)) {
          const el = page.locator(selector).first();
          await expect(el, `${name} ${path} ${width} ${dark}`).toBeVisible();
          boxes[name] = await el.boundingBox();
          expect(boxes[name].x).toBeGreaterThanOrEqual(0);
          expect(boxes[name].x + boxes[name].width).toBeLessThanOrEqual(width + 1);
        }
        for (const name of ['instagram', 'facebook', 'about', 'theme']) {
          expect(boxes[name].height, `${name} tactile`).toBeGreaterThanOrEqual(44);
        }
        const names = Object.keys(boxes);
        for (let i = 0; i < names.length; i++) {
          for (let j = i + 1; j < names.length; j++) {
            expect(overlaps(boxes[names[i]], boxes[names[j]]),
              `${names[i]} / ${names[j]} ${path} ${width} sombre=${dark}`).toBe(false);
          }
        }

        for (const name of ['instagram', 'facebook']) {
          const link = page.locator(selectors[name]).first();
          const icon = await link.locator('fa-icon').boundingBox();
          const label = await link.locator('span').boundingBox();
          expect(icon.x, `${name} icône à droite des lettres`).toBeGreaterThan(label.x + label.width - 1);
          const style = await link.evaluate((el) => {
            const css = getComputedStyle(el);
            return { background: css.backgroundColor, border: css.borderTopWidth, align: css.textAlign };
          });
          expect(style.background).toBe('rgba(0, 0, 0, 0)');
          expect(style.border).toBe('0px');
          expect(style.align).toBe('center');
        }
        const socialCenter = (Math.min(boxes.instagram.x, boxes.facebook.x) +
          Math.max(boxes.instagram.x + boxes.instagram.width,
            boxes.facebook.x + boxes.facebook.width)) / 2;
        const footerBox = await page.locator('app-footer footer').boundingBox();
        const footerCenter = footerBox.x + footerBox.width / 2;
        expect(Math.abs(socialCenter - footerCenter)).toBeLessThanOrEqual(2);
        expect(Math.abs(boxes.copyright.x + boxes.copyright.width / 2 - footerCenter)).toBeLessThanOrEqual(2);
        expect(boxes.copyright.y).toBeGreaterThanOrEqual(
          Math.max(boxes.instagram.y + boxes.instagram.height,
            boxes.facebook.y + boxes.facebook.height) - 1);
        expect(Math.min(boxes.about.y, boxes.theme.y)).toBeGreaterThanOrEqual(
          boxes.copyright.y + boxes.copyright.height - 1);
        const nav = await page.locator('app-navbar header .links_menu').boundingBox();
        const footer = await page.locator('app-footer footer').boundingBox();
        expect(footer.y + footer.height, `footer / nav ${path}`).toBeLessThanOrEqual(nav.y + 1);
        const overflow = await page.evaluate(() =>
          document.documentElement.scrollWidth - window.innerWidth);
        expect(overflow).toBeLessThanOrEqual(1);
        if (width === 412 && dark) {
          await page.screenshot({
            path: `test-results/footer-mobile-${path === '/' ? 'accueil' : path.slice(1)}-sombre.png`,
          });
        }
      }
    }
  }
});
