const { test, expect } = require('@playwright/test');

// Langues : clic réel au centre du bouton et de chaque option.
// Cause du bug 2026-12-27 : hors accueil, .nav-lang avait
// overflow:hidden et rognait le menu à 64x44 ; le menu existait
// mais elementFromPoint tombait sur le contenu dessous.
const routes = [
  '/',
  '/recipes',
  '/add-recipe',
  '/community',
  '/mon-profil',
  '/favourites',
  '/about',
];

async function expectCenterHit(page, locator) {
  const box = await locator.boundingBox();
  expect(box, 'boîte du contrôle').not.toBeNull();
  expect(box.width).toBeGreaterThanOrEqual(44);
  expect(box.height).toBeGreaterThanOrEqual(44);
  const hit = await locator.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    const top = document.elementFromPoint(
      rect.left + rect.width / 2,
      rect.top + rect.height / 2,
    );
    return !!top && (top === element || element.contains(top));
  });
  expect(hit, 'centre réellement touchable, sans couche dessus').toBe(true);
  return box;
}

async function tapCenter(page, locator) {
  const box = await expectCenterHit(page, locator);
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  if (await page.evaluate(() => navigator.maxTouchPoints > 0)) {
    await page.touchscreen.tap(x, y);
  } else {
    await page.mouse.click(x, y);
  }
}

for (const route of routes) {
  for (const dark of [false, true]) {
    test(`langues ${dark ? 'sombre' : 'clair'} ${route}`, async ({ page }, testInfo) => {
      const desktop = testInfo.project.name.includes('desktop')
        || testInfo.project.name.includes('ultrawide');
      // Mobile 390/412 : toutes sections, clair et sombre.
      // Desktop : un contrôle représentatif, géométrie intacte.
      test.skip(desktop && !(route === '/community' && dark));

      await page.addInitScript((isDark) => {
        localStorage.setItem('chefcompass-lang', 'fr');
        localStorage.setItem('chefcompass-dark', isDark ? '1' : '0');
      }, dark);
      await page.goto(route);
      await expect(page.locator('#cc-launch')).toHaveCount(0, { timeout: 15000 });

      const trigger = page.locator('.lang-trigger').first();
      await expect(trigger).toBeVisible({ timeout: 15000 });
      await expect(trigger).toContainText('FR');

      for (const lang of ['ES', 'EN', 'FR']) {
        await tapCenter(page, trigger);
        const menu = page.locator('.lang-menu');
        await expect(menu).toBeVisible();
        // Aligner le menu mobile sur le bouton : bord droit, 8 px dessous.
        if (!desktop) {
          const triggerBox = await trigger.boundingBox();
          const menuBox = await menu.boundingBox();
          expect(triggerBox, 'boîte du bouton langues').not.toBeNull();
          expect(menuBox, 'boîte du menu langues').not.toBeNull();
          expect(Math.abs((menuBox.x + menuBox.width) - (triggerBox.x + triggerBox.width)),
            `bord droit menu/bouton ${route}`).toBeLessThanOrEqual(1);
          expect(Math.abs(menuBox.y - (triggerBox.y + triggerBox.height) - 8),
            `écart vertical menu/bouton ${route}`).toBeLessThanOrEqual(1);
        }
        for (const option of await menu.locator('button').all()) {
          await expectCenterHit(page, option);
        }
        await tapCenter(page, menu.locator('button', { hasText: lang }).first());
        await expect(trigger).toContainText(lang);
        await expect(menu).toHaveCount(0);
      }

      // Retour navigateur/Android : ferme le menu, reste sur la section.
      await tapCenter(page, trigger);
      await expect(page.locator('.lang-menu')).toBeVisible();
      await page.goBack();
      await expect(page.locator('.lang-menu')).toHaveCount(0);
      expect(new URL(page.url()).pathname).toBe(route);
    });
  }
}
