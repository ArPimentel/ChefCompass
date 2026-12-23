// Backend ChefCompass — persistance PostgreSQL (Neon) via DATABASE_URL,
// fallback mémoire honnête si absente/injoignable (voir db.js). E-mail de
// confirmation, Google et reCAPTCHA configurables par env (voir auth.js).
const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { validateImageDataUrl, classifyFoodImage, notifyAdmin } = require('./moderation');
const { createStore } = require('./db');
const { getAuthConfig, verifyRecaptcha, verifyGoogleIdToken, sendVerificationEmail, sendPasswordResetEmail, sendAccountDeletedEmail } = require('./auth');
const { validateRecipePayload } = require('./recipe-validation');
const { translateTexts } = require('./translation');
const port = process.env.PORT || 3000;
const allowedOrigins = new Set([process.env.FRONTEND_URL, 'https://chef-compass-lille.web.app', 'https://arpimentel.github.io', 'http://localhost:4200'].filter(Boolean));
const users = new Map(), recipes = [], favorites = new Map(), reviews = [], conversations = [], moderationQueue = [], notifications = [], translations = [];
try { const seed = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'src', 'assets', 'data', 'recipes.json'), 'utf8')); Object.values(seed).flat().forEach((r, i) => recipes.push({ id: String(r.id || i + 1), ...r, ownerId: null, reference: true, moderationStatus: 'approved' })); } catch (e) { console.warn('seed absent', e.message); }
const state = { users, recipes, favorites, reviews, conversations, moderationQueue, notifications, translations, deletedSeedIds: new Set() };
const store = createStore(state);
const ready = store.init(); // schéma idempotent + chargement si DATABASE_URL, sinon mémoire
const hash = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
const hashPassword = (s) => { const salt = crypto.randomBytes(16).toString('hex'); return salt + ':' + crypto.scryptSync(String(s), salt, 64).toString('hex'); };
const verifyPassword = (s, stored) => { if (!stored || !stored.includes(':')) return false; const [salt, expected] = stored.split(':'); const actual = crypto.scryptSync(String(s), salt, 64); const exp = Buffer.from(expected, 'hex'); return actual.length === exp.length && crypto.timingSafeEqual(actual, exp); };
const attempts = new Map();
const rateLimited = (key) => { const now = Date.now(); const list = (attempts.get(key) || []).filter((x) => now - x < 600000); list.push(now); attempts.set(key, list); return list.length > 20; };
const validEmail = (e) => typeof e === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && e.length <= 254;
const token = () => crypto.randomBytes(32).toString('hex');
let currentReq = null;
function send(res, code, body) { const origin = currentReq && allowedOrigins.has(currentReq.headers.origin) ? currentReq.headers.origin : 'https://chef-compass-lille.web.app'; res.writeHead(code, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': origin, 'Vary': 'Origin', 'X-Content-Type-Options': 'nosniff', 'Access-Control-Allow-Headers': 'Content-Type,Authorization,X-Admin-Token', 'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS' }); res.end(JSON.stringify(body)); }
function body(req) { return new Promise((ok) => { let d = ''; req.on('data', (c) => { d += c; if (d.length > 3000000) req.destroy(); }); req.on('end', () => { try { ok(JSON.parse(d || '{}')); } catch { ok({}); } }); }); }
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
function sessionsOf(user) { if (!Array.isArray(user.sessions)) user.sessions = user.sessionTokenHash ? [{ tokenHash: user.sessionTokenHash, expiresAt: Date.now() + SESSION_TTL_MS, createdAt: Date.now() }] : []; return user.sessions; }
function authState(req) {
  const t = (req.headers.authorization || '').replace('Bearer ', '');
  if (!t) return { user: null, expired: false };
  const h = hash(t); const now = Date.now();
  for (const user of users.values()) {
    const sessions = sessionsOf(user); const session = sessions.find((x) => x.tokenHash === h);
    if (!session) continue;
    if (!session.expiresAt || session.expiresAt <= now) { user.sessions = sessions.filter((x) => x !== session); if (user.sessionTokenHash === h) user.sessionTokenHash = null; store.saveUser(user).catch(() => {}); return { user: null, expired: true }; }
    // Renouvellement glissant throttlé : une activité prolonge à 7 jours,
    // sans écrire en base à chaque requête.
    if (session.expiresAt - now < SESSION_TTL_MS - 60 * 60 * 1000) { session.expiresAt = now + SESSION_TTL_MS; session.lastSeenAt = now; store.saveUser(user).catch(() => {}); }
    user.sessions = sessions.filter((x) => x.expiresAt > now).slice(-10);
    return { user, expired: false, session };
  }
  return { user: null, expired: false };
}
function auth(req) { return authState(req).user; }
function isAdmin(req) { const expected = process.env.ADMIN_TOKEN; if (!expected) return null; const given = req.headers['x-admin-token'] || ''; const a = Buffer.from(String(given)), b = Buffer.from(expected); return a.length === b.length && crypto.timingSafeEqual(a, b); }
function publicProfile(u) { return { id: u.id, firstName: u.firstName, lastName: u.lastName, photo: u.photo || null, bio: u.bio || '', specialties: u.specialties || [], moderationStatus: u.moderationStatus }; }
const displayName = (u) => [u && u.firstName, u && u.lastName].filter(Boolean).join(' ').trim();
// Notification in-app persistée (Neon via db.js, mémoire sinon) :
// demandes, modération recette/profil, compte vérifié. Jamais à soi-même
// sauf événements de son propre compte (vérification, modération).
async function notify(userId, type, data = {}) {
  if (!userId) return null;
  const notification = { id: token().slice(0, 16), userId, type, read: false, createdAt: new Date().toISOString(), ...data };
  notifications.push(notification);
  await store.saveNotification(notification);
  return notification;
}
async function moderateRecipeImage(recipe, image) {
  if (!image || typeof image !== 'string' || !image.startsWith('data:')) { recipe.moderationStatus = 'pending'; recipe.moderationReason = 'image-missing-or-external'; }
  else {
    const v = validateImageDataUrl(image);
    if (!v.ok) return v;
    const c = await classifyFoodImage(image);
    recipe.moderationStatus = c.status; recipe.moderationReason = c.reason;
  }
  if (recipe.moderationStatus === 'pending') {
    const item = { id: token().slice(0, 12), kind: 'image', recipeId: recipe.id, ownerId: recipe.ownerId, status: 'pending', reason: recipe.moderationReason, createdAt: new Date().toISOString() };
    moderationQueue.push(item);
    await store.saveModerationItem(item);
    await notifyAdmin({ type: 'image-pending', queueId: item.id, recipeId: recipe.id, ownerId: recipe.ownerId, reason: item.reason });
  } else if (recipe.ownerId && (recipe.moderationStatus === 'approved' || recipe.moderationStatus === 'rejected')) {
    await notify(recipe.ownerId, recipe.moderationStatus === 'approved' ? 'recipe-approved' : 'recipe-rejected',
      { recipeId: String(recipe.id), recipeName: recipe.name || recipe.title || '' });
  }
  return { ok: true };
}
const normalizeEmail = (e) => String(e || '').trim().toLowerCase();
const isAdminEmail = (email) => Boolean(process.env.ADMIN_EMAIL) && email === process.env.ADMIN_EMAIL.trim().toLowerCase();
// Nouveau token de confirmation : brut envoyé par e-mail seulement, hash stocké,
// expiration 24 h. Sans RESEND_API_KEY : aucun envoi, required=false honnête.
const accountStatusOf = (user) => !user.verified && !isAdminEmail(user.email) ? 'pending_email_verification' : (user.moderationStatus === 'approved' ? 'approved' : user.moderationStatus === 'rejected' ? 'rejected' : 'pending_admin_moderation');
const emailBlocked = (user) => Boolean(user) && !user.verified && !isAdminEmail(user.email);
async function issueVerification(user) {
  const raw = token();
  user.verifyTokenHash = hash(raw);
  user.verifyExpires = Date.now() + 86400000;
  const cfg = getAuthConfig();
  user.emailVerificationRequired = true; user.verifyLastSentAt = Date.now(); user.accountStatus = accountStatusOf(user);
  const sent = cfg.emailConfigured ? await sendVerificationEmail(user, raw) : false;
  await store.saveUser(user);
  return { sent, required: true, configured: cfg.emailConfigured };
}
async function startSession(user) {
  const raw = token(); const now = Date.now();
  // Sessions multiples : se connecter sur un autre appareil/navigateur
  // n'invalide plus la session mobile déjà ouverte.
  user.sessions = [...sessionsOf(user).filter((x) => x.expiresAt > now), { tokenHash: hash(raw), expiresAt: now + SESSION_TTL_MS, createdAt: now, lastSeenAt: now }].slice(-10);
  user.sessionTokenHash = hash(raw); // compatibilité anciennes données
  await store.saveUser(user);
  return raw;
}
const sessionPayload = (raw, user) => ({ token: raw, expiresAt: new Date(Date.now() + SESSION_TTL_MS).toISOString(), sessionTtlDays: 7, user: { id: user.id, email: user.email, role: user.role, moderationStatus: user.moderationStatus, accountStatus: accountStatusOf(user), verified: user.verified === true } });
const server = http.createServer(async (req, res) => { currentReq = req; try { await ready;
  if (req.method === 'OPTIONS') return send(res, 204, {});
  const url = new URL(req.url, 'http://localhost');
  const b = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) ? await body(req) : {};
  if (url.pathname === '/health') return send(res, 200, { ok: true, recipes: recipes.length, persistence: store.mode, databaseConfigured: Boolean(process.env.DATABASE_URL), persistenceError: Boolean(store.lastError) });
  if (url.pathname === '/auth/config' && req.method === 'GET') return send(res, 200, { ...getAuthConfig(), persistence: store.mode });
  if (url.pathname === '/auth/register' && req.method === 'POST') {
    if (rateLimited('register:' + req.socket.remoteAddress)) return send(res, 429, { error: 'rate-limited' });
    const email = normalizeEmail(b.email);
    const invalidFields = [...(!validEmail(email) ? ['email'] : []), ...(!b.password || String(b.password).length < 8 ? ['password'] : [])]; if (invalidFields.length) return send(res, 400, { error: 'invalid-fields', fields: invalidFields }); if (users.has(email)) return send(res, 409, { error: 'email-already-used', fields: ['email'] });
    const captcha = await verifyRecaptcha(b.recaptchaToken || b.captchaToken || b['g-recaptcha-response'], req.socket.remoteAddress);
    if (!captcha.ok) return send(res, 400, { error: captcha.error, recaptchaConfigured: true });
    const bootstrapAdmin = isAdminEmail(email);
    if (!bootstrapAdmin && !getAuthConfig().emailConfigured) return send(res, 503, { error: 'email-verification-unavailable', accountStatus: 'pending_email_verification', emailVerificationRequired: true, emailConfigured: false, verificationEmailSent: false });
    const user = { id: token().slice(0, 12), email, firstName: String(b.firstName || '').slice(0, 60), lastName: String(b.lastName || '').slice(0, 60), role: bootstrapAdmin ? 'admin' : 'user', moderationStatus: bootstrapAdmin ? 'approved' : 'pending', createdAt: new Date().toISOString(), passwordHash: hashPassword(b.password), verified: bootstrapAdmin, emailVerificationRequired: !bootstrapAdmin, accountStatus: bootstrapAdmin ? 'approved' : 'pending_email_verification', verifyTokenHash: null, verifyExpires: 0, verifyLastSentAt: 0 };
    users.set(email, user);
    const verification = bootstrapAdmin ? { sent: false, required: false, configured: getAuthConfig().emailConfigured } : await issueVerification(user);
    if (bootstrapAdmin) await store.saveUser(user);
    const admin = { sent: false, channel: null }; // modération notifiée seulement après vérification e-mail
    return send(res, 201, { ok: true, accountStatus: accountStatusOf(user), role: user.role, moderationStatus: user.moderationStatus, verificationEmailSent: verification.sent, emailVerificationRequired: verification.required, emailConfigured: verification.configured, recaptchaConfigured: captcha.configured, adminNotified: admin.sent, adminNotificationChannel: admin.channel });
  }
  if (url.pathname === '/auth/verify-email' && (req.method === 'GET' || req.method === 'POST')) { const raw = url.searchParams.get('token') || b.token || ''; const u = raw ? [...users.values()].find((x) => x.verifyTokenHash && x.verifyTokenHash === hash(raw) && x.verifyExpires > Date.now()) : null; if (!u) return send(res, 400, { error: 'invalid-token' }); u.verified = true; u.emailVerificationRequired = false; u.verifyTokenHash = null; u.verifyExpires = 0; u.accountStatus = accountStatusOf(u); await store.saveUser(u); await notify(u.id, 'account-verified', {}); if (u.moderationStatus === 'pending') await notifyAdmin({ type: 'profile-pending-approval', userId: u.id, email: u.email, firstName: u.firstName, lastName: u.lastName, createdAt: u.createdAt, action: 'POST /admin/moderation/profiles/' + u.id + '/approve|reject (X-Admin-Token)' }); return send(res, 200, { ok: true, verified: true, accountStatus: accountStatusOf(u), moderationStatus: u.moderationStatus }); }
  if (url.pathname === '/auth/resend-verification' && req.method === 'POST') { if (rateLimited('resend:' + req.socket.remoteAddress)) return send(res, 429, { error: 'rate-limited', cooldownSeconds: 60 }); const cfg = getAuthConfig(); const u = users.get(normalizeEmail(b.email)); let sent = false; let cooldownSeconds = 0; if (u && emailBlocked(u)) { const wait = 60000 - (Date.now() - (u.verifyLastSentAt || 0)); if (wait > 0) cooldownSeconds = Math.ceil(wait / 1000); else sent = (await issueVerification(u)).sent; } return send(res, 200, { ok: true, verificationEmailSent: sent, cooldownSeconds, emailConfigured: cfg.emailConfigured, emailVerificationRequired: true }); }
  if (url.pathname === '/auth/forgot-password' && req.method === 'POST') { if (rateLimited('forgot:' + req.socket.remoteAddress)) return send(res, 429, { error: 'rate-limited' }); const cfg = getAuthConfig(); const u = users.get(normalizeEmail(b.email)); let sent = false; if (u) { const raw = token(); u.resetTokenHash = hash(raw); u.resetExpires = Date.now() + 3600000; sent = cfg.emailConfigured ? await sendPasswordResetEmail(u, raw) : false; if (!sent) await notifyAdmin({ type: 'password-reset-no-email', userId: u.id, email: u.email }); await store.saveUser(u); } return send(res, 200, { ok: true, emailConfigured: cfg.emailConfigured }); }
  if (url.pathname === '/auth/reset-password' && req.method === 'POST') { if (rateLimited('reset:' + req.socket.remoteAddress)) return send(res, 429, { error: 'rate-limited' }); const raw = String(b.token || ''); const u = raw ? [...users.values()].find((x) => x.resetTokenHash && x.resetTokenHash === hash(raw) && x.resetExpires > Date.now()) : null; if (!u || !b.password || String(b.password).length < 8) return send(res, 400, { error: 'invalid-token-or-password' }); u.passwordHash = hashPassword(b.password); u.resetTokenHash = null; u.resetExpires = 0; u.sessions = []; u.sessionTokenHash = null; await store.saveUser(u); return send(res, 200, { ok: true }); }
  if (url.pathname === '/auth/login' && req.method === 'POST') { const u = users.get(normalizeEmail(b.email)); if (rateLimited('login:' + req.socket.remoteAddress)) return send(res, 429, { error: 'rate-limited' }); if (!u || !verifyPassword(b.password || '', u.passwordHash)) return send(res, 401, { error: 'invalid-login' }); if (u.moderationStatus === 'rejected') return send(res, 403, { error: 'profile-rejected', moderationStatus: 'rejected' }); if (emailBlocked(u)) return send(res, 403, { error: 'email-not-verified', accountStatus: 'pending_email_verification', emailVerificationRequired: true }); if (isAdminEmail(u.email) && !u.verified) { u.verified = true; u.emailVerificationRequired = false; u.accountStatus = accountStatusOf(u); } return send(res, 200, sessionPayload(await startSession(u), u)); }
  if (url.pathname === '/auth/google' && req.method === 'POST') {
    if (rateLimited('google:' + req.socket.remoteAddress)) return send(res, 429, { error: 'rate-limited' });
    const result = await verifyGoogleIdToken(b.idToken || b.credential || b.token);
    if (!result.configured) return send(res, 501, { error: 'google-not-configured', googleConfigured: false });
    if (!result.ok) return send(res, 401, { error: result.error, googleConfigured: true });
    const profile = result.profile;
    let user = users.get(profile.email);
    const isNewUser = !user;
    if (isNewUser) {
      const bootstrapAdmin = isAdminEmail(profile.email);
      user = { id: token().slice(0, 12), email: profile.email, firstName: profile.firstName, lastName: profile.lastName, role: bootstrapAdmin ? 'admin' : 'user', moderationStatus: bootstrapAdmin ? 'approved' : 'pending', createdAt: new Date().toISOString(), passwordHash: null, verified: true, emailVerificationRequired: false, verifyTokenHash: null, verifyExpires: 0, googleSub: profile.sub };
      users.set(profile.email, user);
      await store.saveUser(user);
      await notify(user.id, 'account-verified', {});
      await notifyAdmin({ type: 'profile-pending-approval', userId: user.id, email: user.email, firstName: user.firstName, lastName: user.lastName, createdAt: user.createdAt, via: 'google', action: 'POST /admin/moderation/profiles/' + user.id + '/approve|reject (X-Admin-Token)' });
    } else {
      if (user.moderationStatus === 'rejected') return send(res, 403, { error: 'profile-rejected', moderationStatus: 'rejected' });
      user.googleSub = profile.sub;
      user.verified = true; // e-mail déjà vérifié par Google
    }
    return send(res, isNewUser ? 201 : 200, { ...sessionPayload(await startSession(user), user), isNewUser, googleConfigured: true });
  }
  if (url.pathname === '/auth/session' && req.method === 'GET') { const state = authState(req); if (!state.user) return send(res, 401, { error: state.expired ? 'session-expired' : 'auth-required' }); if (emailBlocked(state.user)) return send(res, 403, { error: 'email-not-verified', accountStatus: 'pending_email_verification', emailVerificationRequired: true }); return send(res, 200, { ok: true, expiresAt: new Date(state.session.expiresAt).toISOString(), sessionTtlDays: 7, user: { id: state.user.id, email: state.user.email, role: state.user.role, moderationStatus: state.user.moderationStatus, accountStatus: accountStatusOf(state.user), verified: state.user.verified === true } }); }
  if (url.pathname === '/auth/logout' && req.method === 'POST') { const state = authState(req); if (state.user) { const h = hash((req.headers.authorization || '').replace('Bearer ', '')); state.user.sessions = sessionsOf(state.user).filter((x) => x.tokenHash !== h); if (state.user.sessionTokenHash === h) state.user.sessionTokenHash = null; await store.saveUser(state.user); } return send(res, 200, { ok: true }); }
  if (url.pathname === '/recipes' && req.method === 'GET') return send(res, 200, recipes.filter((r) => r.moderationStatus === 'approved'));

  // Traduction recette membre : original jamais écrasé, traduction séparée
  // mise en cache (Neon). Sans provider gratuit configuré : 501 honnête.
  const translateMatch = url.pathname.match(/^\/recipes\/([^/]+)\/translate(\/report)?$/);
  if (translateMatch && req.method === 'POST') {
    const recipe = recipes.find((r) => String(r.id) === translateMatch[1]);
    if (!recipe || recipe.moderationStatus !== 'approved') return send(res, 404, { error: 'not-found' });
    const targetLang = ['fr', 'en', 'es'].includes(b.targetLang) ? b.targetLang : null;
    if (!targetLang) return send(res, 400, { error: 'invalid-target-lang', fields: ['targetLang'] });
    const cached = translations.find((t) => String(t.recipeId) === String(recipe.id) && t.targetLang === targetLang);
    if (translateMatch[2]) {
      if (!cached) return send(res, 404, { error: 'translation-not-found' });
      cached.reports = (cached.reports || 0) + 1;
      await store.saveTranslation(cached);
      const item = { id: token().slice(0, 12), kind: 'translation-report', recipeId: String(recipe.id), ownerId: recipe.ownerId || null, status: 'pending', reason: 'translation-reported-' + targetLang, createdAt: new Date().toISOString() };
      moderationQueue.push(item);
      await store.saveModerationItem(item);
      await notifyAdmin({ type: 'translation-report', queueId: item.id, recipeId: String(recipe.id), targetLang, reports: cached.reports });
      return send(res, 200, { ok: true, reported: true, reports: cached.reports });
    }
    if (cached) return send(res, 200, { ...cached, cached: true, configured: true });
    const title = recipe.name || recipe.title || recipe.recipeName || recipe.recipe_name || '';
    const description = recipe.description || '';
    const ingredientTexts = (Array.isArray(recipe.ingredients) ? recipe.ingredients : []).map((x) =>
      typeof x === 'string' ? x : [x?.ingredient?.ingredientName || x?.ingredientName || x?.name || '', x?.quantity || ''].filter(Boolean).join(': '));
    const stepTexts = (Array.isArray(recipe.steps) ? recipe.steps : []).map((x) =>
      typeof x === 'string' ? x : (x?.stepDescription || x?.description || ''));
    const texts = [title, description, ...ingredientTexts, ...stepTexts];
    const result = await translateTexts(texts, targetLang, recipe.lang || recipe.language || 'auto');
    if (!result.ok) return send(res, result.configured ? 502 : 501, { error: result.error, configured: result.configured });
    const out = result.translations;
    const translation = {
      id: token().slice(0, 16), recipeId: String(recipe.id), targetLang,
      title: out[0] || title, description: out[1] || description,
      ingredients: out.slice(2, 2 + ingredientTexts.length),
      steps: out.slice(2 + ingredientTexts.length),
      reports: 0, createdAt: new Date().toISOString(),
    };
    translations.push(translation);
    await store.saveTranslation(translation);
    return send(res, 200, { ...translation, cached: false, configured: true });
  }
  if (url.pathname === '/community/profiles' && req.method === 'GET') return send(res, 200, [...users.values()].filter((u) => u.moderationStatus === 'approved' && !emailBlocked(u)).map(publicProfile));
  if (url.pathname.startsWith('/admin/')) {
    const session = auth(req);
    const tokenAdmin = isAdmin(req) === true;
    const isAdminUser = tokenAdmin || (session && session.role === 'admin' && session.moderationStatus === 'approved');
    const isModerator = tokenAdmin || (!emailBlocked(session) && (isAdminUser || (session && session.role === 'moderator' && session.moderationStatus === 'approved')));
    if (!isModerator) return send(res, session ? 403 : 401, { error: 'moderator-or-admin-required' });
    const roleMatch = url.pathname.match(/^\/admin\/users\/([^/]+)\/role$/);
    if (roleMatch && req.method === 'PATCH') { if (!isAdminUser) return send(res, 403, { error: 'admin-required' }); const target = [...users.values()].find((x) => x.id === roleMatch[1]); if (!target) return send(res, 404, { error: 'not-found' }); if (!['user','moderator','admin'].includes(b.role)) return send(res, 400, { error: 'invalid-role' }); if (session && target.id === session.id && b.role !== 'admin') return send(res, 400, { error: 'cannot-demote-self' }); target.role = b.role; if (b.role !== 'user') target.moderationStatus = 'approved'; await store.saveUser(target); return send(res, 200, { ...publicProfile(target), email: target.email, role: target.role }); }
    if (url.pathname === '/admin/users' && req.method === 'GET') { if (!isAdminUser) return send(res, 403, { error: 'admin-required' }); return send(res, 200, [...users.values()].map((u) => ({ ...publicProfile(u), email: u.email, role: u.role, createdAt: u.createdAt }))); }
    if (url.pathname === '/admin/moderation/queue' && req.method === 'GET') return send(res, 200, { role: isAdminUser ? 'admin' : 'moderator', profiles: isAdminUser ? [...users.values()].filter((u) => u.moderationStatus === 'pending' && !emailBlocked(u)).map((u) => ({ ...publicProfile(u), email: u.email, createdAt: u.createdAt })) : [], images: moderationQueue.filter((x) => x.status === 'pending') });
    const profMatch = url.pathname.match(/^\/admin\/moderation\/profiles\/([^/]+)\/(approve|reject)$/);
    if (profMatch && req.method === 'POST') { if (!isAdminUser) return send(res, 403, { error: 'admin-required' }); const u = [...users.values()].find((x) => x.id === profMatch[1]); if (!u) return send(res, 404, { error: 'not-found' }); if (emailBlocked(u)) return send(res, 403, { error: 'email-not-verified', accountStatus: 'pending_email_verification' }); u.moderationStatus = profMatch[2] === 'approve' ? 'approved' : 'rejected'; await store.saveUser(u); await notify(u.id, u.moderationStatus === 'approved' ? 'profile-approved' : 'profile-rejected', {}); return send(res, 200, publicProfile(u)); }
    const imgMatch = url.pathname.match(/^\/admin\/moderation\/images\/([^/]+)\/(approve|reject)$/);
    if (imgMatch && req.method === 'POST') { const item = moderationQueue.find((x) => x.id === imgMatch[1]); if (!item) return send(res, 404, { error: 'not-found' }); item.status = imgMatch[2] === 'approve' ? 'approved' : 'rejected'; const r = recipes.find((x) => x.id === item.recipeId); if (r) { r.moderationStatus = item.status; r.moderationReason = 'admin-' + item.status; } let owner = null; if (item.kind === 'profile-photo' && item.status === 'approved') { owner = [...users.values()].find((x) => x.id === item.ownerId); if (owner) owner.photo = item.image; } await store.saveModerationItem(item); if (r) await store.saveRecipe(r); if (owner) await store.saveUser(owner);
    const notifyOwnerId = item.ownerId || (r && r.ownerId);
    if (notifyOwnerId && item.kind === 'image') await notify(notifyOwnerId, item.status === 'approved' ? 'recipe-approved' : 'recipe-rejected', { recipeId: r ? String(r.id) : (item.recipeId || null), recipeName: r ? (r.name || r.title || '') : '' });
    return send(res, 200, item); }
    return send(res, 404, { error: 'not-found' });
  }
  const authResult = authState(req); const user = authResult.user;
  if (!user) return send(res, 401, { error: authResult.expired ? 'session-expired' : 'auth-required' }); if (emailBlocked(user)) return send(res, 403, { error: 'email-not-verified', accountStatus: 'pending_email_verification', emailVerificationRequired: true });
// Suppression de compte complète (RGPD / stores) : mot de passe (sauf compte
  // Google sans mot de passe) + mot de confirmation tapé, choix explicite pour
  // les recettes : 'delete' les efface, 'anonymize' les garde signées
  // « Former member » sans aucun lien avec la personne. Sessions, favoris,
  // demandes/conversations, avis et file de modération sont effacés.
  if ((url.pathname === '/account' || url.pathname === '/profile') && req.method === 'DELETE') {
    if (rateLimited('delete-account:' + user.id + ':' + req.socket.remoteAddress)) return send(res, 429, { error: 'rate-limited' });
    const confirmation = String(b.confirmation || '').trim().toUpperCase();
    if (!['SUPPRIMER', 'DELETE', 'ELIMINAR'].includes(confirmation)) return send(res, 400, { error: 'confirmation-required', fields: ['confirmation'] });
    const recipesChoice = b.recipes === 'anonymize' ? 'anonymize' : b.recipes === 'delete' ? 'delete' : null;
    if (!recipesChoice) return send(res, 400, { error: 'recipes-choice-required', fields: ['recipes'] });
    if (user.passwordHash && !verifyPassword(b.password || '', user.passwordHash)) return send(res, 401, { error: 'invalid-password', fields: ['password'] });
    const email = user.email; const lang = ['fr', 'en', 'es'].includes(b.lang) ? b.lang : 'fr';
    const owned = recipes.filter((r) => r.ownerId === user.id);
    const deletedRecipeIds = recipesChoice === 'delete' ? owned.map((r) => String(r.id)) : [];
    const anonymized = recipesChoice === 'anonymize' ? owned : [];
    for (const r of anonymized) { r.ownerId = null; r.author = 'Former member'; delete r.authorPhoto; delete r.authorId; r.anonymized = true; }
    if (deletedRecipeIds.length) for (let i = recipes.length - 1; i >= 0; i--) if (deletedRecipeIds.includes(String(recipes[i].id))) recipes.splice(i, 1);
    let removedReviews = 0;
    for (let i = reviews.length - 1; i >= 0; i--) if (reviews[i].userId === user.id || deletedRecipeIds.includes(String(reviews[i].recipeId))) { reviews.splice(i, 1); removedReviews++; }
    let removedConversations = 0;
    for (let i = conversations.length - 1; i >= 0; i--) if (conversations[i].from === user.id || conversations[i].to === user.id) { conversations.splice(i, 1); removedConversations++; }
    for (let i = moderationQueue.length - 1; i >= 0; i--) if (moderationQueue[i].ownerId === user.id || deletedRecipeIds.includes(String(moderationQueue[i].recipeId))) moderationQueue.splice(i, 1);
    const removedFavorites = (favorites.get(user.id) || []).length;
    favorites.delete(user.id);
    const affectedFavorites = [];
    if (deletedRecipeIds.length) for (const [uid, list] of favorites) { const kept = list.filter((id) => !deletedRecipeIds.includes(String(id))); if (kept.length !== list.length) { favorites.set(uid, kept); affectedFavorites.push(uid); } }
    for (let i = notifications.length - 1; i >= 0; i--) if (notifications[i].userId === user.id) notifications.splice(i, 1);
    users.delete(user.email); // sessions comprises : plus aucun jeton valable
    await store.deleteAccountData(user.id, deletedRecipeIds);
    for (const r of anonymized) await store.saveRecipe(r);
    for (const uid of affectedFavorites) await store.saveFavorites(uid, favorites.get(uid));
    const cfg = getAuthConfig();
    const confirmationEmailSent = cfg.emailConfigured ? await sendAccountDeletedEmail(email, lang) : false;
    return send(res, 200, { ok: true, accountDeleted: true, recipesChoice, deleted: { recipes: deletedRecipeIds.length, anonymizedRecipes: anonymized.length, reviews: removedReviews, conversations: removedConversations, favorites: removedFavorites }, confirmationEmailSent, emailConfigured: cfg.emailConfigured });
  }
  if (url.pathname === '/recipes/mine' && req.method === 'GET') return send(res, 200, recipes.filter((r) => r.ownerId === user.id));
  if (url.pathname === '/notifications' && req.method === 'GET') { const mine = notifications.filter((n) => n.userId === user.id).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))).slice(0, 100); return send(res, 200, { notifications: mine, unreadCount: mine.filter((n) => !n.read).length }); }
  if (url.pathname === '/notifications/read-all' && req.method === 'POST') { const mine = notifications.filter((n) => n.userId === user.id && !n.read); for (const n of mine) { n.read = true; await store.saveNotification(n); } return send(res, 200, { ok: true, unreadCount: 0 }); }
  const notifRead = url.pathname.match(/^\/notifications\/([^/]+)\/read$/);
  if (notifRead && req.method === 'POST') { const n = notifications.find((x) => x.id === notifRead[1] && x.userId === user.id); if (!n) return send(res, 404, { error: 'not-found' }); n.read = true; await store.saveNotification(n); return send(res, 200, { ok: true, notification: n, unreadCount: notifications.filter((x) => x.userId === user.id && !x.read).length }); }
  if (url.pathname === '/moderation/image' && req.method === 'POST') { const v = validateImageDataUrl(b.image); if (!v.ok) return send(res, 400, v); const c = await classifyFoodImage(b.image); if (c.status === 'pending') { const item = { id: token().slice(0, 12), kind: 'image', recipeId: b.recipeId || null, ownerId: user.id, status: 'pending', reason: c.reason, createdAt: new Date().toISOString() }; moderationQueue.push(item); await store.saveModerationItem(item); await notifyAdmin({ type: 'image-pending', queueId: item.id, ownerId: user.id, reason: c.reason }); return send(res, 202, { ...c, queueId: item.id, image: v }); } return send(res, c.status === 'approved' ? 200 : 422, { ...c, image: v }); }
  if (url.pathname === '/recipes' && req.method === 'POST') { if (user.moderationStatus !== 'approved') return send(res, 403, { error: 'profile-pending-approval', moderationStatus: user.moderationStatus }); const validation = validateRecipePayload(b); if (!validation.ok) return send(res, 400, { error: 'invalid-recipe', fields: validation.fields }); const r = { id: token().slice(0, 12), ...b, ownerId: user.id }; const m = await moderateRecipeImage(r, b.picture || b.imageUrl || b.image); if (!m.ok) return send(res, 400, m); recipes.push(r); await store.saveRecipe(r); return send(res, 201, r); }
  if (url.pathname === '/favorites' && req.method === 'GET') return send(res, 200, favorites.get(user.id) || []);
  if (url.pathname === '/favorites' && req.method === 'POST') { const list = new Set(favorites.get(user.id) || []); list.add(String(b.recipeId)); favorites.set(user.id, [...list]); await store.saveFavorites(user.id, [...list]); return send(res, 200, [...list]); }
  if (url.pathname.startsWith('/favorites/') && req.method === 'DELETE') { const id = url.pathname.split('/')[2]; favorites.set(user.id, (favorites.get(user.id) || []).filter((x) => x !== id)); await store.saveFavorites(user.id, favorites.get(user.id)); return send(res, 200, favorites.get(user.id)); }
  const reviewMatch = url.pathname.match(/^\/recipes\/([^/]+)\/reviews$/);
  if (reviewMatch && req.method === 'GET') return send(res, 200, reviews.filter((r) => r.recipeId === reviewMatch[1]));
  if (reviewMatch && req.method === 'POST') { if (user.moderationStatus !== 'approved') return send(res, 403, { error: 'profile-pending-approval', moderationStatus: user.moderationStatus }); const rating = Number(b.rating); if (!(rating >= 1 && rating <= 5)) return send(res, 400, { error: 'invalid-rating' }); const r = { id: token().slice(0, 12), recipeId: reviewMatch[1], userId: user.id, rating, comment: String(b.comment || '').slice(0, 1000) }; reviews.push(r); await store.saveReview(r); return send(res, 201, r); }
  if (url.pathname === '/profile' && req.method === 'GET') return send(res, 200, { id: user.id, email: user.email, firstName: user.firstName, lastName: user.lastName, role: user.role, moderationStatus: user.moderationStatus, verified: user.verified === true, hasPassword: Boolean(user.passwordHash), emailVerificationRequired: user.emailVerificationRequired === true, photo: user.photo || null, bio: user.bio || '', specialties: user.specialties || [], photoPending: moderationQueue.some((x) => x.kind === 'profile-photo' && x.ownerId === user.id && x.status === 'pending') });
  if (url.pathname === '/conversations' && req.method === 'GET') {
    const byId = new Map([...users.values()].map((u) => [u.id, u]));
    const enriched = conversations.filter((c) => c.from === user.id || c.to === user.id).map((c) => {
      const other = byId.get(c.from === user.id ? c.to : c.from);
      const shared = c.recipeId ? recipes.find((r) => String(r.id) === String(c.recipeId)) : null;
      return { ...c, direction: c.from === user.id ? 'sent' : 'received',
        otherId: other ? other.id : (c.from === user.id ? c.to : c.from),
        otherName: other ? displayName(other) : '', otherPhoto: other ? (other.photo || null) : null,
        recipeName: shared ? (shared.name || shared.title || shared.recipe_name || '') : (c.recipeName || '') };
    }).sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    return send(res, 200, enriched);
  }
  if (url.pathname === '/conversations/requests' && req.method === 'POST') { if (user.moderationStatus !== 'approved') return send(res, 403, { error: 'profile-pending-approval', moderationStatus: user.moderationStatus }); const existingReq = conversations.find((c) => c.from === user.id && c.to === b.userId && c.status !== 'rejected' && !c.recipeId);
    if (existingReq) return send(res, 200, existingReq);
    const c = { id: token().slice(0, 12), from: user.id, to: b.userId, status: 'pending', createdAt: new Date().toISOString() }; conversations.push(c); await store.saveConversation(c); if (c.to !== user.id) await notify(c.to, 'request-received', { actorId: user.id, actorName: displayName(user), conversationId: c.id }); return send(res, 201, c); }
  const recipeMatch = url.pathname.match(/^\/recipes\/([^/]+)$/);
  if (recipeMatch && req.method === 'PUT') { const r = recipes.find((x) => String(x.id) === recipeMatch[1]); if (!r) return send(res, 404, { error: 'not-found' }); if (r.ownerId !== user.id && user.role !== 'admin') return send(res, 403, { error: 'forbidden' }); const validation = validateRecipePayload(b, { partial: true }); if (!validation.ok) return send(res, 400, { error: 'invalid-recipe', fields: validation.fields }); Object.assign(r, b, { id: r.id, ownerId: r.ownerId }); if (b.picture || b.imageUrl || b.image) { const m = await moderateRecipeImage(r, b.picture || b.imageUrl || b.image); if (!m.ok) return send(res, 400, m); } await store.saveRecipe(r); return send(res, 200, r); }
  const friendDel = url.pathname.match(/^\/friends\/([^/]+)$/);
  if (friendDel && req.method === 'DELETE') { for (let i = conversations.length - 1; i >= 0; i--) { const c = conversations[i]; if ((c.from === user.id && c.to === friendDel[1]) || (c.to === user.id && c.from === friendDel[1])) conversations.splice(i, 1); } await store.deleteConversationsBetween(user.id, friendDel[1]); return send(res, 200, { ok: true }); }
  if (url.pathname === '/conversations/share-recipe' && req.method === 'POST') { if (user.moderationStatus !== 'approved') return send(res, 403, { error: 'profile-pending-approval', moderationStatus: user.moderationStatus }); if (!b.userId || !b.recipeId) return send(res, 400, { error: 'invalid-share' }); const c = { id: token().slice(0, 12), from: user.id, to: b.userId, recipeId: String(b.recipeId), status: 'pending', createdAt: new Date().toISOString() }; conversations.push(c); await store.saveConversation(c);
    const shared = recipes.find((r) => String(r.id) === c.recipeId);
    if (c.to !== user.id) await notify(c.to, 'request-received', { actorId: user.id, actorName: displayName(user), conversationId: c.id, recipeId: c.recipeId, recipeName: shared ? (shared.name || shared.title || '') : '' });
    return send(res, 201, c); }
  if (recipeMatch && req.method === 'DELETE') { const i = recipes.findIndex((r) => String(r.id) === recipeMatch[1]); if (i < 0) return send(res, 404, { error: 'not-found' }); if (recipes[i].ownerId !== user.id && !['admin','moderator'].includes(user.role)) return send(res, 403, { error: 'forbidden' }); const [removedRecipe] = recipes.splice(i, 1); for (let j = translations.length - 1; j >= 0; j--) if (String(translations[j].recipeId) === String(removedRecipe.id)) translations.splice(j, 1); await store.deleteTranslations(removedRecipe.id); await store.deleteRecipe(removedRecipe); return send(res, 200, { ok: true }); }
  const reviewDel = url.pathname.match(/^\/reviews\/([^/]+)$/);
  if (reviewDel && req.method === 'DELETE') { const i = reviews.findIndex((r) => r.id === reviewDel[1]); if (i < 0) return send(res, 404, { error: 'not-found' }); if (reviews[i].userId !== user.id && !['admin','moderator'].includes(user.role)) return send(res, 403, { error: 'forbidden' }); const [removedReview] = reviews.splice(i, 1); await store.deleteReview(removedReview); return send(res, 200, { ok: true }); }
  if (url.pathname === '/profile' && req.method === 'PUT') { if (user.moderationStatus !== 'approved') return send(res, 403, { error: 'profile-pending-approval' }); if (b.firstName) user.firstName = String(b.firstName).slice(0, 60); if (b.lastName) user.lastName = String(b.lastName).slice(0, 60); if (typeof b.bio === 'string') user.bio = b.bio.slice(0, 500); if (Array.isArray(b.specialties)) user.specialties = b.specialties.map((x) => String(x).slice(0, 40)).slice(0, 8); let photoStatus = null; if (b.photo) { const v = validateImageDataUrl(b.photo); if (!v.ok) return send(res, 400, v); const c = await classifyFoodImage(b.photo); photoStatus = c.status; if (c.status === 'approved') user.photo = b.photo; else if (c.status === 'pending') { const item = { id: token().slice(0, 12), kind: 'profile-photo', recipeId: null, ownerId: user.id, image: b.photo, status: 'pending', reason: c.reason, createdAt: new Date().toISOString() }; moderationQueue.push(item); await store.saveModerationItem(item); await notifyAdmin({ type: 'profile-photo-pending', queueId: item.id, ownerId: user.id }); } } await store.saveUser(user); return send(res, 200, { id: user.id, email: user.email, firstName: user.firstName, lastName: user.lastName, role: user.role, photo: user.photo || null, bio: user.bio || '', specialties: user.specialties || [], photoStatus, photoPending: photoStatus === 'pending' }); }
  if (url.pathname === '/friends' && req.method === 'GET') { const ids = conversations.filter((c) => c.status === 'approved' && (c.from === user.id || c.to === user.id)).map((c) => c.from === user.id ? c.to : c.from); return send(res, 200, [...new Set(ids)]); }
  const convCancel = url.pathname.match(/^\/conversations\/([^/]+)$/);
  if (convCancel && req.method === 'DELETE') { const i = conversations.findIndex((x) => x.id === convCancel[1]); if (i < 0) return send(res, 404, { error: 'not-found' }); const c = conversations[i]; if (c.from !== user.id && c.to !== user.id) return send(res, 403, { error: 'forbidden' }); conversations.splice(i, 1); await store.deleteConversation(c.id); const otherId = c.from === user.id ? c.to : c.from; await notify(otherId, 'request-cancelled', { actorId: user.id, actorName: displayName(user), conversationId: c.id, recipeId: c.recipeId || null }); return send(res, 200, { ok: true, cancelled: c.id }); }
  const convMatch = url.pathname.match(/^\/conversations\/([^/]+)\/(approve|reject)$/);
  if (convMatch && req.method === 'POST') { const c = conversations.find((x) => x.id === convMatch[1]); if (!c) return send(res, 404, { error: 'not-found' }); if (c.to !== user.id) return send(res, 403, { error: 'forbidden' }); c.status = convMatch[2] === 'approve' ? 'approved' : 'rejected'; await store.saveConversation(c); await notify(c.from, c.status === 'approved' ? 'request-approved' : 'request-rejected', { actorId: user.id, actorName: displayName(user), conversationId: c.id, recipeId: c.recipeId || null }); return send(res, 200, c); }
  return send(res, 404, { error: 'not-found' });
  } catch (e) { return send(res, 500, { error: 'server-error' }); }
});
if (require.main === module) ready.then(() => server.listen(port, () => console.log('ChefCompass API', port, 'persistence:', store.mode)));
server.ready = ready;
server.store = store;
module.exports = server;
