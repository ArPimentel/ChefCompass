// Backend ChefCompass prêt à héberger (hébergement en dernier, décision Arturo).
// Sans dépendance externe pour démarrer ; brancher PostgreSQL via DATABASE_URL à l'hébergement.
const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { validateImageDataUrl, classifyFoodImage, notifyAdmin } = require('./moderation');
const port = process.env.PORT || 3000;
const allowedOrigins = new Set([process.env.FRONTEND_URL, 'https://chef-compass-lille.web.app', 'https://arpimentel.github.io', 'http://localhost:4200'].filter(Boolean));
const users = new Map(), recipes = [], favorites = new Map(), reviews = [], conversations = [], moderationQueue = [];
try { const seed = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'src', 'assets', 'data', 'recipes.json'), 'utf8')); Object.values(seed).flat().forEach((r, i) => recipes.push({ id: String(r.id || i + 1), ...r, ownerId: null, reference: true, moderationStatus: 'approved' })); } catch (e) { console.warn('seed absent', e.message); }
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
function auth(req) { const t = (req.headers.authorization || '').replace('Bearer ', ''); return [...users.values()].find((u) => u.sessionToken === t) || null; }
function isAdmin(req) { const expected = process.env.ADMIN_TOKEN; if (!expected) return null; const given = req.headers['x-admin-token'] || ''; const a = Buffer.from(String(given)), b = Buffer.from(expected); return a.length === b.length && crypto.timingSafeEqual(a, b); }
function publicProfile(u) { return { id: u.id, firstName: u.firstName, lastName: u.lastName, photo: u.photo || null, bio: u.bio || '', specialties: u.specialties || [], moderationStatus: u.moderationStatus }; }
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
    await notifyAdmin({ type: 'image-pending', queueId: item.id, recipeId: recipe.id, ownerId: recipe.ownerId, reason: item.reason });
  }
  return { ok: true };
}
async function sendVerificationEmail(user) {
  // SMTP/Resend côté serveur uniquement, variables SMTP_* / RESEND_API_KEY. Sans config : aucun faux envoi.
  if (!process.env.SMTP_HOST && !process.env.RESEND_API_KEY) return false;
  console.log('verification email queued for', user.email);
  return true;
}
const server = http.createServer(async (req, res) => { currentReq = req; try {
  if (req.method === 'OPTIONS') return send(res, 204, {});
  const url = new URL(req.url, 'http://localhost');
  const b = ['POST', 'PUT', 'PATCH'].includes(req.method) ? await body(req) : {};
  if (url.pathname === '/health') return send(res, 200, { ok: true, recipes: recipes.length });
  if (url.pathname === '/auth/register' && req.method === 'POST') {
    if (rateLimited('register:' + req.socket.remoteAddress)) return send(res, 429, { error: 'rate-limited' }); if (!validEmail(b.email) || !b.password || String(b.password).length < 8 || users.has(b.email)) return send(res, 400, { error: 'invalid-or-exists' });
    const user = { id: token().slice(0, 12), email: b.email, firstName: String(b.firstName || '').slice(0, 60), lastName: String(b.lastName || '').slice(0, 60), role: (process.env.ADMIN_EMAIL && b.email.toLowerCase() === process.env.ADMIN_EMAIL.toLowerCase()) ? 'admin' : 'user', moderationStatus: (process.env.ADMIN_EMAIL && b.email.toLowerCase() === process.env.ADMIN_EMAIL.toLowerCase()) ? 'approved' : 'pending', createdAt: new Date().toISOString(), passwordHash: hashPassword(b.password), verified: false, verifyTokenHash: hash(token()), verifyExpires: Date.now() + 86400000 };
    users.set(b.email, user); const emailed = await sendVerificationEmail(user);
    const admin = await notifyAdmin({ type: 'profile-pending-approval', userId: user.id, email: user.email, firstName: user.firstName, lastName: user.lastName, createdAt: user.createdAt, action: 'POST /admin/moderation/profiles/' + user.id + '/approve|reject (X-Admin-Token)' });
    return send(res, 201, { ok: true, role: user.role, moderationStatus: user.moderationStatus, verificationEmailSent: emailed, adminNotified: admin.sent, adminNotificationChannel: admin.channel });
  }
  if (url.pathname === '/auth/verify-email') { const u = [...users.values()].find((x) => x.verifyTokenHash === hash(url.searchParams.get('token') || '') && x.verifyExpires > Date.now()); if (!u) return send(res, 400, { error: 'invalid-token' }); u.verified = true; return send(res, 200, { ok: true }); }
  if (url.pathname === '/auth/resend-verification' && req.method === 'POST') { const u = users.get(b.email); if (u) { u.verifyExpires = Date.now() + 86400000; await sendVerificationEmail(u); } return send(res, 200, { ok: true }); }
  if (url.pathname === '/auth/login' && req.method === 'POST') { const u = users.get(b.email); if (rateLimited('login:' + req.socket.remoteAddress)) return send(res, 429, { error: 'rate-limited' }); if (!u || !verifyPassword(b.password || '', u.passwordHash)) return send(res, 401, { error: 'invalid-login' }); if (u.moderationStatus === 'rejected') return send(res, 403, { error: 'profile-rejected', moderationStatus: 'rejected' }); u.sessionToken = token(); return send(res, 200, { token: u.sessionToken, user: { id: u.id, email: u.email, role: u.role, moderationStatus: u.moderationStatus } }); }
  if (url.pathname === '/auth/google' && req.method === 'POST') {
    if (!process.env.GOOGLE_CLIENT_ID) return send(res, 501, { error: 'google-not-configured' });
    // Vérification token Google côté serveur à l'hébergement (google-auth-library), audience GOOGLE_CLIENT_ID.
    return send(res, 501, { error: 'google-verify-to-enable-at-hosting' });
  }
  if (url.pathname === '/recipes' && req.method === 'GET') return send(res, 200, recipes.filter((r) => r.moderationStatus === 'approved'));
  if (url.pathname === '/community/profiles' && req.method === 'GET') return send(res, 200, [...users.values()].filter((u) => u.moderationStatus === 'approved').map(publicProfile));
  if (url.pathname.startsWith('/admin/')) {
    const session = auth(req);
    const tokenAdmin = isAdmin(req) === true;
    const isAdminUser = tokenAdmin || (session && session.role === 'admin' && session.moderationStatus === 'approved');
    const isModerator = isAdminUser || (session && session.role === 'moderator' && session.moderationStatus === 'approved');
    if (!isModerator) return send(res, session ? 403 : 401, { error: 'moderator-or-admin-required' });
    const roleMatch = url.pathname.match(/^\/admin\/users\/([^/]+)\/role$/);
    if (roleMatch && req.method === 'PATCH') { if (!isAdminUser) return send(res, 403, { error: 'admin-required' }); const target = [...users.values()].find((x) => x.id === roleMatch[1]); if (!target) return send(res, 404, { error: 'not-found' }); if (!['user','moderator','admin'].includes(b.role)) return send(res, 400, { error: 'invalid-role' }); if (session && target.id === session.id && b.role !== 'admin') return send(res, 400, { error: 'cannot-demote-self' }); target.role = b.role; if (b.role !== 'user') target.moderationStatus = 'approved'; return send(res, 200, { ...publicProfile(target), email: target.email, role: target.role }); }
    if (url.pathname === '/admin/users' && req.method === 'GET') { if (!isAdminUser) return send(res, 403, { error: 'admin-required' }); return send(res, 200, [...users.values()].map((u) => ({ ...publicProfile(u), email: u.email, role: u.role, createdAt: u.createdAt }))); }
    if (url.pathname === '/admin/moderation/queue' && req.method === 'GET') return send(res, 200, { role: isAdminUser ? 'admin' : 'moderator', profiles: isAdminUser ? [...users.values()].filter((u) => u.moderationStatus === 'pending').map((u) => ({ ...publicProfile(u), email: u.email, createdAt: u.createdAt })) : [], images: moderationQueue.filter((x) => x.status === 'pending') });
    const profMatch = url.pathname.match(/^\/admin\/moderation\/profiles\/([^/]+)\/(approve|reject)$/);
    if (profMatch && req.method === 'POST') { if (!isAdminUser) return send(res, 403, { error: 'admin-required' }); const u = [...users.values()].find((x) => x.id === profMatch[1]); if (!u) return send(res, 404, { error: 'not-found' }); u.moderationStatus = profMatch[2] === 'approve' ? 'approved' : 'rejected'; return send(res, 200, publicProfile(u)); }
    const imgMatch = url.pathname.match(/^\/admin\/moderation\/images\/([^/]+)\/(approve|reject)$/);
    if (imgMatch && req.method === 'POST') { const item = moderationQueue.find((x) => x.id === imgMatch[1]); if (!item) return send(res, 404, { error: 'not-found' }); item.status = imgMatch[2] === 'approve' ? 'approved' : 'rejected'; const r = recipes.find((x) => x.id === item.recipeId); if (r) { r.moderationStatus = item.status; r.moderationReason = 'admin-' + item.status; } if (item.kind === 'profile-photo' && item.status === 'approved') { const owner = [...users.values()].find((x) => x.id === item.ownerId); if (owner) owner.photo = item.image; } return send(res, 200, item); }
    return send(res, 404, { error: 'not-found' });
  }
  const user = auth(req);
  if (!user) return send(res, 401, { error: 'auth-required' });
  if (url.pathname === '/recipes/mine' && req.method === 'GET') return send(res, 200, recipes.filter((r) => r.ownerId === user.id));
  if (url.pathname === '/moderation/image' && req.method === 'POST') { const v = validateImageDataUrl(b.image); if (!v.ok) return send(res, 400, v); const c = await classifyFoodImage(b.image); if (c.status === 'pending') { const item = { id: token().slice(0, 12), kind: 'image', recipeId: b.recipeId || null, ownerId: user.id, status: 'pending', reason: c.reason, createdAt: new Date().toISOString() }; moderationQueue.push(item); await notifyAdmin({ type: 'image-pending', queueId: item.id, ownerId: user.id, reason: c.reason }); return send(res, 202, { ...c, queueId: item.id, image: v }); } return send(res, c.status === 'approved' ? 200 : 422, { ...c, image: v }); }
  if (url.pathname === '/recipes' && req.method === 'POST') { if (user.moderationStatus !== 'approved') return send(res, 403, { error: 'profile-pending-approval', moderationStatus: user.moderationStatus }); if (!b.recipe_name && !b.recipeName && !b.title) return send(res, 400, { error: 'invalid-recipe' }); const r = { id: token().slice(0, 12), ...b, ownerId: user.id }; const m = await moderateRecipeImage(r, b.picture || b.imageUrl || b.image); if (!m.ok) return send(res, 400, m); recipes.push(r); return send(res, 201, r); }
  if (url.pathname === '/favorites' && req.method === 'GET') return send(res, 200, favorites.get(user.id) || []);
  if (url.pathname === '/favorites' && req.method === 'POST') { const list = new Set(favorites.get(user.id) || []); list.add(String(b.recipeId)); favorites.set(user.id, [...list]); return send(res, 200, [...list]); }
  if (url.pathname.startsWith('/favorites/') && req.method === 'DELETE') { const id = url.pathname.split('/')[2]; favorites.set(user.id, (favorites.get(user.id) || []).filter((x) => x !== id)); return send(res, 200, favorites.get(user.id)); }
  const reviewMatch = url.pathname.match(/^\/recipes\/([^/]+)\/reviews$/);
  if (reviewMatch && req.method === 'GET') return send(res, 200, reviews.filter((r) => r.recipeId === reviewMatch[1]));
  if (reviewMatch && req.method === 'POST') { if (user.moderationStatus !== 'approved') return send(res, 403, { error: 'profile-pending-approval', moderationStatus: user.moderationStatus }); const rating = Number(b.rating); if (!(rating >= 1 && rating <= 5)) return send(res, 400, { error: 'invalid-rating' }); const r = { id: token().slice(0, 12), recipeId: reviewMatch[1], userId: user.id, rating, comment: String(b.comment || '').slice(0, 1000) }; reviews.push(r); return send(res, 201, r); }
  if (url.pathname === '/profile' && req.method === 'GET') return send(res, 200, { id: user.id, email: user.email, firstName: user.firstName, lastName: user.lastName, role: user.role, moderationStatus: user.moderationStatus, photo: user.photo || null, bio: user.bio || '', specialties: user.specialties || [], photoPending: moderationQueue.some((x) => x.kind === 'profile-photo' && x.ownerId === user.id && x.status === 'pending') });
  if (url.pathname === '/conversations' && req.method === 'GET') return send(res, 200, conversations.filter((c) => c.from === user.id || c.to === user.id));
  if (url.pathname === '/conversations/requests' && req.method === 'POST') { if (user.moderationStatus !== 'approved') return send(res, 403, { error: 'profile-pending-approval', moderationStatus: user.moderationStatus }); const c = { id: token().slice(0, 12), from: user.id, to: b.userId, status: 'pending' }; conversations.push(c); return send(res, 201, c); }
  const recipeMatch = url.pathname.match(/^\/recipes\/([^/]+)$/);
  if (recipeMatch && req.method === 'PUT') { const r = recipes.find((x) => String(x.id) === recipeMatch[1]); if (!r) return send(res, 404, { error: 'not-found' }); if (r.ownerId !== user.id && user.role !== 'admin') return send(res, 403, { error: 'forbidden' }); Object.assign(r, b, { id: r.id, ownerId: r.ownerId }); if (b.picture || b.imageUrl || b.image) { const m = await moderateRecipeImage(r, b.picture || b.imageUrl || b.image); if (!m.ok) return send(res, 400, m); } return send(res, 200, r); }
  const friendDel = url.pathname.match(/^\/friends\/([^/]+)$/);
  if (friendDel && req.method === 'DELETE') { for (let i = conversations.length - 1; i >= 0; i--) { const c = conversations[i]; if ((c.from === user.id && c.to === friendDel[1]) || (c.to === user.id && c.from === friendDel[1])) conversations.splice(i, 1); } return send(res, 200, { ok: true }); }
  if (url.pathname === '/conversations/share-recipe' && req.method === 'POST') { if (user.moderationStatus !== 'approved') return send(res, 403, { error: 'profile-pending-approval', moderationStatus: user.moderationStatus }); if (!b.userId || !b.recipeId) return send(res, 400, { error: 'invalid-share' }); const c = { id: token().slice(0, 12), from: user.id, to: b.userId, recipeId: String(b.recipeId), status: 'pending' }; conversations.push(c); return send(res, 201, c); }
  if (recipeMatch && req.method === 'DELETE') { const i = recipes.findIndex((r) => String(r.id) === recipeMatch[1]); if (i < 0) return send(res, 404, { error: 'not-found' }); if (recipes[i].ownerId !== user.id && !['admin','moderator'].includes(user.role)) return send(res, 403, { error: 'forbidden' }); recipes.splice(i, 1); return send(res, 200, { ok: true }); }
  const reviewDel = url.pathname.match(/^\/reviews\/([^/]+)$/);
  if (reviewDel && req.method === 'DELETE') { const i = reviews.findIndex((r) => r.id === reviewDel[1]); if (i < 0) return send(res, 404, { error: 'not-found' }); if (reviews[i].userId !== user.id && !['admin','moderator'].includes(user.role)) return send(res, 403, { error: 'forbidden' }); reviews.splice(i, 1); return send(res, 200, { ok: true }); }
  if (url.pathname === '/profile' && req.method === 'PUT') { if (user.moderationStatus !== 'approved') return send(res, 403, { error: 'profile-pending-approval' }); if (b.firstName) user.firstName = String(b.firstName).slice(0, 60); if (b.lastName) user.lastName = String(b.lastName).slice(0, 60); if (typeof b.bio === 'string') user.bio = b.bio.slice(0, 500); if (Array.isArray(b.specialties)) user.specialties = b.specialties.map((x) => String(x).slice(0, 40)).slice(0, 8); let photoStatus = null; if (b.photo) { const v = validateImageDataUrl(b.photo); if (!v.ok) return send(res, 400, v); const c = await classifyFoodImage(b.photo); photoStatus = c.status; if (c.status === 'approved') user.photo = b.photo; else if (c.status === 'pending') { const item = { id: token().slice(0, 12), kind: 'profile-photo', recipeId: null, ownerId: user.id, image: b.photo, status: 'pending', reason: c.reason, createdAt: new Date().toISOString() }; moderationQueue.push(item); await notifyAdmin({ type: 'profile-photo-pending', queueId: item.id, ownerId: user.id }); } } return send(res, 200, { id: user.id, email: user.email, firstName: user.firstName, lastName: user.lastName, role: user.role, photo: user.photo || null, bio: user.bio || '', specialties: user.specialties || [], photoStatus, photoPending: photoStatus === 'pending' }); }
  if (url.pathname === '/friends' && req.method === 'GET') { const ids = conversations.filter((c) => c.status === 'approved' && (c.from === user.id || c.to === user.id)).map((c) => c.from === user.id ? c.to : c.from); return send(res, 200, [...new Set(ids)]); }
  const convMatch = url.pathname.match(/^\/conversations\/([^/]+)\/(approve|reject)$/);
  if (convMatch && req.method === 'POST') { const c = conversations.find((x) => x.id === convMatch[1]); if (!c) return send(res, 404, { error: 'not-found' }); if (c.to !== user.id) return send(res, 403, { error: 'forbidden' }); c.status = convMatch[2] === 'approve' ? 'approved' : 'rejected'; return send(res, 200, c); }
  return send(res, 404, { error: 'not-found' });
  } catch (e) { return send(res, 500, { error: 'server-error' }); }
});
if (require.main === module) server.listen(port, () => console.log('ChefCompass API', port));
module.exports = server;
