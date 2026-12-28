'use strict';
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

test('afficher croissance activité engagement dans admin', async ({}, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium-desktop', 'contrôle statique admin');
  const root = path.join(__dirname, '..', '..', '..');
  const html = fs.readFileSync(path.join(root, 'src/app/pages/admin/admin.component.html'), 'utf8');
  const fr = fs.readFileSync(path.join(root, 'src/app/services/language/translations/fr.ts'), 'utf8');
  const es = fs.readFileSync(path.join(root, 'src/app/services/language/translations/es.ts'), 'utf8');
  for (const label of ['Growth', 'Activity', 'Engagement', 'Weekly active members (WAU, 7 days)', 'Monthly active members (MAU, 30 days)', 'Distinct members who viewed a recipe', 'Member return rate']) {
    expect(html).toContain(label);
    expect(fr).toContain(`'${label}'`);
    expect(es).toContain(`'${label}'`);
  }
  expect(html).toContain('unique anonymous visitors cannot be identified');
  expect(html).toContain('Cumulative periods');
});
