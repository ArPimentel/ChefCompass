// Parcours E2E API Chefs' Compass — 100 % local et jetable.
// Backend en mémoire (aucune DATABASE_URL), e-mails capturés par un faux
// serveur Resend local. Aucun vrai compte, aucune vraie donnée touchée.
// Lancement : node e2e/api-journey.js   (ou npm run test:e2e)
'use strict';
const http = require('http');
const assert = require('assert');

// --- Environnement déterministe : rien d'externe, rien de réel. ---
for (const k of ['DATABASE_URL','GOOGLE_CLIENT_ID','RECAPTCHA_SECRET','RECAPTCHA_SITE_KEY',
  'IMAGE_MODERATION_URL','MODERATION_WEBHOOK_URL','ADMIN_NOTIFICATION_EMAIL','FRONTEND_URL'])
  delete process.env[k];
delete process.env.ADMIN_TOKEN; // aucun code d'accès admin
process.env.ADMIN_EMAIL = 'admin-e2e@example.com';

const results = [];
async function step(name, fn) {
  try { const extra = await fn(); results.push(['OK', name]);
    console.log('  ✓ ' + name + (extra ? ' — ' + extra : '')); return extra; }
  catch (e) { results.push(['ÉCHEC', name + ' : ' + e.message]);
    console.log('  ✗ ' + name + ' : ' + e.message); throw e; }
}

(async () => {
  // Faux Resend : capture les e-mails au lieu de les envoyer.
  const emails = [];
  const stub = http.createServer((req, res) => {
    let d = ''; req.on('data', (c) => d += c);
    req.on('end', () => { try { emails.push(JSON.parse(d || '{}')); } catch {}
      res.setHeader('Content-Type', 'application/json'); res.end('{"id":"e2e"}'); });
  });
  await new Promise((r) => stub.listen(0, '127.0.0.1', r));
  process.env.RESEND_API_KEY = 'e2e-fake-key';
  process.env.RESEND_API_URL = 'http://127.0.0.1:' + stub.address().port + '/emails';
  process.env.MAIL_FROM = 'Chefs’ Compass <contact@chef-compass.fr>';

  const server = require('../backend/server');
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + server.address().port;
  const call = async (path, method = 'GET', body, token) => {
    const res = await fetch(base + path, { method,
      headers: { 'Content-Type': 'application/json',
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
      },
      body: body ? JSON.stringify(body) : undefined });
    return { status: res.status, data: await res.json().catch(() => ({})) };
  };
  const mailToken = (to) => {
    const mail = [...emails].reverse().find((m) =>
      JSON.stringify(m.to || '').includes(to) && /verify-email-token=/.test(m.text || ''));
    assert.ok(mail, 'e-mail de vérification capturé pour ' + to);
    return mail.text.match(/verify-email-token=([a-f0-9]+)/)[1];
  };

  console.log('Parcours E2E Chefs’ Compass (local, mémoire, e-mail simulé)');
  let alice, bob, recipeId, convId;
  try {
    await step('Santé API', async () => {
      const r = await call('/health');
      assert.strictEqual(r.status, 200); assert.strictEqual(r.data.ok, true);
      assert.strictEqual(r.data.persistence, 'memory'); // jamais la vraie base
      return r.data.recipes + ' recettes seed';
    });

    // Admin E2E : vraie session connectée, aucun code d'accès.
    let adminToken;
    await step('Admin : inscription, e-mail simulé, connexion', async () => {
      let r = await call('/auth/register', 'POST',
        { email: 'admin-e2e@example.com', password: 'motdepasse-e2e-1', firstName: 'Admin', lastName: 'E2E' });
      assert.strictEqual(r.status, 201, JSON.stringify(r.data));
      r = await call('/auth/verify-email?token=' + mailToken('admin-e2e@example.com'));
      assert.strictEqual(r.status, 200); assert.strictEqual(r.data.role, 'admin');
      r = await call('/auth/login', 'POST', { email: 'admin-e2e@example.com', password: 'motdepasse-e2e-1' });
      assert.strictEqual(r.status, 200); adminToken = r.data.token; assert.ok(adminToken);
    });

    const makeUser = async (email, first, last, specialty) => {
      let r = await call('/auth/register', 'POST',
        { email, password: 'motdepasse-e2e-1', firstName: first, lastName: last });
      assert.strictEqual(r.status, 201, JSON.stringify(r.data));
      assert.strictEqual(r.data.accountStatus, 'pending_email_verification');
      assert.strictEqual(r.data.token, undefined); // pas de session avant vérification
      // Connexion refusée tant que l'e-mail n'est pas vérifié.
      r = await call('/auth/login', 'POST', { email, password: 'motdepasse-e2e-1' });
      assert.strictEqual(r.status, 403); assert.strictEqual(r.data.error, 'email-not-verified');
      // Validation via le lien capturé dans l'e-mail simulé.
      r = await call('/auth/verify-email?token=' + mailToken(email));
      assert.strictEqual(r.status, 200); assert.ok(r.data.token);
      const token = r.data.token;
      r = await call('/profile', 'PUT', { firstName: first, lastName: last,
        bio: 'Chef de test automatisé, je partage mes recettes maison.',
        specialties: [specialty] }, token);
      assert.strictEqual(r.status, 200, JSON.stringify(r.data));
      // Validation admin (modération) via session admin connectée.
      r = await call('/admin/moderation/queue', 'GET', null, adminToken);
      const pending = r.data.profiles.find((p) => p.email === email);
      assert.ok(pending, 'profil en file de modération');
      r = await call('/admin/moderation/profiles/' + pending.id + '/approve',
        'POST', {}, adminToken);
      assert.strictEqual(r.status, 200); assert.strictEqual(r.data.moderationStatus, 'approved');
      // Connexion réelle après validation complète.
      r = await call('/auth/login', 'POST', { email, password: 'motdepasse-e2e-1' });
      assert.strictEqual(r.status, 200); assert.ok(r.data.token);
      return { id: pending.id, token: r.data.token, email };
    };

    await step('Inscription + e-mail simulé + validation + connexion (Alice)',
      async () => { alice = await makeUser('alice-e2e@example.com', 'Alice', 'Test', 'Cuisine maison'); });
    await step('Inscription + e-mail simulé + validation + connexion (Bob)',
      async () => { bob = await makeUser('bob-e2e@example.com', 'Bob', 'Test', 'Pâtisserie'); });

    await step('Communauté : les deux profils validés sont visibles', async () => {
      const r = await call('/community/profiles?limit=50&offset=0');
      const list = r.data.profiles || r.data;
      assert.ok(list.some((p) => p.id === alice.id));
      assert.ok(list.some((p) => p.id === bob.id));
      return list.length + ' profils';
    });

    await step('Recette : création, modération image, publication', async () => {
      const png = Buffer.alloc(33);
      Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]).copy(png, 0);
      png.writeUInt32BE(13, 8); png.write('IHDR', 12, 'ascii');
      png.writeUInt32BE(400, 16); png.writeUInt32BE(300, 20);
      let r = await call('/recipes', 'POST', {
        recipe_name: 'Plat E2E automatisé',
        description: 'Recette créée par le test automatique de bout en bout.',
        prep_time: 10, cook_time: 15, servings: 2,
        ingredients: ['Farine: 200 g', 'Sel: 1 pincée'],
        steps: ['Mélanger puis cuire doucement jusqu’à dorure.'],
        picture: 'data:image/png;base64,' + png.toString('base64') }, alice.token);
      assert.strictEqual(r.status, 201, JSON.stringify(r.data));
      recipeId = r.data.id;
      r = await call('/recipes');
      assert.ok(!r.data.some((x) => String(x.id) === String(recipeId)),
        'non publiée avant modération');
      r = await call('/admin/moderation/queue', 'GET', null, adminToken);
      const img = r.data.recipePhotos.find((x) => String(x.recipeId) === String(recipeId));
      assert.ok(img, 'photo en file de modération');
      r = await call('/admin/moderation/images/' + img.id + '/approve',
        'POST', {}, adminToken);
      assert.strictEqual(r.data.status, 'approved');
      r = await call('/recipes');
      assert.ok(r.data.some((x) => String(x.id) === String(recipeId)), 'publiée après validation');
    });

    await step('Favoris : Bob ajoute la recette, la retrouve', async () => {
      let r = await call('/favorites', 'POST', { recipeId }, bob.token);
      assert.ok((r.data || []).map(String).includes(String(recipeId)), JSON.stringify(r.data));
      r = await call('/favorites', 'GET', null, bob.token);
      assert.ok(JSON.stringify(r.data).includes(String(recipeId)));
    });

    await step('Commentaire noté sur la recette', async () => {
      const r = await call('/recipes/' + recipeId + '/reviews', 'POST',
        { rating: 5, comment: 'Excellent, test automatique.' }, bob.token);
      assert.strictEqual(r.status, 201, JSON.stringify(r.data));
    });

    await step('Discussion : demande, acceptation, message, réponse', async () => {
      let r = await call('/conversations/requests', 'POST', { userId: bob.id }, alice.token);
      assert.strictEqual(r.status, 201, JSON.stringify(r.data));
      convId = r.data.id;
      r = await call('/conversations/' + convId + '/messages', 'POST',
        { text: 'Trop tôt' }, alice.token);
      assert.strictEqual(r.status, 403); // pas avant acceptation
      r = await call('/conversations/' + convId + '/approve', 'POST', {}, bob.token);
      assert.strictEqual(r.status, 200, JSON.stringify(r.data));
      r = await call('/conversations/' + convId + '/messages', 'POST',
        { text: 'Bonjour Bob, test automatique.' }, alice.token);
      assert.strictEqual(r.status, 201, JSON.stringify(r.data));
      r = await call('/conversations/' + convId + '/messages', 'GET', null, bob.token);
      assert.ok(r.data.messages.some((m) => m.text.includes('test automatique')));
      r = await call('/conversations/' + convId + '/messages', 'POST',
        { text: 'Bien reçu !' }, bob.token);
      assert.strictEqual(r.status, 201);
    });

    await step('Notifications : demande et message reçus, marquage lu', async () => {
      let r = await call('/notifications', 'GET', null, bob.token);
      assert.ok(r.data.notifications.some((n) => n.type === 'request-received'));
      assert.ok(r.data.notifications.some((n) => n.type === 'message-received'));
      r = await call('/notifications/read-all', 'POST', {}, bob.token);
      assert.strictEqual(r.status, 200);
    });

    await step('Sécurité : invité refusé sur les zones membre', async () => {
      for (const p of ['/profile', '/favorites', '/conversations', '/notifications']) {
        const r = await call(p); assert.strictEqual(r.status, 401, p);
      }
      const r = await call('/admin/users');
      assert.ok([401, 403].includes(r.status));
    });

    await step('Déconnexion : session invalidée', async () => {
      let r = await call('/auth/logout', 'POST', {}, alice.token);
      assert.strictEqual(r.status, 200);
      r = await call('/auth/session', 'GET', null, alice.token);
      assert.strictEqual(r.status, 401);
    });
  } finally {
    server.close(); stub.close();
  }
  const failed = results.filter((r) => r[0] !== 'OK');
  console.log('\nRésultat parcours API : ' +
    (results.length - failed.length) + '/' + results.length + ' étapes OK');
  if (failed.length) process.exit(1);
})().catch((e) => { console.error('ÉCHEC parcours E2E :', e.message); process.exit(1); });
