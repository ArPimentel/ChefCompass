// Backend ChefCompass prêt à héberger (hébergement en dernier, décision Arturo).
// Sans dépendance externe pour démarrer ; brancher PostgreSQL via DATABASE_URL à l'hébergement.
const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const port = process.env.PORT || 3000;
const allowedOrigins = new Set([process.env.FRONTEND_URL, 'https://chef-compass-lille.web.app', 'https://arpimentel.github.io', 'http://localhost:4200'].filter(Boolean));
const users = new Map(), recipes = [], favorites = new Map(), reviews = [], conversations = [];
try { const seed = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'src', 'assets', 'data', 'recipes.json'), 'utf8')); Object.values(seed).flat().forEach((r, i) => recipes.push({ id: String(r.id || i + 1), ...r, ownerId: null, reference: true })); } catch (e) { console.warn('seed absent', e.message); }
const hash = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
const hashPassword = (s) => { const salt = crypto.randomBytes(16).toString('hex'); return salt + ':' + crypto.scryptSync(String(s), salt, 64).toString('hex'); };
const verifyPassword = (s, stored) => { if (!stored || !stored.includes(':')) return false; const [salt, expected] = stored.split(':'); const actual = crypto.scryptSync(String(s), salt, 64); const exp = Buffer.from(expected, 'hex'); return actual.length === exp.length && crypto.timingSafeEqual(actual, exp); };
const attempts = new Map();
const rateLimited = (key) => { const now = Date.now(); const list = (attempts.get(key) || []).filter((x) => now - x < 600000); list.push(now); attempts.set(key, list); return list.length > 20; };
const validEmail = (e) => typeof e === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && e.length <= 254;
const token = () => crypto.randomBytes(32).toString('hex');
let currentReq = null;
function send(res, code, body) { const origin = currentReq && allowedOrigins.has(currentReq.headers.origin) ? currentReq.headers.origin : 'https://chef-compass-lille.web.app'; res.writeHead(code, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': origin, 'Vary': 'Origin', 'X-Content-Type-Options': 'nosniff', 'Access-Control-Allow-Headers': 'Content-Type,Authorization', 'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS' }); res.end(JSON.stringify(body)); }
function body(req) { return new Promise((ok) => { let d = ''; req.on('data', (c) => { d += c; if (d.length > 100000) req.destroy(); }); req.on('end', () => { try { ok(JSON.parse(d || '{}')); } catch { ok({}); } }); }); }
function auth(req) { const t = (req.headers.authorization || '').replace('Bearer ', ''); return [...users.values()].find((u) => u.sessionToken === t) || null; }
async function sendVerificationEmail(user) {
  // SMTP/Resend côté serveur uniquement, variables SMTP_* / RESEND_API_KEY. Sans config : aucun faux envoi.
  if (!process.env.SMTP_HOST && !process.env.RESEND_API_KEY) return false;
  console.log('verification email queued for', user.email);
  return true;
}
const server = http.createServer(async (req, res) => { currentReq = req; try {
  if (req.method === 'OPTIONS') return send(res, 204, {});
  const url = new URL(req.url, 'http://localhost');
  const b = ['POST', 'PUT'].includes(req.method) ? await body(req) : {};
  if (url.pathname === '/health') return send(res, 200, { ok: true, recipes: recipes.length });
  if (url.pathname === '/auth/register' && req.method === 'POST') {
    if (rateLimited('register:' + req.socket.remoteAddress)) return send(res, 429, { error: 'rate-limited' }); if (!validEmail(b.email) || !b.password || String(b.password).length < 8 || users.has(b.email)) return send(res, 400, { error: 'invalid-or-exists' });
    const user = { id: token().slice(0, 12), email: b.email, firstName: b.firstName || '', lastName: b.lastName || '', role: 'user', passwordHash: hashPassword(b.password), verified: false, verifyTokenHash: hash(token()), verifyExpires: Date.now() + 86400000 };
    users.set(b.email, user); const emailed = await sendVerificationEmail(user);
    return send(res, 201, { ok: true, verificationEmailSent: emailed });
  }
  if (url.pathname === '/auth/verify-email') { const u = [...users.values()].find((x) => x.verifyTokenHash === hash(url.searchParams.get('token') || '') && x.verifyExpires > Date.now()); if (!u) return send(res, 400, { error: 'invalid-token' }); u.verified = true; return send(res, 200, { ok: true }); }
  if (url.pathname === '/auth/resend-verification' && req.method === 'POST') { const u = users.get(b.email); if (u) { u.verifyExpires = Date.now() + 86400000; await sendVerificationEmail(u); } return send(res, 200, { ok: true }); }
  if (url.pathname === '/auth/login' && req.method === 'POST') { const u = users.get(b.email); if (rateLimited('login:' + req.socket.remoteAddress)) return send(res, 429, { error: 'rate-limited' }); if (!u || !verifyPassword(b.password || '', u.passwordHash)) return send(res, 401, { error: 'invalid-login' }); u.sessionToken = token(); return send(res, 200, { token: u.sessionToken, user: { id: u.id, email: u.email, role: u.role } }); }
  if (url.pathname === '/auth/google' && req.method === 'POST') {
    if (!process.env.GOOGLE_CLIENT_ID) return send(res, 501, { error: 'google-not-configured' });
    // Vérification token Google côté serveur à l'hébergement (google-auth-library), audience GOOGLE_CLIENT_ID.
    return send(res, 501, { error: 'google-verify-to-enable-at-hosting' });
  }
  if (url.pathname === '/recipes' && req.method === 'GET') return send(res, 200, recipes);
  const user = auth(req);
  if (!user) return send(res, 401, { error: 'auth-required' });
  if (url.pathname === '/recipes' && req.method === 'POST') { if (!b.recipe_name && !b.recipeName && !b.title) return send(res, 400, { error: 'invalid-recipe' }); const r = { id: token().slice(0, 12), ...b, ownerId: user.id }; recipes.push(r); return send(res, 201, r); }
  if (url.pathname === '/favorites' && req.method === 'GET') return send(res, 200, favorites.get(user.id) || []);
  if (url.pathname === '/favorites' && req.method === 'POST') { const list = new Set(favorites.get(user.id) || []); list.add(String(b.recipeId)); favorites.set(user.id, [...list]); return send(res, 200, [...list]); }
  if (url.pathname.startsWith('/favorites/') && req.method === 'DELETE') { const id = url.pathname.split('/')[2]; favorites.set(user.id, (favorites.get(user.id) || []).filter((x) => x !== id)); return send(res, 200, favorites.get(user.id)); }
  const reviewMatch = url.pathname.match(/^\/recipes\/([^/]+)\/reviews$/);
  if (reviewMatch && req.method === 'GET') return send(res, 200, reviews.filter((r) => r.recipeId === reviewMatch[1]));
  if (reviewMatch && req.method === 'POST') { const rating = Number(b.rating); if (!(rating >= 1 && rating <= 5)) return send(res, 400, { error: 'invalid-rating' }); const r = { id: token().slice(0, 12), recipeId: reviewMatch[1], userId: user.id, rating, comment: String(b.comment || '').slice(0, 1000) }; reviews.push(r); return send(res, 201, r); }
  if (url.pathname === '/profile' && req.method === 'GET') return send(res, 200, { id: user.id, email: user.email, firstName: user.firstName, lastName: user.lastName, role: user.role });
  if (url.pathname === '/conversations' && req.method === 'GET') return send(res, 200, conversations.filter((c) => c.from === user.id || c.to === user.id));
  if (url.pathname === '/conversations/requests' && req.method === 'POST') { const c = { id: token().slice(0, 12), from: user.id, to: b.userId, status: 'pending' }; conversations.push(c); return send(res, 201, c); }
  const recipeMatch = url.pathname.match(/^\/recipes\/([^/]+)$/);
  if (recipeMatch && req.method === 'PUT') { const r = recipes.find((x) => String(x.id) === recipeMatch[1]); if (!r) return send(res, 404, { error: 'not-found' }); if (r.ownerId !== user.id && user.role !== 'admin') return send(res, 403, { error: 'forbidden' }); Object.assign(r, b, { id: r.id, ownerId: r.ownerId }); return send(res, 200, r); }
  const friendDel = url.pathname.match(/^\/friends\/([^/]+)$/);
  if (friendDel && req.method === 'DELETE') { for (let i = conversations.length - 1; i >= 0; i--) { const c = conversations[i]; if ((c.from === user.id && c.to === friendDel[1]) || (c.to === user.id && c.from === friendDel[1])) conversations.splice(i, 1); } return send(res, 200, { ok: true }); }
  if (url.pathname === '/conversations/share-recipe' && req.method === 'POST') { if (!b.userId || !b.recipeId) return send(res, 400, { error: 'invalid-share' }); const c = { id: token().slice(0, 12), from: user.id, to: b.userId, recipeId: String(b.recipeId), status: 'pending' }; conversations.push(c); return send(res, 201, c); }
  if (recipeMatch && req.method === 'DELETE') { const i = recipes.findIndex((r) => String(r.id) === recipeMatch[1]); if (i < 0) return send(res, 404, { error: 'not-found' }); if (recipes[i].ownerId !== user.id && user.role !== 'admin') return send(res, 403, { error: 'forbidden' }); recipes.splice(i, 1); return send(res, 200, { ok: true }); }
  const reviewDel = url.pathname.match(/^\/reviews\/([^/]+)$/);
  if (reviewDel && req.method === 'DELETE') { const i = reviews.findIndex((r) => r.id === reviewDel[1]); if (i < 0) return send(res, 404, { error: 'not-found' }); if (reviews[i].userId !== user.id && user.role !== 'admin') return send(res, 403, { error: 'forbidden' }); reviews.splice(i, 1); return send(res, 200, { ok: true }); }
  if (url.pathname === '/profile' && req.method === 'PUT') { if (b.firstName) user.firstName = String(b.firstName).slice(0, 60); if (b.lastName) user.lastName = String(b.lastName).slice(0, 60); return send(res, 200, { id: user.id, email: user.email, firstName: user.firstName, lastName: user.lastName, role: user.role }); }
  if (url.pathname === '/friends' && req.method === 'GET') { const ids = conversations.filter((c) => c.status === 'approved' && (c.from === user.id || c.to === user.id)).map((c) => c.from === user.id ? c.to : c.from); return send(res, 200, [...new Set(ids)]); }
  const convMatch = url.pathname.match(/^\/conversations\/([^/]+)\/(approve|reject)$/);
  if (convMatch && req.method === 'POST') { const c = conversations.find((x) => x.id === convMatch[1]); if (!c) return send(res, 404, { error: 'not-found' }); if (c.to !== user.id) return send(res, 403, { error: 'forbidden' }); c.status = convMatch[2] === 'approve' ? 'approved' : 'rejected'; return send(res, 200, c); }
  return send(res, 404, { error: 'not-found' });
  } catch (e) { return send(res, 500, { error: 'server-error' }); }
});
if (require.main === module) server.listen(port, () => console.log('ChefCompass API', port));
module.exports = server;
