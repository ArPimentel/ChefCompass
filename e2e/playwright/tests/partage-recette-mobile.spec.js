// Partage recette interne mobile (mock API) : sélection ami réel, démo
// non envoyable, retour Android, aucun overlay/ligne ni débordement.
'use strict';
const { test, expect } = require('@playwright/test');

const labels = {
  fr: { title: 'Envoyer cette recette — à qui ?', send: /Envoyer aux amis sélectionnés/ },
  en: { title: 'Send this recipe — to who?', send: /Send to selected friends/ },
  es: { title: 'Enviar esta receta — ¿a quién?', send: /Enviar a los amigos seleccionados/ },
};

for (const lang of ['fr', 'en', 'es']) {
  for (const dark of [false, true]) {
    test(`partage recette mobile ${lang} ${dark ? 'sombre' : 'clair'}`, async ({ page }) => {
      const vp = page.viewportSize();
      test.skip(!vp || vp.width > 900, 'mobile tactile seulement');
      const user = { id: 'u-test', email: 'test@example.com', firstName: 'Test', lastName: 'Chef', role: 'member', moderationStatus: 'approved' };
      await page.addInitScript(({ u, lang, dark }) => {
        localStorage.setItem('chefcompass-token', 'jeton-test');
        localStorage.setItem('authToken', 'jeton-test');
        localStorage.setItem('chefcompass-user', JSON.stringify(u));
        localStorage.setItem('chefcompass-lang', lang);
        // Ancienne demande locale : Léa démo ne doit pas devenir une amie envoyable.
        localStorage.setItem('chefcompass-connect-requests', JSON.stringify({ 'Léa D.': { status: 'pending' } }));
        if (dark) document.addEventListener('DOMContentLoaded', () => document.body.classList.add('dark-mode'));
      }, { u: user, lang, dark });

      const cors = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS', 'access-control-allow-headers': 'authorization,content-type' };
      const fulfill = (r, json, status = 200) => r.request().method() === 'OPTIONS'
        ? r.fulfill({ status: 204, headers: cors })
        : r.fulfill({ status, json, headers: cors });
      await page.route(/\/auth\/session$/, (r) => fulfill(r, { user }));
      await page.route(/\/community\/profiles/, (r) => fulfill(r, { profiles: [
        { id: 'friend-1', firstName: 'Marie', lastName: 'Réelle', specialties: ['Cuisine'], photo: '' },
        { id: 'member-2', firstName: 'Paul', lastName: 'Membre', specialties: ['Desserts'], photo: '' },
      ], total: 2, hasMore: false }));
      await page.route(/\/conversations$/, (r) => fulfill(r, [
        { id: 'conv-1', from: 'u-test', to: 'friend-1', status: 'approved' },
      ]));
      let shareBody = null;
      await page.route(/\/conversations\/share-recipe$/, (r) => {
        shareBody = r.request().postDataJSON();
        return fulfill(r, { ok: true, results: [{ userId: 'friend-1', ok: true, conversationId: 'conv-1' }] }, 201);
      });

      await page.setViewportSize({ width: lang === 'en' ? 412 : 390, height: 844 });
      await page.goto('/recipes');
      // Écran de lancement premium (1,8 s) : attendre sa fin comme un
      // vrai utilisateur avant de défiler/toucher. Sinon le tap de test
      // fait défiler la page sous l'écran de lancement et la position
      // capturée à l'ouverture du partage n'est plus celle d'avant.
      await expect(page.locator('#cc-launch')).toHaveCount(0, { timeout: 15000 });
      await page.evaluate(() => window.scrollTo(0, 240));
      const shareButton = page.locator('.card_share').first();
      await shareButton.scrollIntoViewIfNeeded();
      const scrollBefore = await page.evaluate(() => window.scrollY);
      await shareButton.tap();

      const sheet = page.locator('app-share-sheet .sheet');
      await expect(sheet).toBeVisible();
      await page.waitForTimeout(450);
      const geometry = await sheet.evaluate((el) => {
        const b = el.getBoundingClientRect();
        const title = el.querySelector('.sheet_head h2').getBoundingClientRect();
        return {
          left: b.left, right: b.right, width: b.width, viewport: innerWidth,
          scrollWidth: el.scrollWidth, clientWidth: el.clientWidth,
          titleLeft: title.left, titleRight: title.right,
          docScrollWidth: document.documentElement.scrollWidth,
        };
      });
      expect(geometry.left).toBeGreaterThanOrEqual(0);
      expect(geometry.right).toBeLessThanOrEqual(geometry.viewport + 1);
      expect(geometry.scrollWidth).toBeLessThanOrEqual(geometry.clientWidth + 1);
      expect(geometry.titleLeft).toBeGreaterThanOrEqual(0);
      expect(geometry.titleRight).toBeLessThanOrEqual(geometry.viewport);
      await expect(sheet.getByRole('heading', { name: labels[lang].title })).toBeVisible();
      await expect(sheet.locator('.sheet_head .sheet_icon').last()).toBeVisible();

      const friends = sheet.locator('.sheet_person', { hasText: 'Marie Réelle' });
      await expect(friends).toHaveCount(1);
      // Exemples et non-amis retirés complètement : aucun point/case trompeur.
      await expect(sheet.locator('.sheet_person')).toHaveCount(1);
      await expect(sheet).not.toContainText('Léa D.');
      await expect(sheet).not.toContainText('Camille');
      await expect(sheet).not.toContainText('Paul Membre');
      await expect(sheet.locator('.sheet_dot')).toHaveCount(0);
      // Ligne orange nav : feuille séparée de la nav, envoi au-dessus.
      const sheetBox = await sheet.boundingBox();
      const navBox = await page.locator('app-navbar header .links_menu').boundingBox();
      expect(sheetBox.y + sheetBox.height).toBeLessThanOrEqual(navBox.y - 8);

      const send = sheet.getByRole('button', { name: labels[lang].send });
      await expect(send).toBeDisabled();
      await expect(send).toContainText('(0)');
      await friends.scrollIntoViewIfNeeded();
      const check = friends.locator('.sheet_check');
      const checkBox = await check.boundingBox();
      expect(checkBox.width).toBeGreaterThanOrEqual(44);
      expect(checkBox.height).toBeGreaterThanOrEqual(44);
      for (const target of [friends, check]) {
        const hit = await target.evaluate((el) => {
          const b = el.getBoundingClientRect();
          const h = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
          return !!h && (h === el || el.contains(h) || h.closest('.sheet_person') === el.closest('.sheet_person'));
        });
        expect(hit).toBeTruthy();
      }
      await friends.tap();
      await expect(friends).toHaveAttribute('aria-pressed', 'true');
      await expect(send).toBeEnabled();
      await expect(send).toContainText('(1)');

      await send.scrollIntoViewIfNeeded();
      const sendBox = await send.boundingBox();
      expect(sendBox.y + sendBox.height).toBeLessThanOrEqual(navBox.y - 8);
      await send.tap();
      await expect.poll(() => shareBody && shareBody.userIds).toEqual(['friend-1']);

      // Retour Android/geste : ferme seulement la modale, recette et scroll gardés.
      await page.goBack();
      await expect(sheet).toHaveCount(0);
      await expect(page).toHaveURL(/\/recipes/);
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(scrollBefore);

      // Fermeture croix : l'entrée historique modale est consommée, pas de piège.
      await shareButton.tap();
      await expect(sheet).toBeVisible();
      await sheet.locator('.sheet_head .sheet_icon').last().tap();
      await expect(sheet).toHaveCount(0);
      await page.goBack();
      await expect(page).not.toHaveURL(/\/recipes\/?$/);
    });
  }
}

// Invité : partage -> connexion -> retour Android/croix sans boucle,
// header logo transparent + nom entier, reprise après connexion.
for (const dark of [false, true]) {
  test(`partage invité connexion sans boucle ${dark ? 'sombre' : 'clair'}`, async ({ page }) => {
    test.setTimeout(120_000);
    const vp = page.viewportSize();
    test.skip(!vp || vp.width > 900, 'mobile tactile seulement');
    const user = { id: 'u-test', email: 'test@example.com', firstName: 'Test', lastName: 'Chef', role: 'member', moderationStatus: 'approved' };
    await page.addInitScript(({ dark }) => {
      localStorage.setItem('chefcompass-lang', 'fr');
      if (dark) {
        localStorage.setItem('chefcompass-dark', '1');
        document.addEventListener('DOMContentLoaded', () => document.body.classList.add('dark-mode'));
      }
    }, { dark });
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS', 'access-control-allow-headers': 'authorization,content-type' };
    const fulfill = (r, json, status = 200) => r.request().method() === 'OPTIONS'
      ? r.fulfill({ status: 204, headers: cors })
      : r.fulfill({ status, json, headers: cors });
    await page.route(/\/auth\/config$/, (r) => fulfill(r, {}));
    await page.route(/\/auth\/login$/, (r) => fulfill(r, { token: 'jeton-test', user }));
    await page.route(/\/auth\/session$/, (r) => fulfill(r, { user }));
    await page.route(/\/community\/profiles/, (r) => fulfill(r, { profiles: [
      { id: 'friend-1', firstName: 'Marie', lastName: 'Réelle', specialties: ['Cuisine'], photo: '' },
    ], total: 1, hasMore: false }));
    await page.route(/\/conversations$/, (r) => fulfill(r, [
      { id: 'conv-1', from: 'u-test', to: 'friend-1', status: 'approved' },
    ]));
    await page.route(/\/users\/me\/favorites/, (r) => fulfill(r, { favorites: [] }));

    await page.setViewportSize({ width: dark ? 412 : 390, height: 844 });
    await page.goto('/recipes');
    // Écran de lancement premium (1,8 s) : attendre sa fin comme un
    // vrai utilisateur avant de défiler/toucher. Sinon le tap de test
    // fait défiler la page sous l'écran de lancement et la position
    // capturée à l'ouverture du partage n'est plus celle d'avant.
    await expect(page.locator('#cc-launch')).toHaveCount(0, { timeout: 15000 });

    // Header mobile raccourci : logo transparent sans carré, nom
    // entier, étoile à côté de la cloche, écrou à droite,
    // recherche pleine largeur dessous.
    const header = await page.evaluate(() => {
      const r = (sel) => { const el = document.querySelector(sel); if (!el) return null; const b = el.getBoundingClientRect(); return { left: b.left, right: b.right, top: b.top, bottom: b.bottom, width: b.width, height: b.height }; };
      const logo = document.querySelector('app-navbar header .nav-logo');
      const brand = document.querySelector('app-navbar header .brand-name');
      return {
        logo: r('app-navbar header .nav-logo'), brand: r('app-navbar header .brand-name'),
        bell: r('app-navbar header .nav-bell'), lang: r('app-navbar header .nav-lang'),
        fav: r('app-navbar header .nav-fav'), search: r('app-navbar header .search'),
        brandText: brand?.textContent?.trim(), brandDisplay: brand ? getComputedStyle(brand).display : '',
        logoColor: logo ? getComputedStyle(logo).color : '',
        logoBackground: logo ? getComputedStyle(logo).backgroundColor : '',
        logoRects: logo ? logo.querySelectorAll('rect').length : -1,
        docScrollWidth: document.documentElement.scrollWidth, viewport: innerWidth,
      };
    });
    expect(header.brandText).toBe('Chefs’ Compass');
    expect(header.brandDisplay).not.toBe('none');
    expect(header.brand.width).toBeGreaterThan(90);
    expect(header.brand.right).toBeLessThanOrEqual(header.fav.left + 1);
    expect(header.bell.right).toBeLessThanOrEqual(header.lang.left + 9);
    expect(Math.abs(header.fav.top - header.bell.top)).toBeLessThanOrEqual(2);
    expect(header.fav.right).toBeLessThanOrEqual(header.bell.left + 1);
    expect(header.search.top).toBeGreaterThanOrEqual(header.fav.bottom - 1);
    expect(header.logoRects).toBe(0);
    expect(header.logoBackground).toBe('rgba(0, 0, 0, 0)');
    expect(header.logoColor).toBe(dark ? 'rgb(245, 130, 32)' : 'rgb(179, 74, 0)');
    expect(header.docScrollWidth).toBeLessThanOrEqual(header.viewport + 1);

    await page.evaluate(() => window.scrollTo(0, 240));
    const shareButton = page.locator('.card_share').first();
    await shareButton.scrollIntoViewIfNeeded();
    const scrollBefore = await page.evaluate(() => window.scrollY);
    const sheet = page.locator('app-share-sheet .sheet');
    const login = page.locator('app-login-modal .modal-content');

    // 1) Retour Android depuis la connexion : Recettes, rien ne rouvre.
    await shareButton.tap();
    await expect(sheet).toContainText('Connexion requise');
    await expect(sheet).toContainText('Connecte-toi pour envoyer cette recette à un ami. Rien n’a été envoyé.');
    await sheet.getByRole('button', { name: 'Se connecter', exact: true }).tap();
    await expect(login).toBeVisible();
    await expect(sheet).toHaveCount(0);
    await page.goBack();
    await expect(login).toHaveCount(0);
    await expect(sheet).toHaveCount(0);
    await expect(page).toHaveURL(/\/recipes/);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(scrollBefore);

    // 2) Croix connexion : même sortie unique vers Recettes.
    await shareButton.tap();
    await expect(sheet).toBeVisible();
    await sheet.getByRole('button', { name: 'Se connecter', exact: true }).tap();
    await expect(login).toBeVisible();
    await login.locator('.auth-close').tap();
    await expect(login).toHaveCount(0);
    await expect(sheet).toHaveCount(0);
    await expect(page).toHaveURL(/\/recipes/);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(scrollBefore);

    // 3) Connexion réussie : le partage de la même recette rouvre,
    //    amis réels approuvés seulement, retour ferme sans piège.
    await shareButton.tap();
    await expect(sheet).toBeVisible();
    await sheet.getByRole('button', { name: 'Se connecter', exact: true }).tap();
    await expect(login).toBeVisible();
    await login.locator('#email').pressSequentially('marie.chef@exemple.fr');
    await login.locator('#password').pressSequentially('motdepasse-test');
    await login.locator('button[type="submit"].modal-action').tap();
    await expect(sheet).toBeVisible();
    await expect(sheet.locator('.sheet_person', { hasText: 'Marie Réelle' })).toHaveCount(1);
    await expect(login).toHaveCount(0);
    await page.goBack();
    await expect(sheet).toHaveCount(0);
    await expect(page).toHaveURL(/\/recipes/);
  });
}

// Aucun ami approuvé : état clair + bouton Communauté, aucun exemple.
test('partage aucun ami connecté état clair', async ({ page }) => {
  const vp = page.viewportSize();
  test.skip(!vp || vp.width > 900, 'mobile tactile seulement');
  const user = { id: 'u-test', email: 'test@example.com', firstName: 'Test', lastName: 'Chef', role: 'member', moderationStatus: 'approved' };
  await page.addInitScript(({ u }) => {
    localStorage.setItem('chefcompass-token', 'jeton-test');
    localStorage.setItem('authToken', 'jeton-test');
    localStorage.setItem('chefcompass-user', JSON.stringify(u));
    localStorage.setItem('chefcompass-lang', 'fr');
    localStorage.setItem('chefcompass-dark', '1');
    document.addEventListener('DOMContentLoaded', () => document.body.classList.add('dark-mode'));
  }, { u: user });
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS', 'access-control-allow-headers': 'authorization,content-type' };
  const fulfill = (r, json, status = 200) => r.request().method() === 'OPTIONS'
    ? r.fulfill({ status: 204, headers: cors })
    : r.fulfill({ status, json, headers: cors });
  await page.route(/\/auth\/session$/, (r) => fulfill(r, { user }));
  await page.route(/\/community\/profiles/, (r) => fulfill(r, { profiles: [
    { id: 'member-2', firstName: 'Paul', lastName: 'Membre', specialties: ['Desserts'], photo: '' },
  ], total: 1, hasMore: false }));
  await page.route(/\/conversations$/, (r) => fulfill(r, [
    { id: 'conv-2', from: 'u-test', to: 'member-2', status: 'pending' },
  ]));

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/recipes');
    // Écran de lancement premium (1,8 s) : attendre sa fin comme un
    // vrai utilisateur avant de défiler/toucher. Sinon le tap de test
    // fait défiler la page sous l'écran de lancement et la position
    // capturée à l'ouverture du partage n'est plus celle d'avant.
    await expect(page.locator('#cc-launch')).toHaveCount(0, { timeout: 15000 });
  await page.locator('.card_share').first().tap();
  const sheet = page.locator('app-share-sheet .sheet');
  await expect(sheet).toContainText('Aucun ami connecté pour l’instant');
  await expect(sheet.locator('.sheet_person')).toHaveCount(0);
  await expect(sheet.locator('.sheet_dot')).toHaveCount(0);
  await expect(sheet).not.toContainText('Camille');
  await expect(sheet).not.toContainText('Paul Membre');
  const sheetBox = await sheet.boundingBox();
  const navBox = await page.locator('app-navbar header .links_menu').boundingBox();
  expect(sheetBox.y + sheetBox.height).toBeLessThanOrEqual(navBox.y - 8);
  await sheet.getByRole('button', { name: 'Communauté', exact: true }).tap();
  await expect(page).toHaveURL(/\/community/);
  await expect(sheet).toHaveCount(0);
  await page.goBack();
  await expect(page).toHaveURL(/\/recipes/);
  await expect(sheet).toHaveCount(0);
});
