const assert = require('assert');
delete process.env.ADMIN_TOKEN; // aucun code d'accès admin
process.env.ADMIN_EMAIL='boss@example.com';
// Environnement déterministe : aucun service externe configuré au départ,
// surtout pas de vraie DATABASE_URL pendant les tests.
for (const key of ['DATABASE_URL','RESEND_API_KEY','RESEND_API_URL','MAIL_FROM','GOOGLE_CLIENT_ID','GOOGLE_TOKENINFO_URL','RECAPTCHA_SECRET','RECAPTCHA_SITE_KEY','RECAPTCHA_VERIFY_URL','IMAGE_MODERATION_URL','FRONTEND_URL','PUBLIC_API_URL','EMAIL_VERIFICATION_URL','MODERATION_WEBHOOK_URL','ADMIN_NOTIFICATION_EMAIL']) delete process.env[key];
const { getAuthConfig } = require('./auth');
const { createStore, SCHEMA_SQL, sanitizeError } = require('./db');
assert.deepStrictEqual(
  (({ emailConfigured, emailVerificationRequired, googleConfigured, recaptchaConfigured, databaseConfigured }) =>
    ({ emailConfigured, emailVerificationRequired, googleConfigured, recaptchaConfigured, databaseConfigured }))(getAuthConfig({})),
  { emailConfigured: false, emailVerificationRequired: true, googleConfigured: false, recaptchaConfigured: false, databaseConfigured: false });
const configured = getAuthConfig({ RESEND_API_KEY: 'fake-resend-secret', GOOGLE_CLIENT_ID: 'public-client-id', RECAPTCHA_SECRET: 'fake-recaptcha-secret', RECAPTCHA_SITE_KEY: 'public-site-key', DATABASE_URL: 'postgres://fake' });
assert.strictEqual(configured.emailVerificationRequired, true);
assert.strictEqual(configured.googleClientId, 'public-client-id'); // public, destiné au front
assert.ok(!JSON.stringify(configured).includes('fake-resend-secret'));
const { buildEmail, buildAdminEmail } = require('./emails');
for (const kind of ['verify','welcome','reset','passwordChanged','deleted','newDevice']) {
  for (const lang of ['fr','en','es']) {
    const mail = buildEmail(kind, lang, { name: '<Camille>', link: 'https://chef-compass.fr/?lang=' + lang });
    assert.ok(mail.subject.includes('Chefs’ Compass')); assert.ok(mail.html.includes('Chefs’ <span')); assert.ok(mail.html.includes('&lt;Camille&gt;'));
    assert.ok(!mail.html.includes('<Camille>')); assert.ok(mail.text.includes('Chefs’ Compass'));
  }
}
const { DEFAULTS: EMAIL_TEMPLATE_DEFAULTS } = require('./email-templates');
for (const lang of ['fr','en','es']) {
  const mail = buildEmail('announcement', lang, { name: 'Camille Martin', announcement: 'Annonce <test> à tous', link: 'https://chef-compass.fr/community?lang=' + lang, template: EMAIL_TEMPLATE_DEFAULTS.announcement[lang] });
  assert.ok(mail.html.includes('https://chef-compass.fr/assets/icon-192.png'), lang + ' logo en-tête');
  assert.ok(mail.html.includes('mailto:contact@chef-compass.fr'), lang + ' signature contact');
  assert.ok(mail.html.includes('href="https://chef-compass.fr/community?lang=' + lang + '"'), lang + ' bouton annonce');
  assert.ok(mail.html.includes('href="https://chef-compass.fr"'), lang + ' lien site pied');
  assert.ok(mail.text.includes('contact@chef-compass.fr') && mail.text.includes('https://chef-compass.fr'), lang + ' texte signature');
  assert.ok(mail.html.includes('Annonce &lt;test&gt; à tous') && !mail.html.includes('Annonce <test>'), lang + ' annonce échappée');
}
for (const lang of ['fr','en','es']) {
  const mail = buildEmail('blank', lang, { name: 'Camille Martin', link: 'https://chef-compass.fr/community?lang=' + lang,
    template: { subject: 'Sujet <libre>', eyebrow: 'Nouveauté <x>', title: 'Titre <libre>', body: 'Bonjour {{prenom}},\n\nTexte libre <test>.' } });
  assert.ok(mail.html.includes('Nouveauté &lt;x&gt;') && mail.html.includes('Titre &lt;libre&gt;'), lang + ' intitulé/titre vide échappés');
  assert.ok(mail.html.includes('Texte libre &lt;test&gt;') && mail.html.includes('Chefs’ <span'), lang + ' texte libre même design');
}
for (const type of ['profile-pending-approval','profile-photo-pending','image-pending','content-report','translation-report','password-reset-no-email','inconnu']) {
  const mail = buildAdminEmail({ type, firstName: '<Camille>', lastName: 'MARTIN', email: 'membre@example.com', recipeName: 'Arepas <b>au</b> fromage', reporterName: 'Charlotte', contentType: 'comment', createdAt: '2026-12-23T20:14:30.917Z', action: 'POST /admin/moderation/profiles/x/approve (X-Admin-Token)', queueId: 'secret-queue' });
  assert.ok(mail.subject.includes('Chefs’ Compass'), type);
  assert.ok(mail.html.includes('Chefs’ <span') && mail.html.includes('/admin?lang=fr'), type);
  assert.ok(mail.html.includes('&lt;Camille&gt;') && !mail.html.includes('<Camille>'), type);
  for (const banned of ['X-Admin-Token', '/admin/moderation/', 'profile-pending-approval', 'secret-queue', '"type"', 'queueId']) {
    assert.ok(!mail.html.includes(banned) && !mail.text.includes(banned) && !mail.subject.includes(banned), type + ' contient ' + banned);
  }
}
assert.ok(buildAdminEmail({ type: 'profile-pending-approval', firstName: 'Camille', lastName: 'MARTIN', email: 'play@example.com', createdAt: '2026-12-23T20:14:30.917Z' }).text.includes('play@example.com'));
// Destinataire notifications admin : boîte dédiée prioritaire, repli ADMIN_EMAIL,
// sans toucher l'attribution du rôle admin (ADMIN_EMAIL seul, testée plus bas).
const { adminNotificationEmail } = require('./moderation');
assert.strictEqual(adminNotificationEmail({ ADMIN_EMAIL: 'Boss@Example.com', ADMIN_NOTIFICATION_EMAIL: ' ChefCompass6@Gmail.com ' }), 'chefcompass6@gmail.com');
assert.strictEqual(adminNotificationEmail({ ADMIN_EMAIL: 'Boss@Example.com' }), 'boss@example.com');
assert.strictEqual(adminNotificationEmail({ ADMIN_NOTIFICATION_EMAIL: 'chefcompass6@gmail.com' }), 'chefcompass6@gmail.com');
assert.strictEqual(adminNotificationEmail({}), '');
assert.ok(!JSON.stringify(configured).includes('fake-recaptcha-secret'));
for (const table of ['cc_users','cc_recipes','cc_favorites','cc_reviews','cc_conversations','cc_messages','cc_moderation_queue','cc_notifications','cc_recipe_translations']) {
  assert.ok(SCHEMA_SQL.includes('CREATE TABLE IF NOT EXISTS ' + table), table);
}
assert.ok(!sanitizeError(new Error('boom postgres://u:p@host/db'), 'postgres://u:p@host/db').includes('u:p'));
const server = require('./server');
(async () => {
  await new Promise((r) => server.listen(0, r));
  const base = 'http://127.0.0.1:' + server.address().port;
  const call = async (path, method = 'GET', body, token, admin, extraHeaders) => {
    const res = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}), ...(extraHeaders || {}) }, body: body ? JSON.stringify(body) : undefined });
    return { status: res.status, data: await res.json().catch(() => ({})) };
  };
  try {
    let r = await call('/health'); assert.strictEqual(r.status, 200); assert.strictEqual(r.data.recipes, 50);
    const healthRes = await fetch(base + '/health'); assert.ok((healthRes.headers.get('accept-ch') || '').includes('Sec-CH-UA-Model')); // Client Hints demandés pour identifier le modèle
    assert.strictEqual(r.data.persistence, 'memory'); assert.strictEqual(r.data.databaseConfigured, false);
    r = await call('/auth/config'); assert.strictEqual(r.status, 200);
    assert.strictEqual(r.data.emailConfigured, false); assert.strictEqual(r.data.emailVerificationRequired, true);
    assert.strictEqual(r.data.googleConfigured, false); assert.strictEqual(r.data.googleClientId, null);
    assert.strictEqual(r.data.recaptchaConfigured, false); assert.strictEqual(r.data.persistence, 'memory');
    r = await call('/auth/google', 'POST', { idToken: 'whatever' }); assert.strictEqual(r.status, 501); assert.strictEqual(r.data.googleConfigured, false);
    // DATABASE_URL injoignable : fallback mémoire, pas de crash, pas de fuite d'URL
    const deadStore = createStore({ users: new Map(), recipes: [], favorites: new Map(), reviews: [], conversations: [], messages: [], moderationQueue: [], notifications: [], translations: [], deletedSeedIds: new Set() }, { DATABASE_URL: 'postgres://test:test@127.0.0.1:1/test' });
    await deadStore.init(); assert.strictEqual(deadStore.mode, 'memory'); assert.ok(deadStore.lastError); assert.ok(!deadStore.lastError.includes('test:test'));
    r = await call('/auth/register', 'POST', { email: 'blocked@example.com', password: 'motdepasse1' });
    assert.strictEqual(r.status, 503); assert.strictEqual(r.data.error, 'email-verification-unavailable'); assert.strictEqual(r.data.accountStatus, 'pending_email_verification');
    r = await call('/auth/login', 'POST', { email: 'blocked@example.com', password: 'motdepasse1' }); assert.strictEqual(r.status, 401); // aucun compte créé
    // Stub Resend dès le début pour le flux vérification bloquant
    const http0 = require('http'); const earlyEmails = [];
    const earlyStub = http0.createServer((req,res)=>{let d='';req.on('data',c=>d+=c);req.on('end',()=>{res.setHeader('Content-Type','application/json');earlyEmails.push(JSON.parse(d||'{}'));res.end(JSON.stringify({id:'early'}));});});
    await new Promise((resolve)=>earlyStub.listen(0,resolve));
    Object.assign(process.env,{RESEND_API_KEY:'early-key',RESEND_API_URL:'http://127.0.0.1:'+earlyStub.address().port+'/resend',MAIL_FROM:'Chefs’ Compass <test@example.com>'});
    // Admin de test : vraie session connectée, aucun code d'accès.
    r = await call('/auth/register', 'POST', { email: 'boss@example.com', password: 'motdepasse1' });
    assert.strictEqual(r.status, 201); assert.strictEqual(r.data.role, 'admin');
    assert.strictEqual(r.data.moderationStatus, 'pending');
    assert.strictEqual(r.data.accountStatus, 'pending_email_verification');
    assert.strictEqual(r.data.verificationEmailSent, true); assert.strictEqual(r.data.token, undefined);
    r = await call('/auth/login', 'POST', { email: 'boss@example.com', password: 'motdepasse1' });
    assert.strictEqual(r.status, 403); assert.strictEqual(r.data.error, 'email-not-verified'); assert.strictEqual(r.data.token, undefined);
    const bossMail0 = earlyEmails.filter((e) => e.to && e.to.includes('boss@example.com')).at(-1);
    assert.ok(bossMail0);
    r = await call('/auth/verify-email?token=' + bossMail0.text.match(/verify-email-token=([a-f0-9]+)/)[1]);
    assert.strictEqual(r.status, 200); assert.strictEqual(r.data.role, 'admin');
    assert.strictEqual(r.data.moderationStatus, 'approved'); assert.strictEqual(r.data.accountStatus, 'approved');
    r = await call('/auth/login', 'POST', { email: 'boss@example.com', password: 'motdepasse1' });
    let bossToken = r.data.token; assert.strictEqual(r.data.user.role, 'admin'); assert.strictEqual(r.data.sessionNeverExpires, true); assert.ok(Date.parse(r.data.expiresAt) > Date.now() + 365 * 86400000); // admin toujours connecté assert.strictEqual(r.data.user.verified, true);
    // Un en-tête code admin ne donne plus aucun accès.
    r = await call('/admin/moderation/queue', 'GET', null, null, null, { 'X-Admin-Token': 'test-admin-token' });
    assert.strictEqual(r.status, 401); assert.strictEqual(r.data.error, 'moderator-or-admin-required');
    r = await call('/auth/register', 'POST', { email: 'bad', password: 'short' }); assert.strictEqual(r.status, 400);
    r = await call('/auth/register', 'POST', { email: 'test@example.com', password: 'motdepasse1', firstName: 'Test' }); assert.strictEqual(r.status, 201); assert.strictEqual(r.data.moderationStatus, 'pending'); assert.strictEqual(r.data.adminNotified, false); // modération seulement après vérification
    assert.strictEqual(r.data.accountStatus, 'pending_email_verification'); assert.strictEqual(r.data.emailVerificationRequired, true); assert.strictEqual(r.data.verificationEmailSent, true); assert.strictEqual(r.data.token, undefined); assert.strictEqual(r.data.recaptchaConfigured, false);
    r = await call('/community/profiles'); assert.strictEqual(r.data.length, 0); // pending invisible communauté
    r = await call('/auth/login', 'POST', { email: 'test@example.com', password: 'wrong-password' }); assert.strictEqual(r.status, 401);
    r = await call('/auth/login', 'POST', { email: 'test@example.com', password: 'motdepasse1' }); assert.strictEqual(r.status, 403); assert.strictEqual(r.data.error, 'email-not-verified'); assert.strictEqual(r.data.token, undefined);
    r = await call('/auth/resend-verification', 'POST', { email: 'test@example.com' }); assert.strictEqual(r.status, 200); assert.strictEqual(r.data.verificationEmailSent, false); assert.ok(r.data.cooldownSeconds > 0); // cooldown 60s
    const earlyToken = earlyEmails.at(-1).text.match(/verify-email-token=([a-f0-9]+)/)[1];
    r = await call('/auth/verify-email?token=' + earlyToken); assert.strictEqual(r.status, 200); assert.strictEqual(r.data.accountStatus, 'pending_admin_moderation');
    assert.ok(r.data.token); assert.strictEqual(r.data.user.moderationStatus, 'pending'); // session immédiate, profil à compléter
    const verifySession = r.data.token;
    r = await call('/auth/session', 'GET', null, verifySession); assert.strictEqual(r.status, 200); assert.strictEqual(r.data.user.verified, true);
    r = await call('/community/profiles'); assert.strictEqual(r.data.length, 0); // pending toujours invisible communauté
    r = await call('/auth/login', 'POST', { email: 'test@example.com', password: 'motdepasse1' }); assert.strictEqual(r.status, 200);
    assert.strictEqual(r.data.user.moderationStatus, 'pending'); assert.strictEqual(r.data.user.accountStatus, 'pending_admin_moderation');
    let token = r.data.token;
    assert.strictEqual(r.data.sessionTtlHours, 4); assert.ok(Date.parse(r.data.expiresAt) <= Date.now() + 4 * 3600000 + 5000 && Date.parse(r.data.expiresAt) > Date.now() + 3.9 * 3600000);
    r = await call('/auth/session', 'GET', null, token); assert.strictEqual(r.status, 200); assert.strictEqual(r.data.sessionTtlHours, 4);
    r = await call('/auth/login', 'POST', { email: 'test@example.com', password: 'motdepasse1' }); const secondToken = r.data.token; assert.notStrictEqual(secondToken, token);
    r = await call('/auth/session', 'GET', null, token); assert.strictEqual(r.status, 200); // 2e connexion n'écrase pas la 1re
    r = await call('/auth/logout', 'POST', {}, secondToken); assert.strictEqual(r.status, 200);
    r = await call('/auth/session', 'GET', null, secondToken); assert.strictEqual(r.status, 401); assert.strictEqual(r.data.error, 'auth-required');
    r = await call('/auth/session', 'GET', null, token); assert.strictEqual(r.status, 200);
    // Paramètres de connexion : appareils connectés, révocation précise et globale.
    r = await call('/auth/sessions'); assert.strictEqual(r.status, 401);
    r = await call('/auth/login', 'POST', { email: 'test@example.com', password: 'motdepasse1' }, null, null, { 'User-Agent': 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36', 'cf-ipcity': 'Lille', 'cf-ipcountry': 'FR', 'cf-iplatitude': '50.639448', 'cf-iplongitude': '3.079195' });
    assert.strictEqual(r.status, 200); const phoneToken = r.data.token;
    r = await call('/auth/sessions', 'GET', null, token); assert.strictEqual(r.status, 200);
    assert.strictEqual(r.data.count, 2); assert.strictEqual(r.data.sessions.length, 2); assert.strictEqual(r.data.sessionCount, 3); // vérification + login regroupés (même appareil) + téléphone
    const current = r.data.sessions.find((x) => x.current); assert.ok(current && current.id); assert.strictEqual(current.groupedCount, 2); assert.strictEqual(current.sessionIds.length, 2); // doublons même type/navigateur/lieu = une ligne
    const phone = r.data.sessions.find((x) => x.device === 'phone');
    assert.ok(phone); assert.strictEqual(phone.os, 'Android'); assert.strictEqual(phone.browser, 'Chrome'); assert.strictEqual(phone.brand, ''); assert.strictEqual(phone.model, 'Pixel 8'); // pas de marque inventée
    assert.ok(phone.lastSeenAt && phone.createdAt && !phone.current);
    assert.strictEqual(phone.city, 'Lille'); assert.strictEqual(phone.country, 'FR'); assert.strictEqual(phone.latitude, 50.64); assert.strictEqual(phone.longitude, 3.08); // lieu approximatif IP, coordonnées arrondies
    assert.strictEqual(phone.active, true); assert.strictEqual(phone.online, true); // nouveau téléphone actif immédiatement
    assert.strictEqual(current.city, ''); assert.strictEqual(current.country, ''); assert.strictEqual(current.latitude, null); assert.strictEqual(current.longitude, null); // absent = inconnu, jamais inventé, pas de carte
    assert.ok(!JSON.stringify(r.data).includes('tokenHash') && !JSON.stringify(r.data).includes(phoneToken));
    // Sans en-têtes hébergeur : géolocalisation IP gratuite (stub local),
    // ville/pays/coordonnées arrondies, IP jamais renvoyée.
    const geoStub = http0.createServer((req, res) => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify({ success: true, city: 'Lille', country_code: 'FR', latitude: 50.62925, longitude: 3.057256 })); });
    await new Promise((resolve) => geoStub.listen(0, resolve));
    process.env.IP_GEO_URL = 'http://127.0.0.1:' + geoStub.address().port + '/{ip}';
    r = await call('/auth/sessions', 'GET', null, token, null, { 'x-forwarded-for': '203.0.113.10' });
    const geoCurrent = r.data.sessions.find((x) => x.current);
    assert.strictEqual(geoCurrent.city, 'Lille'); assert.strictEqual(geoCurrent.country, 'FR');
    assert.strictEqual(geoCurrent.latitude, 50.63); assert.strictEqual(geoCurrent.longitude, 3.06);
    assert.ok(!JSON.stringify(r.data).includes('203.0.113.10')); // IP jamais affichée
    delete process.env.IP_GEO_URL; geoStub.close();
    r = await call('/auth/sessions/' + current.id, 'DELETE', null, token); assert.strictEqual(r.status, 400); assert.strictEqual(r.data.error, 'cannot-revoke-current-session');
    r = await call('/auth/sessions/inconnu', 'DELETE', null, token); assert.strictEqual(r.status, 404);
    r = await call('/auth/sessions/' + phone.id, 'DELETE', null, token); assert.strictEqual(r.status, 200); assert.strictEqual(r.data.count, 1); assert.strictEqual(r.data.revoked, 1);
    r = await call('/auth/session', 'GET', null, phoneToken); assert.strictEqual(r.status, 401); // appareil déconnecté pour de vrai
    r = await call('/auth/session', 'GET', null, token); assert.strictEqual(r.status, 200);
    r = await call('/auth/sessions/revoke-others', 'POST', {}, token); assert.strictEqual(r.status, 200); assert.strictEqual(r.data.revoked, 0); assert.strictEqual(r.data.count, 1); // groupe courant conservé entier
    r = await call('/auth/session', 'GET', null, verifySession); assert.strictEqual(r.status, 200); // même appareil regroupé, pas un autre appareil
    r = await call('/auth/session', 'GET', null, token); assert.strictEqual(r.status, 200); // cet appareil reste connecté
    r = await call('/auth/logout', 'POST', {}, verifySession); assert.strictEqual(r.status, 200); // doublon même appareil fermé pour isoler la présence
    // Présence temps réel multi-session : heartbeat PC + téléphone,
    // fermeture d'un appareil = toujours ONLINE, fermeture des deux = OFFLINE.
    r = await call('/presence/heartbeat', 'POST', { tabId: 'pc-tab' }, token); assert.strictEqual(r.status, 200); assert.strictEqual(r.data.online, true);
    r = await call('/auth/login', 'POST', { email: 'test@example.com', password: 'motdepasse1' }); const presencePhone = r.data.token;
    r = await call('/presence/heartbeat', 'POST', { tabId: 'phone-tab' }, presencePhone); assert.strictEqual(r.data.online, true);
    r = await call('/presence', 'GET', null, token); assert.strictEqual(r.data.presence.find((x) => x.online)?.online, true);
    r = await call('/presence/offline', 'POST', { tabId: 'pc-tab' }, token); assert.strictEqual(r.data.online, true); // téléphone encore actif
    r = await call('/presence/offline', 'POST', { tabId: 'phone-tab' }, presencePhone); assert.strictEqual(r.data.online, false); // plus aucun appareil
    r = await call('/presence/heartbeat', 'POST', { tabId: 'phone-tab' }, presencePhone, null, { 'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1', 'cf-ipcity': 'Lille', 'cf-ipcountry': 'FR' }); assert.strictEqual(r.data.online, true); // reconnexion heartbeat
    r = await call('/auth/sessions', 'GET', null, token); const iphone = r.data.sessions.find((x) => x.device === 'phone' && x.os === 'iOS'); assert.ok(iphone); assert.strictEqual(iphone.browser, 'Safari'); assert.strictEqual(iphone.active, true); assert.strictEqual(iphone.city, 'Lille'); assert.strictEqual(iphone.country, 'FR'); // heartbeat met à jour appareil + lieu
    // Xiaomi/Redmi prouvé par Client Hints malgré un user-agent Android réduit.
    r = await call('/auth/login', 'POST', { email: 'test@example.com', password: 'motdepasse1' }, null, null, { 'User-Agent': 'Mozilla/5.0 (Linux; Android 14; K) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36', 'Sec-CH-UA-Model': '"Redmi Note 13"', 'Sec-CH-UA-Platform': '"Android"', 'Sec-CH-UA-Mobile': '?1' });
    assert.strictEqual(r.status, 200); const xiaomiToken = r.data.token;
    r = await call('/auth/sessions', 'GET', null, token); const xiaomi = r.data.sessions.find((x) => x.brand === 'Xiaomi');
    assert.ok(xiaomi); assert.strictEqual(xiaomi.device, 'phone'); assert.strictEqual(xiaomi.os, 'Android'); assert.strictEqual(xiaomi.browser, 'Chrome'); assert.strictEqual(xiaomi.model, 'Redmi Note 13'); assert.strictEqual(xiaomi.active, true);
    r = await call('/auth/logout', 'POST', {}, xiaomiToken); assert.strictEqual(r.status, 200);
    // POCO prouvé par les Client Hints haute entropie du heartbeat.
    r = await call('/auth/login', 'POST', { email: 'test@example.com', password: 'motdepasse1' }, null, null, { 'User-Agent': 'Mozilla/5.0 (Linux; Android 14; K) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36' });
    assert.strictEqual(r.status, 200); const pocoToken = r.data.token;
    r = await call('/presence/heartbeat', 'POST', { tabId: 'poco-tab', deviceHints: { model: 'POCO X6', platform: 'Android', mobile: true, formFactors: ['Mobile'] } }, pocoToken); assert.strictEqual(r.status, 200);
    r = await call('/auth/sessions', 'GET', null, token); const poco = r.data.sessions.find((x) => x.model === 'POCO X6');
    assert.ok(poco); assert.strictEqual(poco.brand, 'Xiaomi'); assert.strictEqual(poco.device, 'phone'); assert.strictEqual(poco.browser, 'Chrome');
    r = await call('/auth/logout', 'POST', {}, pocoToken); assert.strictEqual(r.status, 200);
    // Code modèle opaque seul : aucune marque devinée.
    r = await call('/auth/login', 'POST', { email: 'test@example.com', password: 'motdepasse1' }, null, null, { 'User-Agent': 'Mozilla/5.0 (Linux; Android 14; 2201116SG) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36', 'Sec-CH-UA-Model': '"2201116SG"', 'Sec-CH-UA-Platform': '"Android"', 'Sec-CH-UA-Mobile': '?1' });
    assert.strictEqual(r.status, 200); const opaqueToken = r.data.token;
    r = await call('/auth/sessions', 'GET', null, token); const opaque = r.data.sessions.find((x) => x.model === '2201116SG');
    assert.ok(opaque); assert.strictEqual(opaque.brand, ''); assert.strictEqual(opaque.device, 'phone');
    r = await call('/auth/logout', 'POST', {}, opaqueToken); assert.strictEqual(r.status, 200);
    // Ancienne session sans preuve : inconnue tant qu'elle est active,
    // jamais renommée Xiaomi ; inactive, elle est nettoyée à la lecture.
    r = await call('/auth/login', 'POST', { email: 'test@example.com', password: 'motdepasse1' }, null, null, { 'User-Agent': '' });
    assert.strictEqual(r.status, 200); const unknownToken = r.data.token;
    r = await call('/auth/sessions', 'GET', null, token); const unknown = r.data.sessions.find((x) => x.device === 'unknown');
    assert.ok(unknown); assert.strictEqual(unknown.brand, ''); assert.strictEqual(unknown.model, '');
    r = await call('/presence/offline', 'POST', { tabId: 'unknown-tab' }, unknownToken, null, { 'User-Agent': '' }); assert.strictEqual(r.status, 200);
    r = await call('/auth/sessions', 'GET', null, token);
    assert.strictEqual(r.data.sessions.some((x) => x.device === 'unknown'), false); assert.ok(r.data.cleanedUnknownSessions >= 1); // inconnue inactive nettoyée
    r = await call('/auth/session', 'GET', null, unknownToken); assert.strictEqual(r.status, 401); // session nettoyée pour de vrai
    // Doublons même téléphone (même type/navigateur/lieu) : une seule
    // ligne, déconnexion = toutes les sessions regroupées révoquées.
    const dupHeaders = { 'User-Agent': 'Mozilla/5.0 (Linux; Android 14; Redmi Note 13) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36', 'cf-ipcity': 'Lille', 'cf-ipcountry': 'FR' };
    r = await call('/auth/login', 'POST', { email: 'test@example.com', password: 'motdepasse1' }, null, null, dupHeaders); assert.strictEqual(r.status, 200); const dupTokenA = r.data.token;
    // Même téléphone, autre navigateur et lieu inconnu : même groupe (modèle identifié).
    r = await call('/auth/login', 'POST', { email: 'test@example.com', password: 'motdepasse1' }, null, null, { 'User-Agent': 'Mozilla/5.0 (Linux; U; Android 14; fr-fr; Redmi Note 13 Build/UKQ1) AppleWebKit/537.36 Mobile Safari/537.36 XiaoMi/MiuiBrowser/14.0' }); assert.strictEqual(r.status, 200); const dupTokenB = r.data.token;
    r = await call('/auth/sessions', 'GET', null, token);
    const dupGroups = r.data.sessions.filter((x) => x.brand === 'Xiaomi' && x.model === 'Redmi Note 13');
    assert.strictEqual(dupGroups.length, 1); assert.strictEqual(dupGroups[0].groupedCount, 2); assert.strictEqual(dupGroups[0].sessionIds.length, 2);
    r = await call('/auth/sessions/' + dupGroups[0].id, 'DELETE', null, token);
    assert.strictEqual(r.status, 200); assert.strictEqual(r.data.revoked, 2); // groupe entier déconnecté
    r = await call('/auth/session', 'GET', null, dupTokenA); assert.strictEqual(r.status, 401);
    r = await call('/auth/session', 'GET', null, dupTokenB); assert.strictEqual(r.status, 401);
    r = await call('/presence/heartbeat', 'POST', { tabId: 'dup-phone-tab' }, dupTokenA); assert.strictEqual(r.status, 401); // heartbeat téléphone : session révoquée détectée
    r = await call('/profile/presence', 'POST', { hideOnline: true }, token); assert.strictEqual(r.status, 200);
    r = await call('/presence', 'GET', null, token); assert.strictEqual(r.data.presence.every((x) => x.online === false), true); // hideOnline respecté
    r = await call('/profile/presence', 'POST', { hideOnline: false }, token); assert.strictEqual(r.status, 200);
    r = await call('/auth/logout', 'POST', {}, presencePhone); assert.strictEqual(r.status, 200);
    r = await call('/recipes', 'POST', { recipe_name: 'blocked-dish' }, token); assert.strictEqual(r.status, 403); assert.strictEqual(r.data.error, 'profile-pending-approval');
    r = await call('/admin/moderation/queue'); assert.strictEqual(r.status, 401);
    r = await call('/admin/moderation/queue', 'GET', null, bossToken); assert.strictEqual(r.data.profiles.length, 1);
    const pendingId = r.data.profiles[0].id;
    assert.strictEqual(r.data.profiles[0].communityVisible, false); assert.ok(r.data.profiles[0].communityHiddenReasons.includes('not-approved')); assert.ok(r.data.profiles[0].communityHiddenReasons.includes('bio-too-short')); assert.ok(r.data.profiles[0].communityHiddenReasons.includes('specialty-missing')); assert.strictEqual(r.data.profiles[0].hasSpecialty, false); assert.strictEqual(r.data.profiles[0].hasPhoto, false);
    // Admin peut valider un profil incomplet (règle 2026-12-25) :
    // approuvé mais invisible tant que bio/spécialité manquent.
    r = await call('/admin/moderation/profiles/' + pendingId + '/approve', 'POST', {}, bossToken); assert.strictEqual(r.status, 200); assert.strictEqual(r.data.moderationStatus, 'approved');
    r = await call('/community/profiles'); assert.strictEqual(r.data.length, 0);
    r = await call('/profile', 'PUT', { firstName: 'Camille', bio: 'Trop court' }, token); assert.strictEqual(r.status, 400); assert.strictEqual(r.data.error, 'profile-incomplete'); assert.ok(r.data.fields.includes('bio')); assert.ok(r.data.fields.includes('specialties')); assert.strictEqual(r.data.minBioLength, 30);
    r = await call('/community/profiles'); assert.strictEqual(r.data.length, 0);
    // Profil pending vérifié peut compléter sa bio, puis approbation = visible.
    r = await call('/profile', 'PUT', { firstName: 'Camille', lastName: 'Martin', bio: 'Cuisinier passionné, je partage mes recettes maison.', specialties: ['Cuisine maison'] }, token); assert.strictEqual(r.status, 200);
    r = await call('/community/profiles'); assert.strictEqual(r.data.length, 1); // déjà validé par l'admin, complet = visible
    r = await call('/community/profiles'); assert.strictEqual(r.data.length, 1);
    r = await call('/profile', 'GET', null, token); assert.strictEqual(r.data.bio, 'Cuisinier passionné, je partage mes recettes maison.'); // bio relue serveur après sauvegarde
    r = await call('/profile', 'PUT', { bio: 'Court' }, token); assert.strictEqual(r.status, 400); assert.strictEqual(r.data.error, 'profile-incomplete'); assert.deepStrictEqual(r.data.fields, ['bio']);
    r = await call('/profile', 'PUT', { firstName: '', lastName: '', bio: '', specialties: [] }, token); assert.strictEqual(r.status, 400); assert.deepStrictEqual(r.data.fields, ['firstName', 'lastName', 'bio', 'specialties']);
    // Pause profil : invisible, recettes/demandes bloquées, réactivation membre puis admin.
    r = await call('/profile/pause', 'POST', {}, token); assert.strictEqual(r.status, 200); assert.strictEqual(r.data.profilePaused, true); assert.strictEqual(r.data.signedOutAll, true); assert.strictEqual(r.data.moderationStatus, 'approved');
    r = await call('/community/profiles'); assert.strictEqual(r.data.length, 0);
    r = await call('/profile', 'GET', null, token); assert.strictEqual(r.status, 401); // déconnexion complète toutes sessions
    r = await call('/auth/login', 'POST', { email: 'test@example.com', password: 'motdepasse1' }); assert.strictEqual(r.status, 200); assert.strictEqual(r.data.user.profilePaused, true); token = r.data.token;
    r = await call('/profile', 'GET', null, token); assert.strictEqual(r.data.profilePaused, true); assert.strictEqual(r.data.profileVisible, false);
    r = await call('/recipes', 'POST', { recipe_name: 'paused-dish' }, token); assert.strictEqual(r.status, 403); assert.strictEqual(r.data.error, 'profile-paused');
    r = await call('/conversations/requests', 'POST', { userId: pendingId }, token); assert.strictEqual(r.status, 403); assert.strictEqual(r.data.error, 'profile-paused');
    r = await call('/admin/users', 'GET', null, bossToken); const pausedView = r.data.find((u) => u.id === pendingId); assert.strictEqual(pausedView.profilePaused, true); assert.strictEqual(pausedView.communityVisible, false); assert.deepStrictEqual(pausedView.communityHiddenReasons, ['profile-paused']); assert.ok(pausedView.bioLength >= 30); assert.strictEqual(pausedView.hasSpecialty, true); assert.strictEqual(pausedView.hasPhoto, false);
    r = await call('/profile/resume', 'POST', {}, token); assert.strictEqual(r.status, 200); assert.strictEqual(r.data.profilePaused, false);
    r = await call('/community/profiles'); assert.strictEqual(r.data.length, 1);
    r = await call('/profile/pause', 'POST', {}, token); assert.strictEqual(r.data.profilePaused, true); assert.strictEqual(r.data.signedOutAll, true);
    r = await call('/admin/users/' + pendingId + '/resume', 'POST', {}, bossToken); assert.strictEqual(r.status, 200); assert.strictEqual(r.data.profilePaused, false);
    r = await call('/auth/login', 'POST', { email: 'test@example.com', password: 'motdepasse1' }); token = r.data.token;
    r = await call('/community/profiles'); assert.strictEqual(r.data.length, 1);
    r = await call('/community/profiles'); assert.strictEqual(r.data.length, 1); assert.ok(r.data[0].bio.length >= 30); // rien écrasé
    r = await call('/community/profiles?limit=20&offset=0'); assert.ok(r.data.total >= 1 && r.data.profiles.length <= 20 && r.data.hasMore === (r.data.total > 20)); // pagination lots de 20
    r = await call('/community/profiles?q=zzz-introuvable&limit=20&offset=0'); assert.strictEqual(r.data.total, 0); assert.strictEqual(r.data.profiles.length, 0); // recherche serveur
    r = await call('/profile', 'PUT', { firstName: 'Camille' }, token); assert.strictEqual(r.data.firstName, 'Camille');
    const pngHeader = Buffer.alloc(33); Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]).copy(pngHeader, 0); pngHeader.writeUInt32BE(13, 8); pngHeader.write('IHDR', 12, 'ascii'); pngHeader.writeUInt32BE(400, 16); pngHeader.writeUInt32BE(300, 20);
    const dishImage = 'data:image/png;base64,' + pngHeader.toString('base64');
    r = await call('/moderation/image', 'POST', { image: 'data:image/png;base64,' + Buffer.from('not a png').toString('base64') }, token); assert.strictEqual(r.status, 400);
    const validRecipe = { recipe_name: 'test-dish', description: 'Une recette de test complète et réaliste.', prep_time: 15, cook_time: 20, servings: 4, ingredients: ['Farine: 200 g', 'Sel: 1 pincée', 'Huile: 2 cuillères à soupe'], steps: ['Mélanger la farine puis cuire doucement.'], picture: dishImage };
    // Mêmes limites réalistes que le formulaire : chaque borne refuse.
    for (const bad of [{ prep_time: 481 }, { cook_time: 1441 }, { servings: 0 }, { servings: 51 }, { recipe_name: 'x'.repeat(81) }, { description: 'trop court' }, { ingredients: ['Farine: 999 kg'] }, { ingredients: ['Farine:'] },
      // Nom/quantité/unité séparés : saisie libre et hors-liste refusées.
      { ingredients: ['Viande 200g: 200 g'] }, { ingredients: ['200 g viande: 200 g'] },
      { ingredients: ['Viande 200g'] }, { ingredients: ['Viande: 200'] },
      { ingredients: ['Viande: 0 g'] }, { ingredients: ['Viande: -5 g'] },
      { ingredients: ['Viande: abc g'] }, { ingredients: ['Viande: 200 parsecs'] },
      { ingredients: ['Viande: une pincée'] }, { ingredients: ['Viande: 2 gousses'] }, { steps: ['court'] }]) {
      r = await call('/recipes', 'POST', { ...validRecipe, ...bad }, token);
      assert.strictEqual(r.status, 400, JSON.stringify(bad)); assert.strictEqual(r.data.error, 'invalid-recipe');
    }
    r = await call('/recipes', 'POST', validRecipe, token); assert.strictEqual(r.status, 201); assert.strictEqual(r.data.moderationStatus, 'pending'); const createdRecipeId = r.data.id; // IA absente : jamais publié auto
    r = await call('/recipes'); assert.ok(!r.data.some((x) => x.recipe_name === 'test-dish'));
    r = await call('/admin/moderation/queue', 'GET', null, bossToken); const imgItem = r.data.recipePhotos.find((x) => x.recipeId); assert.ok(imgItem); assert.ok(!r.data.profilePhotos.some((x) => x.id === imgItem.id)); assert.strictEqual(imgItem.reason, undefined); assert.ok(imgItem.ownerName); assert.ok(imgItem.recipeName);
    r = await call('/admin/moderation/images/' + imgItem.id + '/approve', 'POST', {}, bossToken); assert.strictEqual(r.data.status, 'approved');
    r = await call('/recipes'); assert.ok(r.data.some((x) => x.recipe_name === 'test-dish'));
    const recipeId = createdRecipeId;
    r = await call('/recipes/' + recipeId, 'PUT', { servings: 99 }, token); assert.strictEqual(r.status, 400); assert.deepStrictEqual(r.data.fields, ['servings']);
    r = await call('/recipes/' + recipeId, 'PUT', { recipe_name: 'test-dish-2' }, token); assert.strictEqual(r.data.recipe_name, 'test-dish-2'); assert.strictEqual(r.data.moderationStatus, 'pending'); // changement de contenu = re-modération
    r = await call('/admin/moderation/queue', 'GET', null, bossToken); const renameItem = r.data.recipePhotos.find((x) => String(x.recipeId) === String(recipeId)); assert.ok(renameItem);
    r = await call('/admin/moderation/images/' + renameItem.id + '/approve', 'POST', {}, bossToken); assert.strictEqual(r.data.status, 'approved');
    // Sécurité P0 recettes : liste blanche, auteur forcé, statut jamais client.
    const approveQueuedRecipe = async (id) => {
      const q = await call('/admin/moderation/queue', 'GET', null, bossToken);
      const item = q.data.recipePhotos.find((x) => String(x.recipeId) === String(id) && x.source === 'recipe');
      assert.ok(item, 'item de modération recette introuvable');
      const decided = await call('/admin/moderation/images/' + item.id + '/approve', 'POST', {}, bossToken);
      assert.strictEqual(decided.status, 200); assert.strictEqual(decided.data.status, 'approved');
      return item;
    };
    r = await call('/recipes', 'POST', { ...validRecipe, recipe_name: 'spoof-dish', id: 'pirate-id', ownerId: 'pirate', author: 'Chefs’ Compass', authorPhoto: 'https://exemple.fr/pirate.png', moderationStatus: 'approved', moderationReason: 'pirate', reference: true }, token);
    assert.strictEqual(r.status, 201); assert.notStrictEqual(r.data.id, 'pirate-id'); assert.strictEqual(r.data.ownerId, pendingId);
    assert.strictEqual(r.data.author, 'Camille Martin'); assert.ok(!r.data.authorPhoto);
    assert.strictEqual(r.data.moderationStatus, 'pending'); assert.strictEqual(r.data.reference, undefined);
    const spoofRecipeId = r.data.id;
    r = await call('/recipes'); assert.ok(!r.data.some((x) => x.id === spoofRecipeId)); // pas publiée par usurpation
    await approveQueuedRecipe(spoofRecipeId); // parcours légitime
    r = await call('/recipes'); assert.ok(r.data.some((x) => x.id === spoofRecipeId && x.author === 'Camille Martin'));
    // PUT champs interdits seuls : rien ne change.
    r = await call('/recipes/' + spoofRecipeId, 'PUT', { moderationStatus: 'rejected', author: 'Pirate', ownerId: 'pirate', reference: true }, token);
    assert.strictEqual(r.status, 200); assert.strictEqual(r.data.moderationStatus, 'approved');
    assert.strictEqual(r.data.author, 'Camille Martin'); assert.strictEqual(r.data.ownerId, pendingId); assert.strictEqual(r.data.reference, undefined);
    // PUT contenu sans photo : re-modération, recette retirée du public.
    r = await call('/recipes/' + spoofRecipeId, 'PUT', { description: 'Une description modifiée complète et réaliste.' }, token);
    assert.strictEqual(r.status, 200); assert.strictEqual(r.data.moderationStatus, 'pending');
    r = await call('/recipes'); assert.ok(!r.data.some((x) => x.id === spoofRecipeId));
    // /moderation/image : recette d'autrui ou inconnue refusée.
    r = await call('/moderation/image', 'POST', { image: dishImage, recipeId: '1' }, token);
    assert.strictEqual(r.status, 403); assert.strictEqual(r.data.error, 'recipe-not-owned');
    r = await call('/moderation/image', 'POST', { image: dishImage, recipeId: 'inconnue' }, token);
    assert.strictEqual(r.status, 403); assert.strictEqual(r.data.error, 'recipe-not-owned');
    // Image différente de celle de sa recette : stockée, mais l'action
    // admin ne peut pas approuver la recette avec.
    const otherPng = Buffer.alloc(33); Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]).copy(otherPng, 0); otherPng.writeUInt32BE(13, 8); otherPng.write('IHDR', 12, 'ascii'); otherPng.writeUInt32BE(401, 16); otherPng.writeUInt32BE(300, 20);
    const otherImage = 'data:image/png;base64,' + otherPng.toString('base64');
    r = await call('/moderation/image', 'POST', { image: otherImage, recipeId: spoofRecipeId }, token);
    assert.strictEqual(r.status, 202); const mismatchQueueId = r.data.queueId; assert.ok(mismatchQueueId);
    r = await call('/admin/moderation/queue', 'GET', null, bossToken);
    assert.strictEqual(r.data.recipePhotos.find((x) => x.id === mismatchQueueId).image, otherImage); // image stockée visible admin
    r = await call('/admin/moderation/images/' + mismatchQueueId + '/approve', 'POST', {}, bossToken);
    assert.strictEqual(r.status, 409); assert.strictEqual(r.data.error, 'image-mismatch');
    r = await call('/recipes'); assert.ok(!r.data.some((x) => x.id === spoofRecipeId)); // toujours en attente
    await approveQueuedRecipe(spoofRecipeId); // item interne légitime
    r = await call('/recipes'); assert.ok(r.data.some((x) => x.id === spoofRecipeId));
    // Alias image contradictoires : l'image affichée (imgUrl) est modérée.
    r = await call('/recipes/' + spoofRecipeId, 'PUT', { imgUrl: 'https://exemple.fr/pirate.png', picture: dishImage }, token);
    assert.strictEqual(r.status, 200); assert.strictEqual(r.data.moderationStatus, 'pending');
    assert.strictEqual(r.data.imgUrl, 'https://exemple.fr/pirate.png'); assert.strictEqual(r.data.picture, r.data.imgUrl);
    r = await call('/recipes/' + spoofRecipeId, 'PUT', { picture: dishImage }, token);
    assert.strictEqual(r.data.moderationStatus, 'pending'); assert.strictEqual(r.data.imgUrl, dishImage);
    await approveQueuedRecipe(spoofRecipeId);
    // Photo invalide en PUT : refus et recette stockée intacte.
    r = await call('/recipes/' + spoofRecipeId, 'PUT', { picture: 'data:image/png;base64,' + Buffer.from('not a png').toString('base64') }, token);
    assert.strictEqual(r.status, 400);
    r = await call('/recipes/mine', 'GET', null, token); const spoofMine = r.data.find((x) => x.id === spoofRecipeId);
    assert.strictEqual(spoofMine.moderationStatus, 'approved'); assert.strictEqual(spoofMine.picture, dishImage);
    // /moderation/image légitime : sa recette, même image, décision admin.
    r = await call('/moderation/image', 'POST', { image: dishImage, recipeId: spoofRecipeId }, token);
    assert.strictEqual(r.status, 202); const legitQueueId = r.data.queueId;
    r = await call('/admin/moderation/images/' + legitQueueId + '/approve', 'POST', {}, bossToken);
    assert.strictEqual(r.status, 200); assert.strictEqual(r.data.status, 'approved');
    // Mauvais kind via l'endpoint images : un signalement ne bascule rien.
    r = await call('/recipes/' + spoofRecipeId + '/comments', 'POST', { content: 'Super recette maison' }, token); assert.strictEqual(r.status, 201, JSON.stringify(r.data));
    const spoofCommentId = r.data.id;
    r = await call('/comments/' + spoofCommentId + '/report', 'POST', {}, bossToken); assert.strictEqual(r.status, 201);
    const spoofReportId = r.data.reportId;
    r = await call('/admin/moderation/images/' + spoofReportId + '/reject', 'POST', {}, bossToken);
    assert.strictEqual(r.status, 409); assert.strictEqual(r.data.error, 'invalid-kind');
    r = await call('/recipes'); assert.ok(r.data.some((x) => x.id === spoofRecipeId && x.moderationStatus === 'approved'));
    r = await call('/admin/moderation/content/' + spoofReportId + '/reject', 'POST', {}, bossToken); assert.strictEqual(r.status, 200);
    // Utilisateur vérifié mais non approuvé : endpoint fermé.
    r = await call('/auth/register', 'POST', { email: 'pending-img@example.com', password: 'motdepasse1' }); assert.strictEqual(r.status, 201);
    const pendingImgMail = earlyEmails.filter((e) => e.to && e.to.includes('pending-img@example.com')).at(-1); assert.ok(pendingImgMail);
    r = await call('/auth/verify-email?token=' + pendingImgMail.text.match(/verify-email-token=([a-f0-9]+)/)[1]); assert.strictEqual(r.status, 200);
    const pendingImgToken = r.data.token; assert.strictEqual(r.data.user.moderationStatus, 'pending');
    r = await call('/moderation/image', 'POST', { image: dishImage }, pendingImgToken);
    assert.strictEqual(r.status, 403); assert.strictEqual(r.data.error, 'profile-pending-approval');
    r = await call('/favorites', 'POST', { recipeId }, token); assert.ok(r.data.includes(recipeId));
    r = await call('/recipes/' + recipeId + '/reviews', 'POST', { rating: 5, comment: 'Super' }, token); assert.strictEqual(r.status, 201);
    const reviewId = r.data.id;
    r = await call('/recipes/' + recipeId + '/rating', 'DELETE', null, token); assert.strictEqual(r.status, 200); assert.strictEqual(r.data.deletedRating, true); assert.strictEqual(r.data.ratingSummary.myRating, 0); assert.strictEqual(r.data.ratingSummary.count, 0);
    r = await call('/recipes/' + recipeId + '/comments'); assert.ok(r.data.some((x) => x.id === reviewId && Number(x.rating || x.score || 0) === 0), 'commentaire gardé sans note');
    r = await call('/reviews/' + reviewId, 'DELETE', null, token); assert.strictEqual(r.status, 200); assert.strictEqual(r.data.deleted, reviewId); // son commentaire : suppression directe
    r = await call('/conversations/share-recipe', 'POST', { userId: 'friend-1', recipeId }, token); assert.strictEqual(r.status, 201);
    r = await call('/friends/friend-1', 'DELETE', null, token); assert.strictEqual(r.status, 200);
    r = await call('/recipes/' + recipeId, 'DELETE', null, token); assert.strictEqual(r.status, 202); assert.strictEqual(r.data.deletionRequested, true);
    r = await call('/recipes'); assert.ok(r.data.some((x) => String(x.id) === String(recipeId)), 'recette toujours là avant confirmation niveau 2');

    // Rôles : aucun auto-admin, premier admin env, modérateur contenu seulement
    r = await call('/auth/register', 'POST', { email: 'sneaky@example.com', password: 'motdepasse1', role: 'admin' }); assert.strictEqual(r.data.role, 'user'); assert.strictEqual(r.data.moderationStatus, 'pending');
    // Propriétaire/admin déjà créé plus haut : session connectée seulement.
    r = await call('/community/profiles');
    assert.ok(!r.data.some((x) => x.firstName === 'Boss')); // admin invisible communauté
    // Admin connecté voit tout (profils en attente, recettes en attente, commentaires), public inchangé
    r = await call('/profile', 'PUT', { firstName: 'Boss', lastName: 'Admin', bio: 'Profil administrateur privé de Chefs’ Compass, invisible pour les membres.', specialties: ['Modération'] }, bossToken); assert.strictEqual(r.status, 200);
    r = await call('/profile', 'GET', null, bossToken); assert.strictEqual(r.data.profileVisible, false); // admin jamais public
    const bossId = r.data.id;
    // Profil admin simplifié : noms seuls, pas de bio/photo/spécialités publiques
    r = await call('/profile', 'PUT', { firstName: 'Boss', lastName: 'Admin' }, bossToken); assert.strictEqual(r.status, 200); assert.strictEqual(r.data.bio, ''); assert.strictEqual(r.data.photo, null); assert.deepStrictEqual(r.data.specialties, []);
    r = await call('/admin/users/' + bossId + '/role', 'PATCH', { role: 'user' }, bossToken); assert.strictEqual(r.status, 403); assert.strictEqual(r.data.error, 'cannot-demote-main-admin');
    r = await call('/admin/users/' + bossId, 'DELETE', { force: true }, bossToken); assert.strictEqual(r.status, 400); assert.strictEqual(r.data.error, 'cannot-delete-self');
    // Changement mot de passe depuis Mon profil : aucun champ direct, lien e-mail 1h seulement
    r = await call('/auth/request-password-change', 'POST', { lang: 'fr' }); assert.strictEqual(r.status, 401);
    r = await call('/auth/change-password', 'POST', { currentPassword: 'motdepasse1', newPassword: 'nouveaumdp1' }, bossToken); assert.strictEqual(r.status, 404);
    const mailsBeforePwChange = earlyEmails.length;
    r = await call('/auth/request-password-change', 'POST', { lang: 'fr' }, bossToken);
    assert.strictEqual(r.status, 200); assert.strictEqual(r.data.email, 'boss@example.com'); assert.strictEqual(r.data.expiresInMinutes, 60);
    assert.strictEqual(earlyEmails.length, mailsBeforePwChange + 1);
    const pwChangeMail = earlyEmails.at(-1); assert.ok(pwChangeMail.to.includes('boss@example.com'));
    const pwChangeToken = pwChangeMail.text.match(/reset-password-token=([a-f0-9]+)/)[1]; assert.ok(pwChangeToken);
    r = await call('/auth/request-password-change', 'POST', { lang: 'fr' }, bossToken);
    assert.strictEqual(r.status, 429); assert.strictEqual(r.data.error, 'password-change-email-cooldown'); assert.ok(r.data.cooldownSeconds > 0);
    r = await call('/auth/reset-password', 'POST', { token: pwChangeToken, password: 'nouveaumdp1', lang: 'fr' }); assert.strictEqual(r.status, 200);
    r = await call('/auth/session', 'GET', null, bossToken); assert.strictEqual(r.status, 401); // sessions révoquées après changement
    r = await call('/auth/login', 'POST', { email: 'boss@example.com', password: 'nouveaumdp1' }); assert.strictEqual(r.status, 200); bossToken = r.data.token;
    // Suppression niveau 2 : lien e-mail unique + mot de passe admin + SUPPRIMER
    const delMails = earlyEmails.filter((e) => (e.subject || '').includes('confirmation de suppression'));
    assert.ok(delMails.length >= 1, 'e-mails suppression envoyés');
    assert.ok(delMails.every((e) => e.to.includes('boss@example.com')));
    const delToken = delMails.at(-1).text.match(/confirmation-suppression\?token=([a-f0-9]+)/)[1];
    r = await call('/deletions/confirm?token=' + delToken); assert.strictEqual(r.status, 200); assert.strictEqual(r.data.count, 1);
    r = await call('/deletions/confirm', 'POST', { token: delToken, password: 'mauvais-mdp', confirmation: 'SUPPRIMER' }); assert.strictEqual(r.status, 401);
    r = await call('/deletions/confirm', 'POST', { token: delToken, password: 'nouveaumdp1', confirmation: 'supprimer' }); assert.strictEqual(r.status, 400);
    r = await call('/recipes'); assert.ok(r.data.some((x) => String(x.id) === String(recipeId)), 'échecs = rien supprimé');
    r = await call('/deletions/confirm', 'POST', { token: delToken, password: 'nouveaumdp1', confirmation: 'SUPPRIMER' }); assert.strictEqual(r.status, 200); assert.strictEqual(r.data.deleted, 1);
    r = await call('/recipes'); assert.ok(!r.data.some((x) => String(x.id) === String(recipeId)), 'recette supprimée après niveau 2');
    r = await call('/deletions/confirm', 'POST', { token: delToken, password: 'nouveaumdp1', confirmation: 'SUPPRIMER' }); assert.strictEqual(r.status, 400); // usage unique
    // Suppression massive : une demande, plusieurs éléments
    r = await call('/recipes'); const bulkIds = r.data.slice(0, 2).map((x) => String(x.id)); r = await call('/deletions/request', 'POST', { items: bulkIds.map((id) => ({ type: 'recipe', id })) }, bossToken); assert.strictEqual(r.status, 202); assert.strictEqual(r.data.count, 2);
    const bulkMail = earlyEmails.filter((e) => (e.subject || '').includes('confirmation de suppression')).at(-1);
    const bulkToken = bulkMail.text.match(/confirmation-suppression\?token=([a-f0-9]+)/)[1];
    r = await call('/deletions/confirm', 'POST', { token: bulkToken, password: 'nouveaumdp1', confirmation: 'SUPPRIMER' }); assert.strictEqual(r.status, 200); assert.strictEqual(r.data.deleted, 2);
    r = await call('/community/profiles', 'GET', null, bossToken); assert.ok(!r.data.some((x) => x.id === bossId)); // admin connecté: invisible même pour lui-même
    r = await call('/community/profiles'); assert.ok(!r.data.some((x) => x.id === bossId)); // public: admin invisible
    r = await call('/community/profiles', 'GET', null, token); assert.ok(!r.data.some((x) => x.id === bossId)); // membre: admin invisible
    r = await call('/community/profiles?limit=50&offset=0', 'GET', null, bossToken); assert.strictEqual(r.data.total, r.data.profiles.length); assert.ok(!r.data.profiles.some((x) => x.id === bossId)); // compteur sans l'admin
    r = await call('/presence/heartbeat', 'POST', { tabId: 'boss-tab' }, bossToken); assert.strictEqual(r.status, 200); assert.strictEqual(r.data.online, false); // admin jamais en ligne
    r = await call('/presence', 'GET', null, bossToken); assert.ok(!r.data.presence.some((x) => x.id === bossId)); // aucune présence admin publiée
    r = await call('/community/profiles', 'GET', null, bossToken); assert.ok(!r.data.some((x) => x.moderationStatus === 'pending')); // pending jamais en Communauté, même admin (Admin > Membres)
    r = await call('/community/profiles'); assert.ok(!r.data.some((x) => x.moderationStatus === 'pending'));
    r = await call('/recipes', 'POST', { ...validRecipe, recipe_name: 'pending-admin-dish', picture: undefined }, token);
    assert.strictEqual(r.status, 201); const pendingRecipeId = r.data.id; assert.strictEqual(r.data.moderationStatus, 'pending');
    r = await call('/recipes'); assert.ok(!r.data.some((x) => x.id === pendingRecipeId));
    r = await call('/recipes', 'GET', null, bossToken); const seenPending = r.data.find((x) => x.id === pendingRecipeId); assert.ok(seenPending); assert.ok('ownerModerationStatus' in seenPending);
    r = await call('/recipes/' + pendingRecipeId + '/comments'); assert.strictEqual(r.status, 404);
    r = await call('/recipes/' + pendingRecipeId + '/comments', 'GET', null, bossToken); assert.strictEqual(r.status, 200);
    r = await call('/admin/users', 'GET', null, bossToken); assert.strictEqual(r.status, 200); const testUser = r.data.find((u) => u.email === 'test@example.com');
    r = await call('/admin/users/' + testUser.id + '/role', 'PATCH', { role: 'moderator' }, bossToken); assert.strictEqual(r.data.role, 'moderator');
    r = await call('/admin/moderation/queue', 'GET', null, token); assert.strictEqual(r.status, 200); assert.strictEqual(r.data.role, 'moderator'); assert.strictEqual(r.data.profiles.length, 0);
    r = await call('/admin/users', 'GET', null, token); assert.strictEqual(r.status, 403);
    // Admin recettes : lot + export/import JSON, aperçu sans écriture
    r = await call('/recipes', 'GET', null, bossToken); const adminRecipeIds = r.data.slice(0, 2).map((x) => String(x.id));
    r = await call('/admin/recipes/bulk-preview', 'POST', { ids: adminRecipeIds, patch: { country_of_origin: 'France', difficulty: 'easy', tags: ['test-lot'] } }, token);
    assert.strictEqual(r.status, 403); // modérateur refusé, admin seulement
    r = await call('/admin/recipes/bulk-preview', 'POST', { ids: adminRecipeIds, patch: { country_of_origin: 'France', difficulty: 'easy', tags: ['test-lot'] } }, bossToken);
    assert.strictEqual(r.status, 200); assert.strictEqual(r.data.preview, true); assert.ok(r.data.changedCount >= 1);
    assert.ok(r.data.changes[0].diffs.some((d) => d.field === 'tags' && d.after.includes('test-lot')));
    r = await call('/recipes', 'GET', null, bossToken); assert.ok(!r.data.find((x) => String(x.id) === adminRecipeIds[0]).tags?.includes('test-lot')); // aperçu = rien écrit
    r = await call('/admin/recipes/bulk-apply', 'POST', { ids: adminRecipeIds, patch: { country_of_origin: 'France', difficulty: 'easy', tags: ['test-lot'] } }, bossToken);
    assert.strictEqual(r.status, 200); assert.strictEqual(r.data.applied, true); assert.ok(r.data.changedCount >= 1);
    r = await call('/recipes', 'GET', null, bossToken); const bulked = r.data.find((x) => String(x.id) === adminRecipeIds[0]);
    assert.strictEqual(bulked.country_of_origin, 'France'); assert.strictEqual(bulked.difficulty, 'easy'); assert.ok(bulked.tags.includes('test-lot'));
    r = await call('/admin/recipes/bulk-apply', 'POST', { ids: ['inconnu'], patch: { country_of_origin: 'France' } }, bossToken);
    assert.strictEqual(r.status, 400); assert.strictEqual(r.data.error, 'unknown-recipe-ids');
    r = await call('/admin/recipes/bulk-apply', 'POST', { ids: adminRecipeIds, patch: { ownerId: 'pirate' } }, bossToken);
    assert.strictEqual(r.status, 400); // champ hors liste refusé
    r = await call('/admin/recipes/export', 'POST', { ids: adminRecipeIds }, bossToken);
    assert.strictEqual(r.status, 200); assert.strictEqual(r.data.schema, 'chefcompass-recipes-v1'); assert.strictEqual(r.data.recipes.length, 2);
    const exported = JSON.parse(JSON.stringify(r.data)); exported.recipes[0].recipe_name = 'titre-importe-test';
    r = await call('/admin/recipes/import-preview', 'POST', { payload: exported }, bossToken);
    assert.strictEqual(r.status, 200); assert.ok(r.data.changes.some((c) => c.diffs.some((d) => d.field === 'recipe_name' && d.after === 'titre-importe-test')));
    r = await call('/recipes', 'GET', null, bossToken); assert.notStrictEqual(r.data.find((x) => String(x.id) === adminRecipeIds[0]).recipe_name, 'titre-importe-test');
    r = await call('/admin/recipes/import-apply', 'POST', { payload: exported }, bossToken);
    assert.strictEqual(r.status, 200); assert.strictEqual(r.data.applied, true);
    r = await call('/recipes', 'GET', null, bossToken); assert.strictEqual(r.data.find((x) => String(x.id) === adminRecipeIds[0]).recipe_name, 'titre-importe-test');
    const badImport = JSON.parse(JSON.stringify(exported)); badImport.recipes[0].id = 'inconnu';
    r = await call('/admin/recipes/import-apply', 'POST', { payload: badImport }, bossToken);
    assert.strictEqual(r.status, 400); assert.strictEqual(r.data.error, 'unknown-recipe-ids'); // aucune création implicite
    const tooMany = { schema: 'chefcompass-recipes-v1', recipes: Array.from({ length: 51 }, (_, i) => ({ id: String(i + 1) })) };
    r = await call('/admin/recipes/import-preview', 'POST', { payload: tooMany }, bossToken);
    assert.strictEqual(r.status, 400); // max 50
    r = await call('/admin/users/' + testUser.id + '/role', 'PATCH', { role: 'admin' }, token); assert.strictEqual(r.status, 403);
    // Purge admin : fantôme non vérifié supprimable, vérifié protégé sans force
    r = await call('/admin/users', 'GET', null, bossToken); assert.strictEqual(r.status, 200);
    const ghost = r.data.find((u) => u.email === 'sneaky@example.com'); assert.ok(ghost); assert.strictEqual(ghost.verified, false); assert.strictEqual(ghost.accountStatus, 'pending_email_verification');
    r = await call('/admin/users/' + ghost.id, 'DELETE'); assert.strictEqual(r.status, 401); // token absent
    r = await call('/admin/users/' + ghost.id, 'DELETE', null, null, 'wrong-token'); assert.strictEqual(r.status, 401); // token refusé
    r = await call('/admin/users/' + ghost.id, 'DELETE', null, token); assert.strictEqual(r.status, 403); assert.strictEqual(r.data.error, 'admin-required'); // modérateur refusé
    // Motif obligatoire avant le niveau 2 : sans motif, refus, rien demandé
    r = await call('/admin/users/' + ghost.id, 'DELETE', {}, bossToken); assert.strictEqual(r.status, 400); assert.strictEqual(r.data.error, 'deletion-reason-required');
    r = await call('/deletions/request', 'POST', { items: [{ type: 'user', id: ghost.id }] }, bossToken); assert.strictEqual(r.status, 400); assert.strictEqual(r.data.error, 'deletion-reason-required');
    r = await call('/admin/users/' + testUser.id, 'DELETE', { reason: 'Compte de test à nettoyer' }, bossToken); assert.strictEqual(r.status, 202); assert.strictEqual(r.data.deletionRequested, true); // niveau 2, pas de suppression directe
    r = await call('/admin/users', 'GET', null, bossToken); assert.ok(r.data.some((u) => u.id === testUser.id)); assert.ok(r.data.some((u) => u.id === ghost.id)); // rien supprimé
    r = await call('/admin/users/' + ghost.id, 'DELETE', { reason: 'Faux profil jamais vérifié' }, bossToken); assert.strictEqual(r.status, 202); assert.strictEqual(r.data.deletionRequested, true);
    const ghostMail = earlyEmails.filter((e) => (e.subject || '').includes('confirmation de suppression')).at(-1);
    assert.ok(ghostMail.text.includes('Faux profil jamais vérifié'), 'motif dans le corps de l’e-mail de confirmation admin');
    const ghostToken = ghostMail.text.match(/confirmation-suppression\?token=([a-f0-9]+)/)[1];
    r = await call('/deletions/confirm', 'POST', { token: ghostToken, password: 'nouveaumdp1', confirmation: 'SUPPRIMER' }); assert.strictEqual(r.status, 200); assert.strictEqual(r.data.deleted, 1);
    r = await call('/admin/users', 'GET', null, bossToken); assert.ok(!r.data.some((u) => u.email === 'sneaky@example.com')); // fantôme purgé
    // E-mail à la personne avec le motif + historique permanent visible Admin
    const ghostDeletedMail = earlyEmails.filter((e) => e.to && e.to.includes('sneaky@example.com')).at(-1);
    assert.ok(ghostDeletedMail && ghostDeletedMail.text.includes('Faux profil jamais vérifié'), 'motif dans l’e-mail à la personne');
    r = await call('/admin/deletion-history', 'GET', null, token); assert.strictEqual(r.status, 403); // modérateur refusé
    r = await call('/admin/deletion-history', 'GET', null, bossToken); assert.strictEqual(r.status, 200);
    const ghostHistory = r.data.history.find((h) => h.email === 'sneaky@example.com');
    assert.ok(ghostHistory && ghostHistory.reason === 'Faux profil jamais vérifié' && ghostHistory.status === 'deleted' && ghostHistory.deletedAt && ghostHistory.personEmailSent === true, 'trace permanente motif + statut');
    assert.ok(r.data.history.some((h) => h.reason === 'Compte de test à nettoyer' && h.status === 'requested'), 'demande non confirmée aussi tracée');
    // Bouton Anonymiser immédiat : admin seulement, même logique que
    // l'automatisme 30 jours, journal sans identité membre ni admin.
    const requestedHistory = r.data.history.find((h) => h.reason === 'Faux profil jamais vérifié');
    r = await call('/admin/deletions/' + encodeURIComponent(requestedHistory.id) + '/anonymize', 'POST', {}, token); assert.strictEqual(r.status, 403); // modérateur refusé
    r = await call('/admin/deletions/' + encodeURIComponent(requestedHistory.id) + '/anonymize', 'POST', {}, bossToken); assert.strictEqual(r.status, 200);
    assert.strictEqual(r.data.entry.name, 'Profil supprimé'); assert.strictEqual(r.data.entry.email, null);
    assert.ok(!('userId' in r.data.entry) && !('requestId' in r.data.entry) && !('emailHash' in r.data.entry));
    assert.ok(r.data.entry.audit.every((a) => a.byRole && !a.by), 'audit par rôle seulement');
    // Nettoyage automatique à la lecture admin : 31 jours anonymisé,
    // plus de 6 mois purgé, sans toucher aux comptes actifs.
    const oldDeletedAt = new Date(Date.now() - 31 * 86400000).toISOString();
    server.deletionState.deletionHistory.push({ id: 'old:user-old', requestId: 'old', userId: 'user-old', name: 'Ancienne Personne', email: 'ancienne@example.com', photo: 'x.jpg', bio: 'bio', reason: 'Ancien motif', requestedBy: bossId, requestedAt: oldDeletedAt, deletedAt: oldDeletedAt, status: 'deleted', audit: [{ action: 'deleted', by: bossId, at: oldDeletedAt }] });
    const veryOldAt = new Date(Date.now() - 220 * 86400000).toISOString();
    server.deletionState.deletionHistory.push({ id: 'very-old:user-very-old', requestId: 'very-old', userId: 'user-very-old', name: 'Très Ancienne', email: 'tres-ancienne@example.com', reason: 'Très ancien motif', requestedAt: veryOldAt, deletedAt: veryOldAt, status: 'deleted', audit: [] });
    r = await call('/admin/deletion-history?limit=100', 'GET', null, bossToken); assert.strictEqual(r.status, 200);
    const retained = r.data.history.find((h) => h.reason === 'Ancien motif');
    assert.ok(retained && retained.name === 'Profil supprimé' && retained.email === null && !retained.userId, 'anonymisation automatique 30 jours');
    assert.ok(!r.data.history.some((h) => h.reason === 'Très ancien motif'), 'purge automatique 6 mois');
    r = await call('/auth/register', 'POST', { email: 'sneaky@example.com', password: 'motdepasse1' }); assert.strictEqual(r.status, 201); // recréable aussitôt
    r = await call('/recipes'); assert.strictEqual(r.status, 200); // invité lecture
    r = await call('/unknown', 'GET', null, token); assert.strictEqual(r.status, 404);

    // Message admin direct sans amitié + annonce à tous
    r = await call('/admin/users/' + testUser.id + '/message', 'POST', { text: 'Bonjour du boss' }, token); assert.strictEqual(r.status, 403); // modérateur refusé
    r = await call('/admin/users/' + testUser.id + '/message', 'POST', { text: 'Bonjour du boss' }); assert.strictEqual(r.status, 401); assert.strictEqual(r.data.error, 'moderator-or-admin-required'); // sans session admin, aucun code ne remplace la connexion
    r = await call('/admin/users/' + testUser.id + '/message', 'POST', { text: 'Bonjour du boss' }, bossToken); assert.strictEqual(r.status, 201); assert.strictEqual(r.data.message.text, 'Bonjour du boss');
    const adminConvId = r.data.conversationId;
    r = await call('/conversations', 'GET', null, token); assert.strictEqual(r.status, 200); const inboxAdmin = r.data.find((c) => c.id === adminConvId); assert.ok(inboxAdmin && inboxAdmin.adminDirect === true && inboxAdmin.replyable === false && inboxAdmin.isConnectionRequest === false && inboxAdmin.otherName === 'Chefs’ Compass' && inboxAdmin.otherOnline === false && 'otherPhoto' in inboxAdmin && inboxAdmin.unreadCount === 1 && inboxAdmin.lastMessage.text === 'Bonjour du boss'); // visible membre malgré admin invisible
    r = await call('/notifications', 'GET', null, token); assert.ok(r.data.notifications.some((n) => n.type === 'message-received' && n.conversationId === adminConvId && n.actorName === 'Chefs’ Compass' && n.replyable === false));
    r = await call('/conversations/' + adminConvId + '/messages', 'GET', null, token); assert.strictEqual(r.status, 200); assert.ok(r.data.messages.some((m) => m.text === 'Bonjour du boss' && m.senderName === 'Chefs’ Compass' && m.senderRole === 'admin' && m.senderPhoto === null));
    r = await call('/conversations/' + adminConvId + '/messages', 'POST', { text: 'Merci boss' }, token); assert.strictEqual(r.status, 403); assert.strictEqual(r.data.error, 'replies-disabled'); // défaut non répondable membre
    r = await call('/conversations/' + adminConvId + '/replyable', 'PATCH', { replyable: true }, token); assert.strictEqual(r.status, 403); // membre ne bascule pas
    r = await call('/conversations/' + adminConvId + '/replyable', 'PATCH', { replyable: true }, bossToken); assert.strictEqual(r.status, 200); assert.strictEqual(r.data.replyable, true); // mode modérateur admin
    r = await call('/conversations/' + adminConvId + '/messages', 'POST', { text: 'Merci boss' }, token); assert.strictEqual(r.status, 201); // exception répondable
    r = await call('/conversations', 'GET', null, bossToken); const bossInbox = r.data.find((c) => c.id === adminConvId); assert.ok(bossInbox && bossInbox.adminDirect === true && bossInbox.isConnectionRequest === false && bossInbox.direction === 'sent'); // admin: conversation, pas demande envoyée
    assert.ok(bossInbox.otherName !== 'Chefs’ Compass' && bossInbox.otherRole !== 'admin' && 'otherPhoto' in bossInbox); // côté admin, l'autre = le membre (photo/initiales), pas le logo
    r = await call('/conversations/' + adminConvId + '/messages', 'GET', null, bossToken); assert.ok(r.data.messages.some((m) => m.text === 'Merci boss' && m.senderName !== 'Chefs’ Compass' && m.senderRole !== 'admin')); // message membre jamais brandé Chefs’ Compass
    r = await call('/conversations/requests', 'POST', { userId: bossId }, token); assert.strictEqual(r.status, 403); assert.strictEqual(r.data.error, 'admin-contact-only'); // membre ne peut pas initier vers admin
    r = await call('/recipes'); const anyRecipeId = r.data[0].id;
    r = await call('/conversations/share-recipe', 'POST', { userId: bossId, recipeId: anyRecipeId }, token); assert.strictEqual(r.status, 403); assert.strictEqual(r.data.error, 'admin-contact-only'); // partage vers admin refusé
    r = await call('/conversations/share-recipe', 'POST', { userIds: [bossId], recipeId: anyRecipeId }, token); assert.strictEqual(r.status, 403); assert.strictEqual(r.data.results[0].ok, false); // partage en lot aussi
    r = await call('/friends', 'GET', null, token); assert.ok(r.data.length === 0); // pas devenu ami pour autant
    // Profil en attente/incomplet : toujours dans la liste entière des
    // inscrits et joignable par l'admin, statut visible côté interface.
    r = await call('/auth/register', 'POST', { email: 'pending@example.com', password: 'motdepasse1', firstName: 'Pending' }); assert.strictEqual(r.status, 201);
    const pendingMail = earlyEmails.filter((e) => e.to && e.to.includes('pending@example.com')).at(-1); assert.ok(pendingMail);
    const pendingVerifyToken = pendingMail.text.match(/verify-email-token=([a-f0-9]+)/)[1];
    r = await call('/auth/verify-email?token=' + pendingVerifyToken); assert.strictEqual(r.status, 200); assert.strictEqual(r.data.user.moderationStatus, 'pending'); const pendingToken = r.data.token;
    r = await call('/admin/users', 'GET', null, bossToken); const pendingUser = r.data.find((u) => u.email === 'pending@example.com'); assert.ok(pendingUser);
    // Admin : ni envoi ni réception d'invitations (demande + partage créant une demande refusés)
    r = await call('/conversations/requests', 'POST', { userId: pendingUser.id }, bossToken); assert.strictEqual(r.status, 403); assert.strictEqual(r.data.error, 'admin-contact-only'); // admin ne peut pas envoyer d'invitation
    r = await call('/conversations/share-recipe', 'POST', { userId: pendingUser.id, recipeId: anyRecipeId }, bossToken); assert.strictEqual(r.status, 403); assert.strictEqual(r.data.error, 'admin-contact-only'); // partage admin sans fil approuvé refusé
    r = await call('/admin/users/' + pendingUser.id + '/message', 'POST', { text: 'Message individuel admin' }, bossToken); assert.strictEqual(r.status, 201); // pending/incomplet inclus
    r = await call('/conversations', 'GET', null, bossToken); assert.ok(!r.data.some((c) => c.status === 'pending' && !c.adminDirect)); // aucune invitation dans la boîte admin
    r = await call('/notifications', 'GET', null, bossToken); assert.ok(!r.data.notifications.some((n) => String(n.type).startsWith('request-'))); // aucune notification d'invitation admin
    r = await call('/notifications', 'GET', null, pendingToken); assert.ok(r.data.notifications.some((n) => n.type === 'message-received'));
    r = await call('/profile/pause', 'POST', {}, token); assert.strictEqual(r.data.profilePaused, true);
    r = await call('/admin/users/' + testUser.id + '/message', 'POST', { text: 'Tu es en pause' }, bossToken); assert.strictEqual(r.status, 201); // membre en pause inclus
    r = await call('/admin/announcement', 'POST', { text: 'Annonce générale' }, token); assert.strictEqual(r.status, 401); // sessions révoquées par la pause
    r = await call('/admin/announcement', 'POST', { text: 'Annonce générale' }, bossToken); assert.strictEqual(r.status, 201); assert.strictEqual(r.data.recipients, 4); // pause + pending + non vérifié + membre inclus, admin exclu
    r = await call('/auth/login', 'POST', { email: 'test@example.com', password: 'motdepasse1' }); assert.strictEqual(r.data.user.profilePaused, true); token = r.data.token;
    r = await call('/notifications', 'GET', null, token); assert.ok(r.data.notifications.some((n) => n.type === 'admin-announcement' && n.text === 'Annonce générale'));
    r = await call('/notifications', 'GET', null, pendingToken); assert.ok(r.data.notifications.some((n) => n.type === 'admin-announcement'));
    r = await call('/profile/resume', 'POST', {}, token); assert.strictEqual(r.data.profilePaused, false);
    r = await call('/admin/announcement', 'POST', { text: 'Annonce générale' }, bossToken); assert.strictEqual(r.status, 201); assert.strictEqual(r.data.recipients, 4); // tous les inscrits hors admin
    r = await call('/notifications', 'GET', null, token); assert.ok(r.data.notifications.some((n) => n.type === 'admin-announcement' && n.text === 'Annonce générale'));
    r = await call('/notifications', 'GET', null, pendingToken); assert.ok(r.data.notifications.some((n) => n.type === 'admin-announcement'));
    r = await call('/conversations/' + adminConvId + '/messages', 'GET', null, token); assert.ok(r.data.messages.some((m) => m.system === true && m.text === 'Annonce générale'));
    // E-mails du site éditables : admin connecté seulement
    r = await call('/admin/email-templates', 'GET', null, token); assert.strictEqual(r.status, 403);
    r = await call('/admin/email-templates', 'GET'); assert.strictEqual(r.status, 401); assert.strictEqual(r.data.error, 'moderator-or-admin-required');
    r = await call('/admin/email-templates', 'GET', null, bossToken); assert.strictEqual(r.status, 200); assert.ok(r.data.templates.verify.fr.body.includes('{{lien}}'));
    const customTemplates = r.data.templates; customTemplates.announcement.fr.subject = 'Annonce perso Chefs’ Compass'; customTemplates.announcement.fr.body = 'Bonjour {{prenom}},\n\n{{annonce}}\n\n{{lien}}';
    const badTemplates = JSON.parse(JSON.stringify(customTemplates)); badTemplates.verify.fr.body = '<script>alert(1)</script> {{lien}} texte assez long';
    r = await call('/admin/email-templates', 'PUT', { templates: badTemplates }, bossToken); assert.strictEqual(r.status, 400); assert.ok(r.data.fields.includes('verify.fr'));
    r = await call('/admin/email-templates', 'PUT', { templates: customTemplates }, bossToken); assert.strictEqual(r.status, 200); assert.strictEqual(r.data.templates.announcement.fr.subject, 'Annonce perso Chefs’ Compass');
    const emailsBefore = earlyEmails.length;
    r = await call('/admin/email-templates/test', 'POST', { kind: 'announcement', lang: 'fr', templates: customTemplates }, bossToken); assert.strictEqual(r.status, 200); assert.strictEqual(r.data.sentTo, 'boss@example.com');
    assert.strictEqual(earlyEmails.length, emailsBefore + 1); assert.strictEqual(earlyEmails[earlyEmails.length - 1].subject, 'Annonce perso Chefs’ Compass');
    r = await call('/admin/announcement', 'POST', { text: 'Annonce par e-mail', channel: 'email' }, bossToken); assert.strictEqual(r.status, 201); assert.strictEqual(r.data.channel, 'email'); assert.strictEqual(r.data.emailsSent, 4);
    assert.ok(earlyEmails.slice(-3).every((e) => e.text.includes('Annonce par e-mail')));
    r = await call('/notifications', 'GET', null, token); assert.ok(!r.data.notifications.some((n) => n.text === 'Annonce par e-mail')); // e-mail seul, pas de chat
    // E-mail type vide : tous les inscrits, site+e-mail ou e-mail seul,
    // aucun envoi réel (boîte de test locale earlyEmails seulement).
    r = await call('/admin/blank-email', 'POST', { subject: '', title: '', body: '', channel: 'email' }, bossToken);
    assert.strictEqual(r.status, 400); assert.ok(r.data.fields.includes('subject') && r.data.fields.includes('title') && r.data.fields.includes('body'));
    r = await call('/admin/blank-email', 'POST', { subject: 'Sujet libre', title: 'Titre libre', eyebrow: 'Nouveauté', body: 'Texte libre pour tous.', channel: 'sms' }, bossToken);
    assert.strictEqual(r.status, 400); assert.strictEqual(r.data.error, 'invalid-channel');
    r = await call('/admin/blank-email', 'POST', { subject: 'Sujet libre', title: 'Titre libre', eyebrow: 'Nouveauté', body: 'Texte libre e-mail seul.', channel: 'email' }, token);
    assert.strictEqual(r.status, 403); // admin seulement
    r = await call('/admin/blank-email', 'POST', { subject: 'Sujet libre', title: 'Titre libre', eyebrow: 'Nouveauté', body: 'Texte libre e-mail seul.', channel: 'email' }, bossToken);
    assert.strictEqual(r.status, 201); assert.strictEqual(r.data.recipients, 4); assert.strictEqual(r.data.siteSent, 0); assert.strictEqual(r.data.emailsSent, 4);
    assert.ok(earlyEmails[earlyEmails.length - 1].html.includes('Titre libre') && earlyEmails[earlyEmails.length - 1].html.includes('Nouveauté'));
    r = await call('/conversations/' + adminConvId + '/messages', 'GET', null, token);
    assert.ok(!r.data.messages.some((m) => m.text.includes('Texte libre e-mail seul'))); // e-mail seul, pas de site
    r = await call('/admin/blank-email', 'POST', { subject: 'Sujet libre 2', title: 'Titre libre 2', eyebrow: 'Événement', body: 'Texte libre site et e-mail.', channel: 'both' }, bossToken);
    assert.strictEqual(r.status, 201); assert.strictEqual(r.data.siteSent, 4); assert.strictEqual(r.data.emailsSent, 4);
    r = await call('/conversations/' + adminConvId + '/messages', 'GET', null, token);
    assert.ok(r.data.messages.some((m) => m.text.includes('Titre libre 2') && m.text.includes('Texte libre site et e-mail'))); // site + e-mail
    // Envoi admin : une personne/tous × chat répondable / notification seule
    r = await call('/conversations', 'GET', null, bossToken); const convCountBefore = r.data.length;
    r = await call('/admin/users/' + testUser.id + '/message', 'POST', { text: 'Notif perso sans reponse', mode: 'notification' }, bossToken);
    assert.strictEqual(r.status, 201); assert.strictEqual(r.data.mode, 'notification'); assert.ok(r.data.notificationId); assert.ok(!r.data.conversationId);
    r = await call('/notifications', 'GET', null, token);
    const persoNotif = r.data.notifications.find((n) => n.type === 'admin-notification' && n.text === 'Notif perso sans reponse');
    assert.ok(persoNotif && persoNotif.actorName === 'Chefs’ Compass' && persoNotif.replyable === false && !persoNotif.conversationId);
    r = await call('/conversations', 'GET', null, bossToken); assert.strictEqual(r.data.length, convCountBefore); // aucun fil créé
    r = await call('/conversations/' + adminConvId + '/messages', 'GET', null, token);
    assert.ok(!r.data.messages.some((m) => m.text === 'Notif perso sans reponse')); // pas dans le chat existant
    r = await call('/admin/announcement', 'POST', { text: 'Notif a tous sans reponse', mode: 'notification', channel: 'both' }, bossToken);
    assert.strictEqual(r.status, 201); assert.strictEqual(r.data.mode, 'notification'); assert.strictEqual(r.data.recipients, 4);
    assert.strictEqual(r.data.notificationsSent, 4); assert.strictEqual(r.data.emailsSent, 4); // e-mail option séparée conservée
    r = await call('/notifications', 'GET', null, token);
    assert.ok(r.data.notifications.some((n) => n.type === 'admin-notification' && n.text === 'Notif a tous sans reponse' && !n.conversationId));
    r = await call('/conversations/' + adminConvId + '/messages', 'GET', null, token);
    assert.ok(!r.data.messages.some((m) => m.text === 'Notif a tous sans reponse'));
    r = await call('/admin/announcement', 'POST', { text: 'Chat a tous repondable', mode: 'chat', replyable: true }, bossToken);
    assert.strictEqual(r.status, 201); assert.strictEqual(r.data.mode, 'chat'); assert.strictEqual(r.data.replyable, true);
    r = await call('/conversations/' + adminConvId + '/messages', 'GET', null, token);
    assert.ok(r.data.messages.some((m) => m.text === 'Chat a tous repondable')); // chat = fil répondable
    r = await call('/admin/users/' + testUser.id + '/message', 'POST', { text: 'Mode invalide', mode: 'sms' }, bossToken);
    assert.strictEqual(r.status, 400); assert.strictEqual(r.data.error, 'invalid-mode');
    // Régression : même si le membre a mis le fil Chefs’ Compass en
    // sourdine, un message admin direct doit créer notification + non-lu.
    r = await call('/conversations/' + adminConvId + '/preferences', 'POST', { muted: true }, token); assert.strictEqual(r.status, 200);
    r = await call('/admin/users/' + testUser.id + '/message', 'POST', { text: 'Hola admin malgre sourdine' }, bossToken); assert.strictEqual(r.status, 201);
    r = await call('/notifications', 'GET', null, token);
    assert.ok(r.data.notifications.some((n) => n.type === 'message-received' && n.conversationId === adminConvId && n.actorName === 'Chefs’ Compass' && !n.read));
    assert.ok(r.data.unreadCount >= 1);
    r = await call('/conversations', 'GET', null, token);
    assert.ok(r.data.find((c) => c.id === adminConvId).unreadCount >= 1);
    r = await call('/conversations/' + adminConvId + '/preferences', 'POST', { muted: false }, token); assert.strictEqual(r.status, 200);
    r = await call('/conversations/' + adminConvId + '/messages', 'POST', { text: 'Reponse apres envoi admin defaut' }, token); assert.strictEqual(r.status, 403); assert.strictEqual(r.data.error, 'replies-disabled'); // envoi admin sans mode modérateur referme
    r = await call('/conversations/' + adminConvId + '/replyable', 'PATCH', { replyable: true }, bossToken); assert.strictEqual(r.status, 200);
    r = await call('/admin/announcement', 'POST', { text: 'Canal invalide', channel: 'sms' }, bossToken);
    assert.strictEqual(r.status, 400); assert.strictEqual(r.data.error, 'invalid-channel');
    // Chat style Instagram : réactions, réponse citation, épingle, masquer, transfert
    r = await call('/conversations/' + adminConvId + '/messages', 'POST', { text: 'Message a reagir' }, token);
    assert.strictEqual(r.status, 201); const reactMsgId = r.data.id;
    r = await call('/messages/' + reactMsgId + '/reaction', 'POST', { emoji: '❤️' }, bossToken);
    assert.strictEqual(r.status, 200); assert.strictEqual(r.data.message.reactions.length, 1);
    r = await call('/messages/' + reactMsgId + '/reaction', 'POST', { emoji: '😂' }, bossToken);
    assert.strictEqual(r.data.message.reactions.length, 1); assert.strictEqual(r.data.message.reactions[0].emoji, '😂'); // remplace
    r = await call('/messages/' + reactMsgId + '/reaction', 'POST', { emoji: '😂' }, bossToken);
    assert.strictEqual(r.data.message.reactions.length, 0); // re-clic retire
    r = await call('/messages/' + reactMsgId + '/reaction', 'POST', { emoji: '🔥' }, bossToken);
    assert.strictEqual(r.status, 400);
    r = await call('/conversations/' + adminConvId + '/messages', 'POST', { text: 'Reponse citee', replyToId: reactMsgId }, bossToken);
    assert.strictEqual(r.status, 201); assert.strictEqual(r.data.replyTo.id, reactMsgId); assert.strictEqual(r.data.replyTo.text, 'Message a reagir');
    r = await call('/conversations/' + adminConvId + '/messages', 'POST', { text: 'Mauvaise citation', replyToId: 'inexistant' }, bossToken);
    assert.strictEqual(r.status, 400);
    r = await call('/messages/' + reactMsgId + '/pin', 'POST', { pinned: true }, token);
    assert.strictEqual(r.status, 200); assert.strictEqual(r.data.pinnedMessageId, reactMsgId);
    r = await call('/conversations/' + adminConvId + '/messages', 'GET', null, bossToken);
    assert.strictEqual(r.data.pinnedMessage.id, reactMsgId); // bandeau épinglé partagé
    r = await call('/messages/' + reactMsgId + '/forward', 'POST', { userIds: [testUser.id] }, bossToken);
    assert.strictEqual(r.status, 201); assert.strictEqual(r.data.results[0].ok, true); // transfert dans le fil approuvé
    r = await call('/messages/' + reactMsgId + '/hide', 'POST', {}, bossToken);
    assert.strictEqual(r.status, 200);
    r = await call('/conversations/' + adminConvId + '/messages', 'GET', null, bossToken);
    assert.ok(!r.data.messages.some((m) => m.id === reactMsgId)); // supprimé pour vous (admin)
    r = await call('/conversations/' + adminConvId + '/messages', 'GET', null, token);
    assert.ok(r.data.messages.some((m) => m.id === reactMsgId)); // toujours là pour l'autre
    r = await call('/messages/' + reactMsgId + '/pin', 'POST', { pinned: false }, token);
    assert.strictEqual(r.data.pinnedMessageId, null);
    r = await call('/messages/' + reactMsgId + '/translate', 'POST', { targetLang: 'en' }, token);
    assert.strictEqual(r.status, 501); assert.strictEqual(r.data.configured, false); // honnête sans provider
    // Admin propre message : suppression directe sans e-mail niveau 2 ; membre : niveau 2 inchangé
    r = await call('/conversations/' + adminConvId + '/messages', 'POST', { text: 'Message admin a supprimer direct' }, bossToken);
    assert.strictEqual(r.status, 201); const adminOwnMsgId = r.data.id;
    const emailsBeforeDirectDelete = earlyEmails.length;
    r = await call('/messages/' + adminOwnMsgId, 'DELETE', null, bossToken);
    assert.strictEqual(r.status, 200); assert.strictEqual(r.data.deleted, true); assert.strictEqual(r.data.direct, true);
    assert.strictEqual(earlyEmails.length, emailsBeforeDirectDelete); // aucun e-mail niveau 2
    r = await call('/conversations/' + adminConvId + '/messages', 'GET', null, token);
    assert.ok(!r.data.messages.some((m) => m.id === adminOwnMsgId)); // disparu pour l'autre aussi
    r = await call('/conversations/' + adminConvId + '/messages', 'POST', { text: 'Message membre niveau 2' }, token);
    assert.strictEqual(r.status, 201); const memberOwnMsgId = r.data.id;
    r = await call('/messages/' + memberOwnMsgId, 'DELETE', null, token);
    assert.strictEqual(r.status, 202); // membre : demande niveau 2, rien supprimé
    r = await call('/conversations/' + adminConvId + '/messages', 'GET', null, token);
    assert.ok(r.data.messages.some((m) => m.id === memberOwnMsgId));
    r = await call('/admin/email-templates', 'DELETE', null, bossToken); assert.strictEqual(r.status, 200); assert.strictEqual(r.data.customized, false);
    assert.notStrictEqual(r.data.templates.announcement.fr.subject, 'Annonce perso Chefs’ Compass');
    // Contenu du site éditable : public en lecture, admin connecté en écriture
    r = await call('/site-content'); assert.strictEqual(r.status, 200); assert.strictEqual(r.data.content.primaryColor, '#f96b11'); assert.strictEqual(r.data.customized, false);
    r = await call('/admin/site-content', 'GET', null, token); assert.strictEqual(r.status, 403);
    r = await call('/admin/site-content', 'GET'); assert.strictEqual(r.status, 401); assert.strictEqual(r.data.error, 'moderator-or-admin-required');
    r = await call('/admin/site-content', 'GET', null, bossToken); assert.strictEqual(r.status, 200);
    const customContent = r.data.content; customContent.home.fr.title = 'Bienvenue chez Chefs’ Compass'; customContent.maintenance.enabled = false; customContent.primaryColor = '#123ABC'; customContent.bannerImage = 'https://example.com/banner.jpg';
    const badContent = JSON.parse(JSON.stringify(customContent)); badContent.home.fr.title = '<script>alert(1)</script>'; badContent.primaryColor = 'red'; badContent.bannerImage = 'javascript:alert(1)';
    r = await call('/admin/site-content', 'PUT', { content: badContent }, bossToken); assert.strictEqual(r.status, 400); assert.ok(r.data.fields.includes('home.fr.title')); assert.ok(r.data.fields.includes('primaryColor')); assert.ok(r.data.fields.includes('bannerImage'));
    r = await call('/admin/site-content', 'PUT', { content: customContent }, bossToken); assert.strictEqual(r.status, 200); assert.strictEqual(r.data.content.primaryColor, '#123abc');
    r = await call('/site-content'); assert.strictEqual(r.data.content.home.fr.title, 'Bienvenue chez Chefs’ Compass'); assert.strictEqual(r.data.content.maintenance.enabled, false); assert.strictEqual(r.data.customized, true);
    r = await call('/admin/site-content', 'DELETE', null, bossToken); assert.strictEqual(r.status, 200); assert.strictEqual(r.data.customized, false); assert.strictEqual(r.data.content.primaryColor, '#f96b11');
    // Bannissement temporaire : motif + durée + e-mail + déconnexion immédiate
    r = await call('/admin/users/' + testUser.id + '/ban', 'POST', { durationDays: 7 }, bossToken); assert.strictEqual(r.status, 400); assert.strictEqual(r.data.error, 'ban-reason-required');
    r = await call('/admin/users/' + testUser.id + '/ban', 'POST', { reason: 'Commentaires grossiers', durationDays: 3 }, bossToken); assert.strictEqual(r.status, 400);
    const banEmailsBefore = earlyEmails.length;
    r = await call('/admin/users/' + testUser.id + '/ban', 'POST', { reason: 'Commentaires grossiers', durationDays: 1 }, bossToken);
    assert.strictEqual(r.status, 200); assert.ok(r.data.bannedUntil); assert.strictEqual(r.data.emailSent, true);
    assert.strictEqual(earlyEmails.length, banEmailsBefore + 1);
    assert.ok(earlyEmails[earlyEmails.length - 1].text.includes('Commentaires grossiers'));
    r = await call('/auth/session', 'GET', null, token); assert.strictEqual(r.status, 401); // déconnecté immédiatement
    r = await call('/auth/login', 'POST', { email: 'test@example.com', password: 'motdepasse1' }); assert.strictEqual(r.status, 403); assert.strictEqual(r.data.error, 'profile-banned'); assert.ok(r.data.bannedUntil);
    r = await call('/admin/users/' + testUser.id + '/unban', 'POST', {}, bossToken); assert.strictEqual(r.status, 200); assert.strictEqual(r.data.emailSent, true);
    assert.ok(earlyEmails[earlyEmails.length - 1].subject.includes('réactivé'));
    r = await call('/auth/login', 'POST', { email: 'test@example.com', password: 'motdepasse1' }); assert.strictEqual(r.status, 200); token = r.data.token;
    // Pause par l'admin depuis le profil membre : déconnexion + invisible, puis réactivation
    r = await call('/admin/users/' + testUser.id + '/pause', 'POST', {}, token); assert.strictEqual(r.status, 403); // membre normal refusé
    r = await call('/admin/users/' + testUser.id + '/pause', 'POST', {}, bossToken); assert.strictEqual(r.status, 200); assert.strictEqual(r.data.profilePaused, true);
    r = await call('/auth/session', 'GET', null, token); assert.strictEqual(r.status, 401);
    r = await call('/community/profiles'); assert.ok(!r.data.some((u) => u.id === testUser.id));
    r = await call('/admin/users/' + testUser.id + '/resume', 'POST', {}, bossToken); assert.strictEqual(r.status, 200); assert.strictEqual(r.data.profilePaused, false);
    r = await call('/auth/login', 'POST', { email: 'test@example.com', password: 'motdepasse1' }); assert.strictEqual(r.status, 200); token = r.data.token;

    // --- Services configurés : stub local Resend + reCAPTCHA + Google tokeninfo ---
    const http = require('http');
    const capturedEmails = [];
    const stub = http.createServer((req, res) => {
      let d = ''; req.on('data', (c) => { d += c; }); req.on('end', () => {
        res.setHeader('Content-Type', 'application/json');
        if (req.url === '/resend') { capturedEmails.push(JSON.parse(d)); return res.end(JSON.stringify({ id: 'stub-email' })); }
        if (req.url === '/recaptcha') { const params = new URLSearchParams(d); return res.end(JSON.stringify({ success: params.get('response') === 'good-captcha' })); }
        if (req.url.startsWith('/tokeninfo')) {
          const idToken = new URL(req.url, 'http://stub').searchParams.get('id_token');
          if (idToken === 'good-google' || idToken === 'good-google-2') return res.end(JSON.stringify({ aud: 'test-client-id', iss: 'https://accounts.google.com', exp: String(Math.floor(Date.now() / 1000) + 3600), email: 'GoogleUser@Example.com', email_verified: 'true', given_name: 'Goo', family_name: 'User', sub: 'google-sub-1' }));
          return res.end(JSON.stringify({ aud: 'someone-else', iss: 'https://accounts.google.com', exp: '9999999999', email: 'x@example.com', email_verified: 'true' }));
        }
        res.statusCode = 404; return res.end('{}');
      });
    });
    await new Promise((resolve) => stub.listen(0, resolve));
    const stubBase = 'http://127.0.0.1:' + stub.address().port;
    Object.assign(process.env, {
      RESEND_API_KEY: 'test-resend-key', RESEND_API_URL: stubBase + '/resend', MAIL_FROM: 'Chefs’ Compass <test@example.com>',
      RECAPTCHA_SECRET: 'test-recaptcha-secret', RECAPTCHA_SITE_KEY: 'test-site-key', RECAPTCHA_VERIFY_URL: stubBase + '/recaptcha',
      GOOGLE_CLIENT_ID: 'test-client-id', GOOGLE_TOKENINFO_URL: stubBase + '/tokeninfo',
    });
    try {
      r = await call('/auth/config');
      assert.strictEqual(r.data.emailConfigured, true); assert.strictEqual(r.data.emailVerificationRequired, true);
      assert.strictEqual(r.data.googleConfigured, true); assert.strictEqual(r.data.googleClientId, 'test-client-id');
      assert.strictEqual(r.data.recaptchaConfigured, true); assert.strictEqual(r.data.recaptchaSiteKey, 'test-site-key');
      assert.ok(!JSON.stringify(r.data).includes('test-resend-key'));
      assert.ok(!JSON.stringify(r.data).includes('test-recaptcha-secret'));
      // reCAPTCHA configuré : fail-closed sans token valide
      r = await call('/auth/register', 'POST', { email: 'newuser@example.com', password: 'motdepasse1' });
      assert.strictEqual(r.status, 400); assert.strictEqual(r.data.error, 'recaptcha-required');
      r = await call('/auth/register', 'POST', { email: 'newuser@example.com', password: 'motdepasse1', recaptchaToken: 'bad-captcha' });
      assert.strictEqual(r.status, 400); assert.strictEqual(r.data.error, 'recaptcha-failed');
      r = await call('/auth/register', 'POST', { email: 'NewUser@Example.com', password: 'motdepasse1', firstName: 'New', lang: 'es', recaptchaToken: 'good-captcha' });
      assert.strictEqual(r.status, 201); assert.strictEqual(r.data.emailVerificationRequired, true); assert.strictEqual(r.data.verificationEmailSent, true);
      const verificationEmails = () => capturedEmails.filter((e) => e.to && e.to.includes('newuser@example.com'));
      assert.strictEqual(verificationEmails().length, 1);
      assert.ok(verificationEmails()[0].subject.includes('Bienvenido a Chefs’ Compass'));
      assert.ok(verificationEmails()[0].html.includes('Tu viaje culinario empieza aquí'));
      assert.ok(verificationEmails()[0].html.includes('lang=es&amp;verify-email-token='));
      const tokenFrom = (email) => email.text.match(/verify-email-token=([a-f0-9]+)/)[1];
      const firstToken = tokenFrom(verificationEmails()[0]);
      // Connexion bloquée tant que l'e-mail n'est pas confirmé
      r = await call('/auth/login', 'POST', { email: 'newuser@example.com', password: 'motdepasse1' });
      assert.strictEqual(r.status, 403); assert.strictEqual(r.data.error, 'email-not-verified');
      // Renvoi immédiat : cooldown, aucun nouvel e-mail, token initial toujours valable
      r = await call('/auth/resend-verification', 'POST', { email: 'newuser@example.com' });
      assert.strictEqual(r.status, 200); assert.strictEqual(r.data.verificationEmailSent, false); assert.ok(r.data.cooldownSeconds > 0);
      assert.strictEqual(verificationEmails().length, 1);
      r = await call('/auth/verify-email?token=' + firstToken); assert.strictEqual(r.status, 200); assert.strictEqual(r.data.verified, true); assert.ok(r.data.token);
      assert.ok(verificationEmails().at(-1).subject.includes('tu correo está confirmado')); // bienvenue ES après clic
      assert.ok(verificationEmails().at(-1).text.includes('/mon-profil?lang=es&welcome=1')); // bouton -> profil, pas accueil invité
      assert.strictEqual(r.data.accountStatus, 'pending_admin_moderation');
      r = await call('/auth/verify-email?token=' + firstToken); assert.strictEqual(r.status, 200); assert.strictEqual(r.data.alreadyVerified, true); assert.strictEqual(r.data.token, undefined); // re-clic: pas de session réémise, connexion demandée
      r = await call('/auth/login', 'POST', { email: 'newuser@example.com', password: 'motdepasse1' });
      assert.strictEqual(r.status, 200); assert.strictEqual(r.data.user.verified, true);
      // Mot de passe oublié : anti-énumération, token 1h usage unique, sessions révoquées
      const sessionBeforeReset = r.data.token;
      const unknownReset = await call('/auth/forgot-password', 'POST', { email: 'inconnu@example.com' }); assert.strictEqual(unknownReset.status, 200);
      r = await call('/auth/forgot-password', 'POST', { email: 'newuser@example.com', lang: 'en' }); assert.strictEqual(r.status, 200); assert.deepStrictEqual(r.data, unknownReset.data); // anti-énumération : réponse identique
      const resetEmail = capturedEmails.filter((e) => e.to && e.to.includes('newuser@example.com')).at(-1);
      assert.ok(resetEmail.subject.includes('reset your password')); assert.ok(resetEmail.html.includes('Need a new password?'));
      const resetToken = resetEmail.text.match(/reset-password-token=([a-f0-9]+)/)[1];
      r = await call('/auth/reset-password', 'POST', { token: resetToken, password: 'nouveaumotdepasse2', lang: 'es' }); assert.strictEqual(r.status, 200); assert.strictEqual(r.data.confirmationEmailSent, true);
      assert.ok(capturedEmails.filter((e) => e.to && e.to.includes('newuser@example.com')).at(-1).subject.includes('tu contraseña ha sido modificada'));
      r = await call('/auth/reset-password', 'POST', { token: resetToken, password: 'autremotdepasse3' }); assert.strictEqual(r.status, 400); // usage unique
      r = await call('/auth/session', 'GET', null, sessionBeforeReset); assert.strictEqual(r.status, 401); // sessions révoquées
      r = await call('/auth/login', 'POST', { email: 'newuser@example.com', password: 'motdepasse1' }); assert.strictEqual(r.status, 401);
      r = await call('/auth/login', 'POST', { email: 'newuser@example.com', password: 'nouveaumotdepasse2' }); assert.strictEqual(r.status, 200);
      // Google : audience invalide refusée, token valide crée un profil pending
      r = await call('/auth/google', 'POST', { idToken: 'bad-google' }); assert.strictEqual(r.status, 401);
      // Google email_verified : session immédiate (cas membre), profil pending admin
      const [googleFirst, googleDouble] = await Promise.all([
        call('/auth/google', 'POST', { idToken: 'good-google' }),
        call('/auth/google', 'POST', { idToken: 'good-google' }),
      ]);
      r = googleFirst;
      assert.strictEqual(r.status, 200); assert.ok(r.data.token); assert.strictEqual(r.data.isNewUser, true);
      assert.strictEqual(r.data.user.role, 'user'); // rôle membre inchangé
      assert.strictEqual(r.data.user.verified, true); assert.strictEqual(r.data.user.moderationStatus, 'pending');
      // Double clic / double retour : même session, aucun doublon.
      assert.strictEqual(googleDouble.status, 200);
      assert.strictEqual(googleDouble.data.token, r.data.token);
      assert.strictEqual(googleDouble.data.user.id, r.data.user.id);
      assert.strictEqual(server.users.get('googleuser@example.com').sessions.length, 1);
      r = await call('/auth/google', 'POST', { idToken: 'good-google' });
      assert.strictEqual(r.status, 200); assert.strictEqual(r.data.token, googleFirst.data.token);
      assert.strictEqual(server.users.get('googleuser@example.com').sessions.length, 1);
      // Nouveau jeton Google, même compte : pas de second compte.
      r = await call('/auth/google', 'POST', { idToken: 'good-google-2' });
      assert.strictEqual(r.status, 200); assert.strictEqual(r.data.isNewUser, false);
      assert.strictEqual(r.data.user.id, googleFirst.data.user.id);
      assert.strictEqual(r.data.user.email, 'googleuser@example.com');
      assert.strictEqual(r.data.user.moderationStatus, 'pending'); assert.strictEqual(r.data.user.verified, true);
      r = await call('/auth/login', 'POST', { email: 'googleuser@example.com', password: 'motdepasse1' });
      assert.strictEqual(r.status, 409); // compte Google sans mot de passe
      // Suppression puis même jeton Google : ne jamais rejouer la
      // session morte en cache, rouvrir une session immédiate vérifiée.
      r = await call('/account', 'DELETE', { confirmation: 'SUPPRIMER', recipes: 'anonymize' }, googleFirst.data.token);
      assert.strictEqual(r.status, 200, JSON.stringify(r.data));
      r = await call('/auth/google', 'POST', { idToken: 'good-google' });
      assert.strictEqual(r.status, 200, JSON.stringify(r.data)); assert.ok(r.data.token);
      assert.notStrictEqual(r.data.token, googleFirst.data.token);
      assert.strictEqual(r.data.isNewUser, true);
      assert.strictEqual(r.data.emailVerifiedByGoogle, true);
      assert.strictEqual(r.data.user.verified, true);

      // Renvoi : l'ancien lien reste valable, le clic écrit verified durablement
      r = await call('/auth/register', 'POST', { email: 'oldlink@example.com', password: 'motdepasse1', firstName: 'Old', recaptchaToken: 'good-captcha' });
      assert.strictEqual(r.status, 201);
      const oldLinkToken = tokenFrom(capturedEmails.filter((e) => e.to && e.to.includes('oldlink@example.com')).at(-1));
      server.users.get('oldlink@example.com').verifyLastSentAt = 0; // contourne le cooldown de test
      r = await call('/auth/resend-verification', 'POST', { email: 'oldlink@example.com' });
      assert.strictEqual(r.data.verificationEmailSent, true);
      r = await call('/auth/verify-email?token=' + oldLinkToken); // clic sur le PREMIER e-mail
      assert.strictEqual(r.status, 200); assert.strictEqual(r.data.verified, true);
      assert.strictEqual(server.users.get('oldlink@example.com').verified, true);
      // Échec de persistance Neon : 503 honnête, état annulé, même lien réutilisable
      r = await call('/auth/register', 'POST', { email: 'dbfail@example.com', password: 'motdepasse1', firstName: 'Db', recaptchaToken: 'good-captcha' });
      assert.strictEqual(r.status, 201);
      const dbFailToken = tokenFrom(capturedEmails.filter((e) => e.to && e.to.includes('dbfail@example.com')).at(-1));
      const realSaveUser = server.store.saveUser; const realMode = server.store.mode;
      server.store.mode = 'postgres'; server.store.saveUser = async () => false;
      r = await call('/auth/verify-email?token=' + dbFailToken);
      assert.strictEqual(r.status, 503); assert.strictEqual(r.data.error, 'persistence-failed');
      assert.strictEqual(server.users.get('dbfail@example.com').verified, false);
      server.store.mode = realMode; server.store.saveUser = realSaveUser;
      r = await call('/auth/verify-email?token=' + dbFailToken);
      assert.strictEqual(r.status, 200); assert.strictEqual(r.data.verified, true);

      // --- Mes recettes + suppression de compte complète ---
      const makeApprovedUser = async (email) => {
        let x = await call('/auth/register', 'POST', { email, password: 'motdepasse1', firstName: 'Del', recaptchaToken: 'good-captcha' });
        assert.strictEqual(x.status, 201);
        const mail = capturedEmails.filter((e) => e.to && e.to.includes(email)).at(-1);
        x = await call('/auth/verify-email?token=' + mail.text.match(/verify-email-token=([a-f0-9]+)/)[1]);
        assert.strictEqual(x.status, 200);
        x = await call('/auth/login', 'POST', { email, password: 'motdepasse1' }); assert.strictEqual(x.status, 200);
        const t = x.data.token; const id = x.data.user.id;
        x = await call('/profile', 'PUT', { firstName: 'Del', lastName: 'Test', bio: 'Membre de test avec une description complète.', specialties: ['Test'] }, t); assert.strictEqual(x.status, 200);
        x = await call('/admin/moderation/profiles/' + id + '/approve', 'POST', {}, bossToken);
        assert.strictEqual(x.data.moderationStatus, 'approved');
        return { token: t, id };
      };
      const delUser = await makeApprovedUser('delete-me@example.com');
      const otherUser = await makeApprovedUser('other@example.com');
      r = await call('/profile', 'GET', null, delUser.token); assert.strictEqual(r.data.hasPassword, true);
      r = await call('/recipes', 'POST', { ...validRecipe, recipe_name: 'recette-a-anonymiser' }, delUser.token);
      assert.strictEqual(r.status, 201); const delRecipeId = r.data.id;
      r = await call('/admin/moderation/queue', 'GET', null, bossToken);
      const delImg = r.data.images.find((x) => x.recipeId === delRecipeId); assert.ok(delImg);
      r = await call('/admin/moderation/images/' + delImg.id + '/approve', 'POST', {}, bossToken); assert.strictEqual(r.data.status, 'approved');
      r = await call('/recipes/mine', 'GET', null, delUser.token); assert.ok(r.data.some((x) => x.id === delRecipeId));
      r = await call('/recipes/mine', 'GET', null, otherUser.token); assert.ok(!r.data.some((x) => x.id === delRecipeId));
      // Blocage entre membres : réciproque, amis retirés, déblocage.
      r = await call('/conversations/requests', 'POST', { userId: otherUser.id }, delUser.token); assert.strictEqual(r.status, 201);
      const blockedConvId = r.data.id;
      r = await call('/notifications', 'GET', null, otherUser.token);
      assert.ok(r.data.notifications.some((n) => n.conversationId === blockedConvId));
      r = await call('/users/' + otherUser.id + '/block', 'POST', {}, delUser.token); assert.strictEqual(r.status, 200); assert.strictEqual(r.data.blocked, true);
      r = await call('/notifications', 'GET', null, otherUser.token);
      assert.ok(!r.data.notifications.some((n) => n.conversationId === blockedConvId), 'notification orpheline après blocage');
      r = await call('/conversations', 'GET', null, delUser.token); assert.ok(!r.data.some((c) => c.from === otherUser.id || c.to === otherUser.id));
      r = await call('/conversations', 'GET', null, otherUser.token); assert.ok(!r.data.some((c) => c.from === delUser.id || c.to === delUser.id));
      r = await call('/conversations/requests', 'POST', { userId: delUser.id }, otherUser.token); assert.strictEqual(r.status, 403); assert.strictEqual(r.data.error, 'blocked');
      r = await call('/conversations/requests', 'POST', { userId: otherUser.id }, delUser.token); assert.strictEqual(r.status, 403);
      r = await call('/recipes/' + delRecipeId + '/reviews', 'POST', { rating: 1, comment: 'Bloqué' }, otherUser.token); assert.strictEqual(r.status, 403); assert.strictEqual(r.data.error, 'blocked');
      r = await call('/community/profiles', 'GET', null, delUser.token); assert.ok(!r.data.some((u) => u.id === otherUser.id));
      r = await call('/community/profiles', 'GET', null, otherUser.token); assert.ok(!r.data.some((u) => u.id === delUser.id));
      r = await call('/profile/blocks', 'GET', null, delUser.token); assert.strictEqual(r.data.length, 1); assert.strictEqual(r.data[0].id, otherUser.id);
      r = await call('/users/' + otherUser.id + '/unblock', 'POST', {}, delUser.token); assert.strictEqual(r.status, 200); assert.strictEqual(r.data.blocked, false);
      r = await call('/profile/blocks', 'GET', null, delUser.token); assert.strictEqual(r.data.length, 0);
      // Propriétaire seulement : l'autre ne peut ni modifier ni supprimer
      r = await call('/recipes/' + delRecipeId, 'PUT', { recipe_name: 'piratee' }, otherUser.token); assert.strictEqual(r.status, 403);
      r = await call('/recipes/' + delRecipeId, 'DELETE', null, otherUser.token); assert.strictEqual(r.status, 403);
      r = await call('/recipes/' + delRecipeId, 'PUT', { recipe_name: 'recette-modifiee' }, delUser.token);
      assert.strictEqual(r.status, 200); assert.strictEqual(r.data.recipe_name, 'recette-modifiee'); assert.strictEqual(r.data.moderationStatus, 'pending'); // re-modération après modification
      r = await call('/admin/moderation/queue', 'GET', null, bossToken); const delRenameItem = r.data.recipePhotos.find((x) => String(x.recipeId) === String(delRecipeId)); assert.ok(delRenameItem);
      r = await call('/admin/moderation/images/' + delRenameItem.id + '/approve', 'POST', {}, bossToken); assert.strictEqual(r.data.status, 'approved');
      r = await call('/favorites', 'POST', { recipeId: delRecipeId }, delUser.token); assert.ok(r.data.includes(delRecipeId));
      r = await call('/conversations/requests', 'POST', { userId: otherUser.id }, delUser.token); assert.strictEqual(r.status, 201);
      const notifConvId = r.data.id;
      // Notifications : compte vérifié, profil/recette approuvés, demande reçue
      r = await call('/notifications', 'GET', null, delUser.token);
      assert.ok(r.data.notifications.some((n) => n.type === 'account-verified'));
      assert.ok(r.data.notifications.some((n) => n.type === 'profile-approved'));
      assert.ok(r.data.notifications.some((n) => n.type === 'recipe-approved'));
      assert.ok(r.data.unreadCount >= 3);
      r = await call('/notifications', 'GET', null, otherUser.token);
      const received = r.data.notifications.find((n) => n.type === 'request-received');
      assert.ok(received); assert.strictEqual(received.read, false);
      r = await call('/notifications/' + received.id + '/read', 'POST', {}, otherUser.token);
      assert.strictEqual(r.status, 200); assert.strictEqual(r.data.notification.read, true);
      r = await call('/conversations/' + notifConvId + '/approve', 'POST', {}, otherUser.token); assert.strictEqual(r.status, 200);
      // Partage recette de départ (titre slug) : notification avec titre propre, sans tirets
      r = await call('/recipes');
      const slugRecipe = r.data.find((x) => x.recipe_name === 'Grilled-Shrimp-Skewers') || r.data.find((x) => /^[A-Za-z]+(-[A-Za-z]+)+$/.test(x.recipe_name || ''));
      assert.ok(slugRecipe, 'recette slug de départ introuvable');
      r = await call('/conversations/share-recipe', 'POST', { userId: otherUser.id, recipeId: slugRecipe.id }, delUser.token);
      assert.strictEqual(r.status, 201, JSON.stringify(r.data));
      assert.ok(!r.data.message.recipeName.includes('-'), r.data.message.recipeName);
      assert.ok(r.data.message.text.includes('recette') || r.data.message.text.includes('recipe') || r.data.message.text.includes('receta'), 'message prédéterminé auto: ' + r.data.message.text);
      r = await call('/conversations/share-recipe', 'POST', { userId: otherUser.id, recipeId: slugRecipe.id, preset: 'taste', lang: 'es' }, delUser.token);
      assert.strictEqual(r.status, 201); assert.strictEqual(r.data.message.text, '¡Tienes que probar esto! 😋');
      r = await call('/conversations/share-recipe', 'POST', { userId: otherUser.id, recipeId: slugRecipe.id, preset: 'none', lang: 'fr' }, delUser.token);
      assert.strictEqual(r.status, 201); assert.strictEqual(r.data.message.text, '');
      r = await call('/notifications', 'GET', null, otherUser.token);
      const shareNotif = r.data.notifications.find((n) => n.recipeName);
      assert.ok(shareNotif); assert.ok(!shareNotif.recipeName.includes('-'), shareNotif.recipeName);
      if (slugRecipe.recipe_name === 'Grilled-Shrimp-Skewers') assert.strictEqual(shareNotif.recipeName, 'Grilled Shrimp Skewers');
      r = await call('/notifications', 'GET', null, delUser.token);
      assert.ok(r.data.notifications.some((n) => n.type === 'request-approved'));
      r = await call('/notifications/read-all', 'POST', {}, delUser.token);
      assert.strictEqual(r.data.unreadCount, 0);
      r = await call('/notifications', 'GET', null, delUser.token); assert.strictEqual(r.data.unreadCount, 0);
      r = await call('/notifications'); assert.strictEqual(r.status, 401);
      // Catégories + sourdine persistante + son : préférences serveur
      r = await call('/notifications', 'GET', null, delUser.token);
      assert.ok(r.data.notifications.every((n) => ['messages','invitations','recipes','comments','account'].includes(n.category)));
      assert.ok(r.data.notifications.some((n) => n.type === 'request-approved' && n.category === 'invitations'));
      assert.ok(r.data.notifications.some((n) => n.type === 'account-verified' && n.category === 'account'));
      r = await call('/notifications/preferences', 'POST', { mutedCategories: ['invitations', 'nimporte-quoi'], soundEnabled: false, soundVolume: 0.4 }, delUser.token);
      assert.strictEqual(r.status, 200);
      assert.deepStrictEqual(r.data.preferences.mutedCategories, ['invitations']);
      assert.strictEqual(r.data.preferences.soundEnabled, false);
      assert.strictEqual(r.data.preferences.soundVolume, 0.4);
      r = await call('/notifications', 'GET', null, delUser.token);
      assert.deepStrictEqual(r.data.preferences.mutedCategories, ['invitations']);
      assert.strictEqual(r.data.preferences.soundEnabled, false);
      assert.ok(r.data.notifications.filter((n) => n.category === 'invitations').every((n) => n.muted === true));
      r = await call('/notifications/preferences', 'POST', { mutedCategories: [], soundEnabled: true, soundVolume: 2 }, delUser.token);
      assert.strictEqual(r.data.preferences.soundVolume, 1); // volume borné 0-1
      // Préférences conversation : épingler, sourdine, supprimer pour soi
      r = await call('/conversations/' + notifConvId + '/preferences', 'POST', { pinned: true, muted: true }, otherUser.token);
      assert.strictEqual(r.status, 200); assert.strictEqual(r.data.pinned, true); assert.strictEqual(r.data.muted, true);
      r = await call('/conversations', 'GET', null, otherUser.token);
      const pinnedConv = r.data.find((c) => c.id === notifConvId);
      assert.ok(pinnedConv && pinnedConv.pinned === true && pinnedConv.muted === true && pinnedConv.unreadCount === 0 && !('prefs' in pinnedConv));
      assert.strictEqual(r.data[0].id, notifConvId); // épinglée en haut
      r = await call('/conversations', 'GET', null, delUser.token);
      const otherSide = r.data.find((c) => c.id === notifConvId);
      assert.ok(otherSide && otherSide.pinned === false && otherSide.muted === false); // prefs par utilisateur
      r = await call('/conversations/' + notifConvId + '/messages', 'POST', { text: 'Message en sourdine' }, delUser.token); assert.strictEqual(r.status, 201);
      r = await call('/notifications', 'GET', null, otherUser.token);
      assert.ok(!r.data.notifications.some((n) => n.conversationId === notifConvId && n.type === 'message-received')); // sourdine: pas de notification
      r = await call('/notifications', 'GET', null, otherUser.token);
      const unreadBeforeDeleteForMe = r.data.unreadCount;
      assert.ok(r.data.notifications.some((n) => n.conversationId === notifConvId));
      r = await call('/conversations/' + notifConvId + '/preferences', 'POST', { deleted: true }, otherUser.token); assert.strictEqual(r.status, 200);
      assert.ok(r.data.unreadCount < unreadBeforeDeleteForMe, 'cloche non recalculée après suppression du chat');
      r = await call('/notifications', 'GET', null, otherUser.token);
      assert.ok(!r.data.notifications.some((n) => n.conversationId === notifConvId), 'notification du chat supprimé encore visible');
      assert.strictEqual(r.data.unreadCount, r.data.notifications.filter((n) => !n.read && !n.muted).length);
      r = await call('/conversations', 'GET', null, otherUser.token); assert.ok(!r.data.some((c) => c.id === notifConvId)); // supprimée pour soi
      r = await call('/conversations', 'GET', null, delUser.token); assert.ok(r.data.some((c) => c.id === notifConvId)); // l'autre la garde
      r = await call('/conversations/' + notifConvId + '/messages', 'POST', { text: 'Nouveau message' }, delUser.token); assert.strictEqual(r.status, 201);
      r = await call('/conversations', 'GET', null, otherUser.token);
      const revived = r.data.find((c) => c.id === notifConvId);
      assert.ok(revived && revived.lastMessage.text === 'Nouveau message'); // réapparaît au nouveau message
      r = await call('/conversations/' + notifConvId + '/messages', 'GET', null, otherUser.token);
      assert.ok(!r.data.messages.some((m) => m.text === 'Message en sourdine')); // historique supprimé pour soi
      r = await call('/notifications', 'GET', null, otherUser.token);
      const revivedNotifs = r.data.notifications.filter((n) => n.conversationId === notifConvId && n.type === 'message-received');
      assert.strictEqual(revivedNotifs.length, 1, 'seule la notification du nouveau message doit revenir');
      // Annulation : notification à l'autre, puis nouvelle demande possible
      r = await call('/conversations/' + notifConvId, 'DELETE', null, otherUser.token); assert.strictEqual(r.status, 200);
      r = await call('/notifications', 'GET', null, otherUser.token);
      assert.ok(!r.data.notifications.some((n) => n.conversationId === notifConvId), 'notification orpheline après suppression conversation');
      r = await call('/notifications', 'GET', null, delUser.token);
      const cancelledNotif = r.data.notifications.find((n) => n.type === 'request-cancelled');
      assert.ok(cancelledNotif); assert.ok(!cancelledNotif.conversationId, 'annulation pointe vers une conversation supprimée');
      r = await call('/conversations', 'GET', null, delUser.token); assert.ok(!r.data.some((c) => c.id === notifConvId));
      r = await call('/conversations/requests', 'POST', { userId: otherUser.id }, delUser.token); assert.strictEqual(r.status, 201);
      r = await call('/conversations', 'GET', null, otherUser.token);
      const enrichedReq = r.data.find((c) => c.direction === 'received' && c.status === 'pending');
      assert.ok(enrichedReq); assert.ok(enrichedReq.otherName);

      // Messagerie privée : interdite avant approbation, ouverte après
      r = await call('/conversations/' + enrichedReq.id + '/messages', 'GET', null, delUser.token);
      assert.strictEqual(r.status, 403); assert.strictEqual(r.data.error, 'connection-not-approved');
      r = await call('/conversations/' + enrichedReq.id + '/messages', 'POST', { text: 'Trop tôt' }, delUser.token);
      assert.strictEqual(r.status, 403);
      r = await call('/conversations/' + enrichedReq.id + '/approve', 'POST', {}, otherUser.token);
      assert.strictEqual(r.status, 200); assert.strictEqual(r.data.status, 'approved');
      r = await call('/conversations/' + enrichedReq.id + '/messages', 'POST', { text: 'Bonjour, ta recette a l’air super !' }, delUser.token);
      assert.strictEqual(r.status, 201); const privateMessageId = r.data.id;
      r = await call('/conversations/' + enrichedReq.id + '/messages', 'POST', { text: '   ' }, otherUser.token);
      assert.strictEqual(r.status, 400); assert.strictEqual(r.data.error, 'message-empty');
      r = await call('/conversations/' + enrichedReq.id + '/messages', 'GET', null, bossToken);
      assert.strictEqual(r.status, 403); // tiers exclu
      r = await call('/conversations', 'GET', null, otherUser.token);
      const threadSummary = r.data.find((c) => c.id === enrichedReq.id);
      assert.strictEqual(threadSummary.unreadCount, 1); assert.strictEqual(threadSummary.lastMessage.id, privateMessageId);
      r = await call('/notifications', 'GET', null, otherUser.token);
      assert.ok(r.data.notifications.some((n) => n.type === 'message-received' && n.conversationId === enrichedReq.id));
      r = await call('/conversations/' + enrichedReq.id + '/messages', 'GET', null, otherUser.token); assert.ok(r.data.messages.every((m) => 'senderPhoto' in m && 'senderRole' in m));
      assert.strictEqual(r.status, 200); assert.strictEqual(r.data.messages.length, 1); assert.strictEqual(r.data.unreadCount, 1);
      r = await call('/conversations/' + enrichedReq.id + '/read', 'POST', {}, otherUser.token);
      assert.strictEqual(r.status, 200); assert.strictEqual(r.data.marked, 1);
      r = await call('/conversations', 'GET', null, otherUser.token);
      assert.strictEqual(r.data.find((c) => c.id === enrichedReq.id).unreadCount, 0);
      // Signalement message -> modération masque, auteur notifié
      r = await call('/messages/' + privateMessageId + '/report', 'POST', { reason: 'test' }, delUser.token);
      assert.strictEqual(r.status, 400); // pas son propre contenu
      r = await call('/messages/' + privateMessageId + '/report', 'POST', { reason: 'test' }, otherUser.token);
      assert.strictEqual(r.status, 201); const messageReportId = r.data.reportId;
      r = await call('/messages/' + privateMessageId + '/report', 'POST', {}, otherUser.token);
      assert.strictEqual(r.status, 200); assert.strictEqual(r.data.duplicate, true);
      r = await call('/admin/moderation/queue', 'GET', null, bossToken);
      assert.ok(r.data.reports.some((x) => x.id === messageReportId && x.contentType === 'message'));
      r = await call('/admin/moderation/content/' + messageReportId + '/approve', 'POST', {}, bossToken);
      assert.strictEqual(r.status, 200); assert.strictEqual(r.data.status, 'approved');
      r = await call('/conversations/' + enrichedReq.id + '/messages', 'GET', null, otherUser.token);
      assert.strictEqual(r.data.messages[0].moderationStatus, 'hidden'); assert.strictEqual(r.data.messages[0].text, '');
      r = await call('/notifications', 'GET', null, delUser.token);
      assert.ok(r.data.notifications.some((n) => n.type === 'message-hidden'));
      // Recette partagée dans le fil approuvé
      r = await call('/conversations/share-recipe', 'POST', { userId: otherUser.id, recipeId: delRecipeId, text: 'La voici' }, delUser.token);
      assert.strictEqual(r.status, 201); assert.strictEqual(r.data.message.recipeId, delRecipeId);
      // Partage multiple : seulement les demandes approuvées reçoivent la recette
      r = await call('/conversations/share-recipe', 'POST', { userIds: [otherUser.id, 'not-approved-user'], recipeId: delRecipeId }, delUser.token);
      assert.strictEqual(r.status, 201); assert.strictEqual(r.data.results.length, 2);
      assert.strictEqual(r.data.results[0].ok, true); assert.strictEqual(r.data.results[1].ok, false);

      // Message supprimé par son auteur : sa notification disparaît chez l'autre.
      r = await call('/conversations/' + enrichedReq.id + '/messages', 'POST', { text: 'Message éphémère' }, delUser.token);
      assert.strictEqual(r.status, 201); const ephemeralMessageId = r.data.id;
      r = await call('/notifications', 'GET', null, otherUser.token);
      assert.ok(r.data.notifications.some((n) => n.messageId === ephemeralMessageId));
      r = await call('/messages/' + ephemeralMessageId, 'DELETE', null, delUser.token); assert.strictEqual(r.status, 200);
      r = await call('/notifications', 'GET', null, otherUser.token);
      assert.ok(!r.data.notifications.some((n) => n.messageId === ephemeralMessageId), 'notification du message supprimé encore visible');

      r = await call('/recipes/' + delRecipeId + '/reviews', 'POST', { rating: 4, comment: 'Bien' }, delUser.token); assert.strictEqual(r.status, 201);

      // Commentaires serveur : lecture publique, notification propriétaire, signalement/modération
      r = await call('/recipes/' + delRecipeId + '/comments');
      assert.strictEqual(r.status, 200); assert.strictEqual(r.data.length, 1);
      assert.strictEqual(r.data[0].content, 'Bien'); assert.ok(r.data[0].authorName);
      // La note séparée doit revenir avec le commentaire (étoiles).
      assert.strictEqual(r.data[0].rating, 4); assert.strictEqual(r.data[0].score, 4);
      const serverCommentId = r.data[0].id;
      r = await call('/recipes/' + delRecipeId + '/comments', 'POST', { content: 'Merci pour la recette !', rating: 5 }, otherUser.token);
      assert.strictEqual(r.status, 201);
      assert.strictEqual(r.data.rating, 5); assert.strictEqual(r.data.score, 5);
      r = await call('/notifications', 'GET', null, delUser.token);
      assert.ok(r.data.notifications.some((n) => n.type === 'comment-created' && n.recipeId === delRecipeId));
      r = await call('/recipes/' + delRecipeId + '/comments', 'POST', { content: 'x' }, otherUser.token);
      assert.strictEqual(r.status, 400);
      r = await call('/comments/' + serverCommentId + '/report', 'POST', {}, otherUser.token);
      assert.strictEqual(r.status, 201); const commentReportId = r.data.reportId;
      r = await call('/admin/moderation/content/' + commentReportId + '/approve', 'POST', {}, bossToken);
      assert.strictEqual(r.status, 200);
      r = await call('/recipes/' + delRecipeId + '/comments');
      assert.ok(!r.data.some((c) => c.id === serverCommentId));
      assert.ok(r.data.some((c) => c.content.includes('Merci')));
      r = await call('/notifications', 'GET', null, delUser.token);
      assert.ok(r.data.notifications.some((n) => n.type === 'comment-hidden'));

      // Filtre langage grossier + sanctions automatiques (commentaires) :
      // 1 avertissement, 2 silence 24 h, grave = ban direct 7 jours.
      // E-mail automatique + notification à chaque mesure, commentaire
      // jamais publié, faux positifs cuisine épargnés.
      const rudeUser = await makeApprovedUser('rude@example.com');
      const rudeMails = () => capturedEmails.filter((e) => e.to && e.to.includes('rude@example.com'));
      const mailsBeforeRude = rudeMails().length;
      r = await call('/recipes/' + delRecipeId + '/comments', 'POST', { content: 'Recette culinaire con pollo, a bite of cake, en retard mais merci !' }, rudeUser.token);
      assert.strictEqual(r.status, 201); // faux positifs évités
      r = await call('/recipes/' + delRecipeId + '/comments', 'POST', { content: 'quelle merde cette recette' }, rudeUser.token);
      assert.strictEqual(r.status, 403); assert.strictEqual(r.data.error, 'comment-language-blocked');
      assert.strictEqual(r.data.sanction, 'warning'); assert.strictEqual(r.data.offenseCount, 1);
      assert.strictEqual(rudeMails().length, mailsBeforeRude + 1);
      assert.ok(rudeMails().at(-1).subject.includes('avertissement'));
      r = await call('/notifications', 'GET', null, rudeUser.token);
      assert.ok(r.data.notifications.some((n) => n.type === 'comment-warning'));
      r = await call('/recipes/' + delRecipeId + '/comments');
      assert.ok(!r.data.some((c) => c.content.includes('merde'))); // jamais publié
      r = await call('/recipes/' + delRecipeId + '/comments', 'POST', { content: 'm.e.r.d.e encore' }, rudeUser.token);
      assert.strictEqual(r.status, 403); assert.strictEqual(r.data.sanction, 'muted'); assert.strictEqual(r.data.offenseCount, 2);
      assert.ok(Date.parse(r.data.mutedUntil) > Date.now() + 23 * 3600000);
      assert.ok(rudeMails().at(-1).subject.includes('24 heures'));
      r = await call('/notifications', 'GET', null, rudeUser.token);
      assert.ok(r.data.notifications.some((n) => n.type === 'comment-muted'));
      r = await call('/recipes/' + delRecipeId + '/comments', 'POST', { content: 'Commentaire propre pendant le silence' }, rudeUser.token);
      assert.strictEqual(r.status, 403); assert.strictEqual(r.data.error, 'comment-muted');
      // Grave : ban direct 7 jours, déconnexion, e-mail suspension.
      const severeUser = await makeApprovedUser('severe@example.com');
      r = await call('/recipes/' + delRecipeId + '/comments', 'POST', { content: 'sale arabe, va-t-en' }, severeUser.token);
      assert.strictEqual(r.status, 403); assert.strictEqual(r.data.sanction, 'banned');
      assert.ok(Date.parse(r.data.bannedUntil) > Date.now() + 6.9 * 86400000);
      assert.ok(capturedEmails.filter((e) => e.to && e.to.includes('severe@example.com')).at(-1).subject.includes('suspendu'));
      r = await call('/auth/login', 'POST', { email: 'severe@example.com', password: 'motdepasse1' });
      assert.strictEqual(r.status, 403); assert.strictEqual(r.data.error, 'profile-banned');
      // Fin des 7 jours : réactivation automatique + e-mail retour avec lien.
      const severeRecord = server.users.get('severe@example.com');
      severeRecord.bannedUntil = new Date(Date.now() - 1000).toISOString();
      r = await call('/auth/login', 'POST', { email: 'severe@example.com', password: 'motdepasse1' });
      assert.strictEqual(r.status, 200); assert.strictEqual(r.data.user.moderationStatus, 'approved');
      assert.strictEqual(severeRecord.commentOffenses, 0);
      await new Promise((resolve) => setTimeout(resolve, 300)); // e-mail retour envoyé en arrière-plan
      const backMail = capturedEmails.filter((e) => e.to && e.to.includes('severe@example.com')).at(-1);
      assert.ok(backMail.subject.includes('réactivé') && backMail.text.includes('chef-compass.fr'));
      // Pas de blocage personnel avec l'admin invisible, dans les deux
      // sens ; le ban admin motif/durée reste l'outil de l'admin.
      r = await call('/admin/users', 'GET', null, bossToken);
      const bossRecord = r.data.find((u) => u.email === 'boss@example.com'); assert.ok(bossRecord);
      r = await call('/users/' + bossRecord.id + '/block', 'POST', {}, rudeUser.token);
      assert.strictEqual(r.status, 403); assert.strictEqual(r.data.error, 'cannot-block-admin');
      r = await call('/users/' + rudeUser.id + '/block', 'POST', {}, bossToken);
      assert.strictEqual(r.status, 403); assert.strictEqual(r.data.error, 'cannot-block-admin');
      r = await call('/users/' + bossRecord.id + '/unblock', 'POST', {}, rudeUser.token);
      assert.strictEqual(r.status, 200); // débloquer reste possible

      // Photo profil en attente : visible par le propriétaire seulement, AP public
      r = await call('/profile', 'PUT', { photo: dishImage }, otherUser.token);
      assert.strictEqual(r.status, 200); assert.strictEqual(r.data.photoPending, true); assert.ok(r.data.pendingPhoto);
      r = await call('/profile', 'GET', null, otherUser.token);
      assert.strictEqual(r.data.photo, null); assert.ok(r.data.pendingPhoto); assert.strictEqual(r.data.role, 'user');
      r = await call('/community/profiles');
      assert.strictEqual(r.data.find((x) => x.id === otherUser.id).photo, null);
      r = await call('/admin/moderation/queue', 'GET', null, bossToken);
      const profilePhotoItem = r.data.profilePhotos.find((x) => x.ownerId === otherUser.id);
      assert.ok(profilePhotoItem); assert.strictEqual(profilePhotoItem.kind, 'profile-photo');
      assert.strictEqual(profilePhotoItem.ownerName, 'Del Test'); assert.strictEqual(profilePhotoItem.reason, undefined);
      assert.ok(!r.data.recipePhotos.some((x) => x.id === profilePhotoItem.id));
      r = await call('/admin/moderation/images/' + profilePhotoItem.id + '/reject', 'POST', {}, bossToken);
      assert.strictEqual(r.status, 400); assert.strictEqual(r.data.error, 'reason-required');
      r = await call('/admin/moderation/images/' + profilePhotoItem.id + '/reject', 'POST', { reason: 'Photo trop floue' }, bossToken);
      assert.strictEqual(r.status, 200); assert.strictEqual(r.data.status, 'rejected'); assert.strictEqual(typeof r.data.emailSent, 'boolean'); assert.strictEqual(r.data.emailWarning, r.data.emailSent ? null : 'email-not-sent'); assert.strictEqual(r.data.reason, undefined);
      r = await call('/notifications', 'GET', null, otherUser.token);
      assert.ok(r.data.notifications.some((n) => n.type === 'profile-photo-rejected' && n.reason === 'Photo trop floue'));
      // ADMIN_EMAIL posé après création : session promeut le compte réel
      process.env.ADMIN_EMAIL = 'other@example.com';
      r = await call('/auth/session', 'GET', null, otherUser.token);
      assert.strictEqual(r.status, 200); assert.strictEqual(r.data.user.role, 'admin');
      assert.strictEqual(r.data.user.moderationStatus, 'approved');
      r = await call('/auth/config'); assert.strictEqual(r.data.adminConfigured, true);
      // Profil admin simplifié : photo ignorée, initiales seulement
      r = await call('/profile', 'PUT', { photo: dishImage }, otherUser.token);
      assert.strictEqual(r.status, 200); assert.strictEqual(r.data.photoPending, false); assert.strictEqual(r.data.photo, null);
      process.env.ADMIN_EMAIL = 'boss@example.com';

      // Le commentaire de l'autre reste : suppression compte = 1 avis (le sien) + messages du fil

      // Confirmations obligatoires : mot, choix recettes, mot de passe
      r = await call('/account', 'DELETE', { password: 'motdepasse1', confirmation: 'NON', recipes: 'anonymize' }, delUser.token);
      assert.strictEqual(r.status, 400); assert.strictEqual(r.data.error, 'confirmation-required');
      r = await call('/account', 'DELETE', { password: 'motdepasse1', confirmation: 'SUPPRIMER' }, delUser.token);
      assert.strictEqual(r.status, 400); assert.strictEqual(r.data.error, 'recipes-choice-required');
      r = await call('/account', 'DELETE', { password: 'mauvais', confirmation: 'SUPPRIMER', recipes: 'anonymize' }, delUser.token);
      assert.strictEqual(r.status, 401); assert.strictEqual(r.data.error, 'invalid-password');
      r = await call('/auth/session', 'GET', null, delUser.token); assert.strictEqual(r.status, 200); // rien supprimé
      // Anonymiser : compte gone, recette gardée sans nom ni lien
      r = await call('/account', 'DELETE', { password: 'motdepasse1', confirmation: 'SUPPRIMER', recipes: 'anonymize', lang: 'es' }, delUser.token);
      assert.strictEqual(r.status, 200); assert.strictEqual(r.data.accountDeleted, true);
      assert.strictEqual(r.data.deleted.anonymizedRecipes, 1); assert.strictEqual(r.data.deleted.recipes, 0);
      assert.strictEqual(r.data.deleted.conversations, 0); assert.strictEqual(r.data.deleted.messages, 0); assert.strictEqual(r.data.deleted.keptConversations, 1); // discussion conservée assert.strictEqual(r.data.deleted.reviews, 1); assert.strictEqual(r.data.deleted.favorites, 1);
      assert.strictEqual(r.data.confirmationEmailSent, true);
      const deletionMail = capturedEmails.filter((e) => e.to && e.to.includes('delete-me@example.com')).at(-1);
      assert.ok(deletionMail.subject.includes('eliminada'));
      r = await call('/auth/session', 'GET', null, delUser.token); assert.strictEqual(r.status, 401);
      r = await call('/auth/login', 'POST', { email: 'delete-me@example.com', password: 'motdepasse1' }); assert.strictEqual(r.status, 401);
      r = await call('/community/profiles'); assert.ok(!r.data.some((x) => x.id === delUser.id));
      r = await call('/recipes'); const anon = r.data.find((x) => x.id === delRecipeId);
      assert.ok(anon); assert.strictEqual(anon.ownerId, null); assert.strictEqual(anon.author, 'Former member'); assert.ok(!anon.authorPhoto);
      // Traduction : sans provider configuré, 501 honnête, original intact
      delete process.env.TRANSLATION_URL;
      r = await call('/recipes/' + delRecipeId + '/translate', 'POST', { targetLang: 'es' });
      assert.strictEqual(r.status, 501); assert.strictEqual(r.data.error, 'translation-not-configured'); assert.strictEqual(r.data.configured, false);
      r = await call('/recipes/' + delRecipeId + '/translate', 'POST', { targetLang: 'de' });
      assert.strictEqual(r.status, 400);
      r = await call('/recipes/' + delRecipeId + '/translate/report', 'POST', { targetLang: 'es' });
      assert.strictEqual(r.status, 404);
      r = await call('/recipes'); assert.ok(r.data.find((x) => x.id === delRecipeId));
      // Discussion conservée : « Chef not found », sans photo, envoi bloqué.
      r = await call('/conversations', 'GET', null, otherUser.token);
      const keptConv = r.data.find((c) => c.otherDeleted === true);
      assert.ok(keptConv, 'discussion supprimée au lieu d’être conservée');
      assert.strictEqual(keptConv.otherDeleted, true);
      assert.strictEqual(keptConv.otherName, 'Chef not found');
      assert.strictEqual(keptConv.otherPhoto, null);
      assert.strictEqual(keptConv.otherOnline, false);
      assert.strictEqual(keptConv.replyable, false);
      r = await call('/conversations/' + keptConv.id + '/messages', 'GET', null, otherUser.token);
      assert.strictEqual(r.status, 200); assert.strictEqual(r.data.otherDeleted, true);
      assert.strictEqual(r.data.otherName, 'Chef not found'); assert.strictEqual(r.data.otherPhoto, null);
      assert.ok(r.data.messages.length >= 1, 'historique perdu');
      assert.ok(r.data.messages.filter((m) => m.senderId === delUser.id).every((m) => m.senderName === 'Chef not found' && m.senderPhoto === null));
      r = await call('/conversations/' + keptConv.id + '/messages', 'POST', { text: 'Tu es là ?' }, otherUser.token);
      assert.strictEqual(r.status, 403); assert.strictEqual(r.data.error, 'recipient-unavailable'); assert.strictEqual(r.data.otherDeleted, true);
      r = await call('/notifications', 'GET', null, otherUser.token);
      assert.ok(!r.data.notifications.some((n) => n.actorId === delUser.id), 'notification orpheline après suppression du compte');
      assert.ok(!r.data.notifications.some((n) => n.actorName === 'Chef not found'), 'Chef not found encore dans les notifications');
      assert.strictEqual(r.data.unreadCount, r.data.notifications.filter((n) => !n.read && !n.muted).length);
      r = await call('/community/profiles', 'GET', null, otherUser.token);
      assert.ok(!r.data.some((u) => u.id === delUser.id), 'profil supprimé encore en communauté');
      // Supprimer aussi les recettes
      r = await call('/recipes', 'POST', { ...validRecipe, recipe_name: 'recette-a-supprimer' }, otherUser.token);
      assert.strictEqual(r.status, 201); const goneRecipeId = r.data.id;
      r = await call('/account', 'DELETE', { password: 'motdepasse1', confirmation: 'DELETE', recipes: 'delete', lang: 'en' }, otherUser.token);
      assert.strictEqual(r.status, 200); assert.strictEqual(r.data.deleted.recipes, 1);
      r = await call('/recipes'); assert.ok(!r.data.some((x) => x.id === goneRecipeId));
      r = await call('/auth/login', 'POST', { email: 'other@example.com', password: 'motdepasse1' }); assert.strictEqual(r.status, 401);
    } finally {
      for (const key of ['RESEND_API_KEY','RESEND_API_URL','MAIL_FROM','RECAPTCHA_SECRET','RECAPTCHA_SITE_KEY','RECAPTCHA_VERIFY_URL','GOOGLE_CLIENT_ID','GOOGLE_TOKENINFO_URL']) delete process.env[key];
      stub.close();
    }
    Object.assign(process.env,{RESEND_API_KEY:'early-key',RESEND_API_URL:'http://127.0.0.1:'+earlyStub.address().port+'/resend',MAIL_FROM:'Chefs’ Compass <test@example.com>'});
    // Sécurité : alerte e-mail connexion appareil/navigateur inhabituel.
    const secDesktop = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0 Safari/537.36' };
    const secAlerts = () => earlyEmails.filter((e) => e.to && e.to.includes('securite@example.com') && (e.subject || '').includes('nouvelle connexion'));
    r = await call('/auth/register', 'POST', { email: 'securite@example.com', password: 'motdepasse1', firstName: 'Secu', lang: 'fr' }, null, null, secDesktop);
    assert.strictEqual(r.status, 201);
    const secVerifyToken = earlyEmails.filter((e) => e.to && e.to.includes('securite@example.com')).at(-1).text.match(/verify-email-token=([a-f0-9]+)/)[1];
    r = await call('/auth/verify-email?token=' + secVerifyToken, 'GET', null, null, null, secDesktop);
    assert.strictEqual(r.status, 200); assert.strictEqual(secAlerts().length, 0); // inscription/première connexion : aucune fausse alerte
    r = await call('/auth/login', 'POST', { email: 'securite@example.com', password: 'motdepasse1', lang: 'fr' }, null, null, { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36' });
    assert.strictEqual(r.status, 200); assert.strictEqual(secAlerts().length, 0); // même appareil, version navigateur différente : stable
    const secPhone = { 'User-Agent': 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36', 'cf-ipcity': 'Lille', 'cf-ipcountry': 'FR', 'x-forwarded-for': '203.0.113.99' };
    r = await call('/auth/login', 'POST', { email: 'securite@example.com', password: 'motdepasse1', lang: 'fr' }, null, null, secPhone);
    assert.strictEqual(r.status, 200); assert.strictEqual(secAlerts().length, 1); // nouvel appareil : 1 alerte
    const secMail = secAlerts()[0];
    assert.ok(secMail.text.includes('Pixel 8') && secMail.text.includes('Chrome') && secMail.text.includes('Lille') && secMail.text.includes('France'), secMail.text);
    assert.ok(secMail.text.includes('action=password') && secMail.text.includes('/securite') && secMail.text.includes('Europe/Paris'));
    assert.ok(!secMail.text.includes('203.0.113.99') && !secMail.html.includes('203.0.113.99')); // jamais d'IP
    r = await call('/auth/login', 'POST', { email: 'securite@example.com', password: 'motdepasse1', lang: 'fr' }, null, null, secPhone);
    assert.strictEqual(r.status, 200); assert.strictEqual(secAlerts().length, 1); // même appareil : pas de répétition
    r = await call('/auth/login', 'POST', { email: 'securite@example.com', password: 'motdepasse1', lang: 'es' }, null, null, { 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14.0; rv:121.0) Gecko/20100101 Firefox/121.0' });
    assert.strictEqual(r.status, 200);
    const secEsMail = earlyEmails.filter((e) => e.to && e.to.includes('securite@example.com') && (e.subject || '').includes('nuevo inicio')).at(-1);
    assert.ok(secEsMail && secEsMail.text.includes('Firefox') && secEsMail.text.includes('lang=es')); // nouveau navigateur, e-mail ES, lieu absent non inventé
    assert.ok(!secEsMail.text.includes('Lille'));
    earlyStub.close(); console.log('backend tests OK');
  } finally { server.close(); }
})().catch((e) => { console.error(e); server.close(); process.exit(1); });
