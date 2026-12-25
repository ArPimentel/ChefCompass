// Playwright Chefs' Compass — vrais clics navigateur.
// WebKit = moteur de Safari (iPhone 13), Chromium mobile + desktop.
// Cible par défaut : site en ligne, lecture seule (aucun compte, aucune écriture).
// Autre cible : CC_E2E_URL=http://localhost:4200 npm test
'use strict';
const { defineConfig, devices } = require('@playwright/test');

function proxyEnv() {
  const raw = process.env.HTTPS_PROXY || process.env.https_proxy;
  if (!raw) return {};
  try {
    const u = new URL(raw);
    return { proxy: {
      server: u.protocol + '//' + u.host,
      username: decodeURIComponent(u.username || ''),
      password: decodeURIComponent(u.password || ''),
      bypass: 'localhost,127.0.0.1',
    } };
  } catch { return { proxy: { server: raw } }; }
}

module.exports = defineConfig({
  testDir: './tests',
  timeout: 60_000,
  expect: { timeout: 15_000 },
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: process.env.CC_E2E_URL || 'https://chef-compass.fr/',
    locale: 'fr-FR',
    // Proxy seulement si l'environnement en impose un (CI : aucun).
    ...proxyEnv(),
    // Captures + vidéo + trace uniquement quand un test casse.
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    trace: 'retain-on-failure',
  },
  projects: [
    // Safari iPhone 13 : moteur WebKit, tactile, viewport iPhone.
    { name: 'webkit-iphone13', use: { ...devices['iPhone 13'] } },
    // Chrome mobile Android.
    { name: 'chromium-mobile', use: { ...devices['Pixel 7'] } },
    // Chrome ordinateur.
    {
      name: 'chromium-desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
    // Écran ultrawide d'Arturo.
    {
      name: 'chromium-ultrawide',
      use: { ...devices['Desktop Chrome'], viewport: { width: 2560, height: 1080 } },
    },
  ],
});
