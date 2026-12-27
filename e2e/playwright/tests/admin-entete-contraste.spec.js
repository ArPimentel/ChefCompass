'use strict';
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

// Garder l'en-tête admin lisible en clair et en sombre, sans bannière
// blanche sous l'en-tête.
function luminance(hex) {
  const rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}
function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

test('en-tête admin contrasté clair et sombre sans bannière blanche', async ({}, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium-desktop', 'contrôle statique des styles admin');
  const root = path.join(__dirname, '..', '..', '..');
  const global = fs.readFileSync(path.join(root, 'projects/admin/src/styles.scss'), 'utf8');
  const component = fs.readFileSync(
    path.join(root, 'projects/admin/src/app/admin-app.component.scss'), 'utf8');

  // Clair : lettres brun foncé sur fond crème opaque.
  expect(global).toContain('body header.admin-shell-header');
  expect(global).toContain('background: #fff7ec !important; color: #3a1c00 !important;');
  expect(contrast('#3a1c00', '#fff7ec')).toBeGreaterThan(7);
  // Sombre : lettres crème sur fond brun opaque.
  expect(global).toContain('body.dark-mode header.admin-shell-header');
  expect(global).toContain('background: #2b130d !important; color: #fff7ec !important;');
  expect(contrast('#fff7ec', '#2b130d')).toBeGreaterThan(7);
  // Aucune bannière blanche doublon : pas de décalage du contenu,
  // pas de pseudo-élément sous l'en-tête.
  expect(global).toContain('body app-admin-root main { padding-top: 0 !important; }');
  expect(global).toContain('header.admin-shell-header::after { content: none !important;');
  // Le composant seul (mobile) porte les mêmes couleurs.
  expect(component).toContain('background: #fff7ec; color: #3a1c00;');
  expect(component).toContain('background: #2b130d; color: #fff7ec;');
});
