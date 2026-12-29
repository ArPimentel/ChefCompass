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
  const googleProfiles = {
    'google-existing': { email: 'google-existing-e2e@example.com', sub: 'sub-existing', given_name: 'Google', family_name: 'Existing' },
    'google-new': { email: 'google-new-e2e@example.com', sub: 'sub-new', given_name: 'Google', family_name: 'New' },
  };
  const stub = http.createServer((req, res) => {
    let d = ''; req.on('data', (c) => d += c);
    req.on('end', () => {
      res.setHeader('Content-Type', 'application/json');
      if (req.url.startsWith('/tokeninfo')) {
        const token = new URL(req.url, 'http://127.0.0.1').searchParams.get('id_token');
        const profile = googleProfiles[token];
        if (!profile) { res.statusCode = 400; return res.end('{}'); }
        return res.end(JSON.stringify({ ...profile, aud: 'google-e2e-client', iss: 'https://accounts.google.com', exp: Math.floor(Date.now() / 1000) + 3600, email_verified: 'true' }));
      }
      try { emails.push(JSON.parse(d || '{}')); } catch {}
      res.end('{"id":"e2e"}');
    });
  });
  await new Promise((r) => stub.listen(0, '127.0.0.1', r));
  process.env.RESEND_API_KEY = 'e2e-fake-key';
  process.env.RESEND_API_URL = 'http://127.0.0.1:' + stub.address().port + '/emails';
  process.env.MAIL_FROM = 'Chefs’ Compass <contact@chef-compass.fr>';
  process.env.GOOGLE_CLIENT_ID = 'google-e2e-client';
  process.env.GOOGLE_TOKENINFO_URL = 'http://127.0.0.1:' + stub.address().port + '/tokeninfo';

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
  const resetMailToken = (to) => {
    const mail = [...emails].reverse().find((m) =>
      JSON.stringify(m.to || '').includes(to) && /reset-password-token=/.test(JSON.stringify(m)));
    assert.ok(mail, 'e-mail de définition de mot de passe capturé pour ' + to);
    return JSON.stringify(mail).match(/reset-password-token=([A-Za-z0-9_-]+)/)[1];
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

    await step('Google : e-mail vérifié par Google, session immédiate', async () => {
      // Compte mot de passe existant mais jamais confirmé par le lien.
      let r = await call('/auth/register', 'POST', { email: 'google-existing-e2e@example.com', password: 'motdepasse-e2e-1', firstName: 'Google', lastName: 'Existing' });
      assert.strictEqual(r.status, 201, JSON.stringify(r.data));
      r = await call('/auth/login', 'POST', { email: 'google-existing-e2e@example.com', password: 'motdepasse-e2e-1' });
      assert.strictEqual(r.status, 403); assert.strictEqual(r.data.error, 'email-not-verified');
      r = await call('/auth/google', 'POST', { idToken: 'google-existing', lang: 'fr' });
      assert.strictEqual(r.status, 200, JSON.stringify(r.data)); assert.ok(r.data.token);
      assert.strictEqual(r.data.emailVerifiedByGoogle, true);
      const existingToken = r.data.token;
      r = await call('/profile', 'GET', null, existingToken);
      assert.strictEqual(r.status, 200); assert.strictEqual(r.data.verified, true);
      assert.strictEqual(r.data.emailVerificationRequired, false);
      // Nouveau compte Google : vérifié, session ouverte, modération pending.
      r = await call('/auth/google', 'POST', { idToken: 'google-new', lang: 'fr' });
      assert.strictEqual(r.status, 200, JSON.stringify(r.data)); assert.ok(r.data.token);
      assert.strictEqual(r.data.isNewUser, true);
      const newToken = r.data.token;
      r = await call('/profile', 'GET', null, newToken);
      assert.strictEqual(r.data.verified, true);
      assert.strictEqual(r.data.moderationStatus, 'pending');
      // En attente + incomplet : invisible dans la liste publique et son compteur.
      r = await call('/community/profiles?limit=50&offset=0');
      assert.strictEqual(r.status, 200);
      assert.ok(!r.data.profiles.some((p) => /Google (New|Existing)/.test(p.firstName + ' ' + p.lastName)), 'profil pending visible publiquement');
      assert.strictEqual(r.data.total, r.data.profiles.length);
      // Résumé Admin Communauté : tous les pending comptent, même
      // incomplets / e-mail non vérifié (bug compteur à 0).
      r = await call('/auth/register', 'POST', { email: 'pending-unverified-e2e@example.com', password: 'motdepasse-e2e-1', firstName: 'Pending', lastName: 'Unverified' });
      assert.strictEqual(r.status, 201, JSON.stringify(r.data));
      r = await call('/admin/moderation/queue', 'GET', null, adminToken);
      assert.strictEqual(r.status, 200);
      const queued = r.data.profiles.map((p) => p.email);
      for (const email of ['google-new-e2e@example.com', 'google-existing-e2e@example.com', 'pending-unverified-e2e@example.com'])
        assert.ok(queued.includes(email), 'pending absent du résumé admin : ' + email);
      const unverified = r.data.profiles.find((p) => p.email === 'pending-unverified-e2e@example.com');
      assert.strictEqual(unverified.verified, false);
      // L'admin peut valider même incomplet/non vérifié…
      r = await call('/admin/moderation/profiles/' + unverified.id + '/approve', 'POST', {}, adminToken);
      assert.strictEqual(r.status, 200, JSON.stringify(r.data));
      assert.strictEqual(r.data.moderationStatus, 'approved');
      assert.strictEqual(r.data.communityVisible, false);
      // …mais le profil reste invisible publiquement et hors file pending.
      r = await call('/community/profiles?limit=50&offset=0');
      assert.ok(!r.data.profiles.some((p) => p.email === 'pending-unverified-e2e@example.com' || (p.firstName + ' ' + p.lastName) === 'Pending Unverified'));
      r = await call('/admin/moderation/queue', 'GET', null, adminToken);
      assert.ok(!r.data.profiles.some((p) => p.email === 'pending-unverified-e2e@example.com'));
      // Cas membre : compte supprimé, reconnexion Google = nouveau compte
      // vérifié par Google, session immédiate, aucune confirmation e-mail.
      r = await call('/account', 'DELETE', { confirmation: 'SUPPRIMER', recipes: 'anonymize' }, newToken);
      assert.strictEqual(r.status, 200, JSON.stringify(r.data));
      r = await call('/auth/google', 'POST', { idToken: 'google-new', lang: 'fr' });
      assert.strictEqual(r.status, 200, JSON.stringify(r.data)); assert.ok(r.data.token);
      assert.strictEqual(r.data.isNewUser, true);
      assert.strictEqual(r.data.emailVerifiedByGoogle, true);
      const googleToken = r.data.token;
      r = await call('/profile', 'GET', null, googleToken);
      assert.strictEqual(r.data.verified, true);
      assert.strictEqual(r.data.emailVerificationRequired, false);
      const googleId = r.data.id;
      // Déconnexion, puis mot de passe refusé avec message clair compte Google.
      r = await call('/auth/logout', 'POST', {}, googleToken);
      assert.strictEqual(r.status, 200);
      r = await call('/auth/login', 'POST', { email: 'google-new-e2e@example.com', password: 'motdepasse-e2e-1' });
      assert.strictEqual(r.status, 409, JSON.stringify(r.data));
      assert.strictEqual(r.data.error, 'google-account-no-password');
      assert.strictEqual(r.data.canSetPassword, true);
      // Définir un mot de passe par e-mail, puis connexion mot de passe OK.
      r = await call('/auth/forgot-password', 'POST', { email: 'google-new-e2e@example.com', lang: 'fr' });
      assert.strictEqual(r.status, 200);
      r = await call('/auth/reset-password', 'POST', { token: resetMailToken('google-new-e2e@example.com'), password: 'Motdepasse-e2e-2!', lang: 'fr' });
      assert.strictEqual(r.status, 200, JSON.stringify(r.data));
      r = await call('/auth/login', 'POST', { email: 'google-new-e2e@example.com', password: 'Motdepasse-e2e-2!' });
      assert.strictEqual(r.status, 200, JSON.stringify(r.data)); assert.ok(r.data.token);
      const passwordToken = r.data.token;
      // Reconnexion Google toujours possible sur le même compte.
      r = await call('/auth/google', 'POST', { idToken: 'google-new', lang: 'fr' });
      assert.strictEqual(r.status, 200); assert.strictEqual(r.data.isNewUser, false);
      // Validation admin du profil incomplet : acquise, invisible jusqu'à complet.
      r = await call('/admin/moderation/profiles/' + googleId + '/approve', 'POST', {}, adminToken);
      assert.strictEqual(r.status, 200, JSON.stringify(r.data));
      assert.strictEqual(r.data.moderationStatus, 'approved');
      assert.strictEqual(r.data.communityVisible, false);
      r = await call('/community/profiles?limit=50&offset=0');
      assert.ok(!r.data.profiles.some((p) => (p.firstName + ' ' + p.lastName) === 'Google New'));
      // Profil complété (bio + spécialité, e-mail déjà vérifié par Google) : visible.
      r = await call('/profile', 'PUT', { firstName: 'Google', lastName: 'New',
        bio: 'Chef de test automatisé, je partage mes recettes maison.',
        specialties: ['Cuisine maison'] }, passwordToken);
      assert.strictEqual(r.status, 200, JSON.stringify(r.data));
      r = await call('/community/profiles?limit=50&offset=0');
      assert.ok(r.data.profiles.some((p) => (p.firstName + ' ' + p.lastName) === 'Google New'), 'visible une fois complet');
    });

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
      // Admin test : note et commentaire acceptés, invisibles des
      // membres et hors compteurs (moyenne publique inchangée).
      let r = await call('/recipes/' + recipeId + '/rating', 'PUT', { rating: 5 }, adminToken);
      assert.strictEqual(r.status, 200, JSON.stringify(r.data));
      assert.strictEqual(r.data.ratingSummary.count, 0);
      assert.strictEqual(r.data.ratingSummary.myRating, 5);
      r = await call('/recipes/' + recipeId + '/comments', 'POST', { content: 'Commentaire admin de test.' }, adminToken);
      assert.strictEqual(r.status, 201, JSON.stringify(r.data));
      r = await call('/recipes/' + recipeId + '/comments');
      assert.ok(!r.data.some((x) => String(x.content || x.comment).includes('admin de test')), 'commentaire admin invisible du public');
      r = await call('/recipes/' + recipeId + '/comments', 'GET', null, adminToken);
      assert.ok(r.data.some((x) => String(x.content || x.comment).includes('admin de test')), 'commentaire admin visible par admin');
      r = await call('/recipes/' + recipeId + '/reviews', 'POST',
        { rating: 5, comment: 'Excellent, test automatique.' }, bob.token);
      assert.strictEqual(r.status, 201, JSON.stringify(r.data));
      // La note séparée revient avec le commentaire : étoiles pleines.
      assert.strictEqual(r.data.rating, 5); assert.strictEqual(r.data.score, 5);
      const commentId = r.data.id;
      // Modifier son commentaire sans toucher sa note, date de modification.
      r = await call('/comments/' + commentId, 'PATCH', { content: 'Excellent, modifié.' }, alice.token);
      assert.strictEqual(r.status, 403);
      r = await call('/comments/' + commentId, 'PATCH', { content: 'Excellent, modifié.' }, bob.token);
      assert.strictEqual(r.status, 200, JSON.stringify(r.data));
      assert.ok(r.data.updatedAt && r.data.content.includes('modifié'));
      // Modifier puis supprimer sa note indépendamment du commentaire.
      r = await call('/recipes/' + recipeId + '/rating', 'PUT', { rating: 3 }, bob.token);
      assert.strictEqual(r.data.ratingSummary.average, 3);
      assert.strictEqual(r.data.ratingSummary.count, 1);
      r = await call('/recipes/' + recipeId + '/comments', 'GET', null, bob.token);
      assert.strictEqual(r.data.find((c) => c.id === commentId).rating, 3);
      r = await call('/recipes/' + recipeId + '/rating', 'DELETE', null, bob.token);
      assert.strictEqual(r.status, 200); assert.strictEqual(r.data.deletedRating, true);
      assert.strictEqual(r.data.ratingSummary.count, 0); assert.strictEqual(r.data.ratingSummary.average, 0); assert.strictEqual(r.data.ratingSummary.myRating, 0);
      r = await call('/recipes/' + recipeId + '/comments', 'GET', null, bob.token);
      assert.ok(r.data.some((c) => c.id === commentId && Number(c.rating || c.score || 0) === 0), 'commentaire gardé sans note');
      // Validateur qualité : gibberish et spam refusés en création
      // comme en modification, avis courts légitimes acceptés.
      r = await call('/recipes/' + recipeId + '/comments', 'POST',
        { content: 'rerererereerersgdfggddfgdfgdfgdgdfg' }, alice.token);
      assert.strictEqual(r.status, 400); assert.strictEqual(r.data.error, 'comment-invalid-content');
      r = await call('/recipes/' + recipeId + '/comments', 'POST',
        { content: 'Visite www.spam-example.com vite' }, alice.token);
      assert.strictEqual(r.status, 400); assert.strictEqual(r.data.reason, 'link');
      r = await call('/comments/' + commentId, 'PATCH', { content: 'asdfghjkl' }, bob.token);
      assert.strictEqual(r.status, 400); assert.strictEqual(r.data.error, 'comment-invalid-content');
      r = await call('/recipes/' + recipeId + '/comments', 'GET', null, bob.token);
      assert.ok(r.data.some((c) => c.id === commentId && c.content.includes('modifié')),
        'commentaire inchangé après modification refusée');
      r = await call('/recipes/' + recipeId + '/comments', 'POST', { content: 'Très bon !' }, alice.token);
      assert.strictEqual(r.status, 201, JSON.stringify(r.data));
      const shortCommentId = r.data.id;
      r = await call('/comments/' + shortCommentId, 'DELETE', null, alice.token);
      assert.strictEqual(r.status, 200);
      // Supprimer son commentaire directement, sans e-mail admin.
      r = await call('/comments/' + commentId, 'DELETE', null, bob.token);
      assert.strictEqual(r.status, 200); assert.strictEqual(r.data.deleted, commentId);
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

    await step('Partage recette : ami approuvé seulement, message en discussion', async () => {
      let r = await call('/conversations/share-recipe', 'POST',
        { userIds: [bob.id, 'profil-exemple'], recipeId, preset: 'look', lang: 'fr' }, alice.token);
      assert.strictEqual(r.status, 201, JSON.stringify(r.data));
      assert.strictEqual(r.data.results.find((x) => x.userId === bob.id)?.ok, true);
      assert.strictEqual(r.data.results.find((x) => x.userId === 'profil-exemple')?.ok, false);
      r = await call('/conversations/' + convId + '/messages', 'GET', null, bob.token);
      assert.ok(r.data.messages.some((m) => String(m.recipeId) === String(recipeId)), 'recette reçue dans la discussion');
    });

    await step('Notifications : demande et message reçus, marquage lu', async () => {
      let r = await call('/notifications', 'GET', null, bob.token);
      assert.ok(r.data.notifications.some((n) => n.type === 'request-received'));
      assert.ok(r.data.notifications.some((n) => n.type === 'message-received'));
      r = await call('/notifications/read-all', 'POST', {}, bob.token);
      assert.strictEqual(r.status, 200);
      // Suppression réelle (swipe) : la sienne oui, celle d'autrui non.
      r = await call('/notifications', 'GET', null, bob.token);
      const mine = r.data.notifications[0];
      assert.ok(mine?.id);
      r = await call('/notifications/' + mine.id, 'DELETE', null, alice.token);
      assert.strictEqual(r.status, 404);
      r = await call('/notifications/' + mine.id, 'DELETE', null, bob.token);
      assert.strictEqual(r.status, 200);
      r = await call('/notifications', 'GET', null, bob.token);
      assert.ok(!r.data.notifications.some((n) => n.id === mine.id));
    });

    await step('Notifications orphelines : chat/message/conversation supprimés', async () => {
      // Chat supprimé pour Bob : anciennes notifications parties, cloche recalculée.
      let r = await call('/conversations/' + convId + '/messages', 'POST', { text: 'Avant suppression du chat' }, alice.token);
      assert.strictEqual(r.status, 201);
      r = await call('/notifications', 'GET', null, bob.token);
      assert.ok(r.data.notifications.some((n) => n.conversationId === convId && n.type === 'message-received'));
      const unreadBefore = r.data.unreadCount;
      r = await call('/conversations/' + convId + '/preferences', 'POST', { deleted: true }, bob.token);
      assert.strictEqual(r.status, 200); assert.ok(r.data.unreadCount < unreadBefore);
      r = await call('/notifications', 'GET', null, bob.token);
      assert.ok(!r.data.notifications.some((n) => n.conversationId === convId));
      assert.strictEqual(r.data.unreadCount, r.data.notifications.filter((n) => !n.read && !n.muted).length);
      // Nouveau message : seule sa notification revient.
      r = await call('/conversations/' + convId + '/messages', 'POST', { text: 'Nouveau départ' }, alice.token);
      assert.strictEqual(r.status, 201); const revivedMessageId = r.data.id;
      r = await call('/notifications', 'GET', null, bob.token);
      const revived = r.data.notifications.filter((n) => n.conversationId === convId && n.type === 'message-received');
      assert.strictEqual(revived.length, 1); assert.strictEqual(revived[0].messageId, revivedMessageId);
      // Suppression demandée par Alice (non-admin) : confirmation e-mail requise (202, workflow main), notification conservée jusqu'à confirmation.
      r = await call('/messages/' + revivedMessageId, 'DELETE', null, alice.token);
      assert.strictEqual(r.status, 202);
      r = await call('/notifications', 'GET', null, bob.token);
      assert.ok(r.data.notifications.some((n) => n.messageId === revivedMessageId));
      // Conversation supprimée : plus aucune notification liée, annulation sans cible morte.
      r = await call('/conversations/' + convId + '/messages', 'POST', { text: 'Dernier message' }, alice.token);
      assert.strictEqual(r.status, 201);
      r = await call('/conversations/' + convId, 'DELETE', null, bob.token);
      assert.strictEqual(r.status, 200);
      r = await call('/notifications', 'GET', null, bob.token);
      assert.ok(!r.data.notifications.some((n) => n.conversationId === convId));
      r = await call('/notifications', 'GET', null, alice.token);
      const cancelled = r.data.notifications.find((n) => n.type === 'request-cancelled');
      assert.ok(cancelled); assert.ok(!cancelled.conversationId);
      // Recréer un fil propre pour la suite du parcours.
      r = await call('/conversations/requests', 'POST', { userId: bob.id }, alice.token);
      assert.strictEqual(r.status, 201); convId = r.data.id;
      r = await call('/conversations/' + convId + '/approve', 'POST', {}, bob.token);
      assert.strictEqual(r.status, 200);
      r = await call('/conversations/' + convId + '/messages', 'POST', { text: 'Fil recréé' }, alice.token);
      assert.strictEqual(r.status, 201);
    });

    await step('Refus profil : invisible, recettes masquées, correction, revalidation', async () => {
      let r = await call('/admin/moderation/profiles/' + alice.id + '/reject', 'POST', {}, adminToken);
      assert.strictEqual(r.status, 200, JSON.stringify(r.data));
      assert.strictEqual(r.data.moderationStatus, 'rejected');
      assert.strictEqual(r.data.communityVisible, false);
      r = await call('/community/profiles?limit=50&offset=0&q=Alice');
      assert.ok(!r.data.profiles.some((x) => x.id === alice.id), 'refusée visible en recherche communauté');
      assert.strictEqual(r.data.total, r.data.profiles.length);
      r = await call('/recipes');
      assert.ok(!r.data.some((x) => String(x.id) === String(recipeId)), 'recette refusée encore publique');
      r = await call('/admin/moderation/queue', 'GET', null, adminToken);
      assert.ok(r.data.rejectedProfiles.some((x) => x.id === alice.id), 'refusée absente Admin');
      // Membre informée, session limitée : connexion OK pour corriger.
      r = await call('/auth/login', 'POST', { email: alice.email, password: 'motdepasse-e2e-1' });
      assert.strictEqual(r.status, 200, JSON.stringify(r.data)); assert.ok(r.data.token);
      const rejectedToken = r.data.token;
      r = await call('/notifications', 'GET', null, rejectedToken);
      assert.ok(r.data.notifications.some((n) => n.type === 'profile-rejected'));
      r = await call('/conversations', 'GET', null, rejectedToken);
      assert.ok(!r.data.some((c) => !c.adminDirect), 'discussion sociale visible pour refusée');
      // Enregistrement du profil corrigé = redemande automatique.
      r = await call('/profile', 'PUT', { firstName: 'Alice', lastName: 'Test',
        bio: 'Chef de test automatisé, profil corrigé après refus admin.',
        specialties: ['Cuisine maison'] }, rejectedToken);
      assert.strictEqual(r.status, 200, JSON.stringify(r.data));
      assert.strictEqual(r.data.reviewRequested, true);
      assert.strictEqual(r.data.moderationStatus, 'pending');
      r = await call('/community/profiles?limit=50&offset=0&q=Alice');
      assert.ok(!r.data.profiles.some((x) => x.id === alice.id), 'pending visible avant revalidation');
      // Admin réexamine et revalide : profil + recette reviennent.
      r = await call('/admin/moderation/profiles/' + alice.id + '/approve', 'POST', {}, adminToken);
      assert.strictEqual(r.status, 200, JSON.stringify(r.data));
      assert.strictEqual(r.data.moderationStatus, 'approved');
      r = await call('/community/profiles?limit=50&offset=0&q=Alice');
      assert.ok(r.data.profiles.some((x) => x.id === alice.id), 'revalidée invisible');
      r = await call('/recipes');
      assert.ok(r.data.some((x) => String(x.id) === String(recipeId)), 'recette revalidée invisible');
      alice.token = rejectedToken;
    });

    await step('Profil TEST : mot de passe temporaire admin seulement', async () => {
      let r = await call('/admin/test-profile', 'POST',
        { firstName: 'Oubli', email: 'oubli-test@example.com', password: 'ancien-mot-de-passe-test', specialty: 'Cuisine de test' }, adminToken);
      assert.strictEqual(r.status, 201, JSON.stringify(r.data));
      assert.strictEqual(r.data.isTestProfile, true);
      const testId = r.data.id;
      r = await call('/auth/login', 'POST', { email: 'oubli-test@example.com', password: 'ancien-mot-de-passe-test' });
      assert.strictEqual(r.status, 200, JSON.stringify(r.data));
      const oldTestToken = r.data.token;
      // Jamais un vrai profil, même pour l'admin.
      r = await call('/admin/users/' + alice.id + '/test-password-reset', 'POST', {}, adminToken);
      assert.strictEqual(r.status, 403); assert.strictEqual(r.data.error, 'test-profile-required');
      // Le modérateur ne crée pas de profil test : il ne peut pas reset non plus.
      r = await call('/admin/users/' + bob.id + '/role', 'PATCH', { role: 'moderator' }, adminToken);
      assert.strictEqual(r.status, 200, JSON.stringify(r.data));
      r = await call('/admin/users/' + testId + '/test-password-reset', 'POST', {}, bob.token);
      assert.strictEqual(r.status, 403); assert.strictEqual(r.data.error, 'admin-required');
      r = await call('/admin/users/' + bob.id + '/role', 'PATCH', { role: 'user' }, adminToken);
      assert.strictEqual(r.status, 200, JSON.stringify(r.data));
      r = await call('/admin/users/' + testId + '/test-password-reset', 'POST', {});
      assert.strictEqual(r.status, 401);
      // Admin : temporaire fort, une seule réponse, anciennes sessions coupées.
      r = await call('/admin/users/' + testId + '/test-password-reset', 'POST', {}, adminToken);
      assert.strictEqual(r.status, 200, JSON.stringify(r.data));
      assert.ok(r.data.temporaryPassword.length >= 20);
      assert.strictEqual(r.data.sessionsInvalidated, 1);
      const temporaryPassword = r.data.temporaryPassword;
      r = await call('/auth/session', 'GET', null, oldTestToken);
      assert.strictEqual(r.status, 401);
      r = await call('/auth/login', 'POST', { email: 'oubli-test@example.com', password: 'ancien-mot-de-passe-test' });
      assert.strictEqual(r.status, 401);
      r = await call('/auth/login', 'POST', { email: 'oubli-test@example.com', password: temporaryPassword });
      assert.strictEqual(r.status, 200, JSON.stringify(r.data)); assert.ok(r.data.token);
      // Le temporaire ne réapparaît pas dans la liste admin.
      r = await call('/admin/users', 'GET', null, adminToken);
      assert.strictEqual(r.status, 200);
      assert.ok(!JSON.stringify(r.data).includes(temporaryPassword));
});

    await step('Compte supprimé : aucune notification Chef not found', async () => {
      let r = await call('/conversations/' + convId + '/messages', 'POST', { text: 'Message avant suppression du compte' }, bob.token);
      assert.strictEqual(r.status, 201);
      r = await call('/notifications', 'GET', null, alice.token);
      assert.ok(r.data.notifications.some((n) => n.actorId === bob.id && n.type === 'message-received'));
      r = await call('/account', 'DELETE', { password: 'motdepasse-e2e-1', confirmation: 'SUPPRIMER', recipes: 'anonymize' }, bob.token);
      assert.strictEqual(r.status, 200, JSON.stringify(r.data));
      r = await call('/notifications', 'GET', null, alice.token);
      assert.ok(!r.data.notifications.some((n) => n.actorId === bob.id));
      assert.ok(!r.data.notifications.some((n) => n.actorName === 'Chef not found'));
      assert.strictEqual(r.data.unreadCount, r.data.notifications.filter((n) => !n.read && !n.muted).length);
      r = await call('/conversations', 'GET', null, alice.token);
      assert.ok(r.data.filter((c) => c.id === convId).every((c) => !JSON.stringify(c).includes('bob')), 'discussion conservée anonymisée, sans identité du compte supprimé');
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
