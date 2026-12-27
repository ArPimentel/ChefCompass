// Double clic Google : un seul popup, annulation propre, un seul appel API.
'use strict';
const { test, expect } = require('@playwright/test');

const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
  'access-control-allow-headers': 'authorization,content-type',
};
const user = {
  id: 'u-google', email: 'google@example.com', firstName: 'Goo', lastName: 'User',
  role: 'user', moderationStatus: 'approved', verified: true,
};

async function prepare(page, lang = 'fr') {
  let googleCalls = 0;
  await page.addInitScript((language) => {
    localStorage.setItem('chefcompass-lang', language);
    localStorage.setItem('chefcompass-dark', '0');
  }, lang);
  await page.route(/\/auth\/config$/, (r) => r.request().method() === 'OPTIONS'
    ? r.fulfill({ status: 204, headers: cors })
    : r.fulfill({ json: { googleClientId: 'client-test', recaptchaSiteKey: '' }, headers: cors }));
  await page.route('https://accounts.google.com/gsi/client', (r) => r.fulfill({
    contentType: 'application/javascript',
    body: `
      window.__googleMock = { popups: 0, mode: 'cancel', callback: null };
      window.google = { accounts: { id: {
        initialize(options) { window.__googleMock.callback = options.callback; },
        renderButton(element) {
          element.innerHTML = '<iframe title="Google" style="width:320px;height:48px;border:0" srcdoc="<button style=&quot;width:320px;height:48px&quot;>Continuer avec Google</button>"></iframe>';
          const frame = element.querySelector('iframe');
          frame.addEventListener('load', () => {
            frame.contentDocument.querySelector('button').addEventListener('click', () => {
              window.__googleMock.popups++;
              document.hasFocus = () => false; window.dispatchEvent(new Event('blur'));
              if (window.__googleMock.mode === 'success') {
                setTimeout(() => {
                  delete document.hasFocus; window.__googleMock.callback({ credential: 'jeton-google-test' });
                  window.__googleMock.callback({ credential: 'jeton-google-test' });
                }, 120);
              }
              if (window.__googleMock.mode === 'error') {
                setTimeout(() => { delete document.hasFocus; window.__googleMock.callback({ credential: 'jeton-invalide' }); }, 120);
              }
            });
          });
        },
        prompt() { window.__googleMock.popups++; },
      } } };
    `,
  }));
  await page.route(/\/auth\/google$/, async (r) => {
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
    googleCalls++;
    await new Promise((resolve) => setTimeout(resolve, 350));
    const body = JSON.parse(r.request().postData() || '{}');
    if (body.idToken === 'jeton-invalide') {
      return r.fulfill({ status: 401, json: { error: 'google-token-invalid' }, headers: cors });
    }
    return r.fulfill({ json: { token: 'session-google-test', user, isNewUser: false }, headers: cors });
  });
  await page.route(/\/profile$/, (r) => r.request().method() === 'OPTIONS'
    ? r.fulfill({ status: 204, headers: cors })
    : r.fulfill({ json: { ...user, bio: 'Chef test', specialties: ['Test'], hasPassword: false }, headers: cors }));
  await page.route(/\/auth\/session$/, (r) => r.fulfill({ json: { ok: true, user }, headers: cors }));
  await page.route(/\/notifications$/, (r) => r.fulfill({
    json: { unreadCount: 0, notifications: [], preferences: { mutedCategories: [], soundEnabled: false } },
    headers: cors,
  }));
  await page.route(/\/favorites$/, (r) => r.fulfill({ json: [], headers: cors }));
  await page.route(/\/recipes\/mine$/, (r) => r.fulfill({ json: [], headers: cors }));

  await page.goto('/mon-profil');
  await page.locator('main.my-profile > button.btn--primary').first().click();
  const frame = page.frameLocator('.google-button iframe');
  await expect(frame.locator('button')).toBeVisible({ timeout: 15000 });
  return { frame, calls: () => googleCalls };
}

test('double clic Google : un popup, annulation propre, puis une seule session', async ({ page }) => {
  const { frame, calls } = await prepare(page, 'fr');

  // Premier clic : popup simulé, verrou visible, second clic absorbé.
  await frame.locator('button').click();
  await expect(page.locator('.google-button-lock')).toContainText('Choisis ton compte Google');
  await page.waitForTimeout(1000); // verrou armé après la fin du premier tap
  const box = await page.locator('.google-button-lock').boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect.poll(() => page.evaluate(() => window.__googleMock.popups)).toBe(1);

  // Retour sans credential : annulation claire et bouton réutilisable.
  await page.evaluate(() => { delete document.hasFocus; window.dispatchEvent(new Event('focus')); });
  await expect(page.locator('.demo-note')).toContainText('Connexion Google annulée', { timeout: 5000 });
  await expect(page.locator('.google-button-lock')).toHaveCount(0);
  expect(calls()).toBe(0);

  // Succès avec double credential : un seul appel API, une seule session.
  await page.evaluate(() => { window.__googleMock.mode = 'success'; });
  await frame.locator('button').click();
  await expect.poll(() => page.evaluate(() => window.__googleMock.popups)).toBe(2);
  await expect(page.locator('.modal-dialog')).toHaveCount(0, { timeout: 15000 });
  expect(calls()).toBe(1);
  await expect.poll(() => page.evaluate(() => localStorage.getItem('chefcompass-token')))
    .toBe('session-google-test');
});

test('erreur Google en espagnol : message clair et nouvel essai possible', async ({ page }) => {
  const { frame, calls } = await prepare(page, 'es');
  await page.evaluate(() => { window.__googleMock.mode = 'error'; });
  await frame.locator('button').click();
  await expect(page.locator('.demo-note')).toContainText('Google no pudo confirmar esta cuenta', { timeout: 15000 });
  await expect(page.locator('.google-button-lock')).toHaveCount(0);
  expect(calls()).toBe(1);
});
