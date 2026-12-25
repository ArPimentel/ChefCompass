// Sert le build de production du code de la branche pour Playwright.
//
// Pourquoi : la CI PR/push doit tester le code de la branche, pas l'ancien
// site en ligne (sinon un correctif ne peut jamais rendre la CI verte avant
// fusion). Ce script est lancé par playwright.config.js (webServer), donc il
// fonctionne même si le workflow GitHub n'a pas été mis à jour — l'overlay
// d'archive déplace .github/workflows/ vers overlay-workflows/ (le token
// Actions ne peut pas modifier les workflows), le nouveau workflow n'est
// donc jamais actif dans une PR.
//
// Comportement : build seulement si dist/ est absent (checkout CI frais)
// ou si CC_E2E_REBUILD=1. Installation seulement si node_modules/ absent,
// avec npm ci quand le lockfile épinglé du dépôt est présent.
'use strict';
const fs = require('fs');
const http = require('http');
const path = require('path');
const { spawnSync } = require('child_process');

const root = path.resolve(__dirname, '..', '..');
const dist = path.join(root, 'dist', 'angular-template');
const port = 8899;
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';

function run(args) {
  console.log('[serve-branch] ' + npm + ' ' + args.join(' '));
  const r = spawnSync(npm, args, { cwd: root, stdio: 'inherit' });
  if (r.status !== 0) {
    console.error('[serve-branch] échec : ' + npm + ' ' + args.join(' '));
    process.exit(r.status || 1);
  }
}

const rebuild = process.env.CC_E2E_REBUILD === '1' ||
  !fs.existsSync(path.join(dist, 'index.html'));
if (rebuild) {
  if (!fs.existsSync(path.join(root, 'node_modules'))) {
    // npm ci = versions épinglées du dépôt (webpack 5.76.1 pour Angular 15).
    run(fs.existsSync(path.join(root, 'package-lock.json'))
      ? ['ci', '--no-audit', '--no-fund']
      : ['install', '--no-audit', '--no-fund']);
  }
  run(['run', 'build:prod']);
}

const types = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json',
};
http.createServer((req, res) => {
  let url = decodeURIComponent(req.url.split('?')[0]);
  let file = path.join(dist, url);
  if (!file.startsWith(dist) || !fs.existsSync(file) ||
      fs.statSync(file).isDirectory()) {
    file = path.join(dist, 'index.html'); // SPA : toutes les routes -> index
  }
  res.writeHead(200, {
    'content-type': types[path.extname(file)] || 'application/octet-stream',
    'cache-control': 'no-store',
  });
  fs.createReadStream(file).pipe(res);
}).listen(port, '127.0.0.1', () =>
  console.log('[serve-branch] branche servie sur http://127.0.0.1:' + port));
