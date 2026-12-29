'use strict';
const { test, expect } = require('@playwright/test');

const cases = [
  { lang: 'fr', dark: false, title: 'Contactez-nous', name: 'Ton nom', email: 'Ton e-mail', message: 'Ton message', send: 'Envoyer le message', sent: 'Message envoyé. Merci !' },
  { lang: 'en', dark: true, title: 'Contact us', name: 'Your name', email: 'Your email', message: 'Your message', send: 'Send message', sent: 'Message sent. Thank you!' },
  { lang: 'es', dark: false, title: 'Contáctanos', name: 'Tu nombre', email: 'Tu correo electrónico', message: 'Tu mensaje', send: 'Enviar el mensaje', sent: 'Mensaje enviado. ¡Gracias!' },
];

for (const c of cases) {
  test(`formulaire contact ${c.lang} ${c.dark ? 'sombre' : 'clair'}`, async ({ page }) => {
    await page.setViewportSize({ width: 412, height: 915 });
    await page.addInitScript(({ lang, dark }) => {
      localStorage.setItem('chefcompass-lang', lang);
      localStorage.setItem('chefcompass-dark', dark ? '1' : '0');
    }, c);
    let payload = null;
    await page.route(/\/contact$/, async (route) => {
      if (route.request().method() === 'GET') { await route.continue(); return; }
      if (route.request().method() === 'OPTIONS') {
        await route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'POST,OPTIONS', 'access-control-allow-headers': 'authorization,content-type' } });
        return;
      }
      payload = route.request().postDataJSON();
      await route.fulfill({ status: 201, json: { ok: true, emailSent: true, stored: true }, headers: { 'access-control-allow-origin': '*' } });
    });

    await page.goto('/contact');
    await expect(page.locator('#cc-launch')).toHaveCount(0, { timeout: 15000 });
    await expect(page.getByRole('heading', { name: c.title })).toBeVisible();
    await page.getByLabel(c.name).fill('Camille Test');
    await page.getByLabel(c.email).fill('camille@example.com');
    await page.getByLabel(c.message).fill('Bonjour, ceci est un message de test suffisamment long.');
    const colors = await page.locator('#contact-message').evaluate((el) => {
      const s = getComputedStyle(el);
      return { color: s.color, background: s.backgroundColor };
    });
    expect(colors.color).not.toBe(colors.background);
    await page.getByRole('button', { name: c.send }).click();
    await expect(page.getByText(c.sent)).toBeVisible();
    expect(payload).toMatchObject({ name: 'Camille Test', email: 'camille@example.com', lang: c.lang, website: '' });
    const direct = page.locator('.contact-direct a');
    await expect(direct).toHaveAttribute('href', 'mailto:contact@chef-compass.fr');
    await expect(direct).toContainText('contact@chef-compass.fr');
    const footerContact = page.locator('app-footer .footer-contact:visible');
    await footerContact.scrollIntoViewIfNeeded();
    await expect(footerContact).toHaveAttribute('href', '/contact');
  });
}
