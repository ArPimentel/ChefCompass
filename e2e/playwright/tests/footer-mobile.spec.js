'use strict';
const { test, expect } = require('@playwright/test');

// Footer mobile : cinq pictogrammes en file, copyright dessous.
async function open(page, path, width, dark) {
  await page.setViewportSize({ width, height: 844 });
  await page.addInitScript((d) => {
    localStorage.setItem('chefcompass-lang', 'fr');
    localStorage.setItem('chefcompass-dark', d ? '1' : '0');
  }, dark);
  await page.goto(path);
  await page.waitForTimeout(700);
  await page.locator('app-footer .footer-mobile').scrollIntoViewIfNeeded();
}

test('footer mobile cinq pictogrammes et copyright', async ({ page }, testInfo) => {
  test.setTimeout(180_000);
  test.skip(testInfo.project.name !== 'chromium-desktop', 'viewport piloté par le test');
  const expected = [
    ['/about', 'À propos'],
    ['/confidentialite', 'Confidentialité'],
    ['/contact', 'Contactez-nous'],
    ['https://www.instagram.com/chefscompass.lille', 'Suivre Chefs’ Compass sur Instagram'],
    ['https://www.facebook.com/profile.php?id=61598260462452', 'Suivre Chefs’ Compass sur Facebook'],
  ];

  for (const width of [390, 412]) {
    for (const dark of [false, true]) {
      for (const path of ['/', '/recipes', '/add-recipe', '/community', '/mon-profil', '/favourites', '/about', '/contact', '/confidentialite']) {
        await open(page, path, width, dark);
        const mobile = page.locator('app-footer .footer-mobile');
        await expect(mobile).toBeVisible();
        await expect(page.locator('app-footer .content')).toBeHidden();
        const box = await mobile.boundingBox();
        expect(Math.round(box.height), `hauteur identique ${path} ${width} sombre=${dark}`).toBe(76);
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(width + 1);

        const links = mobile.locator('.footer-mobile-icons > a');
        await expect(links).toHaveCount(5);
        const boxes = [];
        for (let i = 0; i < expected.length; i++) {
          const link = links.nth(i);
          await expect(link).toBeVisible();
          await expect(link).toHaveAttribute('href', expected[i][0]);
          await expect(link).toHaveAttribute('aria-label', expected[i][1]);
          await expect(link.locator('fa-icon')).toBeVisible();
          expect((await link.innerText()).trim()).toBe('');
          const linkBox = await link.boundingBox();
          expect(linkBox.width).toBeGreaterThanOrEqual(44);
          expect(linkBox.height).toBeGreaterThanOrEqual(44);
          if (i) expect(linkBox.x).toBeGreaterThan(boxes[i - 1].x + boxes[i - 1].width - 1);
          boxes.push(linkBox);
        }
        const rowCenter = (boxes[0].x + boxes[4].x + boxes[4].width) / 2;
        expect(Math.abs(rowCenter - (box.x + box.width / 2))).toBeLessThanOrEqual(2);

        const copyright = mobile.locator('.footer-mobile-copyright');
        await expect(copyright).toContainText('© 2023–2026 Chefs’ Compass');
        const copyrightBox = await copyright.boundingBox();
        expect(copyrightBox.y).toBeGreaterThanOrEqual(boxes[0].y + boxes[0].height - 1);
        expect(Math.abs(copyrightBox.x + copyrightBox.width / 2 - (box.x + box.width / 2))).toBeLessThanOrEqual(2);

        const colors = await mobile.evaluate((el) => {
          const css = getComputedStyle(el);
          return { bg: css.backgroundColor, fg: css.color };
        });
        expect(colors.bg).toBe(dark ? 'rgb(33, 25, 20)' : 'rgb(255, 248, 241)');
        expect(colors.fg).toBe(dark ? 'rgb(243, 233, 223)' : 'rgb(59, 42, 32)');
        const overflow = await page.evaluate(() =>
          document.documentElement.scrollWidth - window.innerWidth);
        expect(overflow).toBeLessThanOrEqual(1);
        if (width === 412 && dark && path === '/') {
          await page.screenshot({ path: 'test-results/footer-mobile-accueil-sombre.png' });
        }
      }
    }
  }

  // Desktop intact : ancien footer visible, bloc mobile masqué.
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await page.waitForTimeout(700);
  await expect(page.locator('app-footer .content')).toBeVisible();
  await expect(page.locator('app-footer .footer-mobile')).toBeHidden();
});
