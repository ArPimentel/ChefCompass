// Playwright Chefs' Compass — vrais clics navigateur.
// WebKit = moteur de Safari (iPhone 13), Chromium mobile + desktop.
// Cible par défaut : build de production du code de la branche, servi en
// local par serve-branch.js (webServer ci-dessous). Indispensable en CI
// PR/push : tester l'ancien site en ligne rendait la CI rouge avant fusion
// alors même que le correctif était dans la branche.
// Exception : le run programmé quotidien (schedule) contrôle le site en
// ligne, lecture seule. Autre cible : CC_E2E_URL=http://localhost:4200 npm test
'use strict';
const { defineConfig, devices } = require('@playwright/test');

const LOCAL = 'http://127.0.0.1:8899';
const baseURL = process.env.CC_E2E_URL ||
  (process.env.GITHUB_EVENT_NAME === 'schedule' ? 'https://chef-compass.fr/' : LOCAL);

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
  // Build + serveur de la branche, seulement quand la cible est locale.
  // Timeout large : npm ci + build Angular dans un checkout CI frais.
  ...(baseURL === LOCAL ? {
    webServer: {
      command: 'node serve-branch.js',
      url: LOCAL,
      timeout: 15 * 60_000,
      reuseExistingServer: !process.env.CI,
    },
  } : {}),
  use: {
    baseURL,
    locale: 'fr-FR',
    // Sans service worker : en WebKit, ses fetch contournaient les mocks
    // page.route (notifications réelles 401 au lieu des 2 mockées).
    serviceWorkers: 'block',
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
    // Écran ultrawide 2560×1080.
    {
      name: 'chromium-ultrawide',
      use: { ...devices['Desktop Chrome'], viewport: { width: 2560, height: 1080 } },
    },
  ],
});
