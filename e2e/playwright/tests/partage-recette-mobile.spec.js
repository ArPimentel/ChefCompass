// Partage recette interne mobile (mock API) : sélection ami réel, démo
// non envoyable, retour Android, aucun overlay/ligne ni débordement.
'use strict';
const { test, expect } = require('@playwright/test');

const labels = {
  fr: { title: 'Envoyer cette recette — à qui ?', send: /Envoyer aux amis sélectionnés/, chooseOther: 'Choisir quelqu’un d’autre' },
  en: { title: 'Send this recipe — to who?', send: /Send to selected friends/, chooseOther: 'Choose someone else' },
  es: { title: 'Enviar esta receta — ¿a quién?', send: /Enviar a los amigos seleccionados/, chooseOther: 'Elegir a otra persona' },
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
      const lea = sheet.locator('.sheet_person', { hasText: 'Léa D.' });
      await expect(lea).toHaveCount(1);
      // Démo : jamais dans la sélection d'amis envoyables.
      await expect(lea.locator('.sheet_check')).toHaveCount(0);
      await expect(lea).toBeDisabled();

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

      // Communauté dessous accessible, retour dans la modale sans ligne parasite.
      const paul = sheet.locator('.sheet_person', { hasText: 'Paul Membre' });
      await paul.scrollIntoViewIfNeeded();
      await paul.tap();
      const chooseOther = sheet.getByRole('button', { name: labels[lang].chooseOther });
      await expect(chooseOther).toBeVisible();
      const chooseHit = await chooseOther.evaluate((el) => {
        const b = el.getBoundingClientRect();
        const h = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
        return !!h && (h === el || el.contains(h));
      });
      expect(chooseHit).toBeTruthy();
      await chooseOther.tap();
      await expect(friends).toHaveAttribute('aria-pressed', 'true');

      await send.scrollIntoViewIfNeeded();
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
