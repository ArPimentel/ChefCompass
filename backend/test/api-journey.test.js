// Point d'entrée CI du parcours API complet.
// Le scénario vit dans e2e/api-journey.js (local, mémoire, e-mail simulé) ;
// ce fichier le lance en sous-processus et échoue si le parcours échoue.
// Lancement : node backend/test/api-journey.test.js
'use strict';
const { spawnSync } = require('child_process');
const path = require('path');

const script = path.join(__dirname, '..', '..', 'e2e', 'api-journey.js');
const result = spawnSync(process.execPath, [script], { stdio: 'inherit' });
if (result.error) { console.error(result.error); process.exit(1); }
process.exit(result.status == null ? 1 : result.status);
