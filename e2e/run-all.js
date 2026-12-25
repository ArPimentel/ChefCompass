// Lance toute la suite automatique Chefs' Compass, dans l'ordre :
// 1) parcours API complet (local, jetable)  2) smoke UI (+ en ligne si demandé)
// Lancement : node e2e/run-all.js   ou   npm run test:auto
// Avec contrôle du site en ligne (lecture seule) : CC_SMOKE_LIVE=1 npm run test:auto
'use strict';
const { spawnSync } = require('child_process');
const path = require('path');
const suites = [
  ['Parcours API E2E', 'api-journey.js'],
  ['Smoke UI', 'ui-smoke.js'],
];
let failed = 0;
for (const [name, file] of suites) {
  console.log('\n=== ' + name + ' ===');
  const r = spawnSync(process.execPath, [path.join(__dirname, file)],
    { stdio: 'inherit', env: process.env });
  if (r.status !== 0) { failed++; console.log('=== ' + name + ' : ÉCHEC ==='); }
}
console.log('\n========================================');
console.log(failed === 0
  ? '✅ Suite automatique Chefs’ Compass : tout est vert.'
  : '❌ Suite automatique : ' + failed + ' suite(s) en échec, voir ci-dessus.');
process.exit(failed === 0 ? 0 : 1);
