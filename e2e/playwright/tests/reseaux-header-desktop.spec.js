'use strict';
const { test, expect } = require('@playwright/test');

// Réseaux header : desktop uniquement, sans chevauchement.
async function open(page, path, width, height, dark, lang = 'fr') {
  await page.setViewportSize({ width, height });
  await page.addInitScript(({ d, l }) => {
    localStorage.setItem('chefcompass-lang', l);
    localStorage.setItem('chefcompass-dark', d ? '1' : '0');
  }, { d: dark, l: lang });
  await page.goto(path);
  await page.waitForTimeout(900);
}

function overlaps(a, b) {
  return a.x < b.x + b.width - 1 && a.x + a.width > b.x + 1 &&
    a.y < b.y + b.height - 1 && a.y + a.height > b.y + 1;
}

test('réseaux header desktop 1025/1440/2560, clair/sombre, aucun chevauchement', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium-desktop', 'viewport piloté par le test');
  test.setTimeout(240_000);

  for (const [width, height] of [[1025, 800], [1101, 800], [1280, 800], [1440, 900], [2560, 1080]]) {
    for (const dark of [false, true]) {
      for (const path of ['/', '/recipes', '/community']) {
        await open(page, path, width, height, dark);
        const social = page.locator('header .nav-social');
        await expect(social).toBeVisible();
        const insta = social.locator('a[href="https://www.instagram.com/chefscompass.lille"]');
        const fb = social.locator('a[href="https://www.facebook.com/profile.php?id=61598260462452"]');
        await expect(insta).toBeVisible();
        await expect(fb).toBeVisible();
        await expect(insta).toHaveAttribute('target', '_blank');
        await expect(insta).toHaveAttribute('rel', /noopener/);
        await expect(insta).toHaveAttribute('rel', /noreferrer/);
        await expect(fb).toHaveAttribute('target', '_blank');
        await expect(fb).toHaveAttribute('rel', /noopener/);
        await expect(fb).toHaveAttribute('rel', /noreferrer/);
        await expect(insta).toHaveAttribute('aria-label', 'Suivre Chefs’ Compass sur Instagram');
        await expect(fb).toHaveAttribute('aria-label', 'Suivre Chefs’ Compass sur Facebook');

        const selectors = {
          brand: 'header .chefs-compass',
          cook: 'header .home-cook-now',
          links: 'header .links_menu',
          search: 'header .search',
          favourites: 'header .nav-fav',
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
        expect(boxes.social.width).toBeGreaterThanOrEqual(80);
        expect(boxes.social.x + boxes.social.width).toBeLessThanOrEqual(width);
        expect(boxes.social.x).toBeLessThan(boxes.bell.x);
        expect(boxes.bell.x).toBeLessThan(boxes.lang.x);
        const names = Object.keys(boxes);
        for (let i = 0; i < names.length; i++) {
          for (let j = i + 1; j < names.length; j++) {
            // Cook now partage volontairement la piste marque à l'accueil,
            // mais leurs boîtes visibles ne doivent jamais se recouvrir.
            expect(overlaps(boxes[names[i]], boxes[names[j]]),
              `${names[i]} / ${names[j]} ${path} ${width} sombre=${dark}`).toBe(false);
          }
        }
        const overflow = await page.evaluate(() =>
          document.documentElement.scrollWidth - window.innerWidth);
        expect(overflow).toBeLessThanOrEqual(1);
        if (width === 1440 && path === '/recipes') {
          await page.screenshot({ path: `test-results/reseaux-header-1440-${dark ? 'sombre' : 'clair'}.png` });
        }
      }
    }
  }

  // Aria localisés EN / ES.
  await open(page, '/recipes', 1440, 900, false, 'en');
  await expect(page.locator('header .nav-social a').first())
    .toHaveAttribute('aria-label', 'Follow Chefs’ Compass on Instagram');
  await open(page, '/recipes', 1440, 900, false, 'es');
  await expect(page.locator('header .nav-social a').first())
    .toHaveAttribute('aria-label', 'Seguir a Chefs’ Compass en Instagram');
  await expect(page.locator('header .nav-social a').nth(1))
    .toHaveAttribute('aria-label', 'Seguir a Chefs’ Compass en Facebook');

  // Mobile / tablette : aucune icône réseaux dans le header.
  for (const [width, height] of [[390, 844], [412, 915], [834, 1112], [1024, 768]]) {
    await open(page, '/recipes', width, height, true);
    await expect(page.locator('header .nav-social')).toBeHidden();
  }
});
