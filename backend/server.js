// Backend Chefs’ Compass — persistance PostgreSQL (Neon) via DATABASE_URL,
// fallback mémoire honnête si absente/injoignable (voir db.js). E-mail de
// confirmation, Google et reCAPTCHA configurables par env (voir auth.js).
const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { validateImageDataUrl, classifyFoodImage, notifyAdmin } = require('./moderation');
const { createStore } = require('./db');
const { getAuthConfig, verifyRecaptcha, verifyGoogleIdToken, sendVerificationEmail, sendWelcomeEmail, sendPasswordResetEmail, sendPasswordChangedEmail, sendAccountDeletedEmail, sendContactEmail, sendTemplateEmail, sendNewDeviceLoginEmail, frontendUrl } = require('./auth');
const { KINDS: EMAIL_KINDS, DEFAULTS: EMAIL_DEFAULTS, mergedTemplates, validateTemplates } = require('./email-templates');
const { normalizeLang } = require('./emails');
const { validateRecipePayload } = require('./recipe-validation');
const { exportRecipe, prepareBulk, prepareImport } = require('./admin-recipe-bulk');
const { DEFAULTS: CONTENT_DEFAULTS, mergedContent, validateContent } = require('./site-content');
const { translateTexts } = require('./translation');
const { checkCommentLanguage } = require('./profanity');
const { validateCommentContent } = require('./comment-quality');
const { anonymizeDeletionRequest, anonymizeHistoryEntry, cleanupRetention } = require('./retention');
const { CLIENT_EVENT_TYPES, PARTNER_ACTIONS, cleanId, classifyAudienceClient, createAudienceGuard, makeEvent, summarize: summarizeAudience, isExcludedUser, markExcluded } = require('./audience');
const { DEFAULT_SHOPS, validateShop, isPublic, located, publicShop } = require('./partner-shops');
const port = process.env.PORT || 3000;
const allowedOrigins = new Set([process.env.FRONTEND_URL, 'https://chef-compass.fr', 'https://www.chef-compass.fr', 'https://chef-compass-lille.web.app', 'https://chefcompass.fr', 'https://www.chefcompass.fr', 'https://chef-compass-admin.web.app', 'https://chef-compass-admin.firebaseapp.com', 'https://arpimentel.github.io', 'http://localhost:4200', 'http://localhost:4201'].filter(Boolean));
const users = new Map(), recipes = [], favorites = new Map(), reviews = [], conversations = [], messages = [], moderationQueue = [], notifications = [], translations = [], audienceEvents = [];
try { const seed = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'src', 'assets', 'data', 'recipes.json'), 'utf8')); Object.values(seed).flat().forEach((r, i) => recipes.push({ id: String(r.id || i + 1), ...r, ownerId: null, reference: true, moderationStatus: 'approved' })); } catch (e) { console.warn('seed absent', e.message); }
const state = { users, recipes, favorites, reviews, conversations, messages, moderationQueue, notifications, translations, audienceEvents, deletedSeedIds: new Set(), emailTemplates: null, siteContent: null, deletionRequests: [], deletionHistory: [], contactMessages: [], partnerShops: null };
const store = createStore(state);
const ready = store.init(); // schéma idempotent + chargement si DATABASE_URL, sinon mémoire
// Mesure invisible : chiffres groupés pour l'admin seulement.
// Jamais d'IP, de GPS ni de ville déduite ; seule la ville choisie
// à la main dans le profil peut accompagner un événement membre.
const audienceExcludedUser = isExcludedUser;
const audienceGuard = createAudienceGuard();
const partnerShops = () => (Array.isArray(state.partnerShops) ? state.partnerShops : DEFAULT_SHOPS);
const audienceSalt = crypto.randomBytes(16).toString('hex');
function isTestRecipe(recipe) {
  return Boolean(recipe) && (recipe.isTestRecipe === true || audienceExcludedUser(recipe.ownerId ? userById(recipe.ownerId) : null));
}
function audienceSubjectIdsForUser(userId) {
  const id = String(userId || '');
  return [id,
    ...recipes.filter((r) => String(r.ownerId || '') === id).map((r) => String(r.id)),
    ...conversations.filter((c) => String(c.from) === id || String(c.to) === id).map((c) => String(c.id)),
  ].filter(Boolean);
}
function audienceSubjectExcluded(subjectId) {
  const id = String(subjectId || '');
  if (!id) return false;
  if (audienceExcludedUser(userById(id))) return true;
  const recipe = recipes.find((r) => String(r.id) === id);
  if (recipe && isTestRecipe(recipe)) return true;
  const conversation = conversations.find((c) => String(c.id) === id);
  return Boolean(conversation && (audienceExcludedUser(userById(conversation.from)) || audienceExcludedUser(userById(conversation.to))));
}
function excludedAudienceIds() {
  const excludedUsers = [...users.values()].filter(audienceExcludedUser);
  return {
    actorIds: excludedUsers.map((u) => String(u.id)),
    subjectIds: [...new Set([
      ...excludedUsers.flatMap((u) => audienceSubjectIdsForUser(u.id)),
      ...recipes.filter(isTestRecipe).map((r) => String(r.id)),
    ])],
  };
}
async function trackAudience(type, actor, input = {}) {
  if (audienceExcludedUser(actor) || audienceSubjectExcluded(input.subjectId)
    || (input.recipientId && audienceExcludedUser(userById(input.recipientId)))) return;
  const event = makeEvent(type, { ...input, id: token().slice(0, 20), actorId: actor?.id || input.actorId, manualCity: actor?.manualCity || '' });
  if (!event) return;
  audienceEvents.push(event);
  await store.saveAudienceEvent(event);
}
const emailTemplates = () => mergedTemplates(state.emailTemplates);
const emailTemplate = (kind, lang) => emailTemplates()[kind][normalizeLang(lang)];
const siteContent = () => mergedContent(state.siteContent);
const hash = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
const hashPassword = (s) => { const salt = crypto.randomBytes(16).toString('hex'); return salt + ':' + crypto.scryptSync(String(s), salt, 64).toString('hex'); };
const verifyPassword = (s, stored) => { if (!stored || !stored.includes(':')) return false; const [salt, expected] = stored.split(':'); const actual = crypto.scryptSync(String(s), salt, 64); const exp = Buffer.from(expected, 'hex'); return actual.length === exp.length && crypto.timingSafeEqual(actual, exp); };
const attempts = new Map();
const rateLimited = (key) => { const now = Date.now(); const list = (attempts.get(key) || []).filter((x) => now - x < 600000); list.push(now); attempts.set(key, list); return list.length > 20; };
const validEmail = (e) => typeof e === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && e.length <= 254;
const token = () => crypto.randomBytes(32).toString('hex');
let currentReq = null;
function send(res, code, body) { const origin = currentReq && allowedOrigins.has(currentReq.headers.origin) ? currentReq.headers.origin : 'https://chef-compass.fr'; res.writeHead(code, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': origin, 'Vary': 'Origin, Sec-CH-UA-Model, Sec-CH-UA-Platform, Sec-CH-UA-Mobile, Sec-CH-UA-Form-Factors', 'Accept-CH': 'Sec-CH-UA-Model, Sec-CH-UA-Platform, Sec-CH-UA-Mobile, Sec-CH-UA-Form-Factors', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store', 'Access-Control-Allow-Headers': 'Content-Type,Authorization', 'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS' }); res.end(JSON.stringify(body)); }
function body(req) { return new Promise((ok) => { let d = ''; req.on('data', (c) => { d += c; if (d.length > 3000000) req.destroy(); }); req.on('end', () => { try { ok(JSON.parse(d || '{}')); } catch { ok({}); } }); }); }
// Règle Arturo 2026-12-25 : membres 4 heures maximum (plafond absolu
// depuis la connexion, l'activité ne prolonge jamais au-delà) ;
// admin toujours connecté (pas d'expiration).
const MEMBER_SESSION_TTL_MS = 4 * 60 * 60 * 1000;
const ADMIN_SESSION_TTL_MS = 100 * 365 * 24 * 60 * 60 * 1000;
const sessionTtlMs = (user) => user && user.role === 'admin' ? ADMIN_SESSION_TTL_MS : MEMBER_SESSION_TTL_MS;
// Plafond effectif d'une session existante : les anciennes sessions
// membres de 90 jours sont ramenées à createdAt + 4 h dès le premier
// usage après déploiement ; les sessions admin sont prolongées.
function sessionCap(user, session) {
  if (user && user.role === 'admin') return Date.now() + ADMIN_SESSION_TTL_MS;
  const created = session.createdAt || session.lastSeenAt || Date.now();
  return created + MEMBER_SESSION_TTL_MS;
}
function sessionsOf(user) { if (!Array.isArray(user.sessions)) user.sessions = user.sessionTokenHash ? [{ tokenHash: user.sessionTokenHash, expiresAt: Date.now() + MEMBER_SESSION_TTL_MS, createdAt: Date.now() }] : []; return user.sessions; }
// Id de session public non sensible (jamais le token ni son hash) :
// sert uniquement à désigner un appareil à déconnecter.
function ensureSessionIds(user) { let changed = false; for (const x of sessionsOf(user)) { if (!x.id) { x.id = token().slice(0, 16); changed = true; } if (!x.createdAt) { x.createdAt = Date.now(); changed = true; } if (!x.lastSeenAt) { x.lastSeenAt = x.createdAt; changed = true; } } return changed; }
const cleanUserAgent = (req) => String((req && req.headers && req.headers['user-agent']) || '').trim().slice(0, 300);
// Client Hints (en-têtes Sec-CH-UA-* ou valeurs haute entropie envoyées
// par le heartbeat) : modèle/plateforme seulement, nettoyés et bornés.
// Aucune localisation : pas de GPS, pas d'IP affichée.
const cleanHintValue = (value) => String(value || '').trim().replace(/^"|"$/g, '').replace(/[^\w .+()/-]/g, '').trim().slice(0, 80);
function cleanDeviceHints(raw) {
  if (!raw || typeof raw !== 'object') return {};
  const hints = {};
  const model = cleanHintValue(raw.model);
  if (model && !/^unknown$/i.test(model)) hints.model = model;
  const platform = cleanHintValue(raw.platform);
  if (platform && !/^unknown$/i.test(platform)) hints.platform = platform;
  if (raw.mobile === true || raw.mobile === 1 || raw.mobile === '1' || raw.mobile === '?1') hints.mobile = true;
  else if (raw.mobile === false || raw.mobile === 0 || raw.mobile === '0' || raw.mobile === '?0') hints.mobile = false;
  const formFactors = cleanHintValue(Array.isArray(raw.formFactors) ? raw.formFactors.join(' ') : raw.formFactors);
  if (formFactors) hints.formFactors = formFactors;
  return hints;
}
function clientHints(req, supplied) {
  const h = (req && req.headers) || {};
  return {
    ...cleanDeviceHints({ model: h['sec-ch-ua-model'], platform: h['sec-ch-ua-platform'], mobile: h['sec-ch-ua-mobile'], formFactors: h['sec-ch-ua-form-factors'] }),
    ...cleanDeviceHints(supplied),
  };
}
// Met à jour l'appareil d'une session avec preuve fraîche. Si le
// user-agent change, les anciens hints sont remplacés (pas de marque
// héritée par un autre appareil) ; à user-agent égal, un hint absent
// n'efface pas un modèle déjà prouvé. Une ancienne session inconnue
// sans user-agent ni hint reste donc inconnue, jamais renommée au hasard.
function updateSessionDevice(session, req, suppliedHints) {
  const ua = cleanUserAgent(req);
  const hints = clientHints(req, suppliedHints);
  let changed = false;
  // Un user-agent générique (outil, proxy, client sans navigateur) ne doit
  // pas effacer un appareil déjà reconnu ; les hints, eux, sont fusionnés.
  const incoming = describeUserAgent(ua, {}); // hints exclus : un modèle prouvé ne rend pas un UA générique reconnaissable
  const existing = describeUserAgent(session.userAgent, session.deviceHints);
  const genericIncoming = !ua || (incoming.browser === 'Browser' && !incoming.os);
  const recognizedExisting = existing.browser !== 'Browser' || Boolean(existing.os);
  if (ua && ua !== session.userAgent && !(genericIncoming && recognizedExisting)) {
    session.userAgent = ua;
    session.deviceHints = hints;
    changed = true;
  } else if (Object.keys(hints).length) {
    const merged = { ...(session.deviceHints || {}), ...hints };
    if (JSON.stringify(merged) !== JSON.stringify(session.deviceHints || {})) { session.deviceHints = merged; changed = true; }
  }
  return changed;
}
// Appareil/navigateur déduits du user-agent et des Client Hints.
// Xiaomi n'est retenu que sur preuve explicite : Xiaomi/Redmi/POCO/Mi
// dans le modèle, ou navigateur Mi Browser. Un code modèle opaque seul
// ne suffit pas à inventer une marque.
function describeUserAgent(ua, rawHints) {
  const u = String(ua || '');
  const hints = cleanDeviceHints(rawHints);
  const browser = /MiuiBrowser|XiaoMi/i.test(u) ? 'Mi Browser' : /Edg\//.test(u) ? 'Edge' : /OPR\/|Opera/.test(u) ? 'Opera' : /SamsungBrowser/.test(u) ? 'Samsung Internet' : /Firefox\//.test(u) ? 'Firefox' : /CriOS|Chrome\//.test(u) ? 'Chrome' : /Safari\//.test(u) ? 'Safari' : 'Browser';
  const platform = String(hints.platform || '');
  const os = /Android/.test(u) || /^Android$/i.test(platform) ? 'Android' : /iPhone|iPad|iPod/.test(u) || /^iOS$/i.test(platform) ? 'iOS' : /Windows/.test(u) || /^Windows$/i.test(platform) ? 'Windows' : /Macintosh|Mac OS/.test(u) || /^macOS$/i.test(platform) ? 'macOS' : /CrOS/.test(u) || /Chrome ?OS/i.test(platform) ? 'ChromeOS' : /Linux/.test(u) || /^Linux$/i.test(platform) ? 'Linux' : '';
  // Modèle Android : segment après la version, en sautant la langue
  // éventuelle (ex. Mi Browser : Android 14; fr-fr; Redmi Note 13 Build/…).
  const uaSegments = String((u.match(/\(([^)]*)\)/) || [])[1] || '').split(';').map((x) => cleanHintValue(x.replace(/\s+Build\/.*$/i, ''))).filter(Boolean);
  const androidIndex = uaSegments.findIndex((x) => /^Android\b/i.test(x));
  const modelCandidates = androidIndex >= 0 ? uaSegments.slice(androidIndex + 1) : [];
  const androidModel = modelCandidates.find((x) => /\b(?:Xiaomi|Redmi|POCO)\b/i.test(x) || /\bMi\s+(?:Note|Mix|Pad|Tablet|A\d|\d)/i.test(x))
    || modelCandidates.find((x) => !/^[a-z]{2}(?:-[a-z]{2})?$/i.test(x)) || '';
  const explicitModel = [androidModel, hints.model || ''].find((x) => /\b(?:Xiaomi|Redmi|POCO)\b/i.test(x) || /\bMi\s+(?:Note|Mix|Pad|Tablet|A\d|\d)/i.test(x)) || '';
  const model = explicitModel || hints.model || (androidModel && !/^K$/i.test(androidModel) ? androidModel : '');
  const brand = explicitModel || /\b(?:Xiaomi|Redmi|POCO)\b/i.test(u) || /MiuiBrowser|XiaoMi/i.test(u) ? 'Xiaomi' : '';
  const tabletHint = /Tablet/i.test(String(hints.formFactors || '')) || /\b(?:Xiaomi|Redmi|Mi)\s+Pad\b/i.test(model);
  const device = /iPad|Tablet/.test(u) || tabletHint || (os === 'Android' && hints.mobile === false) || (/Android/.test(u) && !/Mobile/.test(u) && hints.mobile !== true) ? 'tablet'
    : hints.mobile === true || /Mobile|iPhone|iPod/.test(u) || os === 'Android' ? 'phone'
    : u || platform ? 'computer' : 'unknown';
  return { device, os, browser, brand, model };
}
// Ville/pays/coordonnées approximatifs UNIQUEMENT si l'hébergeur les
// fournit en en-têtes (Cloudflare/Vercel/CloudFront/Fastly). Coordonnées
// arrondies à 2 décimales (~1 km). Jamais de GPS, jamais d'IP affichée,
// jamais inventé : absent = lieu inconnu / pas de carte côté écran.
function approxLocation(req) {
  const h = (req && req.headers) || {};
  const dec = (v) => { try { return decodeURIComponent(String(v || '')).trim().slice(0, 80); } catch { return String(v || '').trim().slice(0, 80); } };
  const city = dec(h['cf-ipcity'] || h['x-vercel-ip-city'] || h['cloudfront-viewer-city'] || h['x-geo-city'] || '');
  let country = dec(h['cf-ipcountry'] || h['x-vercel-ip-country'] || h['cloudfront-viewer-country'] || h['x-geo-country'] || '').toUpperCase();
  if (!/^[A-Z]{2}$/.test(country) || country === 'XX' || country === 'T1') country = '';
  const coord = (v, min, max) => { const raw = dec(v); if (!raw) return null; const n = Number(raw); return Number.isFinite(n) && n >= min && n <= max ? Math.round(n * 100) / 100 : null; };
  const latitude = coord(h['cf-iplatitude'] || h['x-vercel-ip-latitude'] || h['cloudfront-viewer-latitude'] || h['x-geo-latitude'], -90, 90);
  const longitude = coord(h['cf-iplongitude'] || h['x-vercel-ip-longitude'] || h['cloudfront-viewer-longitude'] || h['x-geo-longitude'], -180, 180);
  const hasCoords = latitude !== null && longitude !== null;
  return city || country || hasCoords ? { city: city || '', country, latitude: hasCoords ? latitude : null, longitude: hasCoords ? longitude : null } : null;
}
// Secours sans API payante quand l'hébergeur ne fournit aucun en-tête
// géo (cas Render) : ipwho.is gratuit sans clé, côté serveur seulement.
// L'IP n'est ni stockée ni affichée ; seuls ville/pays/coordonnées
// arrondies sont gardés, en cache 24 h par empreinte d'IP. Échec ou
// quota = lieu inconnu honnête, jamais de fausse carte.
// IP_GEO_URL permet un autre fournisseur gratuit ({ip} dans l'URL)
// ou 'off' pour désactiver.
const ipGeoCache = new Map();
function publicClientIp(req) {
  const h = (req && req.headers) || {};
  const raw = String(h['cf-connecting-ip'] || h['x-forwarded-for'] || (req && req.socket && req.socket.remoteAddress) || '').split(',')[0].trim().replace(/^::ffff:/i, '');
  if (!raw || raw === '::1' || /^127\./.test(raw) || /^10\./.test(raw) || /^192\.168\./.test(raw) || /^172\.(1[6-9]|2\d|3[01])\./.test(raw) || /^169\.254\./.test(raw) || /^fe80:/i.test(raw) || /^f[cd]/i.test(raw)) return '';
  return /^[0-9a-fA-F:.]{3,45}$/.test(raw) ? raw : '';
}
async function ipGeoLocation(req) {
  const ip = publicClientIp(req); if (!ip) return null;
  const key = hash(ip); const cached = ipGeoCache.get(key);
  if (cached && Date.now() - cached.at < 24 * 3600 * 1000) return cached.location;
  const template = String(process.env.IP_GEO_URL || 'https://ipwho.is/{ip}');
  if (template === 'off') return null;
  try {
    const url = template.includes('{ip}') ? template.replace('{ip}', encodeURIComponent(ip)) : template.replace(/\/$/, '') + '/' + encodeURIComponent(ip);
    const res = await fetch(url, { signal: AbortSignal.timeout(2500), headers: { Accept: 'application/json' } });
    if (!res.ok) return null;
    const data = await res.json().catch(() => null);
    if (!data || data.success === false) return null;
    const coord = (v, min, max) => { const n = Number(v); return Number.isFinite(n) && n >= min && n <= max ? Math.round(n * 100) / 100 : null; };
    const latitude = coord(data.latitude, -90, 90); const longitude = coord(data.longitude, -180, 180);
    const city = String(data.city || '').trim().slice(0, 80);
    let country = String(data.country_code || data.countryCode || '').trim().toUpperCase();
    if (!/^[A-Z]{2}$/.test(country)) country = '';
    if (!city && !country && latitude === null) return null;
    const location = { city, country, latitude, longitude };
    if (ipGeoCache.size > 500) ipGeoCache.clear();
    ipGeoCache.set(key, { at: Date.now(), location });
    return location;
  } catch { return null; }
}
// Complète le lieu d'une session : en-têtes hébergeur d'abord, sinon
// géolocalisation IP gratuite, au plus une fois par 6 h et par session.
async function enrichSessionLocation(user, session, req) {
  if (!session) return;
  const headerLoc = approxLocation(req);
  if (headerLoc && headerLoc.latitude !== null) { session.location = headerLoc; session.locationCheckedAt = Date.now(); return; }
  if (session.location && session.location.latitude !== null && session.location.latitude !== undefined
    && Date.now() - (session.locationCheckedAt || 0) < 6 * 3600 * 1000) return;
  if (!publicClientIp(req)) { if (headerLoc) session.location = headerLoc; return; }
  if (Date.now() - (session.locationCheckedAt || 0) < 3600 * 1000 && session.locationCheckedAt) return;
  session.locationCheckedAt = Date.now();
  const geo = await ipGeoLocation(req);
  if (geo) { session.location = { ...(headerLoc || {}), ...geo, city: geo.city || (headerLoc && headerLoc.city) || '', country: geo.country || (headerLoc && headerLoc.country) || '' }; store.saveUser(user).catch(() => {}); }
  else if (headerLoc) session.location = headerLoc;
  // Même appareil en sessions doublées : partager le lieu pour ne pas
  // éclater le regroupement en deux lignes.
  if (session.location && user) {
    const mine = describeUserAgent(session.userAgent, session.deviceHints);
    for (const other of sessionsOf(user)) {
      if (other === session || (other.location && other.location.latitude !== null && other.location.latitude !== undefined)) continue;
      const d = describeUserAgent(other.userAgent, other.deviceHints);
      if (d.device === mine.device && d.os === mine.os && d.browser === mine.browser && d.model === mine.model) other.location = session.location;
    }
  }
}
function sessionIsActive(user, x, now = Date.now()) { const tabs = prunePresence(user && user.id, now); if (tabs && [...tabs.values()].some((t) => t.sessionId === x.id)) return true; return now - (x.lastSeenAt || 0) < PRESENCE_TTL_MS && (x.lastSeenAt || 0) > (x.presenceOfflineAt || 0); }
function publicSession(x, current, user, now = Date.now()) { const d = describeUserAgent(x.userAgent, x.deviceHints); const active = sessionIsActive(user, x, now); return { id: x.id, device: d.device, os: d.os, browser: d.browser, brand: d.brand, model: d.model, city: (x.location && x.location.city) || '', country: (x.location && x.location.country) || '', latitude: Number.isFinite(x.location && x.location.latitude) ? x.location.latitude : null, longitude: Number.isFinite(x.location && x.location.longitude) ? x.location.longitude : null, createdAt: new Date(x.createdAt || Date.now()).toISOString(), lastSeenAt: new Date(x.lastSeenAt || x.createdAt || Date.now()).toISOString(), current: Boolean(current), active, online: active }; }
// Une ligne par appareil réel : les sessions doublées du même appareil
// sont regroupées. Modèle identifié (ex. Redmi Note 13) = même appareil
// même si le navigateur (Chrome/Mi Browser) ou le lieu approximatif
// diffèrent entre doublons ; sans modèle, même type/OS/navigateur/lieu.
// La marque/le modèle affichés viennent de la session la plus
// informative du groupe (ex. Xiaomi prouvé par Client Hints).
function sessionGroupKey(x) {
  const d = describeUserAgent(x.userAgent, x.deviceHints);
  if (d.device === 'unknown') return 'unknown';
  if (d.model) return [d.device, d.os, d.brand, d.model.toLowerCase()].join('|');
  const city = String((x.location && x.location.city) || '').trim().toLowerCase();
  const country = String((x.location && x.location.country) || '').trim().toUpperCase();
  return [d.device, d.os, d.browser, city, country].join('|');
}
function groupedSessions(user, currentSession, now = Date.now()) {
  const groups = new Map();
  for (const x of sessionsOf(user)) {
    const key = sessionGroupKey(x);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push({ session: x, pub: publicSession(x, x === currentSession, user, now) });
  }
  return [...groups.values()].map((entries) => {
    const ranked = [...entries].sort((a, b) =>
      Number(b.pub.current) - Number(a.pub.current)
      || Number(b.pub.active) - Number(a.pub.active)
      || Number(Boolean(b.pub.brand || b.pub.model)) - Number(Boolean(a.pub.brand || a.pub.model))
      || Date.parse(b.pub.lastSeenAt) - Date.parse(a.pub.lastSeenAt));
    const informative = ranked.find((e) => e.pub.brand || e.pub.model);
    const located = ranked.find((e) => e.pub.city || e.pub.country || (e.pub.latitude !== null && e.pub.longitude !== null));
    const base = { ...ranked[0].pub };
    if (informative) { base.brand = informative.pub.brand; base.model = informative.pub.model; }
    if (located && !base.city && !base.country && base.latitude === null) { base.city = located.pub.city; base.country = located.pub.country; base.latitude = located.pub.latitude; base.longitude = located.pub.longitude; }
    base.current = entries.some((e) => e.pub.current);
    base.active = entries.some((e) => e.pub.active);
    base.online = base.active;
    base.lastSeenAt = entries.map((e) => e.pub.lastSeenAt).sort().at(-1);
    base.createdAt = entries.map((e) => e.pub.createdAt).sort()[0];
    base.sessionIds = entries.map((e) => e.session.id);
    base.groupedCount = entries.length;
    base.sessionCount = entries.length;
    return base;
  }).sort((a, b) => Date.parse(b.lastSeenAt) - Date.parse(a.lastSeenAt));
}
// Nettoyage des anciennes sessions inconnues inactives (legacy sans
// user-agent ni Client Hints, ex. doublon du téléphone avant détection
// Xiaomi) : révoquées à l'ouverture des appareils connectés, sauf la
// session courante et sauf si elles battent encore (actives).
function pruneInactiveUnknownSessions(user, currentSession, now = Date.now()) {
  const before = sessionsOf(user);
  const kept = before.filter((x) => x === currentSession
    || describeUserAgent(x.userAgent, x.deviceHints).device !== 'unknown'
    || sessionIsActive(user, x, now));
  const removed = before.filter((x) => !kept.includes(x));
  if (removed.length) {
    user.sessions = kept;
    for (const x of removed) clearPresenceForSession(user, x.id);
    if (removed.some((x) => x.tokenHash === user.sessionTokenHash)) user.sessionTokenHash = currentSession ? currentSession.tokenHash : null;
  }
  return removed.length;
}
// Présence temps réel centralisée backend : registre d'onglets/appareils
// en mémoire (instance Render unique) + lastSeenAt persistant par session.
// ONLINE si au moins une session valide a un heartbeat < 60 s.
const PRESENCE_TTL_MS = 60 * 1000;
const presenceTabs = new Map(); // userId -> Map(tabId -> {sessionId,lastSeenAt})
function prunePresence(userId, now = Date.now()) { const tabs = presenceTabs.get(userId); if (!tabs) return null; for (const [id, x] of tabs) if (now - x.lastSeenAt >= PRESENCE_TTL_MS) tabs.delete(id); if (!tabs.size) presenceTabs.delete(userId); return presenceTabs.get(userId) || null; }
function isOnline(user, now = Date.now()) {
  // L'admin Chefs’ Compass ne publie jamais de présence en ligne,
  // même connecté : ni communauté, ni conversations, ni profil.
  if (!user || user.role === 'admin' || user.hideOnline || isPaused(user) || isBanned(user)) return false;
  const valid = sessionsOf(user).filter((x) => x.expiresAt > now);
  if (!valid.length) return false;
  const tabs = prunePresence(user.id, now);
  if (tabs && [...tabs.values()].some((x) => valid.some((s) => s.id === x.sessionId))) return true;
  // Fallback persistant (redémarrage serveur / heartbeat sans tabId) :
  // session vue < 60 s et pas de fermeture explicite postérieure.
  return valid.some((x) => now - (x.lastSeenAt || 0) < PRESENCE_TTL_MS && (x.lastSeenAt || 0) > (x.presenceOfflineAt || 0));
}
function presenceHeartbeat(user, session, tabId, req, suppliedHints) {
  const now = Date.now(); ensureSessionIds(user);
  session.lastSeenAt = now; delete session.presenceOfflineAt; user.lastSeenAt = now;
  updateSessionDevice(session, req, suppliedHints);
  const loc = approxLocation(req); if (loc) session.location = loc;
  const id = String(tabId || session.id || 'session').slice(0, 80);
  if (!presenceTabs.has(user.id)) presenceTabs.set(user.id, new Map());
  presenceTabs.get(user.id).set(id, { sessionId: session.id, lastSeenAt: now });
  store.saveUser(user).catch(() => {});
  return now;
}
function presenceOffline(user, session, tabId) {
  const tabs = presenceTabs.get(user.id);
  if (tabs) { if (tabId) tabs.delete(String(tabId).slice(0, 80)); else for (const [id, x] of tabs) if (x.sessionId === session.id) tabs.delete(id); if (!tabs.size) presenceTabs.delete(user.id); }
  const remaining = prunePresence(user.id);
  // Fermeture du dernier onglet de cette session : offline immédiat,
  // sauf si une autre session/appareil bat encore.
  if (!remaining || ![...remaining.values()].some((x) => x.sessionId === session.id)) { session.presenceOfflineAt = Date.now(); store.saveUser(user).catch(() => {}); }
}
function clearPresenceForSession(user, sessionId) { const tabs = presenceTabs.get(user.id); if (!tabs) return; for (const [id, x] of tabs) if (x.sessionId === sessionId) tabs.delete(id); if (!tabs.size) presenceTabs.delete(user.id); }
function authState(req) {
  const t = (req.headers.authorization || '').replace('Bearer ', '');
  if (!t) return { user: null, expired: false };
  const h = hash(t); const now = Date.now();
  for (const user of users.values()) {
    const sessions = sessionsOf(user); const session = sessions.find((x) => x.tokenHash === h);
    if (!session) continue;
    // Plafond : membre createdAt+4h (anciennes sessions 90 j incluses),
    // admin toujours connecté. Aucun renouvellement au-delà du plafond.
    const cap = sessionCap(user, session);
    if (!session.expiresAt || Math.min(session.expiresAt, cap) <= now) { user.sessions = sessions.filter((x) => x !== session); if (user.sessionTokenHash === h) user.sessionTokenHash = null; store.saveUser(user).catch(() => {}); return { user: null, expired: true }; }
    if (session.expiresAt !== cap) { session.expiresAt = cap; store.saveUser(user).catch(() => {}); }
    user.sessions = sessions.filter((x) => x.expiresAt > now).slice(-10);
    const deviceChanged = updateSessionDevice(session, req); const loc = approxLocation(req); if (now - (user.lastSeenAt || 0) > 60000 || now - (session.lastSeenAt || 0) > 60000 || !session.id || deviceChanged || (loc && JSON.stringify(loc) !== JSON.stringify(session.location || null))) { user.lastSeenAt = now; session.lastSeenAt = now; if (loc) session.location = loc; ensureSessionIds(user); store.saveUser(user).catch(() => {}); }
    // ADMIN_EMAIL peut avoir été posé après la création du compte.
    if (typeof ensureBootstrapAdmin === 'function') ensureBootstrapAdmin(user);
    return { user, expired: false, session };
  }
  return { user: null, expired: false };
}
function auth(req) { return authState(req).user; }
const PROFILE_BIO_MIN_LENGTH = 30;
const hasValidProfileBio = (bio) => String(bio || '').trim().length >= PROFILE_BIO_MIN_LENGTH;
const isBanned = (u) => Boolean(u) && u.moderationStatus === 'banned' && !(u.bannedUntil && Date.parse(u.bannedUntil) <= Date.now());
// Réactivation auto à la fin d'un bannissement temporaire.
function expireBan(u) {
  if (!u || u.moderationStatus !== 'banned' || !u.bannedUntil || Date.parse(u.bannedUntil) > Date.now()) return false;
  u.moderationStatus = hasValidProfileBio(u.bio) && u.verified ? 'approved' : 'pending';
  u.bannedUntil = null; u.banReason = null; u.bannedAt = null; u.accountStatus = accountStatusOf(u);
  u.commentOffenses = 0; u.commentMutedUntil = null; u.lastCommentOffenseAt = null;
  store.saveUser(u).catch(() => {}); notify(u.id, 'profile-unbanned', {}).catch(() => {});
  sendTemplateEmail(u, 'unbanned', emailTemplate('unbanned', u.lang), { link: frontendUrl() + '/?lang=' + normalizeLang(u.lang) }).catch(() => {});
  return true;
}
// Sanctions automatiques langage grossier en commentaire (validées par Arturo) :
// 1 = avertissement, 2 = commentaires bloqués 24 h, 3 = ban 7 jours,
// grave (injure raciste/homophobe, menace) = ban direct 7 jours.
// À chaque mesure : notification sur le site + e-mail automatique à la
// personne, même design, dans sa langue. Le commentaire n'est jamais publié.
// Compteur remis à zéro après 90 jours sans faute, et après un ban purgé.
const formatSanctionDate = (iso, lang) => new Intl.DateTimeFormat(
  lang === 'fr' ? 'fr-FR' : lang === 'es' ? 'es-ES' : 'en-GB',
  { timeZone: 'Europe/Paris', dateStyle: 'full', timeStyle: 'short' }).format(new Date(iso));
async function applyCommentSanction(user, severe) {
  const lang = normalizeLang(user.lang);
  const last = Date.parse(user.lastCommentOffenseAt || '');
  if (!Number.isFinite(last) || Date.now() - last > 90 * 86400000) user.commentOffenses = 0;
  user.commentOffenses = (Number(user.commentOffenses) || 0) + 1;
  user.lastCommentOffenseAt = new Date().toISOString();
  const link = frontendUrl() + '/?lang=' + lang;
  const reason = lang === 'fr' ? 'Langage grossier ou inapproprié dans un commentaire'
    : lang === 'es' ? 'Lenguaje grosero o inapropiado en un comentario'
    : 'Rude or inappropriate language in a comment';
  let sanction = 'warning';
  if (severe || user.commentOffenses >= 3) {
    sanction = 'banned';
    user.moderationStatus = 'banned'; user.accountStatus = 'banned';
    user.banReason = reason; user.bannedAt = new Date().toISOString();
    user.bannedUntil = new Date(Date.now() + 7 * 86400000).toISOString();
    user.sessions = []; user.sessionTokenHash = null; // déconnexion immédiate
    await store.saveUser(user);
    await notify(user.id, 'profile-banned', { banReason: reason, bannedUntil: user.bannedUntil });
    const duration = lang === 'fr' ? 'pour 7 jours' : lang === 'es' ? 'durante 7 días' : 'for 7 days';
    await sendTemplateEmail(user, 'banned', emailTemplate('banned', lang),
      { reason, endDate: formatSanctionDate(user.bannedUntil, lang), duration, link });
  } else if (user.commentOffenses === 2) {
    sanction = 'muted';
    user.commentMutedUntil = new Date(Date.now() + 24 * 3600000).toISOString();
    await store.saveUser(user);
    await notify(user.id, 'comment-muted', { mutedUntil: user.commentMutedUntil });
    await sendTemplateEmail(user, 'commentMuted', emailTemplate('commentMuted', lang),
      { endDate: formatSanctionDate(user.commentMutedUntil, lang), link });
  } else {
    await store.saveUser(user);
    await notify(user.id, 'comment-warning', {});
    await sendTemplateEmail(user, 'commentWarning', emailTemplate('commentWarning', lang), { link });
  }
  return { sanction, offenseCount: user.commentOffenses,
    mutedUntil: user.commentMutedUntil || null, bannedUntil: user.bannedUntil || null };
}
const commentMutedUntil = (u) => (u && u.commentMutedUntil && Date.parse(u.commentMutedUntil) > Date.now())
  ? u.commentMutedUntil : null;
const isPaused = (u) => Boolean(u) && u.profilePaused === true;
const blockedIdsOf = (u) => Array.isArray(u?.blockedIds) ? u.blockedIds.map(String) : [];
const hasBlocked = (u, otherId) => Boolean(u && otherId) && blockedIdsOf(u).includes(String(otherId));
const eitherBlocked = (a, b) => Boolean(a && b) && (hasBlocked(a, b.id) || hasBlocked(b, a.id));
const hasSpecialty = (u) => Array.isArray(u?.specialties) && u.specialties.some((x) => String(x || '').trim());
// Raisons exactes d'absence dans la communauté (affichées dans l'Admin).
// Règle Arturo : bio >= 30 + spécialité + approuvé + e-mail vérifié,
// sinon invisible liste/recherche/compteur. Photo absente = initiales.
function communityHiddenReasons(u) {
  if (!u) return ['not-approved'];
  if (u.role === 'admin') return ['admin-private'];
  const reasons = [];
  if (isBanned(u)) reasons.push('banned');
  else if (u.moderationStatus === 'rejected') reasons.push('profile-rejected');
  else if (u.moderationStatus !== 'approved') reasons.push('not-approved');
  if (emailBlocked(u)) reasons.push('email-unverified');
  if (isPaused(u)) reasons.push('profile-paused');
  if (!hasValidProfileBio(u.bio)) reasons.push('bio-too-short');
  if (!hasSpecialty(u)) reasons.push('specialty-missing');
  return reasons;
}
const isProfileVisible = (u) => communityHiddenReasons(u).length === 0;
const communityVisibility = (u) => ({
  communityVisible: isProfileVisible(u),
  communityHiddenReasons: communityHiddenReasons(u),
  bioLength: String(u?.bio || '').trim().length,
  bioMinLength: PROFILE_BIO_MIN_LENGTH,
  hasSpecialty: hasSpecialty(u),
  hasPhoto: Boolean(u?.photo),
});
// Annonce à tous : seulement les membres approuvés au profil complet et
// visible dans la communauté. Le message admin individuel va à tout
// membre approuvé inscrit, même non ami ou profil incomplet.
const isAnnouncementRecipient = (u) => Boolean(u) && u.id && u.role !== 'admin' && u.verified === true && u.moderationStatus === 'approved' && !isPaused(u) && !isBanned(u) && !emailBlocked(u) && String(u.firstName || '').trim() && String(u.lastName || '').trim() && hasValidProfileBio(u.bio) && Array.isArray(u.specialties) && u.specialties.some((x) => String(x || '').trim());
// Recette visible publiquement : validée et auteur non banni.
const isAdminViewer = (u) => Boolean(u) && u.role === 'admin' && u.moderationStatus === 'approved' && u.verified === true && !isBanned(u);
function ratingSummary(recipeId, viewer) {
  const list = reviews.filter((x) => String(x.recipeId) === String(recipeId) && Number(x.rating) > 0 && (x.moderationStatus || 'approved') === 'approved' && !isBanned(userById(x.userId)) && userById(x.userId)?.moderationStatus !== 'rejected' && !audienceExcludedUser(userById(x.userId)));
  // Une note par membre : la plus récente gagne (anciens doublons inclus).
  const byUser = new Map();
  for (const x of list) { const prev = byUser.get(x.userId); if (!prev || String(x.updatedAt || x.createdAt || '') >= String(prev.updatedAt || prev.createdAt || '')) byUser.set(x.userId, x); }
  const vals = [...byUser.values()].map((x) => Number(x.rating));
  const count = vals.length;
  const average = count ? Math.round((vals.reduce((a, b) => a + b, 0) / count) * 10) / 10 : 0;
  const distribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  for (const v of vals) distribution[Math.max(1, Math.min(5, Math.round(v)))]++;
  const bayesian = Math.round((((5 * 3.5) + vals.reduce((a, b) => a + b, 0)) / (5 + count)) * 100) / 100;
  const mine = viewer ? (byUser.get(viewer.id) || reviews.filter((x) => String(x.recipeId) === String(recipeId) && x.userId === viewer.id && Number(x.rating) > 0).sort((a,b)=>String(b.updatedAt||b.createdAt||'').localeCompare(String(a.updatedAt||a.createdAt||'')))[0] || null) : null;
  const badge = count >= 3 && bayesian >= 4.4 ? 'gem' : count >= 10 && bayesian >= 4.2 ? 'top-rated' : count >= 20 ? 'popular' : null;
  return { average, count, distribution, bayesian, badge, myRating: mine ? Number(mine.rating) : 0, myRatingUpdatedAt: mine ? (mine.updatedAt || mine.createdAt || null) : null };
}
async function upsertRating(user, recipe, rating) {
  let r = reviews.find((x) => String(x.recipeId) === String(recipe.id) && x.userId === user.id && x.kind === 'rating');
  if (r) { r.rating = rating; r.updatedAt = new Date().toISOString(); }
  else { r = { id: token().slice(0, 16), kind: 'rating', recipeId: String(recipe.id), userId: user.id, authorName: displayName(user), rating, comment: '', content: '', moderationStatus: 'approved', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }; reviews.push(r); }
  await store.saveReview(r);
  return r;
}
const recipeForViewer = (r, viewer) => ({ ...(isAdminViewer(viewer) ? { ...r, ownerModerationStatus: r.ownerId ? (userById(r.ownerId)?.moderationStatus || '') : '', ownerProfilePaused: r.ownerId ? isPaused(userById(r.ownerId)) : false, ownerIsTestProfile: userById(r.ownerId)?.isTestProfile === true } : r), isTestRecipe: isTestRecipe(r), ratingSummary: ratingSummary(r.id, viewer) });
const isRecipePublic = (r) => !isTestRecipe(r) && r.moderationStatus === 'approved' && !(r.ownerId && (isBanned(userById(r.ownerId)) || isPaused(userById(r.ownerId)) || userById(r.ownerId)?.moderationStatus === 'rejected'));
const visiblePhoto = (u) => (!u || u.role === 'admin' || Number(u.photoHiddenUntil || 0) > Date.now() ? null : (u.photo || null));
function publicProfile(u) { return { id: u.id, firstName: u.role === 'admin' ? 'Chefs’' : u.firstName, lastName: u.role === 'admin' ? 'Compass' : u.lastName, photo: visiblePhoto(u), bio: u.role === 'admin' ? '' : (u.bio || ''), specialties: u.role === 'admin' ? [] : (u.specialties || []), moderationStatus: u.moderationStatus, profilePaused: isPaused(u), online: isOnline(u), contactable: u.role !== 'admin', isTestProfile: u.isTestProfile === true }; }
const displayName = (u) => {
  const name = [u && u.firstName, u && u.lastName].filter(Boolean).join(' ').trim();
  // Anciennes données « Chef Compass » / compte admin : toujours au pluriel.
  return (u && u.role === 'admin') || ['ChefCompass', 'Chef Compass', 'Chef’s Compass', "Chef's Compass"].includes(name) ? 'Chefs’ Compass' : name;
};
// Expéditeur admin affiché « Chefs’ Compass » seul, jamais « (admin) » ni le nom personnel.
const senderDisplayName = (u) => (u && u.role === 'admin' ? 'Chefs’ Compass' : displayName(u));
// Anciens noms stockés (« Chefs’ Compass (admin) », « … admin ») normalisés à l'affichage.
// Catégories de notifications (filtre + sourdine persistante par utilisateur).
const NOTIF_CATEGORIES = ['messages', 'invitations', 'recipes', 'comments', 'account'];
const notifCategory = (type) => { const t = String(type || ''); if (t === 'message-received' || t === 'admin-announcement' || t === 'admin-notification') return 'messages'; if (t.startsWith('request-')) return 'invitations'; if (t.startsWith('recipe-')) return 'recipes'; if (t.startsWith('comment-')) return 'comments'; return 'account'; };
const mutedNotifCategories = (u) => (Array.isArray(u && u.mutedNotificationCategories) ? u.mutedNotificationCategories.filter((c) => NOTIF_CATEGORIES.includes(c)) : []);
// L'admin n'envoie ni ne reçoit d'invitations : les notifications de demande
// impliquant un admin (anciennes comprises) sont exclues partout.
const isAdminUser = (u) => Boolean(u) && u.role === 'admin';
const isAdminInvitationNotification = (n, recipient) => String(n?.type || '').startsWith('request-') && (isAdminUser(recipient) || isAdminUser(userById(n.actorId)));
const conversationInvolvesAdmin = (c) => Boolean(c) && !c.adminDirect && (isAdminUser(userById(c.from)) || isAdminUser(userById(c.to)));
// Une notification n'existe que si sa cible existe encore et reste
// accessible au destinataire. Un expéditeur supprimé, une conversation
// supprimée/bloquée/supprimée pour soi ou un message supprimé rend la
// notification orpheline : elle est exclue du compteur puis purgée,
// jamais affichée sous le nom « Chef not found ».
const notificationConversation = (n) => n?.conversationId ? conversations.find((c) => String(c.id) === String(n.conversationId)) || null : null;
const isNotificationTargetValid = (n, recipient) => {
  if (!n || !recipient || n.userId !== recipient.id) return false;
  if (String(n.actorName || '').trim() === 'Chef not found') return false;
  const actor = n.actorId ? userById(n.actorId) : null;
  if (n.actorId && !actor) return false;
  const type = String(n.type || '');
  if (['message-received', 'admin-announcement', 'message-hidden', 'request-approved'].includes(type)) {
    const conversation = notificationConversation(n);
    if (!conversation || (conversation.from !== recipient.id && conversation.to !== recipient.id)) return false;
    if (conversation.status !== 'approved') return false;
    const other = userById(conversation.from === recipient.id ? conversation.to : conversation.from);
    if (!other) return false;
    const deletedAt = convPrefs(conversation, recipient.id).deletedAt || null;
    if (deletedAt && String(n.createdAt || '') <= String(deletedAt)) return false;
    if (n.messageId) {
      const message = messages.find((m) => String(m.id) === String(n.messageId));
      if (!message || String(message.conversationId) !== String(conversation.id)) return false;
      if ((message.moderationStatus || 'approved') !== 'approved') return false;
      if (Array.isArray(message.hiddenFor) && message.hiddenFor.includes(recipient.id)) return false;
      if (deletedAt && String(message.createdAt || '') <= String(deletedAt)) return false;
    } else if (deletedAt && !messages.some((m) => String(m.conversationId) === String(conversation.id) && (m.moderationStatus || 'approved') === 'approved' && !(Array.isArray(m.hiddenFor) && m.hiddenFor.includes(recipient.id)) && String(m.createdAt || '') > String(deletedAt))) return false;
  }
  if (type === 'request-received') {
    const conversation = notificationConversation(n);
    if (!conversation || conversation.to !== recipient.id || !['pending', 'approved'].includes(conversation.status) || !userById(conversation.from)) return false;
  }
  if (type === 'comment-created') {
    if (!n.recipeId || !recipes.some((r) => String(r.id) === String(n.recipeId))) return false;
    if (n.commentId && !reviews.some((r) => String(r.id) === String(n.commentId) && (r.moderationStatus || 'approved') === 'approved')) return false;
  }
  if ((type === 'recipe-approved' || type === 'recipe-rejected') && n.recipeId && !recipes.some((r) => String(r.id) === String(n.recipeId))) return false;
  return true;
};
const isNotificationVisible = (n, recipient) => {
  if (!isNotificationTargetValid(n, recipient) || isAdminInvitationNotification(n, recipient)) return false;
  const conversation = notificationConversation(n);
  if (conversation && !conversation.adminDirect) {
    const other = userById(conversation.from === recipient.id ? conversation.to : conversation.from);
    // Inaccessible temporairement (profil refusé/bloqué) : masquée et
    // hors compteur, sans purge définitive si l'accès revient.
    if (recipient.moderationStatus !== 'approved' || other?.moderationStatus !== 'approved' || eitherBlocked(recipient, other)) return false;
    if (convMutedFor(conversation, recipient.id)) return false;
  }
  return true;
};
const unreadNotifCount = (u) => { const muted = mutedNotifCategories(u); return notifications.filter((n) => n.userId === u.id && !n.read && isNotificationVisible(n, u) && !muted.includes(notifCategory(n.type))).length; };
async function deleteNotificationsWhere(predicate) {
  const removed = [];
  for (let i = notifications.length - 1; i >= 0; i--) {
    if (!predicate(notifications[i])) continue;
    removed.push(notifications[i]);
    notifications.splice(i, 1);
  }
  await Promise.all(removed.map((n) => store.deleteNotification(n.id)));
  return removed;
}
async function pruneOrphanNotifications(recipient = null) {
  return deleteNotificationsWhere((n) => {
    const owner = recipient && n.userId === recipient.id ? recipient : userById(n.userId);
    return (!recipient || n.userId === recipient.id) && !isNotificationTargetValid(n, owner);
  });
}
const normalizeAdminName = (name, u) => (u && u.role === 'admin') || ['ChefCompass', 'Chef’s Compass', "Chef's Compass", 'Chef Compass'].includes(String(name || '').trim()) || /\(admin\)\s*$/i.test(String(name || '')) || /\sadmin\s*$/i.test(String(name || '')) ? 'Chefs’ Compass' : name;
// Notification in-app persistée (Neon via db.js, mémoire sinon) :
// demandes, modération recette/profil, compte vérifié. Jamais à soi-même
// sauf événements de son propre compte (vérification, modération).
async function notify(userId, type, data = {}) {
  if (!userId || !userById(userId)) return null;
  if (data.actorId && !userById(data.actorId)) return null;
  if (String(data.actorName || '').trim() === 'Chef not found') return null;
  if (isAdminInvitationNotification({ type, actorId: data.actorId }, userById(userId))) return null;
  const notification = { id: token().slice(0, 16), userId, type, read: false, createdAt: new Date().toISOString(), ...data };
  notifications.push(notification);
  await store.saveNotification(notification);
  return notification;
}

const userById = (id) => [...users.values()].find((u) => u.id === id) || null;
// Préférences par utilisateur sur une conversation (épingler/sourdine/supprimer pour soi), persistées dans le JSON conversation.
const convPrefs = (c, userId) => (c && c.prefs && c.prefs[userId]) || {};
const convMutedFor = (c, userId) => convPrefs(c, userId).muted === true;
// Titre affichable : les recettes de départ stockent un slug (Grilled-Shrimp-Skewers),
// on le reformate en titre propre ; un vrai titre membre (avec espaces) reste intact.
const recipeLabel = (r) => {
  const raw = r ? String(r.name || r.title || r.recipeName || r.recipe_name || '').trim() : '';
  if (!raw || raw.includes(' ') || !raw.includes('-')) return raw;
  return raw.replace(/-/g, ' ').toLowerCase().replace(/(^|\s)(\S)/g, (_m, s, l) => s + l.toUpperCase());
};
// Message prédéterminé cool au partage de recette (FR/EN/ES), choix ou auto.
const SHARE_PRESETS = {
  look: { fr: 'Regarde cette recette, elle pourrait te plaire ! 👀', en: 'Take a look at this recipe, you might like it! 👀', es: '¡Mira esta receta, te puede gustar! 👀' },
  taste: { fr: 'Il faut absolument que tu goûtes ça ! 😋', en: 'You have to taste this one! 😋', es: '¡Tienes que probar esto! 😋' },
  tonight: { fr: 'Une idée pour le dîner de ce soir ? 🍽️', en: "Idea for tonight's dinner? 🍽️", es: '¿Una idea para la cena de esta noche? 🍽️' },
};
const sharePresetText = (preset, lang) => preset === 'none' ? '' : (SHARE_PRESETS[preset] || SHARE_PRESETS.look)[normalizeLang(lang)];
const cleanText = (value, max) => String(value || '').replace(/\u0000/g, '').trim().slice(0, max);
const contentAttempts = new Map();
function contentRateLimited(key, limit = 30) {
  const now = Date.now();
  const list = (contentAttempts.get(key) || []).filter((x) => now - x < 60000);
  list.push(now); contentAttempts.set(key, list);
  return list.length > limit;
}
function publicComment(comment) {
  const author = userById(comment.userId);
  // La note vit dans un enregistrement séparé (kind: 'rating') pour
  // éviter les doublons de moyenne ; le commentaire la relit ici,
  // sinon ses étoiles restent vides alors que l'avis existe.
  const ownRating = Number(comment.rating) || Number(reviews.find((r) => r.kind === 'rating' && String(r.recipeId) === String(comment.recipeId) && r.userId === comment.userId)?.rating) || 0;
  return {
    id: comment.id, recipeId: String(comment.recipeId), userId: comment.userId,
    authorName: author ? senderDisplayName(author) : normalizeAdminName(comment.authorName, null) || 'Former member',
    authorPhoto: visiblePhoto(author),
    rating: ownRating, score: ownRating,
    comment: comment.comment || comment.content || '', content: comment.content || comment.comment || '',
    moderationStatus: comment.moderationStatus || 'approved', authorModerationStatus: author?.moderationStatus || '', authorProfilePaused: isPaused(author),
    createdAt: comment.createdAt || null, date: comment.createdAt || null, updatedAt: comment.updatedAt || comment.editedAt || null, editedAt: comment.editedAt || comment.updatedAt || null,
  };
}
function publicMessage(message) {
  const sender = userById(message.senderId);
  const shared = message.recipeId ? recipes.find((r) => String(r.id) === String(message.recipeId)) : null;
  return {
    id: message.id, conversationId: message.conversationId,
    senderId: message.senderId, recipientId: message.recipientId,
    senderName: sender ? senderDisplayName(sender) : 'Chef not found',
    senderPhoto: visiblePhoto(sender),
    senderRole: sender?.role || null,
    text: message.moderationStatus === 'hidden' ? '' : (message.text || ''),
    recipeId: message.recipeId || null,
    recipeName: recipeLabel(shared) || recipeLabel({ name: message.recipeName }),
    recipeSlug: message.recipeSlug || (shared ? (shared.slug || shared.recipeSlug || '') : ''),
    moderationStatus: message.moderationStatus || 'approved', system: message.system === true,
    reactions: Array.isArray(message.reactions) ? message.reactions.map((r) => ({ userId: r.userId, emoji: r.emoji })) : [],
    replyTo: message.replyTo || null,
    readAt: message.readAt || null, createdAt: message.createdAt,
  };
}
async function createMessage(conversation, sender, text, recipeId = null, opts = {}) {
  const recipientId = conversation.from === sender.id ? conversation.to : conversation.from;
  const shared = recipeId ? recipes.find((r) => String(r.id) === String(recipeId)) : null;
  const message = {
    id: token().slice(0, 16), conversationId: conversation.id,
    senderId: sender.id, recipientId, senderName: senderDisplayName(sender),
    text: cleanText(text, 2000), recipeId: recipeId ? String(recipeId) : null,
    recipeName: recipeLabel(shared), recipeSlug: shared ? (shared.slug || shared.recipeSlug || '') : '',
    moderationStatus: 'approved', system: opts.system === true, readAt: null, createdAt: new Date().toISOString(),
    reactions: [], hiddenFor: [],
    replyTo: opts.replyTo ? { id: opts.replyTo.id, senderId: opts.replyTo.senderId, senderName: senderDisplayName(userById(opts.replyTo.senderId) || { firstName: opts.replyTo.senderName }), text: cleanText(opts.replyTo.text, 300), recipeName: opts.replyTo.recipeName || null } : null,
  };
  messages.push(message);
  if (!message.system && sender.role !== 'admin') await trackAudience(recipeId ? 'recipe_shared' : 'message_sent', sender, { subjectId: recipeId || conversation.id, recipientId });
  conversation.updatedAt = message.createdAt;
  await store.saveMessage(message);
  await store.saveConversation(conversation);
  if (conversation.adminDirect || !convMutedFor(conversation, recipientId)) await notify(recipientId, opts.notifyType || 'message-received', {
    actorId: sender.id, actorName: senderDisplayName(sender), conversationId: conversation.id, replyable: conversation.adminDirect ? conversation.replyable === true : true,
    messageId: message.id, recipeId: message.recipeId, recipeName: message.recipeName,
    ...(opts.notifyType === 'admin-announcement' ? { text: message.text } : {}),
  });
  return message;
}
async function adminConversation(admin, target, replyable) {
  let c = conversations.find((x) => (x.from === admin.id && x.to === target.id) || (x.from === target.id && x.to === admin.id));
  if (!c) { c = { id: token().slice(0, 12), from: admin.id, to: target.id, status: 'approved', adminDirect: true, replyable: false, createdAt: new Date().toISOString() }; conversations.push(c); }
  c.status = 'approved'; c.adminDirect = true; if (replyable !== undefined) c.replyable = replyable === true; else if (c.replyable === undefined) c.replyable = false; c.updatedAt = new Date().toISOString();
  await store.saveConversation(c); return c;
}
// Notification admin seule : cloche uniquement, aucun fil de conversation
// créé, non répondable (replyable:false, pas de conversationId).
async function adminNotifyOnly(admin, target, text) {
  return notify(target.id, 'admin-notification', { actorId: admin.id, actorName: 'Chefs’ Compass', text, replyable: false });
}
async function reportContent(reporter, contentType, content, reason) {
  const authorId = contentType === 'comment' ? content.userId : content.senderId;
  const existing = moderationQueue.find((x) => x.kind === 'content-report' && x.status === 'pending' &&
    x.contentType === contentType && x.contentId === content.id && x.reporterId === reporter.id);
  if (existing) return { item: existing, duplicate: true };
  const item = {
    id: token().slice(0, 12), kind: 'content-report', contentType, contentId: content.id,
    ownerId: authorId, reporterId: reporter.id, reporterName: displayName(reporter),
    recipeId: content.recipeId ? String(content.recipeId) : null,
    conversationId: content.conversationId || null,
    snapshot: cleanText(contentType === 'comment' ? (content.content || content.comment) : content.text, 500),
    status: 'pending', reason: cleanText(reason || 'reported-by-member', 120),
    createdAt: new Date().toISOString(),
  };
  moderationQueue.push(item);
  await store.saveModerationItem(item);
  await notifyAdmin({ type: 'content-report', queueId: item.id, contentType, contentId: content.id, reporterId: reporter.id, reporterName: displayName(reporter), createdAt: item.createdAt });
  return { item, duplicate: false };
}

// Liste blanche des champs recette modifiables par le client (POST/PUT).
// Tout le reste est ignoré : id, ownerId, author, authorPhoto,
// moderationStatus/Reason, reference, dates... ne viennent jamais du
// client. Les alias (recipe_name/recipeName, imgUrl/picture...) sont
// ramenés à une seule valeur : celle affichée est celle modérée.
const RECIPE_CLIENT_FIELDS = ['recipe_name', 'recipeName', 'title', 'recipeSlug', 'recipe_type', 'country_of_origin', 'difficulty', 'prep_time', 'prepTime', 'cook_time', 'cookTime', 'price', 'budget', 'servings', 'description', 'imgUrl', 'imageUrl', 'picture', 'image', 'allergens', 'diet', 'diets', 'tags', 'ingredients', 'ingredientRecipes', 'steps'];
function cleanRecipePatch(body) {
  const patch = {};
  for (const key of RECIPE_CLIENT_FIELDS) if (body[key] !== undefined) patch[key] = body[key];
  const pick = (...keys) => keys.map((key) => body[key]).find((value) => value !== undefined);
  const name = pick('recipe_name', 'recipeName', 'title');
  if (name !== undefined) { patch.recipe_name = name; patch.recipeName = name; patch.title = name; patch.recipeSlug = name; }
  else delete patch.recipeSlug; // slug jamais indépendant du nom
  const image = pick('imgUrl', 'imageUrl', 'picture', 'image');
  if (image !== undefined) { patch.imgUrl = image; patch.imageUrl = image; patch.picture = image; patch.image = image; }
  const prep = pick('prep_time', 'prepTime');
  if (prep !== undefined) { patch.prep_time = prep; patch.prepTime = prep; }
  const cook = pick('cook_time', 'cookTime');
  if (cook !== undefined) { patch.cook_time = cook; patch.cookTime = cook; }
  const price = pick('price', 'budget');
  if (price !== undefined) { patch.price = price; patch.budget = price; }
  const diet = pick('diet', 'diets');
  if (diet !== undefined) { patch.diet = diet; patch.diets = diet; }
  if (patch.difficulty !== undefined && !['', 'easy', 'medium', 'hard'].includes(patch.difficulty)) delete patch.difficulty;
  return patch;
}
const recipeImageOf = (r) => (r && (r.imgUrl || r.imageUrl || r.picture || r.image)) || '';

async function moderateRecipeImage(recipe, image) {
  if (!image || typeof image !== 'string' || !image.startsWith('data:')) { recipe.moderationStatus = 'pending'; recipe.moderationReason = 'image-missing-or-external'; }
  else {
    const v = validateImageDataUrl(image);
    if (!v.ok) return v;
    const c = await classifyFoodImage(image);
    recipe.moderationStatus = c.status; recipe.moderationReason = c.reason;
  }
  if (recipe.moderationStatus === 'pending') {
    const item = { id: token().slice(0, 12), kind: 'image', source: 'recipe', recipeId: recipe.id, ownerId: recipe.ownerId, image: typeof image === 'string' && image.startsWith('data:') ? image : null, status: 'pending', reason: recipe.moderationReason, createdAt: new Date().toISOString() };
    moderationQueue.push(item);
    await store.saveModerationItem(item);
    await notifyAdmin({ type: 'image-pending', queueId: item.id, recipeId: recipe.id, recipeName: recipe.name || recipe.title || '', ownerId: recipe.ownerId, ownerName: recipe.ownerId && userById(recipe.ownerId) ? displayName(userById(recipe.ownerId)) : (recipe.author || ''), reason: item.reason, createdAt: item.createdAt });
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
const accountStatusOf = (user) => user.moderationStatus === 'banned' ? 'banned' : isPaused(user) ? 'paused' : !user.verified ? 'pending_email_verification' : (user.moderationStatus === 'approved' ? 'approved' : user.moderationStatus === 'rejected' ? 'rejected' : 'pending_admin_moderation');
const emailBlocked = (user) => Boolean(user) && !user.verified; // aucun bypass, propriétaire/admin compris
// Compte propriétaire créé avant la pose d'ADMIN_EMAIL (ou rôle resté
// 'user' dans Neon) : promotion admin/approuvé seulement APRÈS le clic
// sur le lien e-mail. Jamais de verified forcé, jamais de session avant.
function ensureBootstrapAdmin(user) {
  if (!user || !isAdminEmail(user.email) || !user.verified || isBanned(user)) return false;
  const changed = user.role !== 'admin' || user.moderationStatus !== 'approved' || user.emailVerificationRequired;
  user.role = 'admin'; user.moderationStatus = 'approved';
  user.emailVerificationRequired = false; user.accountStatus = 'approved';
  if (changed) store.saveUser(user).catch(() => {});
  return changed;
}
const emailVerificationRefusal = () => ({
  error: 'email-not-verified', message: 'Vérifie ton e-mail',
  accountStatus: 'pending_email_verification', emailVerificationRequired: true,
});
async function issueVerification(user) {
  const raw = token();
  // Un renvoi n'invalide plus les liens déjà reçus : les 3 derniers tokens
  // restent valables (24 h), sinon cliquer un ancien e-mail échoue en silence.
  const previous = [user.verifyTokenHash, ...(Array.isArray(user.verifyTokenHashes) ? user.verifyTokenHashes : [])].filter(Boolean);
  user.verifyTokenHash = hash(raw);
  user.verifyTokenHashes = [...new Set([user.verifyTokenHash, ...previous])].slice(0, 3);
  user.verifyExpires = Date.now() + 86400000;
  const cfg = getAuthConfig();
  user.emailVerificationRequired = true; user.verifyLastSentAt = Date.now(); user.accountStatus = accountStatusOf(user);
  // Persister AVANT d'envoyer : jamais un lien dont le token n'est qu'en
  // mémoire et disparaîtrait au redémarrage Render. Échec base = pas d'envoi.
  const persisted = await store.saveUser(user);
  if (store.mode === 'postgres' && !persisted) return { sent: false, required: true, configured: cfg.emailConfigured, persistenceFailed: true };
  const sent = cfg.emailConfigured ? await sendVerificationEmail(user, raw, process.env, fetch, emailTemplate('verify', user.lang)) : false;
  return { sent, required: true, configured: cfg.emailConfigured };
}
// Empreinte appareil stable et non invasive : type/OS/navigateur/modèle
// déduits du user-agent + Client Hints déjà utilisés pour « Appareils
// connectés ». Aucune version (stable après mise à jour navigateur),
// aucun canvas/fingerprinting, aucune IP stockée. Seul le hash est gardé.
function deviceFingerprintKey(described) {
  if (!described || described.device === 'unknown') return '';
  if (described.browser === 'Browser' && !described.os && !described.model) return ''; // générique : pas d'alerte, pas d'enregistrement
  return hash([described.device, described.os, described.browser, String(described.model || '').toLowerCase()].join('|'));
}
async function startSession(user, req, suppliedHints, options = {}) {
  const raw = token(); const now = Date.now();
  // Sessions multiples : se connecter sur un autre appareil/navigateur
  // n'invalide plus la session mobile déjà ouverte.
  ensureSessionIds(user);
  const hints = clientHints(req, suppliedHints);
  const described = describeUserAgent(cleanUserAgent(req), hints);
  const fingerprint = deviceFingerprintKey(described);
  if (!Array.isArray(user.knownDevices)) user.knownDevices = [];
  // Migration douce : comptes existants sans liste connue = on amorce
  // depuis les sessions déjà ouvertes + celle-ci, sans fausse alerte.
  // Première connexion / inscription (alertOnNewDevice=false) : idem.
  const seeding = user.knownDevices.length === 0;
  if (seeding) {
    for (const x of sessionsOf(user)) {
      const key = deviceFingerprintKey(describeUserAgent(x.userAgent, x.deviceHints));
      if (key && !user.knownDevices.some((d) => d.key === key)) user.knownDevices.push({ key, firstSeenAt: x.createdAt || now, lastSeenAt: x.lastSeenAt || now });
    }
  }
  const known = fingerprint ? user.knownDevices.find((d) => d.key === fingerprint) : null;
  const isUnusualDevice = Boolean(fingerprint && !known && !seeding && options.alertOnNewDevice);
  if (fingerprint) {
    if (known) known.lastSeenAt = now;
    else user.knownDevices.push({ key: fingerprint, firstSeenAt: now, lastSeenAt: now });
    user.knownDevices = user.knownDevices.sort((a, b) => (b.lastSeenAt || 0) - (a.lastSeenAt || 0)).slice(0, 20);
  }
  if (options.lang) user.lang = normalizeLang(options.lang);
  user.sessions = [...sessionsOf(user).filter((x) => x.expiresAt > now), { id: token().slice(0, 16), tokenHash: hash(raw), expiresAt: now + sessionTtlMs(user), createdAt: now, lastSeenAt: now, userAgent: cleanUserAgent(req), deviceHints: hints, location: approxLocation(req) }].slice(-10);
  user.sessionTokenHash = hash(raw); user.lastSeenAt = now; // compatibilité anciennes données + présence immédiate
  const session = user.sessions[user.sessions.length - 1];
  await enrichSessionLocation(user, session, req);
  await store.saveUser(user);
  // Alerte e-mail seulement appareil/navigateur inhabituel, une seule
  // fois par appareil (déjà enregistré ci-dessus avant l'envoi, donc
  // jamais répétée au login suivant). Échec Resend = connexion quand
  // même, jamais bloquée par l'alerte.
  if (isUnusualDevice && getAuthConfig().emailConfigured) {
    try { await sendNewDeviceLoginEmail(user, { device: described, location: session.location, at: new Date(now) }); }
    catch { /* alerte best-effort */ }
  }
  return raw;
}
const sessionPayload = (raw, user) => ({ token: raw, expiresAt: new Date(Date.now() + sessionTtlMs(user)).toISOString(), sessionTtlHours: user.role === 'admin' ? null : 4, sessionNeverExpires: user.role === 'admin', user: { id: user.id, email: user.email, role: user.role, moderationStatus: user.moderationStatus, profilePaused: isPaused(user), accountStatus: accountStatusOf(user), verified: user.verified === true, isTestProfile: user.isTestProfile === true } });
// Purge complète d'un compte (mémoire + Neon via deleteAccountData).
// recipesChoice 'delete' efface ses recettes, 'anonymize' les garde
// signées « Former member ». Partagée par DELETE /account et la purge
// admin des comptes fantômes non vérifiés.
async function purgeAccount(user, recipesChoice) {
  const owned = recipes.filter((r) => r.ownerId === user.id);
  const deletedRecipeIds = recipesChoice === 'delete' ? owned.map((r) => String(r.id)) : owned.filter((r) => r.moderationStatus !== 'approved').map((r) => String(r.id));
  const anonymized = recipesChoice === 'anonymize' ? owned.filter((r) => r.moderationStatus === 'approved') : [];
  for (const r of anonymized) { r.ownerId = null; r.author = 'Former member'; delete r.authorPhoto; delete r.authorId; r.anonymized = true; }
  if (deletedRecipeIds.length) for (let i = recipes.length - 1; i >= 0; i--) if (deletedRecipeIds.includes(String(recipes[i].id))) recipes.splice(i, 1);
  const removedReviewIds = [];
  for (let i = reviews.length - 1; i >= 0; i--) if (reviews[i].userId === user.id || deletedRecipeIds.includes(String(reviews[i].recipeId))) { removedReviewIds.push(String(reviews[i].id)); reviews.splice(i, 1); }
  // Discussions conservées pour l'autre membre : la personne y devient
  // « Chef not found » (traduit côté front), sans photo, envoi bloqué.
  // On retire seulement ses préférences/réactions des fils gardés.
  const keptConversations = conversations.filter((c) => c.from === user.id || c.to === user.id);
  const changedConversations = [];
  for (const c of keptConversations) {
    if (c.prefs && c.prefs[user.id]) { delete c.prefs[user.id]; changedConversations.push(c); }
  }
  const changedMessages = [];
  for (const m of messages) {
    let changed = false;
    if (Array.isArray(m.reactions) && m.reactions.some((r) => r.userId === user.id)) { m.reactions = m.reactions.filter((r) => r.userId !== user.id); changed = true; }
    if (Array.isArray(m.hiddenFor) && m.hiddenFor.includes(user.id)) { m.hiddenFor = m.hiddenFor.filter((id) => id !== user.id); changed = true; }
    if (m.senderId === user.id && m.senderName !== 'Chef not found') { m.senderName = 'Chef not found'; changed = true; }
    if (m.replyTo && m.replyTo.senderId === user.id && m.replyTo.senderName !== 'Chef not found') { m.replyTo = { ...m.replyTo, senderName: 'Chef not found' }; changed = true; }
    if (changed) changedMessages.push(m);
  }
  for (let i = moderationQueue.length - 1; i >= 0; i--) if (moderationQueue[i].ownerId === user.id || moderationQueue[i].reporterId === user.id || deletedRecipeIds.includes(String(moderationQueue[i].recipeId)) || removedReviewIds.includes(String(moderationQueue[i].contentId))) moderationQueue.splice(i, 1);
  if (deletedRecipeIds.length) for (let i = translations.length - 1; i >= 0; i--) if (deletedRecipeIds.includes(String(translations[i].recipeId))) translations.splice(i, 1);
  const removedFavorites = (favorites.get(user.id) || []).length;
  favorites.delete(user.id);
  const affectedFavorites = [];
  if (deletedRecipeIds.length) for (const [uid, list] of favorites) { const kept = list.filter((id) => !deletedRecipeIds.includes(String(id))); if (kept.length !== list.length) { favorites.set(uid, kept); affectedFavorites.push(uid); } }
  // Notifications : celles de la personne et toutes celles dont elle
  // était l'actrice partent. Aucune notification « Chef not found » ne
  // survit à la suppression du compte, même si l'historique du fil est
  // conservé anonymisé pour l'autre membre.
  let removedNotifications = 0;
  for (let i = notifications.length - 1; i >= 0; i--) {
    const n = notifications[i];
    if (n.userId === user.id || n.actorId === user.id || deletedRecipeIds.includes(String(n.recipeId)) || removedReviewIds.includes(String(n.commentId))) { notifications.splice(i, 1); removedNotifications++; }
  }
  // Blocages chez les autres membres : retirer l'identifiant disparu.
  const affectedBlockers = [];
  for (const other of users.values()) {
    if (other.id === user.id || !blockedIdsOf(other).includes(String(user.id))) continue;
    other.blockedIds = blockedIdsOf(other).filter((id) => id !== String(user.id));
    affectedBlockers.push(other);
  }
  presenceTabs.delete(user.id);
  users.delete(user.email); // sessions comprises : plus aucun jeton valable
  await store.deleteAccountData(user.id, deletedRecipeIds);
  for (const r of anonymized) await store.saveRecipe(r);
  for (const uid of affectedFavorites) await store.saveFavorites(uid, favorites.get(uid));
  for (const other of affectedBlockers) await store.saveUser(other);
  for (const c of changedConversations) await store.saveConversation(c);
  for (const m of changedMessages) await store.saveMessage(m);
  // Demandes de suppression en attente : plus d'item ni de libellé
  // (nom/e-mail) pour un compte ou un contenu déjà parti.
  const goneItems = new Set([
    'user:' + user.id,
    ...deletedRecipeIds.map((id) => 'recipe:' + id),
    ...removedReviewIds.map((id) => 'review:' + id),
  ]);
  let deletionRequestsChanged = false;
  for (let i = deletionRequests().length - 1; i >= 0; i--) {
    const request = deletionRequests()[i];
    const kept = (request.items || []).filter((item) => !goneItems.has(item.type + ':' + item.id));
    if (kept.length === (request.items || []).length) continue;
    deletionRequestsChanged = true;
    if (kept.length) request.items = kept; else deletionRequests().splice(i, 1);
  }
  if (deletionRequestsChanged) await persistDeletionRequests();
  return { recipes: deletedRecipeIds.length, anonymizedRecipes: anonymized.length, reviews: removedReviewIds.length, conversations: 0, messages: 0, keptConversations: keptConversations.length, favorites: removedFavorites, notifications: removedNotifications };
}

// Suppression sécurisée niveau 2 : aucune suppression sensible directe.
// Clic -> demande serveur + e-mail admin (lien 1 h, 1 usage, jeton haché)
// -> page confirmation : mot de passe admin vérifié backend + SUPPRIMER.
const deletionRequests = () => { if (!Array.isArray(state.deletionRequests)) state.deletionRequests = []; return state.deletionRequests; };
async function persistDeletionRequests() { const ok = await store.saveSetting('deletion-requests', deletionRequests()); return store.mode !== 'postgres' || ok; }
/* Historique des suppressions de profil par l'admin : motif
   obligatoire, visible Admin > Membres seulement. Rétention validée :
   anonymisation des données personnelles après 30 jours, purge après
   6 mois. Le bouton Anonymiser applique la même logique tout de suite. */
const deletionHistory = () => { if (!Array.isArray(state.deletionHistory)) state.deletionHistory = []; return state.deletionHistory; };
async function persistDeletionHistory() { const ok = await store.saveSetting('deletion-history', deletionHistory()); return store.mode !== 'postgres' || ok; }
async function runRetentionCleanup(now = Date.now()) {
  const result = cleanupRetention(state, now);
  if (result.changed) {
    const ok = await persistDeletionRequests() && await persistDeletionHistory();
    if (!ok) console.warn('[retention] persistance échouée, nouvel essai au prochain nettoyage');
    else console.info('[retention] nettoyage', result);
  }
  return result;
}
function deletionTarget(item) {
  if (!item || !item.id) return null;
  if (item.type === 'recipe') return recipes.find((r) => String(r.id) === String(item.id)) || null;
  if (item.type === 'review') return reviews.find((r) => r.id === item.id) || null;
  if (item.type === 'user' || item.type === 'photo') return userById(item.id);
  if (item.type === 'message') return messages.find((m) => m.id === item.id) || null;
  return null;
}
function deletionLabel(item) {
  const t = deletionTarget(item); if (!t) return item.type + ' ' + item.id;
  if (item.type === 'recipe') return 'recette « ' + String(t.name || t.title || t.recipe_name || t.id).slice(0, 120) + ' »';
  if (item.type === 'review') return 'commentaire de ' + String(t.author || t.userName || 'membre').slice(0, 80);
  if (item.type === 'user') return 'profil ' + [t.firstName, t.lastName].filter(Boolean).join(' ') + ' (' + t.email + ')';
  if (item.type === 'photo') return 'photo de profil de ' + [t.firstName, t.lastName].filter(Boolean).join(' ');
  return 'message de ' + String(t.senderName || 'membre').slice(0, 80);
}
function canRequestDeletion(requester, item) {
  const t = deletionTarget(item); if (!t || !requester) return false;
  const staff = ['admin', 'moderator'].includes(requester.role);
  if (item.type === 'recipe') return t.ownerId === requester.id || staff;
  if (item.type === 'review') return t.userId === requester.id || staff;
  if (item.type === 'message') return t.senderId === requester.id || staff;
  if (item.type === 'photo') return requester.role === 'admin';
  if (item.type === 'user') return requester.role === 'admin' && t.id !== requester.id && t.role !== 'admin' && !isAdminEmail(t.email);
  return false;
}
async function createDeletionRequest(requester, rawItems, rawReason, idempotencyKey) {
  if (idempotencyKey) { const existing = deletionRequests().find((x) => x.idempotencyKey === idempotencyKey && x.requestedBy === requester.id); if (existing) return { status: 200, body: { ok: true, deletionRequested: true, requestId: existing.id, count: existing.items.length, idempotent: true } }; }
  const items = [...new Map((Array.isArray(rawItems) ? rawItems : []).slice(0, 50).map((x) => [x && x.type + ':' + x.id, { type: String(x && x.type || ''), id: String(x && x.id || ''), contentChoice: x && x.contentChoice === 'delete' ? 'delete' : 'anonymize' }])).values()];
  if (!items.length) return { status: 400, body: { error: 'deletion-items-required' } };
  for (const item of items) {
    if (!deletionTarget(item)) return { status: 404, body: { error: 'not-found', item } };
    if (!canRequestDeletion(requester, item)) return { status: 403, body: { error: 'forbidden', item } };
  }
  /* Suppression d'un profil : motif obligatoire AVANT le niveau 2.
     Il part dans l'e-mail de confirmation admin, dans l'e-mail à la
     personne après suppression, et dans l'historique (anonymisé après 30 jours, purgé après 6 mois). */
  const reason = cleanText(rawReason, 500);
  if (items.some((x) => x.type === 'user') && reason.length < 3) {
    return { status: 400, body: { error: 'deletion-reason-required', fields: ['reason'], message: 'Écris le motif de la suppression : il sera envoyé à la personne et gardé dans l’historique.' } };
  }
  const raw = token();
  const request = { id: token().slice(0, 12), tokenHash: hash(raw), reason: reason || null, items: items.map((x) => {
    const t = deletionTarget(x);
    // Instantané avant purge : de quoi écrire à la personne après.
    return x.type === 'user'
      ? { ...x, label: deletionLabel(x), reason, targetEmail: t.email, targetFirstName: t.firstName || '', targetName: [t.firstName, t.lastName].filter(Boolean).join(' '), targetLang: normalizeLang(t.lang) }
      : { ...x, label: deletionLabel(x) };
  }), requestedBy: requester.id, createdAt: new Date().toISOString(), expiresAt: Date.now() + 3600000, usedAt: null, status: 'requested', idempotencyKey: idempotencyKey || null, audit: [{ action: 'requested', by: requester.id, byRole: requester.role, at: new Date().toISOString() }] };
  const historyEntries = request.items.filter((x) => x.type === 'user').map((x) => ({
    id: request.id + ':' + x.id, requestId: request.id, type: 'user', userId: x.id,
    name: x.targetName, email: x.targetEmail, reason,
    requestedBy: requester.id, requestedByRole: requester.role, actorRole: requester.role, requestedAt: request.createdAt,
    status: 'requested', deletedAt: null, personEmailSent: null, audit: [{ action: 'requested', by: requester.id, byRole: requester.role, at: request.createdAt }],
  }));
  deletionRequests().push(request);
  deletionHistory().push(...historyEntries);
  if (!(await persistDeletionRequests()) || !(await persistDeletionHistory())) {
    deletionRequests().splice(deletionRequests().indexOf(request), 1);
    for (const entry of historyEntries) deletionHistory().splice(deletionHistory().indexOf(entry), 1);
    await persistDeletionRequests(); await persistDeletionHistory();
    return { status: 503, body: { error: 'persistence-failed' } };
  }
  const link = frontendUrl() + '/confirmation-suppression?token=' + encodeURIComponent(raw);
  const summary = request.items.map((x) => x.label).join(', ');
  const sent = await notifyAdmin({ type: 'deletion-confirmation', link, deletionSummary: summary, deletionReason: reason, createdAt: request.createdAt });
  if (!sent.sent) {
    deletionRequests().splice(deletionRequests().indexOf(request), 1); await persistDeletionRequests();
    for (const entry of historyEntries) deletionHistory().splice(deletionHistory().indexOf(entry), 1);
    await persistDeletionHistory();
    return { status: 503, body: { error: 'deletion-email-not-sent', message: 'E-mail de confirmation non envoyé : rien n’a été supprimé.' } };
  }
  console.info('[deletion] request created', { id: request.id, count: items.length, by: requester.id });
  return { status: 202, body: { ok: true, deletionRequested: true, requestId: request.id, count: items.length, emailSent: true, expiresInMinutes: 60, message: 'Demande envoyée par e-mail à l’administrateur. Rien n’est encore supprimé.' } };
}
async function executeDeletionItem(item) {
  const t = deletionTarget(item); if (!t) return { ...item, ok: false, error: 'already-gone' };
  if (item.type === 'recipe') {
    recipes.splice(recipes.indexOf(t), 1);
    for (let j = reviews.length - 1; j >= 0; j--) if (String(reviews[j].recipeId) === String(t.id)) { const [gone] = reviews.splice(j, 1); await store.deleteReview(gone); }
    for (let j = moderationQueue.length - 1; j >= 0; j--) if (String(moderationQueue[j].recipeId) === String(t.id)) moderationQueue.splice(j, 1);
    for (let j = translations.length - 1; j >= 0; j--) if (String(translations[j].recipeId) === String(t.id)) translations.splice(j, 1);
    await store.deleteTranslations(t.id); await store.deleteRecipe(t);
  } else if (item.type === 'review') { reviews.splice(reviews.indexOf(t), 1); await store.deleteReview(t); }
  else if (item.type === 'message') { t.text = ''; t.recipeId = null; t.recipeName = ''; t.recipeSlug = ''; t.moderationStatus = 'deleted'; t.deletedAt = new Date().toISOString(); await store.saveMessage(t); }
  else if (item.type === 'photo') {
    t.photo = null; t.photoHiddenUntil = null;
    for (let j = moderationQueue.length - 1; j >= 0; j--) if (moderationQueue[j].kind === 'profile-photo' && moderationQueue[j].ownerId === t.id && moderationQueue[j].status === 'pending') { moderationQueue[j].status = 'rejected'; await store.saveModerationItem(moderationQueue[j]); moderationQueue.splice(j, 1); }
    await store.saveUser(t); await notify(t.id, 'profile-photo-removed', {});
  } else if (item.type === 'user') { await purgeAccount(t, item.contentChoice === 'delete' ? 'delete' : 'anonymize'); }
  return { ...item, ok: true };
}
// Double clic / double retour Google : le même jeton, rejoué pendant
// 30 s, partage le même résultat. Aucun second compte, aucune seconde
// session, aucune notification/e-mail en double. Seul le hash du jeton
// est gardé en mémoire, jamais le jeton brut.
const googleAuthAttempts = new Map();
async function executeGoogleAuth(b, req) {
    const result = await verifyGoogleIdToken(b.idToken || b.credential || b.token);
    if (!result.configured) return { status: 501, body: { error: 'google-not-configured', googleConfigured: false } };
    if (!result.ok) return { status: 401, body: { error: result.error, googleConfigured: true } };
    const profile = result.profile;
    let user = users.get(profile.email);
    const isNewUser = !user;
    if (!isNewUser) {
      expireBan(user);
      if (isBanned(user)) return { status: 403, body: { error: 'profile-banned', moderationStatus: 'banned' } };
      if (user.googleSub && profile.sub && user.googleSub !== profile.sub) return { status: 409, body: { error: 'google-account-mismatch', googleConfigured: true } };
    }
    const wasUnverified = isNewUser || emailBlocked(user);
    const before = isNewUser ? null : { ...user };
    if (isNewUser) {
      const bootstrapAdmin = isAdminEmail(profile.email);
      user = { id: token().slice(0, 12), email: profile.email, firstName: profile.firstName, lastName: profile.lastName, role: bootstrapAdmin ? 'admin' : 'user', moderationStatus: 'pending', createdAt: new Date().toISOString(), passwordHash: null, verified: true, emailVerificationRequired: false, accountStatus: 'pending_admin_moderation', verifyTokenHash: null, verifyTokenHashes: [], verifyExpires: 0, verifyLastSentAt: 0, googleSub: profile.sub, lang: normalizeLang(b.lang) };
      users.set(profile.email, user);
    } else {
      user.googleSub = profile.sub; if (b.lang) user.lang = normalizeLang(b.lang); { user.verified = true; user.emailVerificationRequired = false; user.verifyTokenHash = null; user.verifyTokenHashes = []; user.verifyExpires = 0; }
      // verifyGoogleIdToken exige déjà email_verified=true côté Google :
      // cette preuve remplace le clic sur notre lien, sans contourner la
      // modération du profil (pending reste pending).
      
    }
    ensureBootstrapAdmin(user);
    user.accountStatus = accountStatusOf(user);
    const persisted = await store.saveUser(user);
    if (store.mode === 'postgres' && !persisted) {
      if (isNewUser) users.delete(profile.email); else Object.assign(user, before);
      return { status: 503, body: { error: 'persistence-failed', googleConfigured: true } };
    }
    if (isNewUser) await trackAudience('registration', user, { source: 'google' });
    if (wasUnverified) {
      await notify(user.id, 'account-verified', {});
      if (getAuthConfig().emailConfigured) await sendWelcomeEmail(user, process.env, fetch, emailTemplate('welcome', user.lang));
      if (user.moderationStatus === 'pending') await notifyAdmin({ type: 'profile-pending-approval', userId: user.id, email: user.email, firstName: user.firstName, lastName: user.lastName, createdAt: user.createdAt });
    }
    return { status: 200, body: { ...sessionPayload(await startSession(user, req, b.deviceHints, { alertOnNewDevice: !isNewUser, lang: b.lang }), user), isNewUser, googleConfigured: true, emailVerifiedByGoogle: wasUnverified } };
}
async function googleAuthOnce(b, req) {
  const rawToken = String(b.idToken || b.credential || b.token || '');
  if (!rawToken) return executeGoogleAuth(b, req);
  const key = hash(rawToken);
  const now = Date.now();
  for (const [k, attempt] of googleAuthAttempts) {
    if (attempt.expiresAt <= now) googleAuthAttempts.delete(k);
  }
  const existing = googleAuthAttempts.get(key);
  if (existing) {
    const outcome = await existing.promise;
    // Rejouer seulement une session encore vivante : après suppression
    // du compte ou déconnexion, le même jeton Google doit rouvrir une
    // vraie session immédiate, jamais l'ancienne réponse en cache.
    if (outcome.status !== 200) return outcome;
    const cachedUser = users.get(outcome.body?.user?.email);
    const cachedSessionAlive = cachedUser && outcome.body.token
      && sessionsOf(cachedUser).some((s) => s.tokenHash === hash(outcome.body.token) && s.expiresAt > Date.now());
    if (cachedSessionAlive) return outcome;
    googleAuthAttempts.delete(key);
  }
  if (rateLimited('google:' + req.socket.remoteAddress)) {
    return { status: 429, body: { error: 'rate-limited' } };
  }
  const promise = executeGoogleAuth(b, req).catch(() => ({
    status: 503,
    body: { error: 'persistence-failed', googleConfigured: true },
  }));
  googleAuthAttempts.set(key, { promise, expiresAt: now + 30000 });
  return promise;
}
const server = http.createServer(async (req, res) => { currentReq = req; try { await ready;
  if (req.method === 'OPTIONS') return send(res, 204, {});
  const url = new URL(req.url, 'http://localhost');
  const b = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) ? await body(req) : {};
  if (url.pathname === '/deletions/confirm' && req.method === 'GET') {
    const raw = String(url.searchParams.get('token') || '');
    const request = raw ? deletionRequests().find((x) => x.tokenHash === hash(raw)) : null;
    if (!request || request.usedAt || request.expiresAt <= Date.now()) return send(res, 400, { error: 'deletion-link-invalid' });
    return send(res, 200, { ok: true, items: request.items, count: request.items.length, reason: request.reason || null, expiresAt: new Date(request.expiresAt).toISOString() });
  }
  if (url.pathname === '/deletions/confirm' && req.method === 'POST') {
    if (rateLimited('deletion-confirm:' + req.socket.remoteAddress)) return send(res, 429, { error: 'rate-limited' });
    const raw = String(b.token || '');
    const request = raw ? deletionRequests().find((x) => x.tokenHash === hash(raw)) : null;
    if (!request || request.usedAt || request.expiresAt <= Date.now()) return send(res, 400, { error: 'deletion-link-invalid' });
    if (String(b.confirmation || '') !== 'SUPPRIMER') return send(res, 400, { error: 'confirmation-required', fields: ['confirmation'] });
    const admin = [...users.values()].find((u) => u.role === 'admin' && isAdminEmail(u.email)) || [...users.values()].find((u) => u.role === 'admin');
    if (!admin || !admin.passwordHash || !verifyPassword(b.password || '', admin.passwordHash)) return send(res, 401, { error: 'invalid-password', fields: ['password'] });
    request.usedAt = new Date().toISOString(); request.tokenHash = null; request.status = 'confirmed'; (request.audit = request.audit || []).push({ action: 'confirmed', by: admin.id, byRole: admin.role, at: request.usedAt });
    if (!(await persistDeletionRequests())) return send(res, 503, { error: 'persistence-failed' });
    const itemsSnapshot = [...request.items]; // la purge peut vider la demande en cours
    const results = [];
    for (const item of itemsSnapshot) results.push(await executeDeletionItem(item));
    /* Profil supprimé : trace à jour + e-mail à la
       personne avec le motif, dans sa langue, même design. */
    let historyChanged = false;
    for (let i = 0; i < itemsSnapshot.length; i++) {
      const item = itemsSnapshot[i];
      if (item.type !== 'user' || !results[i].ok) continue;
      const entry = deletionHistory().find((x) => x.requestId === request.id && x.userId === item.id);
      const person = { email: item.targetEmail, firstName: item.targetFirstName || '', lang: item.targetLang || 'fr' };
      const personEmailSent = person.email
        ? await sendTemplateEmail(person, 'deleted', emailTemplate('profileDeleted', person.lang), { reason: item.reason || request.reason || '', link: frontendUrl() + '/?lang=' + normalizeLang(person.lang) })
        : false;
      if (entry) { entry.status = 'deleted'; entry.deletedAt = new Date().toISOString(); entry.personEmailSent = personEmailSent; (entry.audit = entry.audit || []).push({ action: 'deleted', by: admin.id, byRole: admin.role, at: entry.deletedAt }); entry.actorRole = admin.role; historyChanged = true; }
    }
    if (historyChanged) await persistDeletionHistory();
    console.info('[deletion] confirmed', { id: request.id, count: results.filter((x) => x.ok).length });
    return send(res, 200, { ok: true, deleted: results.filter((x) => x.ok).length, results });
  }
  if (url.pathname === '/audience/events' && req.method === 'POST') {
    if (!CLIENT_EVENT_TYPES.includes(b.type)) return send(res, 400, { error: 'invalid-event' });
    if (b.type === 'partner_click' && !PARTNER_ACTIONS.includes(b.action)) return send(res, 400, { error: 'invalid-action' });
    const partnerEvent = String(b.type).startsWith('partner_') || b.type === 'where_to_find_viewed';
    // « Où trouver » affiche plusieurs boutiques d'un coup : un seul envoi.
    const partnerIds = partnerEvent ? [...new Set((b.type === 'where_to_find_viewed' && Array.isArray(b.partnerIds) ? b.partnerIds : [b.partnerId]).map(cleanId).filter(Boolean))].slice(0, 20) : [undefined];
    if (!partnerIds.length) return send(res, 400, { error: 'partner-required' });
    // Seules les boutiques publiées comptent : aucun chiffre inventé.
    if (partnerEvent && !partnerIds.every((id) => partnerShops().some((shop) => shop.id === id && isPublic(shop)))) return send(res, 400, { error: 'unknown-partner' });
    const viewer = auth(req);
    const verdict = classifyAudienceClient({
      userAgent: req.headers['user-agent'], origin: req.headers.origin,
      acceptLanguage: req.headers['accept-language'], secFetchSite: req.headers['sec-fetch-site'],
      authenticated: Boolean(viewer), allowedOrigin: allowedOrigins.has(req.headers.origin),
    });
    // Empreinte éphémère hachée en mémoire seulement : ni IP ni
    // User-Agent ne sont conservés ou journalisés.
    const ephemeral = crypto.createHash('sha256').update(audienceSalt + '|' + (req.socket.remoteAddress || '') + '|' + (req.headers['user-agent'] || '')).digest('hex').slice(0, 24);
    const key = viewer ? 'member:' + viewer.id : 'anon:' + ephemeral;
    if (rateLimited('audience:' + key)) return send(res, 429, { error: 'rate-limited' });
    // Après redémarrage, un membre ne recompte pas la même ouverture
    // dans la fenêtre courte grâce aux événements déjà persistés.
    const windowMs = b.type === 'recipe_opened' ? 30 * 60000 : 2 * 60000;
    let counted = false, duplicate = false, quarantined = false;
    for (const partnerId of partnerIds) {
      const persistedDuplicate = Boolean(viewer) && audienceEvents.some((e) => e.type === b.type
        && String(e.actorId || '') === String(viewer.id)
        && String(e.subjectId || '') === String(b.subjectId || '')
        && String(e.partnerId || '') === String(partnerId || '')
        && String(e.data?.source || '') === String(b.source || '')
        && Date.now() - Date.parse(e.createdAt) < windowMs);
      if (persistedDuplicate) { duplicate = true; continue; }
      const decision = audienceGuard({ key, type: b.type, subjectId: b.subjectId, partnerId, source: b.source, ...verdict });
      if (decision.action === 'reject' || decision.action === 'duplicate') { duplicate = duplicate || decision.action === 'duplicate'; continue; }
      counted = true; quarantined = quarantined || decision.action === 'quarantine';
      await trackAudience(b.type, viewer, {
        subjectId: b.subjectId, partnerId, action: b.action, source: b.source,
        classification: verdict.classification === 'human' ? 'human' : 'suspect',
        quarantined: decision.action === 'quarantine',
      });
    }
    if (!counted) return send(res, 202, { ok: true, ignored: true, duplicate });
    return send(res, 202, { ok: true, quarantined });
  }
  if (url.pathname === '/health') return send(res, 200, { ok: true, recipes: recipes.length, persistence: store.mode, databaseConfigured: Boolean(process.env.DATABASE_URL), persistenceError: Boolean(store.lastError) });
  if (url.pathname === '/contact' && req.method === 'POST') {
    const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
    const name = String(b.name || '').trim().slice(0, 80);
    const email = normalizeEmail(b.email);
    const message = String(b.message || '').trim().slice(0, 3000);
    const fields = [...(name.length < 2 ? ['name'] : []), ...(!validEmail(email) ? ['email'] : []), ...(message.length < 10 ? ['message'] : [])];
    if (fields.length) return send(res, 400, { error: 'invalid-fields', fields });
    if (String(b.website || '').trim()) return send(res, 200, { ok: true });
    if ((message.match(/https?:\/\//gi) || []).length > 3) return send(res, 400, { error: 'too-many-links', fields: ['message'] });
    const recent = (state.contactMessages || []).filter((x) => Date.now() - Date.parse(x.createdAt || 0) < 600000 && (x.ip === ip || x.email === email));
    if (recent.length >= 3 || rateLimited('contact:' + ip + ':' + email)) return send(res, 429, { error: 'rate-limited' });
    const entry = { id: token().slice(0, 16), name, email, message, lang: normalizeLang(b.lang), ip, createdAt: new Date().toISOString(), emailSent: false };
    entry.emailSent = await sendContactEmail(entry);
    state.contactMessages = [entry, ...(state.contactMessages || [])].slice(0, 200);
    const persisted = await store.saveSetting('contact-messages', state.contactMessages);
    if (!entry.emailSent && store.mode === 'postgres' && !persisted) {
      state.contactMessages = state.contactMessages.filter((x) => x.id !== entry.id);
      return send(res, 503, { error: 'contact-unavailable' });
    }
    return send(res, 201, { ok: true, emailSent: entry.emailSent, stored: persisted || store.mode !== 'postgres' });
  }
  if (url.pathname === '/shops' && req.method === 'GET') return send(res, 200, { shops: partnerShops().filter(isAdminViewer(auth(req)) ? located : isPublic).map(publicShop) });
  if (url.pathname === '/site-content' && req.method === 'GET') return send(res, 200, { content: siteContent(), customized: Boolean(state.siteContent) });
  if (url.pathname === '/auth/config' && req.method === 'GET') return send(res, 200, { ...getAuthConfig(), persistence: store.mode });
  if (url.pathname === '/auth/register' && req.method === 'POST') {
    if (rateLimited('register:' + req.socket.remoteAddress)) return send(res, 429, { error: 'rate-limited' });
    const email = normalizeEmail(b.email);
    const invalidFields = [...(!validEmail(email) ? ['email'] : []), ...(!b.password || String(b.password).length < 8 ? ['password'] : [])]; if (invalidFields.length) return send(res, 400, { error: 'invalid-fields', fields: invalidFields }); if (users.has(email)) return send(res, 409, { error: 'email-already-used', fields: ['email'] });
    const captcha = await verifyRecaptcha(b.recaptchaToken || b.captchaToken || b['g-recaptcha-response'], req.socket.remoteAddress);
    if (!captcha.ok) return send(res, 400, { error: captcha.error, recaptchaConfigured: true });
    const bootstrapAdmin = isAdminEmail(email);
    if (!getAuthConfig().emailConfigured) return send(res, 503, { error: 'email-verification-unavailable', message: 'Vérifie ton e-mail', accountStatus: 'pending_email_verification', emailVerificationRequired: true, emailConfigured: false, verificationEmailSent: false });
    const user = { id: token().slice(0, 12), email, firstName: String(b.firstName || '').slice(0, 60), lastName: String(b.lastName || '').slice(0, 60), role: bootstrapAdmin ? 'admin' : 'user', moderationStatus: 'pending', createdAt: new Date().toISOString(), passwordHash: hashPassword(b.password), verified: false, emailVerificationRequired: true, accountStatus: 'pending_email_verification', verifyTokenHash: null, verifyExpires: 0, verifyLastSentAt: 0, lang: normalizeLang(b.lang) };
    users.set(email, user);
    const verification = await issueVerification(user);
    const admin = { sent: false, channel: null }; // modération notifiée seulement après vérification e-mail
    await trackAudience('registration', user, { source: 'email' });
    return send(res, 201, { ok: true, message: 'Vérifie ton e-mail', accountStatus: accountStatusOf(user), role: user.role, moderationStatus: user.moderationStatus, verificationEmailSent: verification.sent, emailVerificationRequired: verification.required, emailConfigured: verification.configured, recaptchaConfigured: captcha.configured, adminNotified: admin.sent, adminNotificationChannel: admin.channel });
  }
  if (url.pathname === '/auth/verify-email' && (req.method === 'GET' || req.method === 'POST')) { const raw = url.searchParams.get('token') || b.token || ''; const h = raw ? hash(raw) : ''; const u = raw ? [...users.values()].find((x) => x.verifyExpires > Date.now() && (x.verifyTokenHash === h || (Array.isArray(x.verifyTokenHashes) && x.verifyTokenHashes.includes(h)))) : null; if (!u) return send(res, 400, { error: 'invalid-token' }); if (u.verified) return send(res, 200, { ok: true, verified: true, alreadyVerified: true, role: u.role, accountStatus: accountStatusOf(u), moderationStatus: u.moderationStatus }); const before = { verified: u.verified, emailVerificationRequired: u.emailVerificationRequired, role: u.role, moderationStatus: u.moderationStatus, accountStatus: u.accountStatus }; u.verified = true; u.emailVerificationRequired = false; ensureBootstrapAdmin(u); u.accountStatus = accountStatusOf(u); const persisted = await store.saveUser(u); if (store.mode === 'postgres' && !persisted) { Object.assign(u, before); return send(res, 503, { error: 'persistence-failed', message: 'Confirmation non enregistrée, réessaie le même lien.' }); } await notify(u.id, 'account-verified', {}); if (getAuthConfig().emailConfigured) await sendWelcomeEmail(u, process.env, fetch, emailTemplate('welcome', u.lang)); if (u.moderationStatus === 'pending') await notifyAdmin({ type: 'profile-pending-approval', userId: u.id, email: u.email, firstName: u.firstName, lastName: u.lastName, createdAt: u.createdAt }); const session = isBanned(u) ? null : sessionPayload(await startSession(u, req, b.deviceHints, { alertOnNewDevice: false }), u); return send(res, 200, { ok: true, verified: true, role: u.role, accountStatus: accountStatusOf(u), moderationStatus: u.moderationStatus, ...(session || {}) }); } // session immédiate: compléter son profil, communauté toujours bloquée tant que pending
  if (url.pathname === '/auth/resend-verification' && req.method === 'POST') { if (rateLimited('resend:' + req.socket.remoteAddress)) return send(res, 429, { error: 'rate-limited', cooldownSeconds: 60 }); const cfg = getAuthConfig(); const u = users.get(normalizeEmail(b.email)); let sent = false; let cooldownSeconds = 0; if (u && b.lang) u.lang = normalizeLang(b.lang); if (u && emailBlocked(u)) { const wait = 60000 - (Date.now() - (u.verifyLastSentAt || 0)); if (wait > 0) cooldownSeconds = Math.ceil(wait / 1000); else sent = (await issueVerification(u)).sent; } return send(res, 200, { ok: true, message: 'Vérifie ton e-mail', verificationEmailSent: sent, cooldownSeconds, emailConfigured: cfg.emailConfigured, emailVerificationRequired: true }); }
  if (url.pathname === '/auth/forgot-password' && req.method === 'POST') { if (rateLimited('forgot:' + req.socket.remoteAddress)) return send(res, 429, { error: 'rate-limited' }); const cfg = getAuthConfig(); const u = users.get(normalizeEmail(b.email)); let sent = false; if (u) { if (b.lang) u.lang = normalizeLang(b.lang); const raw = token(); u.resetTokenHash = hash(raw); u.resetExpires = Date.now() + 3600000; u.resetLastSentAt = Date.now(); sent = cfg.emailConfigured ? await sendPasswordResetEmail(u, raw, process.env, fetch, emailTemplate('reset', u.lang)) : false; if (!sent) await notifyAdmin({ type: 'password-reset-no-email', userId: u.id, email: u.email, firstName: u.firstName, lastName: u.lastName }); await store.saveUser(u); } return send(res, 200, { ok: true, emailConfigured: cfg.emailConfigured }); }
  if (url.pathname === '/auth/reset-password' && req.method === 'POST') { if (rateLimited('reset:' + req.socket.remoteAddress)) return send(res, 429, { error: 'rate-limited' }); const raw = String(b.token || ''); const u = raw ? [...users.values()].find((x) => x.resetTokenHash && x.resetTokenHash === hash(raw) && x.resetExpires > Date.now()) : null; if (!u || !b.password || String(b.password).length < 8) return send(res, 400, { error: 'invalid-token-or-password' }); u.passwordHash = hashPassword(b.password); u.resetTokenHash = null; u.resetExpires = 0; u.sessions = []; u.sessionTokenHash = null; if (b.lang) u.lang = normalizeLang(b.lang); await store.saveUser(u); const confirmationEmailSent = getAuthConfig().emailConfigured ? await sendPasswordChangedEmail(u) : false; return send(res, 200, { ok: true, confirmationEmailSent }); }
  if (url.pathname === '/auth/login' && req.method === 'POST') { const u = users.get(normalizeEmail(b.email)); if (rateLimited('login:' + req.socket.remoteAddress + ':' + normalizeEmail(b.email))) return send(res, 429, { error: 'rate-limited' }); if (u && !u.passwordHash && u.googleSub) return send(res, 409, { error: 'google-account-no-password', googleAccount: true, canSetPassword: true });
    if (!u || !verifyPassword(b.password || '', u.passwordHash)) return send(res, 401, { error: 'invalid-login' }); expireBan(u); if (isBanned(u)) return send(res, 403, { error: 'profile-banned', moderationStatus: 'banned', bannedUntil: u.bannedUntil || null, banReason: u.banReason || '' }); if (emailBlocked(u)) return send(res, 403, emailVerificationRefusal()); ensureBootstrapAdmin(u); return send(res, 200, sessionPayload(await startSession(u, req, b.deviceHints, { alertOnNewDevice: true, lang: b.lang }), u)); }
  if (url.pathname === '/auth/google' && req.method === 'POST') {
    const outcome = await googleAuthOnce(b, req);
    return send(res, outcome.status, outcome.body);
  }
  if (url.pathname === '/auth/session' && req.method === 'GET') { const state = authState(req); if (!state.user) return send(res, 401, { error: state.expired ? 'session-expired' : 'auth-required' }); if (isBanned(state.user)) return send(res, 403, { error: 'profile-banned', moderationStatus: 'banned' }); if (emailBlocked(state.user)) return send(res, 403, emailVerificationRefusal()); return send(res, 200, { ok: true, expiresAt: new Date(state.session.expiresAt).toISOString(), sessionTtlHours: state.user.role === 'admin' ? null : 4, sessionNeverExpires: state.user.role === 'admin', user: { id: state.user.id, email: state.user.email, role: state.user.role, moderationStatus: state.user.moderationStatus, profilePaused: isPaused(state.user), accountStatus: accountStatusOf(state.user), verified: state.user.verified === true } }); }
  if (url.pathname === '/auth/logout' && req.method === 'POST') { const state = authState(req); if (state.user) { const h = hash((req.headers.authorization || '').replace('Bearer ', '')); clearPresenceForSession(state.user, state.session?.id); state.user.sessions = sessionsOf(state.user).filter((x) => x.tokenHash !== h); if (state.user.sessionTokenHash === h) state.user.sessionTokenHash = null; await store.saveUser(state.user); } return send(res, 200, { ok: true }); }
  // Présence temps réel : heartbeat client 25 s, fermeture onglet,
  // lecture légère pour communauté/conversations/profil (polling 15 s).
  if (url.pathname === '/presence/heartbeat' && req.method === 'POST') { const state = authState(req); if (!state.user) return send(res, 401, { error: state.expired ? 'session-expired' : 'auth-required' }); const now = presenceHeartbeat(state.user, state.session, b.tabId, req, b.deviceHints); enrichSessionLocation(state.user, state.session, req).catch(() => {}); return send(res, 200, { ok: true, online: isOnline(state.user, now), hideOnline: state.user.hideOnline === true, serverTime: now, ttlMs: PRESENCE_TTL_MS }); }
  if (url.pathname === '/presence/offline' && req.method === 'POST') { const state = authState(req); if (!state.user) return send(res, 401, { error: state.expired ? 'session-expired' : 'auth-required' }); presenceOffline(state.user, state.session, b.tabId); return send(res, 200, { ok: true, online: isOnline(state.user) }); }
  if (url.pathname === '/presence' && req.method === 'GET') { const viewer = auth(req); const now = Date.now(); const list = [...users.values()].filter((u) => u.id && u.role !== 'admin' && (!u.isTestProfile || isAdminViewer(viewer) || viewer?.isTestProfile === true || u.id === viewer?.id) && (isProfileVisible(u) || (viewer && u.id === viewer.id))).map((u) => ({ id: u.id, name: senderDisplayName(u), online: isOnline(u, now) })); return send(res, 200, { ok: true, serverTime: now, ttlMs: PRESENCE_TTL_MS, presence: list }); }
  // Paramètres de connexion : appareils connectés du membre lui-même.
  // Révocation vérifiée : écriture base confirmée avant de répondre ok,
  // sinon rollback + 503 (jamais un faux « déconnecté »).
  const sessionsMatch = url.pathname.match(/^\/auth\/sessions(?:\/([^/]+))?$/);
  if (sessionsMatch && (req.method === 'GET' || req.method === 'DELETE' || req.method === 'POST')) {
    const state = authState(req);
    if (!state.user) return send(res, 401, { error: state.expired ? 'session-expired' : 'auth-required' });
    if (isBanned(state.user)) return send(res, 403, { error: 'profile-banned', moderationStatus: 'banned' });
    if (emailBlocked(state.user)) return send(res, 403, emailVerificationRefusal());
    const user = state.user; const now = Date.now();
    const before = sessionsOf(user).map((x) => ({ ...x })); const beforeHash = user.sessionTokenHash;
    user.sessions = sessionsOf(user).filter((x) => x.expiresAt > now).slice(-10);
    const idsChanged = ensureSessionIds(user);
    // Nettoyage à la lecture : anciennes sessions inconnues inactives.
    const cleanedUnknownSessions = req.method === 'GET' && !sessionsMatch[1]
      ? pruneInactiveUnknownSessions(user, state.session, now) : 0;
    const list = () => groupedSessions(user, state.session, now);
    const persist = async () => { const ok = await store.saveUser(user); if (store.mode === 'postgres' && !ok) { user.sessions = before; user.sessionTokenHash = beforeHash; return false; } return true; };
    if (req.method === 'GET' && !sessionsMatch[1]) { await enrichSessionLocation(user, state.session, req); if (idsChanged || cleanedUnknownSessions) await persist(); const sessions = list(); return send(res, 200, { ok: true, count: sessions.length, sessionCount: user.sessions.length, cleanedUnknownSessions, sessions }); }
    if (req.method === 'POST' && sessionsMatch[1] === 'revoke-others') {
      // Garde tout le groupe de l'appareil courant, révoque les autres groupes.
      const currentKey = sessionGroupKey(state.session);
      const removed = user.sessions.filter((x) => sessionGroupKey(x) !== currentKey);
      user.sessions = user.sessions.filter((x) => sessionGroupKey(x) === currentKey);
      for (const x of removed) clearPresenceForSession(user, x.id);
      if (removed.some((x) => x.tokenHash === user.sessionTokenHash)) user.sessionTokenHash = state.session.tokenHash;
      if (!(await persist())) return send(res, 503, { error: 'persistence-failed' });
      const sessions = list(); return send(res, 200, { ok: true, revoked: removed.length, count: sessions.length, sessionCount: user.sessions.length, sessions });
    }
    if (req.method === 'DELETE' && sessionsMatch[1]) {
      const target = user.sessions.find((x) => x.id === sessionsMatch[1]);
      if (!target) return send(res, 404, { error: 'session-not-found' });
      // Déconnexion du groupe entier : toutes les sessions doublées de
      // cet appareil sont révoquées, pas seulement la ligne affichée.
      const targetKey = sessionGroupKey(target);
      const group = user.sessions.filter((x) => sessionGroupKey(x) === targetKey);
      if (group.includes(state.session)) return send(res, 400, { error: 'cannot-revoke-current-session' });
      user.sessions = user.sessions.filter((x) => sessionGroupKey(x) !== targetKey);
      for (const x of group) clearPresenceForSession(user, x.id);
      if (group.some((x) => x.tokenHash === user.sessionTokenHash)) user.sessionTokenHash = state.session.tokenHash;
      if (!(await persist())) return send(res, 503, { error: 'persistence-failed' });
      const sessions = list(); return send(res, 200, { ok: true, revoked: group.length, count: sessions.length, sessionCount: user.sessions.length, sessions });
    }
    return send(res, 404, { error: 'not-found' });
  }
  if (url.pathname === '/recipes' && req.method === 'GET') { const viewer = auth(req); const admin = isAdminViewer(viewer); return send(res, 200, recipes.filter((r) => admin || isRecipePublic(r) || (viewer && r.ownerId === viewer.id)).filter((r) => admin || !viewer || !r.ownerId || !eitherBlocked(viewer, userById(r.ownerId))).map((r) => recipeForViewer(r, viewer))); }

  // Traduction recette membre : original jamais écrasé, traduction séparée
  // mise en cache (Neon). Sans provider gratuit configuré : 501 honnête.
  const translateMatch = url.pathname.match(/^\/recipes\/([^/]+)\/translate(\/report)?$/);
  if (translateMatch && req.method === 'POST') {
    const recipe = recipes.find((r) => String(r.id) === translateMatch[1]);
    if (!recipe || !isRecipePublic(recipe)) return send(res, 404, { error: 'not-found' });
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
      await notifyAdmin({ type: 'translation-report', queueId: item.id, recipeId: String(recipe.id), recipeName: recipe.name || recipe.title || '', targetLang, reports: cached.reports, createdAt: item.createdAt });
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

  const publicComments = url.pathname.match(/^\/recipes\/([^/]+)\/(comments|reviews)$/);
  if (publicComments && req.method === 'GET') {
    const recipe = recipes.find((r) => String(r.id) === publicComments[1]);
    const viewer = auth(req); const admin = isAdminViewer(viewer);
    if (!recipe || (!admin && !isRecipePublic(recipe))) return send(res, 404, { error: 'not-found' });
    const list = reviews
      .filter((r) => r.kind !== 'rating' && String(r.recipeId) === String(recipe.id) && (admin || ((r.moderationStatus || 'approved') === 'approved' && !isBanned(userById(r.userId)) && !isPaused(userById(r.userId)) && !audienceExcludedUser(userById(r.userId)) && userById(r.userId)?.moderationStatus !== 'rejected' && !(viewer && eitherBlocked(viewer, userById(r.userId))))))
      .sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')))
      .map(publicComment);
    return send(res, 200, list);
  }
  if (url.pathname === '/community/profiles' && req.method === 'GET') {
    const viewer = auth(req); const adminViewer = isAdminViewer(viewer);
    // Liste publique Communauté : seuls les profils visibles (approuvés,
    // e-mail vérifié, bio >= 30, spécialité, non pausés/bannis), même pour
    // l'admin — la modération des profils en attente vit dans Admin > Membres.
    // Le compteur total ne compte donc que des profils affichables.
    let list = [...users.values()].filter((u) => u.role !== 'admin').filter((u) => !u.isTestProfile || adminViewer || viewer?.isTestProfile === true || u.id === viewer?.id).filter((u) => isProfileVisible(u)).filter((u) => !viewer || adminViewer || u.id === viewer.id || !eitherBlocked(viewer, u));
    const paged = url.searchParams.has('limit') || url.searchParams.has('offset') || url.searchParams.has('q');
    if (!paged) return send(res, 200, list.map(publicProfile));
    const fold = (x) => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const q = fold(url.searchParams.get('q')).trim();
    if (q) list = list.filter((u) => fold([u.firstName, u.lastName, (u.specialties || []).join(' '), u.bio].join(' ')).includes(q));
    list.sort((a, b) => fold([a.firstName, a.lastName].join(' ')).localeCompare(fold([b.firstName, b.lastName].join(' '))));
    const total = list.length;
    const limit = Math.min(50, Math.max(1, parseInt(url.searchParams.get('limit') || '20', 10) || 20));
    const offset = Math.max(0, parseInt(url.searchParams.get('offset') || '0', 10) || 0);
    return send(res, 200, { profiles: list.slice(offset, offset + limit).map(publicProfile), total, limit, offset, hasMore: offset + limit < total });
  }
  if (url.pathname.startsWith('/admin/')) {
    const session = auth(req);
    // Aucun code d'accès admin : session admin/modérateur approuvée seulement.
    const isAdminUser = !!(session && !emailBlocked(session) && session.role === 'admin' && session.moderationStatus === 'approved');
    const isModerator = !emailBlocked(session) && (isAdminUser || !!(session && session.role === 'moderator' && session.moderationStatus === 'approved'));
    if (url.pathname === '/admin/audience' && req.method === 'GET') { if (!isAdminUser) return send(res, 403, { error: 'admin-required' }); const excluded = excludedAudienceIds(); return send(res, 200, summarizeAudience(audienceEvents, Date.now(), excluded.actorIds, excluded.subjectIds)); }
    const shopMatch = url.pathname.match(/^\/admin\/shops(?:\/([^/]+))?$/);
    if (shopMatch) {
      if (!isAdminUser) return send(res, 403, { error: 'admin-required' });
      const shopId = cleanId(decodeURIComponent(shopMatch[1] || ''));
      const list = partnerShops();
      const saveShops = async (next) => {
        const before = state.partnerShops; state.partnerShops = next;
        const persisted = await store.saveSetting('partner-shops', next);
        if (store.mode === 'postgres' && !persisted) { state.partnerShops = before; return false; }
        return true;
      };
      if (!shopMatch[1] && req.method === 'GET') return send(res, 200, { shops: list });
      const current = shopId ? list.find((shop) => shop.id === shopId) : null;
      if (shopMatch[1] && !current) return send(res, 404, { error: 'shop-not-found' });
      if ((!shopMatch[1] && req.method === 'POST') || (current && req.method === 'PUT')) {
        if (!current && list.length >= 500) return send(res, 400, { error: 'too-many-shops' });
        const v = validateShop(b);
        if (!v.ok) return send(res, 400, { error: 'invalid-shop', fields: v.errors });
        const shop = { ...v.shop, id: current ? current.id : 'shop-' + token().slice(0, 12), updatedAt: new Date().toISOString() };
        const saved = await saveShops(current ? list.map((x) => (x.id === shop.id ? shop : x)) : [...list, shop]);
        return saved ? send(res, current ? 200 : 201, { ok: true, shop }) : send(res, 503, { error: 'persistence-failed' });
      }
      if (current && req.method === 'DELETE') return await saveShops(list.filter((x) => x.id !== current.id)) ? send(res, 200, { ok: true }) : send(res, 503, { error: 'persistence-failed' });
      return send(res, 404, { error: 'not-found' });
    }
    // Remise à zéro Audience demandée explicitement : admin seulement +
    // confirmation forte. Supprime les événements actuels (tests ouverts/
    // partages compris) ; les actions futures repartent de zéro.
    if (url.pathname === '/admin/audience/reset' && req.method === 'POST') {
      if (!isAdminUser) return send(res, 403, { error: 'admin-required' });
      if (b.confirmation !== 'RESET AUDIENCE') return send(res, 400, { error: 'strong-confirmation-required', fields: ['confirmation'] });
      const deletedEvents = audienceEvents.length;
      const persisted = await store.deleteAllAudienceEvents();
      if (store.mode === 'postgres' && !persisted) return send(res, 503, { error: 'persistence-failed' });
      audienceEvents.length = 0;
      audienceGuard.reset();
      const excluded = excludedAudienceIds();
      console.info('[admin] audience reset to zero', { deletedEvents, by: session.id });
      return send(res, 200, { ok: true, deletedEvents, audience: summarizeAudience(audienceEvents, Date.now(), excluded.actorIds, excluded.subjectIds) });
    }
    if (!isModerator) return send(res, session ? 403 : 401, { error: 'moderator-or-admin-required' });
    if (url.pathname === '/admin/contact-messages' && req.method === 'GET') {
      if (!isAdminUser) return send(res, 403, { error: 'admin-required' });
      return send(res, 200, { messages: (state.contactMessages || []).map(({ ip, ...message }) => message) });
    }
    // Recettes admin : modification en lot + export/import JSON.
    // Admin seulement, aperçu sans écriture, application transactionnelle.
    if (url.pathname.startsWith('/admin/recipes/') && !url.pathname.endsWith('/test-delete') && req.method === 'POST') {
      if (!isAdminUser) return send(res, 403, { error: 'admin-required' });
      const action = url.pathname.slice('/admin/recipes/'.length);
      let prepared;
      if (action === 'export') {
        const ids = Array.isArray(b.ids) ? b.ids.map(String) : [];
        if (!ids.length || ids.length > 50 || new Set(ids).size !== ids.length) return send(res, 400, { error: 'invalid-recipe-ids', fields: ['ids'] });
        const found = ids.map((id) => recipes.find((r) => String(r.id) === id));
        const unknownIds = ids.filter((id, i) => !found[i]);
        if (unknownIds.length) return send(res, 400, { error: 'unknown-recipe-ids', fields: ['ids'], unknownIds });
        return send(res, 200, { schema: 'chefcompass-recipes-v1', exportedAt: new Date().toISOString(), recipes: found.map(exportRecipe) });
      }
      if (action === 'bulk-preview' || action === 'bulk-apply') prepared = prepareBulk(recipes, b.ids, b.patch);
      else if (action === 'import-preview' || action === 'import-apply') prepared = prepareImport(recipes, b.payload);
      else return send(res, 404, { error: 'not-found' });
      if (prepared.error) return send(res, 400, prepared);
      const journal = { action, at: new Date().toISOString(), changedCount: prepared.changedCount, unchangedCount: prepared.unchangedCount, changes: prepared.changes };
      if (action.endsWith('-preview')) return send(res, 200, { ok: true, preview: true, ...journal });
      const persisted = await store.saveRecipes(prepared.updated);
      if (!persisted) return send(res, 503, { error: 'persistence-failed', message: 'Nothing was changed.' });
      for (const next of prepared.updated) {
        const index = recipes.findIndex((r) => String(r.id) === String(next.id));
        if (index >= 0) recipes[index] = next;
      }
      console.info('[admin] recipes bulk/import', { action, changedCount: journal.changedCount, unchangedCount: journal.unchangedCount, ids: journal.changes.map((c) => c.id) });
      return send(res, 200, { ok: true, applied: true, ...journal });
    }
    const roleMatch = url.pathname.match(/^\/admin\/users\/([^/]+)\/role$/);
    if (roleMatch && req.method === 'PATCH') { if (!isAdminUser) return send(res, 403, { error: 'admin-required' }); const target = [...users.values()].find((x) => x.id === roleMatch[1]); if (!target) return send(res, 404, { error: 'not-found' }); if (!['user','moderator','admin'].includes(b.role)) return send(res, 400, { error: 'invalid-role' }); if (target.role === 'admin' && b.role !== 'admin' && isAdminEmail(target.email)) return send(res, 403, { error: 'cannot-demote-main-admin' }); if (session && target.id === session.id && b.role !== 'admin') return send(res, 400, { error: 'cannot-demote-self' }); target.role = b.role; if (b.role !== 'user') target.moderationStatus = 'approved'; await store.saveUser(target); return send(res, 200, { ...publicProfile(target), email: target.email, role: target.role }); }
    // Profil test (dépannage/débogage) : admin seulement, e-mail de test
    // réservé uniquement (example.com, .test, .invalid, .example) pour ne
    // jamais contourner la vérification e-mail d'un vrai utilisateur.
    // Aucun e-mail envoyé, compte marqué isTestProfile, en attente de
    // modération : toujours approuvé/visible (marqué TEST), jamais refusé.
    if (url.pathname === '/admin/test-profile' && req.method === 'POST') {
      if (!isAdminUser) return send(res, 403, { error: 'admin-required' });
      const email = normalizeEmail(b.email);
      const domain = email.split('@')[1] || '';
      const testDomain = ['example.com', 'example.org', 'example.net'].includes(domain) || /\.(test|invalid|example)$/.test(domain);
      const firstName = String(b.firstName || '').trim().slice(0, 60);
      if (!validEmail(email) || !testDomain || isAdminEmail(email)) return send(res, 400, { error: 'test-email-required', fields: ['email'] });
      if (!firstName || !b.password || String(b.password).length < 8) return send(res, 400, { error: 'invalid-fields', fields: [!firstName ? 'firstName' : 'password'] });
      if (users.has(email)) return send(res, 409, { error: 'email-already-used', fields: ['email'] });
      const specialty = String(b.specialty || '').trim().slice(0, 80);
      const user = { id: token().slice(0, 12), email, firstName, lastName: String(b.lastName || 'Test').trim().slice(0, 60) || 'Test', role: 'user', moderationStatus: 'approved', createdAt: new Date().toISOString(), passwordHash: hashPassword(b.password), verified: true, emailVerificationRequired: false, accountStatus: 'approved', verifyTokenHash: null, verifyExpires: 0, verifyLastSentAt: 0, lang: normalizeLang(b.lang), bio: String(b.bio || '').trim().slice(0, 500) || 'Profil de test Chefs’ Compass, créé par l’admin pour dépanner et tester le site.', specialties: specialty ? [specialty] : ['Cuisine de test'], isTestProfile: true, testProfileCreatedAt: new Date().toISOString(), testProfileCreatedBy: session.id };
      users.set(email, user);
      const persisted = await store.saveUser(user);
      if (store.mode === 'postgres' && !persisted) { users.delete(email); return send(res, 503, { error: 'persistence-failed' }); }
      console.info('[admin] test profile created', { id: user.id, email, moderationStatus: user.moderationStatus });
      return send(res, 201, { ok: true, id: user.id, email, isTestProfile: true, moderationStatus: user.moderationStatus, verificationEmailSent: false });
    }

    // Bascule TEST/réel d'un compte existant : admin seulement.
    // Marquer TEST exclut aussi les événements passés du compte, de ses
    // recettes et de ses discussions ; repasser réel ne les réactive pas.
    const testToggleMatch = url.pathname.match(/^\/admin\/users\/([^/]+)\/test-profile$/);
    if (testToggleMatch && (req.method === 'POST' || req.method === 'PATCH')) {
      if (!isAdminUser) return send(res, 403, { error: 'admin-required' });
      if (typeof b.isTestProfile !== 'boolean') return send(res, 400, { error: 'invalid-test-profile', fields: ['isTestProfile'] });
      const target = [...users.values()].find((x) => x.id === testToggleMatch[1]);
      if (!target) return send(res, 404, { error: 'not-found' });
      if (target.role === 'admin') return send(res, 403, { error: 'admin-already-excluded' });
      const before = { isTestProfile: target.isTestProfile, moderationStatus: target.moderationStatus, accountStatus: target.accountStatus, testProfileCreatedAt: target.testProfileCreatedAt, testProfileCreatedBy: target.testProfileCreatedBy, testProfileEndedAt: target.testProfileEndedAt, testProfileEndedBy: target.testProfileEndedBy };
      const ownedRecipes = recipes.filter((r) => r.ownerId === target.id);
      const beforeRecipes = ownedRecipes.map((r) => ({ recipe: r, isTestRecipe: r.isTestRecipe }));
      target.isTestProfile = b.isTestProfile;
      if (b.isTestProfile) {
        target.moderationStatus = 'approved';
        target.accountStatus = 'approved';
        target.testProfileCreatedAt = target.testProfileCreatedAt || new Date().toISOString();
        target.testProfileCreatedBy = session.id;
        delete target.testProfileEndedAt;
        delete target.testProfileEndedBy;
        for (const recipe of ownedRecipes) recipe.isTestRecipe = true;
      } else {
        target.testProfileEndedAt = new Date().toISOString();
        target.testProfileEndedBy = session.id;
      }
      let persisted = await store.saveUser(target);
      for (const recipe of ownedRecipes) persisted = (await store.saveRecipe(recipe)) && persisted;
      const subjectIds = audienceSubjectIdsForUser(target.id);
      if (b.isTestProfile) persisted = (await store.excludeAudienceEvents(target.id, subjectIds)) && persisted;
      if (store.mode === 'postgres' && !persisted) {
        Object.assign(target, before);
        for (const entry of beforeRecipes) entry.recipe.isTestRecipe = entry.isTestRecipe;
        await store.saveUser(target);
        for (const recipe of ownedRecipes) await store.saveRecipe(recipe);
        return send(res, 503, { error: 'persistence-failed' });
      }
      const excludedAudienceEvents = b.isTestProfile ? markExcluded(audienceEvents, target.id, subjectIds) : 0;
      console.info('[admin] test profile toggled', { id: target.id, isTestProfile: target.isTestProfile, excludedAudienceEvents, by: session.id });
      return send(res, 200, { ok: true, ...publicProfile(target), email: target.email, role: target.role, excludedAudienceEvents });
    }
    // Suppression directe d'une recette TEST seulement : jamais une vraie
    // recette, qui garde le parcours de suppression confirmé par e-mail.
    const testRecipeDeleteMatch = url.pathname.match(/^\/admin\/recipes\/([^/]+)\/test-delete$/);
    if (testRecipeDeleteMatch && req.method === 'POST') {
      if (!isAdminUser) return send(res, 403, { error: 'admin-required' });
      const recipe = recipes.find((r) => String(r.id) === testRecipeDeleteMatch[1]);
      if (!recipe) return send(res, 404, { error: 'not-found' });
      if (!isTestRecipe(recipe)) return send(res, 403, { error: 'test-recipe-required' });
      const affectedFavorites = [];
      for (const [uid, list] of favorites) {
        const kept = list.filter((id) => String(id) !== String(recipe.id));
        if (kept.length !== list.length) { favorites.set(uid, kept); affectedFavorites.push(uid); }
      }
      for (let i = audienceEvents.length - 1; i >= 0; i--) {
        if (String(audienceEvents[i].subjectId || '') === String(recipe.id)) audienceEvents.splice(i, 1);
      }
      await deleteNotificationsWhere((n) => String(n.recipeId || '') === String(recipe.id));
      const out = await executeDeletionItem({ type: 'recipe', id: String(recipe.id) });
      for (const uid of affectedFavorites) await store.saveFavorites(uid, favorites.get(uid) || []);
      await store.deleteAudienceEventsForSubject(recipe.id);
      console.info('[admin] test recipe deleted', { id: recipe.id, by: session.id });
      return send(res, 200, { ok: true, deleted: out.ok === true, id: recipe.id, isTestRecipe: true });
    }
    // Mot de passe oublié d'un profil TEST : admin seulement, comme sa
    // création (le modérateur ne peut pas créer de profil test, donc
    // aucun droit nouveau). Jamais un vrai profil, jamais un rôle
    // modérateur/admin. Le mot de passe temporaire n'est renvoyé qu'une
    // fois dans cette réponse ; seul son hash est stocké.
    const testPasswordResetMatch = url.pathname.match(/^\/admin\/users\/([^/]+)\/test-password-reset$/);
    if (testPasswordResetMatch && req.method === 'POST') {
      if (!isAdminUser) return send(res, 403, { error: 'admin-required' });
      if (rateLimited('test-password-reset:' + session.id)) return send(res, 429, { error: 'rate-limited' });
      const target = [...users.values()].find((x) => x.id === testPasswordResetMatch[1]);
      if (!target) return send(res, 404, { error: 'not-found' });
      if (target.isTestProfile !== true || target.role !== 'user') return send(res, 403, { error: 'test-profile-required' });
      const temporaryPassword = 'Test-' + crypto.randomBytes(12).toString('base64url') + '!7';
      const before = {
        passwordHash: target.passwordHash,
        sessions: target.sessions,
        sessionTokenHash: target.sessionTokenHash,
        resetTokenHash: target.resetTokenHash,
        resetExpires: target.resetExpires,
        testPasswordResets: target.testPasswordResets,
        lastTestPasswordResetAt: target.lastTestPasswordResetAt,
        lastTestPasswordResetBy: target.lastTestPasswordResetBy,
      };
      const sessionsInvalidated = sessionsOf(target).length;
      const at = new Date().toISOString();
      target.passwordHash = hashPassword(temporaryPassword);
      target.sessions = [];
      target.sessionTokenHash = null;
      target.resetTokenHash = null;
      target.resetExpires = 0;
      // Journal sans secret : qui, quand, quel profil test. Jamais le
      // mot de passe temporaire, ni en clair ni dans les logs.
      target.testPasswordResets = [...(Array.isArray(target.testPasswordResets) ? target.testPasswordResets : []),
        { action: 'test-password-reset', by: session.id, at }].slice(-20);
      target.lastTestPasswordResetAt = at;
      target.lastTestPasswordResetBy = session.id;
      const persisted = await store.saveUser(target);
      if (store.mode === 'postgres' && !persisted) { Object.assign(target, before); return send(res, 503, { error: 'persistence-failed' }); }
      presenceTabs.delete(target.id);
      console.info('[admin] test profile password reset', { id: target.id, by: session.id, sessionsInvalidated });
      return send(res, 200, { ok: true, id: target.id, email: target.email, temporaryPassword, sessionsInvalidated });
    }
    if (url.pathname === '/admin/users' && req.method === 'POST') { if (!isAdminUser) return send(res, 403, { error: 'admin-required' }); const email = normalizeEmail(b.email); if (!validEmail(email) || !b.password || String(b.password).length < 8) return send(res, 400, { error: 'invalid-fields' }); if (users.has(email)) return send(res, 409, { error: 'email-already-used' }); const user = { id: token().slice(0, 12), email, firstName: String(b.firstName || '').slice(0, 60), lastName: String(b.lastName || '').slice(0, 60), role: isAdminEmail(email) ? 'admin' : 'user', moderationStatus: 'pending', createdAt: new Date().toISOString(), passwordHash: hashPassword(b.password), verified: false, emailVerificationRequired: true, accountStatus: 'pending_email_verification', verifyTokenHash: null, verifyExpires: 0, verifyLastSentAt: 0, lang: normalizeLang(b.lang) }; users.set(email, user); const verification = await issueVerification(user); return send(res, 201, { ok: true, id: user.id, email, role: user.role, verificationEmailSent: verification.sent }); }
    if (url.pathname === '/admin/users' && req.method === 'GET') { if (!isAdminUser) return send(res, 403, { error: 'admin-required' }); for (const u of users.values()) if (u.isTestProfile === true && ['pending','rejected'].includes(u.moderationStatus)) { u.moderationStatus = 'approved'; u.accountStatus = 'approved'; await store.saveUser(u); } return send(res, 200, [...users.values()].map((u) => { expireBan(u); return { ...publicProfile(u), ...communityVisibility(u), email: u.email, role: u.role, createdAt: u.createdAt, verified: u.verified === true, accountStatus: accountStatusOf(u), banReason: u.banReason || '', bannedUntil: u.bannedUntil || null, commentOffenses: Number(u.commentOffenses) || 0, commentMutedUntil: commentMutedUntil(u) }; })); }
    // Message admin direct : sans demande d'amitié préalable.
    // Session admin connectée exigée (l'expéditeur est l'admin).
    // Tous les inscrits sont destinataires possibles, quel que soit
    // leur statut ; seuls soi-même et les admins sont exclus.
    const adminMsg = url.pathname.match(/^\/admin\/users\/([^/]+)\/message$/);
    if (adminMsg && req.method === 'POST') {
      if (!session || session.role !== 'admin' || session.moderationStatus !== 'approved' || emailBlocked(session)) return send(res, 403, { error: 'admin-session-required' });
      const target = userById(adminMsg[1]); if (!target) return send(res, 404, { error: 'not-found' });
      if (target.id === session.id) return send(res, 400, { error: 'invalid-recipient' });
      if (target.role === 'admin') return send(res, 403, { error: 'recipient-unavailable' });
      const text = cleanText(b.text ?? b.message, 2000); if (!text) return send(res, 400, { error: 'message-empty', fields: ['text'] });
      const mode = b.mode === undefined ? 'chat' : b.mode;
      const channel = b.channel === undefined ? 'site' : b.channel;
      if (!['chat', 'notification'].includes(mode)) return send(res, 400, { error: 'invalid-mode', fields: ['mode'] });
      if (!['site', 'email', 'both'].includes(channel)) return send(res, 400, { error: 'invalid-channel', fields: ['channel'] });
      let conversation = null, message = null, notification = null, emailSent = false;
      if (channel !== 'email') {
        if (mode === 'chat') { conversation = await adminConversation(session, target, b.replyable === true); message = await createMessage(conversation, session, text); }
        else notification = await adminNotifyOnly(session, target, text);
      }
      if (channel !== 'site') emailSent = await sendTemplateEmail(target, 'announcement', emailTemplate('announcement', target.lang), { announcement: text, link: frontendUrl() + '/community?lang=' + normalizeLang(target.lang) });
      return send(res, 201, { ok: true, mode, channel, emailSent, replyable: mode === 'chat' && b.replyable === true, ...(conversation ? { conversationId: conversation.id, message: publicMessage(message) } : {}), ...(notification ? { notificationId: notification.id } : {}) });
    }
    // E-mail type vide : sujet + intitulé coloré + titre + texte libre,
    // même design backend. Destinataires : tous les inscrits, quel que
    // soit leur statut, sauf soi-même et les admins.
    // Canal : 'both' = discussion privée sur le site + e-mail,
    // 'email' = e-mail seulement. Aucun envoi si un champ manque.
    if (url.pathname === '/admin/blank-email' && req.method === 'POST') {
      if (!session || session.role !== 'admin' || session.moderationStatus !== 'approved' || emailBlocked(session)) return send(res, 403, { error: 'admin-session-required' });
      const subject = cleanText(b.subject, 160);
      const title = cleanText(b.title, 120);
      const eyebrow = cleanText(b.eyebrow, 60);
      const text = cleanText(b.body ?? b.text, 4000);
      const channel = b.channel === undefined ? 'both' : b.channel;
      if (!['both', 'email'].includes(channel)) return send(res, 400, { error: 'invalid-channel', fields: ['channel'] });
      const fields = [];
      if (!subject || /[<\r\n]/.test(subject)) fields.push('subject');
      if (!title || /[<\r\n]/.test(title)) fields.push('title');
      if (eyebrow && /[<\r\n]/.test(eyebrow)) fields.push('eyebrow');
      if (text.length < 10 || /<\/?[a-z][^>]*>/i.test(text)) fields.push('body');
      if (fields.length) return send(res, 400, { error: 'invalid-blank-email', fields });
      const recipients = [...users.values()].filter((u) => u.id !== session.id && u.role !== 'admin');
      let emailsSent = 0, emailsFailed = 0, siteSent = 0;
      for (const target of recipients) {
        if (channel === 'both') {
          const conversation = await adminConversation(session, target, b.replyable === true);
          await createMessage(conversation, session, title + '\n\n' + text, null, { system: true, notifyType: 'admin-announcement' });
          siteSent++;
        }
        const ok = await sendTemplateEmail(target, 'blank', { subject, title, eyebrow, body: text },
          { link: frontendUrl() + '/community?lang=' + normalizeLang(target.lang) });
        if (ok) emailsSent++; else emailsFailed++;
      }
      return send(res, 201, { ok: true, channel, recipients: recipients.length, siteSent, emailsSent, emailsFailed });
    }
    // Annonce admin à tous les inscrits, quel que soit leur statut,
    // sauf soi-même et les admins : notification + message système.
    if (url.pathname === '/admin/announcement' && req.method === 'POST') {
      if (!session || session.role !== 'admin' || session.moderationStatus !== 'approved' || emailBlocked(session)) return send(res, 403, { error: 'admin-session-required' });
      const text = cleanText(b.text ?? b.message, 2000); if (!text) return send(res, 400, { error: 'message-empty', fields: ['text'] });
      const mode = b.mode === undefined ? 'chat' : b.mode;
      const channel = b.channel === undefined ? 'site' : b.channel;
      if (!['chat', 'notification'].includes(mode)) return send(res, 400, { error: 'invalid-mode', fields: ['mode'] });
      if (!['site', 'email', 'both'].includes(channel)) return send(res, 400, { error: 'invalid-channel', fields: ['channel'] });
      const recipients = [...users.values()].filter((u) => u.id !== session.id && u.role !== 'admin');
      let emailsSent = 0, emailsFailed = 0, notificationsSent = 0;
      for (const target of recipients) {
        if (channel !== 'email') {
          if (mode === 'chat') { const conversation = await adminConversation(session, target, b.replyable === true); await createMessage(conversation, session, text, null, { system: true, notifyType: 'admin-announcement' }); }
          else { await adminNotifyOnly(session, target, text); notificationsSent++; }
        }
        if (channel !== 'site') { const ok = await sendTemplateEmail(target, 'announcement', emailTemplate('announcement', target.lang), { announcement: text, link: frontendUrl() + '/community?lang=' + normalizeLang(target.lang) }); if (ok) emailsSent++; else emailsFailed++; }
      }
      return send(res, 201, { ok: true, recipients: recipients.length, mode, channel, replyable: mode === 'chat' && b.replyable === true, notificationsSent, emailsSent, emailsFailed });
    }
    // Historique des suppressions de profil (motif inclus, rétention 30 jours / 6 mois).
    if ((url.pathname === '/admin/deletion-history' || url.pathname === '/admin/deletions') && req.method === 'GET') {
      if (!isAdminUser) return send(res, 403, { error: 'admin-required' });
      await runRetentionCleanup();
      const status = url.searchParams.get('status') || '';
      const q = (url.searchParams.get('q') || '').toLowerCase();
      let list = [...deletionHistory()].reverse();
      if (status) list = list.filter((e) => e.status === status);
      if (q) list = list.filter((e) => [e.name, e.email, e.reason].join(' ').toLowerCase().includes(q));
      const total = list.length;
      const limit = Math.min(100, Math.max(1, parseInt(url.searchParams.get('limit') || '20', 10) || 20));
      const offset = Math.max(0, parseInt(url.searchParams.get('offset') || '0', 10) || 0);
      return send(res, 200, { history: list.slice(offset, offset + limit), total, limit, offset, hasMore: offset + limit < total });
    }
    const deletionCancel = url.pathname.match(/^\/admin\/deletions\/([^/]+)\/cancel$/);
    if (deletionCancel && req.method === 'POST') {
      if (!isAdminUser) return send(res, 403, { error: 'admin-required' });
      const request = deletionRequests().find((x) => x.id === deletionCancel[1]);
      if (!request) return send(res, 404, { error: 'not-found' });
      if (request.usedAt || request.status === 'cancelled') return send(res, 200, { ok: true, alreadyCancelled: request.status === 'cancelled', status: request.status || 'confirmed' });
      request.status = 'cancelled'; request.tokenHash = null; request.cancelledAt = new Date().toISOString();
      (request.audit = request.audit || []).push({ action: 'cancelled', by: session.id, byRole: session.role, at: request.cancelledAt });
      for (const e of deletionHistory().filter((x) => x.requestId === request.id && x.status === 'requested')) { e.status = 'cancelled'; (e.audit = e.audit || []).push({ action: 'cancelled', by: session.id, byRole: session.role, at: request.cancelledAt }); e.actorRole = session.role; }
      await persistDeletionRequests(); await persistDeletionHistory();
      return send(res, 200, { ok: true, status: 'cancelled' });
    }
    const deletionAnonymize = url.pathname.match(/^\/admin\/deletions\/([^/]+)\/anonymize$/);
    if (deletionAnonymize && req.method === 'POST') {
      if (!isAdminUser) return send(res, 403, { error: 'admin-required' });
      const anonymizeId = decodeURIComponent(deletionAnonymize[1]);
      const entry = deletionHistory().find((x) => x.id === anonymizeId || x.requestId === anonymizeId);
      if (!entry) return send(res, 404, { error: 'not-found' });
      if (entry.status === 'requested') return send(res, 409, { error: 'deletion-pending', message: 'Attends la suppression, l’annulation ou l’expiration avant d’anonymiser.' });
      const linkedRequest = entry.requestId ? deletionRequests().find((x) => x.id === entry.requestId) : null;
      const changed = anonymizeHistoryEntry(entry, Date.now(), session.role);
      let requestChanged = false;
      if (linkedRequest) {
        requestChanged = anonymizeDeletionRequest(linkedRequest);
      }
      if (changed || requestChanged) {
        const ok = await persistDeletionHistory() && await persistDeletionRequests();
        if (!ok) return send(res, 503, { error: 'persistence-failed' });
      }
      return send(res, 200, { ok: true, entry });
    }
    // Purge admin d'un compte (fantôme non vérifié à recréer, par ex.).
    // Même garde que les autres routes /admin/* (session admin approuvée
    // seulement, aucun code d'accès), modérateur refusé. Compte vérifié protégé :
    // refus sans ?force=1 explicite. Suppression complète, recettes
    // comprises, journal sans secret.
    const deleteUserMatch = url.pathname.match(/^\/admin\/users\/([^/]+)$/);
    if (deleteUserMatch && req.method === 'DELETE') {
      if (!isAdminUser) return send(res, 403, { error: 'admin-required' });
      const target = [...users.values()].find((x) => x.id === deleteUserMatch[1]);
      if (!target) return send(res, 404, { error: 'not-found' });
      if (target.role === 'admin' && (!session || target.id !== session.id)) return send(res, 403, { error: 'cannot-delete-admin' }); if (session && target.id === session.id) return send(res, 400, { error: 'cannot-delete-self' });
      if (target.isTestProfile === true) {
        const snapshot = { name: [target.firstName, target.lastName].filter(Boolean).join(' ') || 'Profil test', email: target.email };
        const purged = await purgeAccount(target, 'delete');
        const deletedAt = new Date().toISOString();
        let entry = deletionHistory().find((h) => h.userId === target.id && h.status !== 'deleted');
        if (!entry) {
          entry = { id: 'test-' + target.id, requestId: null, type: 'user', userId: target.id, ...snapshot, reason: 'Profil test supprimé directement', requestedBy: session.id, requestedByRole: session.role, actorRole: session.role, requestedAt: deletedAt, status: 'deleted', deletedAt, personEmailSent: false, isTestProfile: true, audit: [] };
          deletionHistory().push(entry);
        }
        entry.status = 'deleted'; entry.deletedAt = deletedAt; entry.actorRole = session.role; entry.isTestProfile = true;
        entry.audit = [...(entry.audit || []), { action: 'executed-direct-test-profile', by: session.id, byRole: session.role, at: deletedAt }];
        await persistDeletionHistory();
        console.info('[admin] test profile deleted directly', { id: target.id, by: session.id });
        return send(res, 200, { ok: true, deleted: true, testProfile: true, ...purged });
      }
      const requester = session;
      const out = await createDeletionRequest(requester, [{ type: 'user', id: target.id }], b.reason ?? b.motif);
      return send(res, out.status, out.body);
    }
    // Pouvoirs admin sur un membre : bannir/débannir, retirer la photo.
    // Admin uniquement, jamais soi-même, jamais un autre admin (ban).
    const memberAction = url.pathname.match(/^\/admin\/users\/([^/]+)\/(ban|unban)$/);
    if (memberAction && req.method === 'POST') {
      if (!isAdminUser) return send(res, 403, { error: 'admin-required' });
      const target = [...users.values()].find((x) => x.id === memberAction[1]);
      if (!target) return send(res, 404, { error: 'not-found' });
      if (session && target.id === session.id) return send(res, 400, { error: 'cannot-ban-self' });
      if (memberAction[2] === 'ban') {
        if (target.role === 'admin' || isAdminEmail(target.email)) return send(res, 400, { error: 'cannot-ban-admin' });
        const reason = cleanText(b.reason ?? b.motif, 500);
        if (reason.length < 3) return send(res, 400, { error: 'ban-reason-required', fields: ['reason'] });
        const days = b.durationDays === null || b.durationDays === 'permanent' || b.permanent === true ? null : Number(b.durationDays ?? 7);
        if (days !== null && ![1, 7, 30].includes(days)) return send(res, 400, { error: 'invalid-ban-duration', fields: ['durationDays'] });
        target.moderationStatus = 'banned'; target.accountStatus = 'banned';
        target.banReason = reason; target.bannedAt = new Date().toISOString();
        target.bannedUntil = days ? new Date(Date.now() + days * 86400000).toISOString() : null;
        target.sessions = []; target.sessionTokenHash = null; // déconnexion immédiate
        await store.saveUser(target);
        await notify(target.id, 'profile-banned', { banReason: reason, bannedUntil: target.bannedUntil });
        const lang = normalizeLang(target.lang);
        const endDate = target.bannedUntil ? new Intl.DateTimeFormat(lang === 'fr' ? 'fr-FR' : lang === 'es' ? 'es-ES' : 'en-GB', { timeZone: 'Europe/Paris', dateStyle: 'full', timeStyle: 'short' }).format(new Date(target.bannedUntil)) : (lang === 'fr' ? 'sans date de fin (définitif)' : lang === 'es' ? 'sin fecha de fin (definitivo)' : 'no end date (permanent)');
        const duration = days ? (lang === 'fr' ? 'pour ' + days + ' jour' + (days > 1 ? 's' : '') : lang === 'es' ? 'durante ' + days + ' día' + (days > 1 ? 's' : '') : 'for ' + days + ' day' + (days > 1 ? 's' : '')) : (lang === 'fr' ? 'définitivement' : lang === 'es' ? 'definitivamente' : 'permanently');
        const emailSent = await sendTemplateEmail(target, 'banned', emailTemplate('banned', lang), { reason, endDate, duration, link: frontendUrl() + '/?lang=' + lang });
        console.info('[admin] user banned', { id: target.id, days });
        return send(res, 200, { ok: true, id: target.id, moderationStatus: 'banned', accountStatus: 'banned', banReason: reason, bannedUntil: target.bannedUntil, emailSent });
      }
      expireBan(target);
      if (!isBanned(target)) return send(res, 409, { error: 'not-banned', moderationStatus: target.moderationStatus });
      target.moderationStatus = hasValidProfileBio(target.bio) && target.verified ? 'approved' : 'pending';
      target.bannedUntil = null; target.banReason = null; target.bannedAt = null;
      target.commentOffenses = 0; target.commentMutedUntil = null; target.lastCommentOffenseAt = null;
      target.accountStatus = accountStatusOf(target);
      await store.saveUser(target);
      await notify(target.id, 'profile-unbanned', {});
      const emailSent = await sendTemplateEmail(target, 'unbanned', emailTemplate('unbanned', target.lang), { link: frontendUrl() + '/?lang=' + normalizeLang(target.lang) });
      return send(res, 200, { ok: true, id: target.id, moderationStatus: target.moderationStatus, accountStatus: target.accountStatus, emailSent });
    }
    const pauseMatch = url.pathname.match(/^\/admin\/users\/([^/]+)\/(pause|resume)$/);
    if (pauseMatch && req.method === 'POST') {
      if (!isAdminUser) return send(res, 403, { error: 'admin-required' });
      const target = [...users.values()].find((x) => x.id === pauseMatch[1]);
      if (!target) return send(res, 404, { error: 'not-found' });
      if (session && target.id === session.id) return send(res, 400, { error: 'cannot-pause-self' });
      if (target.role === 'admin' || isAdminEmail(target.email)) return send(res, 400, { error: 'cannot-pause-admin' });
      if (pauseMatch[2] === 'pause') {
        target.profilePaused = true; target.pausedAt = new Date().toISOString();
        target.sessions = []; target.sessionTokenHash = null; // déconnexion immédiate
      } else {
        target.profilePaused = false; target.pausedAt = null;
      }
      target.accountStatus = accountStatusOf(target);
      await store.saveUser(target);
      await notify(target.id, pauseMatch[2] === 'pause' ? 'profile-paused' : 'profile-resumed', {});
      return send(res, 200, { ok: true, id: target.id, profilePaused: target.profilePaused, moderationStatus: target.moderationStatus, accountStatus: target.accountStatus });
    }
    const photoMatch = url.pathname.match(/^\/admin\/users\/([^/]+)\/photo$/);
    if (photoMatch && req.method === 'DELETE') {
      if (!isAdminUser) return send(res, 403, { error: 'admin-required' });
      const target = [...users.values()].find((x) => x.id === photoMatch[1]);
      if (!target) return send(res, 404, { error: 'not-found' });
      if (session && target.id === session.id) return send(res, 400, { error: 'cannot-remove-own-photo' });
      if (target.role === 'admin' || isAdminEmail(target.email)) return send(res, 400, { error: 'cannot-remove-admin-photo' });
      const requester = session;
      const previousHiddenUntil = target.photoHiddenUntil || null;
      target.photoHiddenUntil = Date.now() + 3600000;
      await store.saveUser(target);
      const out = await createDeletionRequest(requester, [{ type: 'photo', id: target.id }]);
      if (out.status !== 202) { target.photoHiddenUntil = previousHiddenUntil; await store.saveUser(target); }
      return send(res, out.status, { ...out.body, photoHiddenImmediately: out.status === 202 });
    }
    // Modifier un avis/commentaire (texte + étoiles) : admin uniquement.
    const reviewEdit = url.pathname.match(/^\/admin\/(?:reviews|comments)\/([^/]+)$/);
    if (reviewEdit && req.method === 'PATCH') {
      if (!isAdminUser) return send(res, 403, { error: 'admin-required' });
      const review = reviews.find((x) => x.id === reviewEdit[1]);
      if (!review) return send(res, 404, { error: 'not-found' });
      if (b.rating !== undefined) { const rating = Number(b.rating); if (!(rating === 0 || (rating >= 0.5 && rating <= 5 && Number.isInteger(rating * 2)))) return send(res, 400, { error: 'invalid-rating', fields: ['rating'] });
        const author = userById(review.userId); const recipe = recipes.find((r) => String(r.id) === String(review.recipeId));
        if (rating > 0 && author && recipe) await upsertRating(author, recipe, rating);
        if (rating === 0) { const i = reviews.findIndex((x) => String(x.recipeId) === String(review.recipeId) && x.userId === review.userId && x.kind === 'rating'); if (i >= 0) { const [gone] = reviews.splice(i, 1); await store.deleteReview(gone); } }
        review.rating = rating; }
      const text = b.content ?? b.comment ?? b.text;
      if (text !== undefined) { const content = cleanText(text, 1000); if (content.length < 2) return send(res, 400, { error: 'comment-too-short', fields: ['comment'] }); review.comment = content; review.content = content; }
      review.editedByAdminAt = new Date().toISOString(); review.editedAt = review.editedByAdminAt; review.updatedAt = review.editedByAdminAt;
      await store.saveReview(review);
      return send(res, 200, publicComment(review));
    }
    if (url.pathname === '/admin/site-content') {
      if (!session || session.role !== 'admin' || session.moderationStatus !== 'approved' || emailBlocked(session)) return send(res, 403, { error: 'admin-session-required' });
      if (req.method === 'GET') return send(res, 200, { content: siteContent(), defaults: CONTENT_DEFAULTS, customized: Boolean(state.siteContent) });
      if (req.method === 'PUT') {
        const v = validateContent(b.content || b);
        if (!v.ok) return send(res, 400, { error: 'invalid-site-content', fields: v.errors });
        const before = state.siteContent; state.siteContent = v.content;
        const persisted = await store.saveSetting('site-content', v.content);
        if (store.mode === 'postgres' && !persisted) { state.siteContent = before; return send(res, 503, { error: 'persistence-failed' }); }
        return send(res, 200, { ok: true, content: siteContent(), customized: true });
      }
      if (req.method === 'DELETE') {
        const before = state.siteContent; state.siteContent = null;
        const persisted = await store.deleteSetting('site-content');
        if (store.mode === 'postgres' && !persisted) { state.siteContent = before; return send(res, 503, { error: 'persistence-failed' }); }
        return send(res, 200, { ok: true, content: siteContent(), customized: false });
      }
      return send(res, 404, { error: 'not-found' });
    }
    if (url.pathname === '/admin/email-templates' || url.pathname.startsWith('/admin/email-templates/')) {
      if (!session || session.role !== 'admin' || session.moderationStatus !== 'approved' || emailBlocked(session)) return send(res, 403, { error: 'admin-session-required' });
      if (url.pathname === '/admin/email-templates' && req.method === 'GET') return send(res, 200, { templates: emailTemplates(), defaults: EMAIL_DEFAULTS, kinds: EMAIL_KINDS, customized: Boolean(state.emailTemplates) });
      if (url.pathname === '/admin/email-templates' && req.method === 'PUT') {
        const v = validateTemplates(b.templates || b);
        if (!v.ok) return send(res, 400, { error: 'invalid-email-templates', fields: v.errors });
        const before = state.emailTemplates; state.emailTemplates = v.templates;
        const persisted = await store.saveSetting('email-templates', v.templates);
        if (store.mode === 'postgres' && !persisted) { state.emailTemplates = before; return send(res, 503, { error: 'persistence-failed' }); }
        return send(res, 200, { ok: true, templates: emailTemplates(), customized: true });
      }
      if (url.pathname === '/admin/email-templates' && req.method === 'DELETE') {
        const before = state.emailTemplates; state.emailTemplates = null;
        const persisted = await store.deleteSetting('email-templates');
        if (store.mode === 'postgres' && !persisted) { state.emailTemplates = before; return send(res, 503, { error: 'persistence-failed' }); }
        return send(res, 200, { ok: true, templates: emailTemplates(), customized: false });
      }
      if (url.pathname === '/admin/email-templates/test' && req.method === 'POST') {
        const kind = EMAIL_KINDS.includes(b.kind) ? b.kind : null; if (!kind) return send(res, 400, { error: 'invalid-kind', fields: ['kind'] });
        const lang = normalizeLang(b.lang);
        let template = emailTemplate(kind, lang);
        if (b.templates) { const v = validateTemplates(b.templates); if (!v.ok) return send(res, 400, { error: 'invalid-email-templates', fields: v.errors }); template = v.templates[kind][lang]; }
        const sent = await sendTemplateEmail({ ...session, lang }, kind, template, { announcement: cleanText(b.announcement || 'Ceci est une annonce de test Chefs’ Compass.', 2000), link: frontendUrl() + '/?lang=' + lang });
        if (!sent) return send(res, 503, { error: 'email-not-sent', emailConfigured: getAuthConfig().emailConfigured });
        return send(res, 200, { ok: true, sentTo: session.email, kind, lang });
      }
      return send(res, 404, { error: 'not-found' });
    }
    // File de modération admin : TOUS les profils pending, même incomplets
    // ou e-mail non vérifié (compteur/liste résumé = Membres). L'approbation
    // reste bloquée tant que e-mail/bio/spécialité manquent, pas l'affichage.
    if (url.pathname === '/admin/moderation/queue' && req.method === 'GET') {
      const pendingImages = moderationQueue.filter((x) => x.status === 'pending' && x.kind !== 'content-report').map((x) => {
        const owner = x.ownerId ? userById(x.ownerId) : null;
        const recipe = x.recipeId ? recipes.find((r) => String(r.id) === String(x.recipeId)) : null;
        const { reason, ...safe } = x;
        return { ...safe, ownerName: owner ? displayName(owner) : '', ownerEmail: isAdminUser && owner ? owner.email : '', recipeName: recipe ? (recipe.name || recipe.title || recipe.recipeName || recipe.recipe_name || '') : '' };
      });
      return send(res, 200, { role: isAdminUser ? 'admin' : 'moderator', profiles: isAdminUser ? [...users.values()].filter((u) => u.moderationStatus === 'pending').map((u) => ({ ...publicProfile(u), ...communityVisibility(u), email: u.email, createdAt: u.createdAt, verified: u.verified === true })) : [], rejectedProfiles: isAdminUser ? [...users.values()].filter((u) => u.moderationStatus === 'rejected').map((u) => ({ ...publicProfile(u), ...communityVisibility(u), email: u.email, createdAt: u.createdAt, verified: u.verified === true })) : [], images: pendingImages, profilePhotos: pendingImages.filter((x) => x.kind === 'profile-photo'), recipePhotos: pendingImages.filter((x) => x.kind !== 'profile-photo'), reports: moderationQueue.filter((x) => x.status === 'pending' && x.kind === 'content-report') });
    }
    const profMatch = url.pathname.match(/^\/admin\/moderation\/profiles\/([^/]+)\/(approve|reject)$/);
    if (profMatch && req.method === 'POST') { if (!isAdminUser) return send(res, 403, { error: 'admin-required' }); const u = [...users.values()].find((x) => x.id === profMatch[1]); if (!u) return send(res, 404, { error: 'not-found' }); if (u.isTestProfile === true && profMatch[2] === 'reject') return send(res, 409, { error: 'test-profile-cannot-be-rejected', moderationStatus: u.moderationStatus }); if (isBanned(u)) return send(res, 409, { error: 'profile-banned', moderationStatus: 'banned' }); if ((profMatch[2] === 'approve' && !['pending', 'rejected'].includes(u.moderationStatus)) || (profMatch[2] === 'reject' && !['pending', 'approved'].includes(u.moderationStatus))) return send(res, 409, { error: 'profile-not-pending', moderationStatus: u.moderationStatus }); // Revalider un refusé = approve. L'admin peut valider un profil incomplet/non vérifié : la validation
    // est acquise, mais le profil reste invisible en communauté jusqu'à
    // bio >= 30 + spécialité + e-mail vérifié (isProfileVisible).
    u.moderationStatus = profMatch[2] === 'approve' ? 'approved' : 'rejected'; u.accountStatus = accountStatusOf(u); await store.saveUser(u); if (u.moderationStatus === 'approved') await trackAudience('profile_approved', u); await notify(u.id, u.moderationStatus === 'approved' ? 'profile-approved' : 'profile-rejected', {}); const kind = u.moderationStatus === 'approved' ? 'profileApproved' : 'profileRejected'; await sendTemplateEmail(u, kind, emailTemplate(kind, u.lang), { link: frontendUrl() + (kind === 'profileApproved' ? '/community' : '/mon-profil') + '?lang=' + normalizeLang(u.lang) }); return send(res, 200, { ...publicProfile(u), ...communityVisibility(u) }); }

    const contentMatch = url.pathname.match(/^\/admin\/moderation\/content\/([^/]+)\/(approve|reject)$/);
    if (contentMatch && req.method === 'POST') {
      const item = moderationQueue.find((x) => x.id === contentMatch[1] && x.kind === 'content-report');
      if (!item) return send(res, 404, { error: 'not-found' });
      if (item.status !== 'pending') return send(res, 409, { error: 'already-decided', status: item.status });
      // approve = signalement fondé, contenu masqué ; reject = contenu conservé.
      item.status = contentMatch[2] === 'approve' ? 'approved' : 'rejected';
      item.decidedAt = new Date().toISOString();
      let authorId = item.ownerId;
      if (item.status === 'approved') {
        if (item.contentType === 'comment') {
          const comment = reviews.find((x) => x.id === item.contentId);
          if (comment) { comment.moderationStatus = 'hidden'; authorId = comment.userId; await store.saveReview(comment); }
        } else if (item.contentType === 'message') {
          const message = messages.find((x) => x.id === item.contentId);
          if (message) { message.moderationStatus = 'hidden'; authorId = message.senderId; await store.saveMessage(message); }
        }
        await deleteNotificationsWhere((n) => String(n.messageId || '') === String(item.contentId) || String(n.commentId || '') === String(item.contentId));
        if (authorId) await notify(authorId, item.contentType === 'comment' ? 'comment-hidden' : 'message-hidden', { recipeId: item.recipeId, conversationId: item.conversationId });
      }
      await store.saveModerationItem(item);
      return send(res, 200, item);
    }
    const imgMatch = url.pathname.match(/^\/admin\/moderation\/images\/([^/]+)\/(approve|reject)$/);
    if (imgMatch && req.method === 'POST') {
      const item = moderationQueue.find((x) => x.id === imgMatch[1]); if (!item) return send(res, 404, { error: 'not-found' });
      if (item.status !== 'pending') return send(res, 409, { error: 'already-decided', status: item.status });
      // Seules les images se décident ici : un signalement ou un autre
      // kind ne bascule jamais une recette via cet endpoint.
      if (!['image', 'profile-photo'].includes(item.kind)) return send(res, 409, { error: 'invalid-kind', kind: item.kind });
      const rejectionReason = cleanText(b.reason || '', 500);
      if (item.kind === 'profile-photo' && imgMatch[2] === 'reject' && rejectionReason.length < 3) return send(res, 400, { error: 'reason-required', fields: ['reason'] });
      if (item.kind === 'profile-photo' && imgMatch[2] === 'approve' && !item.image) return send(res, 409, { error: 'image-not-stored' });
      // Recette basculée seulement si l'image modérée est bien celle de
      // la recette et du même propriétaire. Item interne créé par le
      // serveur depuis la recette (source 'recipe') ou image stockée
      // identique à l'image actuelle ; sinon refus, rien ne change.
      let r = null;
      if (item.kind === 'image' && item.recipeId) {
        r = recipes.find((x) => String(x.id) === String(item.recipeId)) || null;
        if (!r || !item.ownerId || r.ownerId !== item.ownerId) return send(res, 409, { error: 'recipe-owner-mismatch' });
        if (item.source !== 'recipe' && (!item.image || item.image !== recipeImageOf(r))) return send(res, 409, { error: 'image-mismatch' });
      }
      item.status = imgMatch[2] === 'approve' ? 'approved' : 'rejected';
      if (item.kind === 'profile-photo' && item.status === 'rejected') item.rejectionReason = rejectionReason;
      if (r) { r.moderationStatus = item.status; r.moderationReason = 'admin-' + item.status; }
      let owner = item.ownerId ? userById(item.ownerId) : null;
      if (item.kind === 'profile-photo' && item.status === 'approved' && owner) owner.photo = item.image;
      await store.saveModerationItem(item); if (r) await store.saveRecipe(r); if (owner && item.status === 'approved') await store.saveUser(owner);
      const notifyOwnerId = item.ownerId || (r && r.ownerId);
      let emailSent = null;
      if (notifyOwnerId && item.kind === 'image' && r) await notify(notifyOwnerId, item.status === 'approved' ? 'recipe-approved' : 'recipe-rejected', { recipeId: r ? String(r.id) : (item.recipeId || null), recipeName: r ? (r.name || r.title || r.recipe_name || '') : '' });
      if (owner && item.kind === 'profile-photo' && item.status === 'rejected') {
        await notify(owner.id, 'profile-photo-rejected', { reason: rejectionReason, actorName: 'Chefs’ Compass' });
        emailSent = await sendTemplateEmail(owner, 'profilePhotoRejected', emailTemplate('profilePhotoRejected', owner.lang), { reason: rejectionReason, link: frontendUrl() + '/mon-profil?lang=' + normalizeLang(owner.lang) });
      }
      const { reason, image, ...safeItem } = item;
      return send(res, 200, { ...safeItem, recipe: r || null, emailSent, emailWarning: emailSent === false ? 'email-not-sent' : null });
    }
    return send(res, 404, { error: 'not-found' });
  }
  const authResult = authState(req); const user = authResult.user;
  if (!user) return send(res, 401, { error: authResult.expired ? 'session-expired' : 'auth-required' }); if (isBanned(user)) return send(res, 403, { error: 'profile-banned', moderationStatus: 'banned' }); if (emailBlocked(user)) return send(res, 403, emailVerificationRefusal());
// Suppression de compte complète (RGPD / stores) : mot de passe (sauf compte
  // Google sans mot de passe) + mot de confirmation tapé, choix explicite pour
  // les recettes : 'delete' les efface, 'anonymize' les garde signées
  // « Former member » sans aucun lien avec la personne. Sessions, favoris,
  // demandes/conversations, avis et file de modération sont effacés.
  if (url.pathname === '/deletions/request' && req.method === 'POST') {
    if (rateLimited('deletion-request:' + user.id + ':' + req.socket.remoteAddress)) return send(res, 429, { error: 'rate-limited' });
    const out = await createDeletionRequest(user, b.items, b.reason ?? b.motif, String(b.idempotencyKey || req.headers['idempotency-key'] || '').slice(0, 120) || null);
    return send(res, out.status, out.body);
  }
  if ((url.pathname === '/account' || url.pathname === '/profile') && req.method === 'DELETE') {
    if (rateLimited('delete-account:' + user.id + ':' + req.socket.remoteAddress)) return send(res, 429, { error: 'rate-limited' });
    const confirmation = String(b.confirmation || '').trim().toUpperCase();
    if (!['SUPPRIMER', 'DELETE', 'ELIMINAR'].includes(confirmation)) return send(res, 400, { error: 'confirmation-required', fields: ['confirmation'] });
    const recipesChoice = b.recipes === 'anonymize' ? 'anonymize' : b.recipes === 'delete' ? 'delete' : null;
    if (!recipesChoice) return send(res, 400, { error: 'recipes-choice-required', fields: ['recipes'] });
    if (user.passwordHash && !verifyPassword(b.password || '', user.passwordHash)) return send(res, 401, { error: 'invalid-password', fields: ['password'] });
    const email = user.email; const lang = ['fr', 'en', 'es'].includes(b.lang) ? b.lang : 'fr';
    const deleted = await purgeAccount(user, recipesChoice);
    const cfg = getAuthConfig();
    const confirmationEmailSent = cfg.emailConfigured ? await sendAccountDeletedEmail(email, lang) : false;
    return send(res, 200, { ok: true, accountDeleted: true, recipesChoice, deleted, confirmationEmailSent, emailConfigured: cfg.emailConfigured });
  }
  if (url.pathname === '/auth/request-password-change' && req.method === 'POST') {
    if (rateLimited('request-password-change:' + user.id + ':' + req.socket.remoteAddress)) return send(res, 429, { error: 'rate-limited' });
    const cooldownMs = 60000 - (Date.now() - (user.resetLastSentAt || 0));
    if (cooldownMs > 0) return send(res, 429, { error: 'password-change-email-cooldown', cooldownSeconds: Math.ceil(cooldownMs / 1000) });
    if (!getAuthConfig().emailConfigured) return send(res, 503, { error: 'email-not-configured' });
    const before = { resetTokenHash: user.resetTokenHash || null, resetExpires: user.resetExpires || 0, resetLastSentAt: user.resetLastSentAt || 0, lang: user.lang };
    if (b.lang) user.lang = normalizeLang(b.lang);
    const raw = token();
    user.resetTokenHash = hash(raw); user.resetExpires = Date.now() + 3600000; user.resetLastSentAt = Date.now();
    const persisted = await store.saveUser(user);
    if (store.mode === 'postgres' && !persisted) { Object.assign(user, before); return send(res, 503, { error: 'persistence-failed' }); }
    const sent = await sendPasswordResetEmail(user, raw, process.env, fetch, emailTemplate('reset', user.lang));
    if (!sent) {
      Object.assign(user, before); await store.saveUser(user);
      await notifyAdmin({ type: 'password-reset-no-email', userId: user.id, email: user.email, firstName: user.firstName, lastName: user.lastName });
      return send(res, 503, { error: 'email-send-failed' });
    }
    return send(res, 200, { ok: true, email: user.email, expiresInMinutes: 60 });
  }
  if (url.pathname === '/recipes/mine' && req.method === 'GET') return send(res, 200, recipes.filter((r) => r.ownerId === user.id));
  if (url.pathname === '/notifications' && req.method === 'GET') {
    await pruneOrphanNotifications(user);
    const muted = mutedNotifCategories(user);
    const mine = notifications.filter((n) => n.userId === user.id && isNotificationVisible(n, user))
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))).slice(0, 100);
    return send(res, 200, {
      notifications: mine.map((n) => {
        const actor = n.actorId ? userById(n.actorId) : null;
        const category = notifCategory(n.type);
        const recipe = n.recipeId ? recipes.find((r) => String(r.id) === String(n.recipeId)) : null;
        return { ...n, category, muted: muted.includes(category), targetValid: true,
          actorName: actor ? senderDisplayName(actor) : (n.actorName ? normalizeAdminName(n.actorName, actor) : n.actorName),
          actorRole: actor?.role || null, actorPhoto: visiblePhoto(actor),
          recipeSlug: n.recipeSlug || recipe?.slug || recipe?.recipeSlug || null };
      }),
      unreadCount: unreadNotifCount(user),
      preferences: { mutedCategories: muted, soundEnabled: user.notificationSoundEnabled !== false, soundVolume: typeof user.notificationSoundVolume === 'number' ? user.notificationSoundVolume : 0.7, vibrationEnabled: user.notificationVibrationEnabled !== false },
    });
  }
  if (url.pathname === '/notifications/preferences' && req.method === 'POST') { if (b.mutedCategories !== undefined && !Array.isArray(b.mutedCategories)) return send(res, 400, { error: 'invalid-preferences' }); const before = { muted: user.mutedNotificationCategories, soundEnabled: user.notificationSoundEnabled, soundVolume: user.notificationSoundVolume, vibrationEnabled: user.notificationVibrationEnabled }; if (Array.isArray(b.mutedCategories)) user.mutedNotificationCategories = [...new Set(b.mutedCategories.filter((c) => NOTIF_CATEGORIES.includes(c)))]; if (typeof b.soundEnabled === 'boolean') user.notificationSoundEnabled = b.soundEnabled; if (typeof b.soundVolume === 'number' && Number.isFinite(b.soundVolume)) user.notificationSoundVolume = Math.min(1, Math.max(0, b.soundVolume)); if (typeof b.vibrationEnabled === 'boolean') user.notificationVibrationEnabled = b.vibrationEnabled; const persisted = await store.saveUser(user); if (store.mode === 'postgres' && !persisted) { user.mutedNotificationCategories = before.muted; user.notificationSoundEnabled = before.soundEnabled; user.notificationSoundVolume = before.soundVolume; user.notificationVibrationEnabled = before.vibrationEnabled; return send(res, 503, { error: 'persistence-failed' }); } await pruneOrphanNotifications(user); return send(res, 200, { ok: true, preferences: { mutedCategories: mutedNotifCategories(user), soundEnabled: user.notificationSoundEnabled !== false, soundVolume: typeof user.notificationSoundVolume === 'number' ? user.notificationSoundVolume : 0.7, vibrationEnabled: user.notificationVibrationEnabled !== false }, unreadCount: unreadNotifCount(user) }); }
  if (url.pathname === '/notifications/read-all' && req.method === 'POST') { await pruneOrphanNotifications(user); const mine = notifications.filter((n) => n.userId === user.id && !n.read && isNotificationTargetValid(n, user)); for (const n of mine) { n.read = true; await store.saveNotification(n); } return send(res, 200, { ok: true, unreadCount: unreadNotifCount(user) }); }
  const notifRead = url.pathname.match(/^\/notifications\/([^/]+)\/read$/);
  const notifDelete = url.pathname.match(/^\/notifications\/([^/]+)$/);
  if (notifDelete && req.method === 'DELETE') { const i = notifications.findIndex((x) => x.id === notifDelete[1] && x.userId === user.id); if (i < 0) return send(res, 404, { error: 'not-found' }); const [removed] = notifications.splice(i, 1); const persisted = await store.deleteNotification(removed.id); if (store.mode === 'postgres' && !persisted) { notifications.splice(i, 0, removed); return send(res, 503, { error: 'persistence-failed' }); } return send(res, 200, { ok: true, unreadCount: unreadNotifCount(user) }); }
  if (notifRead && req.method === 'POST') { const n = notifications.find((x) => x.id === notifRead[1] && x.userId === user.id); if (!n) return send(res, 404, { error: 'not-found' }); n.read = true; await store.saveNotification(n); return send(res, 200, { ok: true, notification: n, unreadCount: unreadNotifCount(user) }); }
  if (url.pathname === '/moderation/image' && req.method === 'POST') {
    // Approuvé + e-mail vérifié seulement (vérifié déjà exigé plus haut).
    if (isPaused(user)) return send(res, 403, { error: 'profile-paused', profilePaused: true });
    if (user.moderationStatus !== 'approved') return send(res, 403, { error: 'profile-pending-approval', moderationStatus: user.moderationStatus });
    if (rateLimited('moderation-image:' + user.id)) return send(res, 429, { error: 'rate-limited' });
    // recipeId facultatif, mais seulement sa propre recette.
    let ownRecipe = null;
    if (b.recipeId !== undefined && b.recipeId !== null && b.recipeId !== '') {
      ownRecipe = recipes.find((x) => String(x.id) === String(b.recipeId)) || null;
      if (!ownRecipe || ownRecipe.ownerId !== user.id) return send(res, 403, { error: 'recipe-not-owned' });
    }
    const v = validateImageDataUrl(b.image); if (!v.ok) return send(res, 400, v);
    const c = await classifyFoodImage(b.image);
    if (c.status === 'pending') {
      // Image stockée : l'admin voit et décide sur cette image précise.
      const item = { id: token().slice(0, 12), kind: 'image', source: 'upload', recipeId: ownRecipe ? String(ownRecipe.id) : null, ownerId: user.id, image: b.image, status: 'pending', reason: c.reason, createdAt: new Date().toISOString() };
      moderationQueue.push(item); await store.saveModerationItem(item);
      await notifyAdmin({ type: 'image-pending', queueId: item.id, recipeId: item.recipeId, ownerId: user.id, ownerName: displayName(user), email: user.email, reason: c.reason, createdAt: item.createdAt });
      return send(res, 202, { ...c, queueId: item.id, image: v });
    }
    return send(res, c.status === 'approved' ? 200 : 422, { ...c, image: v });
  }
  if (url.pathname === '/recipes' && req.method === 'POST') { if (isPaused(user)) return send(res, 403, { error: 'profile-paused', profilePaused: true }); if (user.moderationStatus !== 'approved') return send(res, 403, { error: 'profile-pending-approval', moderationStatus: user.moderationStatus }); const validation = validateRecipePayload(b); if (!validation.ok) return send(res, 400, { error: 'invalid-recipe', fields: validation.fields }); const nowIso = new Date().toISOString(); const clean = cleanRecipePatch(b); const r = { id: token().slice(0, 12), ...clean, isTestRecipe: audienceExcludedUser(user), ownerId: user.id, author: displayName(user), authorPhoto: visiblePhoto(user), createdAt: nowIso, updatedAt: nowIso }; const m = await moderateRecipeImage(r, recipeImageOf(clean)); if (!m.ok) return send(res, 400, m); recipes.push(r); await store.saveRecipe(r); if ((r.moderationStatus || 'approved') === 'approved') await trackAudience('recipe_published', user, { subjectId: r.id }); return send(res, 201, recipeForViewer(r, user)); }
  if (url.pathname === '/favorites' && req.method === 'GET') return send(res, 200, favorites.get(user.id) || []);
  if (url.pathname === '/favorites' && req.method === 'POST') { const favoriteRecipe = recipes.find((r) => String(r.id) === String(b.recipeId)); if (!favoriteRecipe || (!isRecipePublic(favoriteRecipe) && favoriteRecipe.ownerId !== user.id && !isAdminViewer(user))) return send(res, 404, { error: 'recipe-not-found' }); const list = new Set(favorites.get(user.id) || []); const isNewFavorite = !list.has(String(b.recipeId)); list.add(String(b.recipeId)); favorites.set(user.id, [...list]); await store.saveFavorites(user.id, [...list]); if (isNewFavorite) await trackAudience('favorite_added', user, { subjectId: b.recipeId }); return send(res, 200, [...list]); }
  if (url.pathname.startsWith('/favorites/') && req.method === 'DELETE') { const id = url.pathname.split('/')[2]; favorites.set(user.id, (favorites.get(user.id) || []).filter((x) => x !== id)); await store.saveFavorites(user.id, favorites.get(user.id)); return send(res, 200, favorites.get(user.id)); }
  const ratingMatch = url.pathname.match(/^\/recipes\/([^/]+)\/rating$/);
  if (ratingMatch && (req.method === 'PUT' || req.method === 'POST' || req.method === 'DELETE')) {
    const recipeKey = decodeURIComponent(ratingMatch[1]);
    const recipe = recipes.find((r) => String(r.id) === recipeKey || String(r.slug || '') === recipeKey || String(r.recipeSlug || '') === recipeKey);
    if (req.method === 'DELETE') {
      // Supprimer sa propre note reste toujours possible, même si la
      // recette ou le profil n'est plus public/approuvé. Seul le
      // propriétaire connecté peut le faire, côté serveur.
      if (!recipe) return send(res, 404, { error: 'not-found' });
      const mine = reviews.filter((x) => String(x.recipeId) === String(recipe.id) && x.userId === user.id && Number(x.rating) > 0);
      const removed = [];
      const changed = [];
      for (const item of mine) {
        if (item.kind === 'rating') { removed.push(item); reviews.splice(reviews.indexOf(item), 1); }
        else { changed.push({ item, rating: item.rating, score: item.score }); item.rating = 0; item.score = 0; item.updatedAt = new Date().toISOString(); }
      }
      let persisted = true;
      for (const item of removed) persisted = (await store.deleteReview(item)) && persisted;
      for (const entry of changed) persisted = (await store.saveReview(entry.item)) && persisted;
      if (store.mode === 'postgres' && !persisted) {
        for (const item of removed) { reviews.push(item); await store.saveReview(item); }
        for (const entry of changed) { entry.item.rating = entry.rating; entry.item.score = entry.score; await store.saveReview(entry.item); }
        return send(res, 503, { error: 'persistence-failed' });
      }
      return send(res, 200, { ok: true, deletedRating: mine.length > 0, ratingSummary: ratingSummary(recipe.id, user) });
    }
    // Admin test (Arturo 2026-12-28) : il peut noter pour tester.
    // Sa note reste invisible des membres et hors moyenne/compteurs
    // (ratingSummary exclut déjà admin et profils TEST).
    if (user.role !== 'admin') {
      if (isPaused(user)) return send(res, 403, { error: 'profile-paused' });
      if (user.moderationStatus !== 'approved') return send(res, 403, { error: 'profile-pending-approval' });
    }
    if (!recipe || (user.role !== 'admin' && !isRecipePublic(recipe))) return send(res, 404, { error: 'not-found' });
    const rating = Number(b.rating);
    if (!(rating >= 0.5 && rating <= 5 && Number.isInteger(rating * 2))) return send(res, 400, { error: 'invalid-rating', fields: ['rating'] });
    await upsertRating(user, recipe, rating);
    return send(res, 200, { ok: true, ratingSummary: ratingSummary(recipe.id, user) });
  }
  const reviewMatch = url.pathname.match(/^\/recipes\/([^/]+)\/(comments|reviews)$/);
  if (reviewMatch && req.method === 'POST') {
    // Admin test : commentaire visible seulement par l'admin (liste
    // publique exclut admin/TEST), aucune notification au propriétaire.
    if (user.role !== 'admin') {
      if (isPaused(user)) return send(res, 403, { error: 'profile-paused', profilePaused: true });
      if (user.moderationStatus !== 'approved') return send(res, 403, { error: 'profile-pending-approval', moderationStatus: user.moderationStatus });
    }
    if (contentRateLimited('comment:' + user.id, 20)) return send(res, 429, { error: 'rate-limited' });
    const recipe = recipes.find((r) => String(r.id) === reviewMatch[1]);
    if (!recipe || (user.role !== 'admin' && !isRecipePublic(recipe))) return send(res, 404, { error: 'not-found' });
    if (user.role !== 'admin' && recipe.ownerId && eitherBlocked(user, userById(recipe.ownerId))) return send(res, 403, { error: 'blocked' });
    const content = cleanText(b.content ?? b.comment, 1000);
    if (content.length < 2) return send(res, 400, { error: 'comment-too-short', fields: ['comment'] });
    const mutedUntil = commentMutedUntil(user);
    if (mutedUntil) return send(res, 403, { error: 'comment-muted', mutedUntil });
    const languageCheck = checkCommentLanguage(content);
    if (languageCheck.blocked) {
      const result = await applyCommentSanction(user, languageCheck.severe);
      return send(res, 403, { error: 'comment-language-blocked', ...result });
    }
    const qualityCheck = validateCommentContent(content);
    if (!qualityCheck.ok) return send(res, 400, { error: 'comment-invalid-content', reason: qualityCheck.reason, fields: ['comment'] });
    const rating = b.rating === undefined || b.rating === null || b.rating === '' ? 0 : Number(b.rating);
    if (!(rating === 0 || (rating >= 0.5 && rating <= 5 && Number.isInteger(rating * 2)))) return send(res, 400, { error: 'invalid-rating', fields: ['rating'] });
    if (rating > 0) await upsertRating(user, recipe, rating);
    const r = { id: token().slice(0, 16), recipeId: String(recipe.id), userId: user.id, authorName: displayName(user), rating: 0, comment: content, content, moderationStatus: 'approved', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
    reviews.push(r); await store.saveReview(r);
    if (user.role !== 'admin' && recipe.ownerId && recipe.ownerId !== user.id) await notify(recipe.ownerId, 'comment-created', { actorId: user.id, actorName: senderDisplayName(user), recipeId: String(recipe.id), recipeName: recipeLabel(recipe), recipeSlug: recipe.slug || recipe.recipeSlug || '', commentId: r.id });
    return send(res, 201, publicComment(r));
  }
  const commentReport = url.pathname.match(/^\/(?:comments|reviews)\/([^/]+)\/report$/);
  if (commentReport && req.method === 'POST') {
    if (isPaused(user)) return send(res, 403, { error: 'profile-paused', profilePaused: true });
    if (user.moderationStatus !== 'approved') return send(res, 403, { error: 'profile-pending-approval', moderationStatus: user.moderationStatus });
    const comment = reviews.find((r) => r.id === commentReport[1] && (r.moderationStatus || 'approved') === 'approved');
    if (!comment) return send(res, 404, { error: 'not-found' });
    if (comment.userId === user.id) return send(res, 400, { error: 'cannot-report-own-content' });
    const report = await reportContent(user, 'comment', comment, b.reason);
    return send(res, report.duplicate ? 200 : 201, { ok: true, reported: true, duplicate: report.duplicate, reportId: report.item.id });
  }
  if (url.pathname === '/profile' && req.method === 'GET') return send(res, 200, { id: user.id, email: user.email, firstName: user.firstName, lastName: user.lastName, role: user.role, moderationStatus: user.moderationStatus, profilePaused: isPaused(user), hideOnline: user.hideOnline === true, verified: user.verified === true, hasPassword: Boolean(user.passwordHash), emailVerificationRequired: user.emailVerificationRequired === true, photo: user.photo || null, bio: user.bio || '', bioMinLength: PROFILE_BIO_MIN_LENGTH, profileVisible: isProfileVisible(user), isTestProfile: user.isTestProfile === true, specialties: user.specialties || [], manualCity: user.manualCity || '', photoPending: moderationQueue.some((x) => x.kind === 'profile-photo' && x.ownerId === user.id && x.status === 'pending'), pendingPhoto: (moderationQueue.filter((x) => x.kind === 'profile-photo' && x.ownerId === user.id && x.status === 'pending').at(-1) || {}).image || null });
  if (url.pathname === '/profile/request-review' && req.method === 'POST') {
    if (user.moderationStatus !== 'rejected') return send(res, 409, { error: 'profile-not-rejected', moderationStatus: user.moderationStatus });
    const missingFields = [];
    if (!String(user.firstName || '').trim()) missingFields.push('firstName');
    if (!String(user.lastName || '').trim()) missingFields.push('lastName');
    if (!hasValidProfileBio(user.bio)) missingFields.push('bio');
    if (!hasSpecialty(user)) missingFields.push('specialties');
    if (emailBlocked(user)) missingFields.push('email');
    if (missingFields.length) return send(res, 400, { error: 'profile-incomplete', fields: missingFields, minBioLength: PROFILE_BIO_MIN_LENGTH });
    const beforeReview = { moderationStatus: user.moderationStatus, accountStatus: user.accountStatus };
    user.moderationStatus = 'pending'; user.accountStatus = accountStatusOf(user); user.reviewRequestedAt = new Date().toISOString();
    const persistedReview = await store.saveUser(user);
    if (store.mode === 'postgres' && !persistedReview) { Object.assign(user, beforeReview); return send(res, 503, { error: 'persistence-failed' }); }
    await notifyAdmin({ type: 'profile-pending-approval', userId: user.id, email: user.email, firstName: user.firstName, lastName: user.lastName, createdAt: user.createdAt });
    return send(res, 200, { ok: true, moderationStatus: user.moderationStatus, accountStatus: user.accountStatus, reviewRequested: true });
  }
  if (url.pathname === '/profile/presence' && req.method === 'POST') { user.hideOnline = b.hideOnline === true; await store.saveUser(user); return send(res, 200, { ok: true, hideOnline: user.hideOnline }); }
  if (url.pathname === '/profile/pause' && req.method === 'POST') { user.profilePaused = true; user.pausedAt = new Date().toISOString(); user.accountStatus = accountStatusOf(user); user.sessions = []; user.sessionTokenHash = null; const persistedPause = await store.saveUser(user); if (store.mode === 'postgres' && !persistedPause) return send(res, 503, { error: 'persistence-failed' }); return send(res, 200, { ok: true, profilePaused: true, signedOutAll: true, moderationStatus: user.moderationStatus, accountStatus: user.accountStatus }); }
  if (url.pathname === '/profile/resume' && req.method === 'POST') { user.profilePaused = false; user.pausedAt = null; user.accountStatus = accountStatusOf(user); await store.saveUser(user); return send(res, 200, { ok: true, profilePaused: false, moderationStatus: user.moderationStatus, accountStatus: user.accountStatus }); }
  if (url.pathname === '/profile/blocks' && req.method === 'GET') return send(res, 200, blockedIdsOf(user).map((id) => userById(id)).filter(Boolean).map((u) => ({ id: u.id, firstName: u.firstName, lastName: u.lastName, photo: u.photo || null })));
  const blockMatch = url.pathname.match(/^\/users\/([^/]+)\/(block|unblock)$/);
  if (blockMatch && req.method === 'POST') {
    const target = userById(blockMatch[1]);
    if (!target || target.id === user.id) return send(res, 400, { error: 'invalid-user' });
    if (blockMatch[2] === 'block') {
      if (user.role === 'admin' || target.role === 'admin') return send(res, 403, { error: 'cannot-block-admin' });
      user.blockedIds = [...new Set([...blockedIdsOf(user), target.id])];
      await store.saveUser(user);
      const removedIds = [];
      for (let i = conversations.length - 1; i >= 0; i--) { const c = conversations[i]; if ((c.from === user.id && c.to === target.id) || (c.from === target.id && c.to === user.id)) { removedIds.push(c.id); conversations.splice(i, 1); } }
      for (let i = messages.length - 1; i >= 0; i--) if (removedIds.includes(messages[i].conversationId)) messages.splice(i, 1);
      await deleteNotificationsWhere((n) => removedIds.includes(String(n.conversationId || '')));
      for (const id of removedIds) await store.deleteMessagesForConversation(id);
      await store.deleteConversationsBetween(user.id, target.id);
      return send(res, 200, { ok: true, blocked: true, userId: target.id, blockedIds: user.blockedIds });
    }
    user.blockedIds = blockedIdsOf(user).filter((id) => id !== target.id);
    await store.saveUser(user);
    return send(res, 200, { ok: true, blocked: false, userId: target.id, blockedIds: user.blockedIds });
  }
  if (url.pathname === '/conversations' && req.method === 'GET') {
    const byId = new Map([...users.values()].map((u) => [u.id, u]));
    const enriched = conversations.filter((c) => (c.from === user.id || c.to === user.id) && !(c.status === 'pending' && conversationInvolvesAdmin(c)) && (c.adminDirect || (user.moderationStatus === 'approved' && (!userById(c.from === user.id ? c.to : c.from) || userById(c.from === user.id ? c.to : c.from).moderationStatus === 'approved') && !eitherBlocked(user, userById(c.from === user.id ? c.to : c.from))))).map((c) => {
      const other = byId.get(c.from === user.id ? c.to : c.from);
      const shared = c.recipeId ? recipes.find((r) => String(r.id) === String(c.recipeId)) : null;
      const prefs = convPrefs(c, user.id);
      const deletedAt = prefs.deletedAt || null;
      const thread = messages.filter((m) => m.conversationId === c.id && (m.moderationStatus || 'approved') === 'approved' && !(Array.isArray(m.hiddenFor) && m.hiddenFor.includes(user.id)) && (!deletedAt || String(m.createdAt) > String(deletedAt)))
        .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
      const last = thread[thread.length - 1] || null;
      const { prefs: _prefs, ...publicConv } = c;
      return { ...publicConv, replyable: !other ? false : (c.adminDirect ? c.replyable === true : true), otherDeleted: !other, pinned: prefs.pinned === true, muted: prefs.muted === true, deletedForMe: !!deletedAt && !last, isConnectionRequest: !c.adminDirect, direction: c.from === user.id ? 'sent' : 'received',
        unreadCount: prefs.muted && !c.adminDirect ? 0 : thread.filter((m) => m.recipientId === user.id && !m.readAt).length,
        lastMessage: last ? publicMessage(last) : null,
        otherId: other ? other.id : (c.from === user.id ? c.to : c.from),
        otherName: other ? senderDisplayName(other) : 'Chef not found', otherRole: other ? other.role : '', otherPhoto: visiblePhoto(other), otherOnline: !!other && isOnline(other),
        recipeName: shared ? (shared.name || shared.title || shared.recipe_name || '') : (c.recipeName || '') };
    }).filter((c) => !c.deletedForMe).sort((a, b) => (b.pinned - a.pinned) || String(b.lastMessage?.createdAt || b.updatedAt || b.createdAt || '').localeCompare(String(a.lastMessage?.createdAt || a.updatedAt || a.createdAt || '')));
    return send(res, 200, enriched);
  }
  if (url.pathname === '/conversations/requests' && req.method === 'POST') { if (isPaused(user)) return send(res, 403, { error: 'profile-paused', profilePaused: true }); if (user.moderationStatus !== 'approved') return send(res, 403, { error: 'profile-pending-approval', moderationStatus: user.moderationStatus }); if (!b.userId || b.userId === user.id) return send(res, 400, { error: 'invalid-recipient' }); const recipientUser = userById(b.userId); if ((user.role === 'admin' && recipientUser?.isTestProfile !== true) || (recipientUser && recipientUser.role === 'admin')) return send(res, 403, { error: 'admin-contact-only' }); if (!recipientUser || isPaused(recipientUser) || isBanned(recipientUser) || recipientUser.moderationStatus !== 'approved') return send(res, 403, { error: 'recipient-unavailable' }); if (eitherBlocked(user, recipientUser)) return send(res, 403, { error: 'blocked' }); const existingReq = conversations.find((c) => c.from === user.id && c.to === b.userId && c.status !== 'rejected' && !c.recipeId);
    if (existingReq) return send(res, 200, existingReq);
    const c = { id: token().slice(0, 12), from: user.id, to: b.userId, status: 'pending', createdAt: new Date().toISOString() }; conversations.push(c); await store.saveConversation(c); await trackAudience('discussion_opened', user, { subjectId: c.id, recipientId: c.to }); if (c.to !== user.id) await notify(c.to, 'request-received', { actorId: user.id, actorName: senderDisplayName(user), conversationId: c.id }); return send(res, 201, c); }
  const recipeMatch = url.pathname.match(/^\/recipes\/([^/]+)$/);
  if (recipeMatch && req.method === 'PUT') {
    const r = recipes.find((x) => String(x.id) === recipeMatch[1]); if (!r) return send(res, 404, { error: 'not-found' });
    if (r.ownerId !== user.id && user.role !== 'admin') return send(res, 403, { error: 'forbidden' });
    const validation = validateRecipePayload(b, { partial: true }); if (!validation.ok) return send(res, 400, { error: 'invalid-recipe', fields: validation.fields });
    const clean = cleanRecipePatch(b);
    const owner = r.ownerId ? userById(r.ownerId) : null;
    // Candidat séparé : si la photo est invalide, la recette stockée
    // n'est pas touchée. Auteur toujours forcé depuis le compte
    // propriétaire, statut de modération jamais pris du client.
    const candidate = { ...r, ...clean, id: r.id, ownerId: r.ownerId, createdAt: r.createdAt, updatedAt: new Date().toISOString(),
      ...(owner ? { author: displayName(owner), authorPhoto: visiblePhoto(owner) } : {}) };
    const changed = Object.entries(clean).some(([key, value]) => JSON.stringify(r[key]) !== JSON.stringify(value));
    // Tout changement de contenu/photo par le membre repasse en
    // modération (logique existante) ; l'admin qui modère garde le
    // statut en place, il le change via la file ou le lot admin.
    if (changed && user.role !== 'admin') {
      const m = await moderateRecipeImage(candidate, recipeImageOf(candidate));
      if (!m.ok) return send(res, 400, m);
    }
    Object.assign(r, candidate);
    await store.saveRecipe(r); return send(res, 200, r);
  }
  const friendDel = url.pathname.match(/^\/friends\/([^/]+)$/);
  if (friendDel && req.method === 'DELETE') { const removedIds = []; for (let i = conversations.length - 1; i >= 0; i--) { const c = conversations[i]; if ((c.from === user.id && c.to === friendDel[1]) || (c.to === user.id && c.from === friendDel[1])) { removedIds.push(c.id); conversations.splice(i, 1); } } for (let i = messages.length - 1; i >= 0; i--) if (removedIds.includes(messages[i].conversationId)) messages.splice(i, 1); await deleteNotificationsWhere((n) => removedIds.includes(String(n.conversationId || ''))); for (const id of removedIds) await store.deleteMessagesForConversation(id); await store.deleteConversationsBetween(user.id, friendDel[1]); return send(res, 200, { ok: true }); }
  if (url.pathname === '/conversations/share-recipe' && req.method === 'POST') {
    if (isPaused(user)) return send(res, 403, { error: 'profile-paused', profilePaused: true });
    if (user.moderationStatus !== 'approved') return send(res, 403, { error: 'profile-pending-approval', moderationStatus: user.moderationStatus });
    const batchIds = Array.isArray(b.userIds) ? [...new Set(b.userIds.map(String).filter((id) => id && id !== user.id))].slice(0, 50) : null;
    if ((!b.userId && !batchIds?.length) || b.userId === user.id || !b.recipeId) return send(res, 400, { error: 'invalid-share' });
    const shared = recipes.find((r) => String(r.id) === String(b.recipeId));
    if (!shared || (!isRecipePublic(shared) && !(isTestRecipe(shared) && audienceExcludedUser(user) && (shared.ownerId === user.id || user.role === 'admin')))) return send(res, 404, { error: 'recipe-not-found' });
    if (batchIds) {
      const results = [];
      for (const recipientId of batchIds) {
        const recipient = [...users.values()].find((u) => u.id === recipientId && (!isTestRecipe(shared) || audienceExcludedUser(u)) && u.moderationStatus === 'approved' && (u.role !== 'admin' || user.role === 'admin') && !isPaused(u) && !eitherBlocked(user, u) && !emailBlocked(u));
        const conversation = conversations.find((c) => c.status === 'approved' &&
          ((c.from === user.id && c.to === recipientId) || (c.to === user.id && c.from === recipientId)));
        if (!recipient || !conversation) { results.push({ userId: recipientId, ok: false, error: 'connection-not-approved' }); continue; }
        const message = await createMessage(conversation, user, cleanText(b.text, 2000) || sharePresetText(b.preset, b.lang || user.lang), shared.id);
        results.push({ userId: recipientId, ok: true, conversationId: conversation.id, message: publicMessage(message) });
      }
      return send(res, results.some((r) => r.ok) ? 201 : 403, { ok: results.every((r) => r.ok), results });
    }
    const shareTarget = userById(b.userId); if (shareTarget && shareTarget.role === 'admin' && user.role !== 'admin') return send(res, 403, { error: 'admin-contact-only' });
    const existing = conversations.find((c) => c.status !== 'rejected' &&
      ((c.from === user.id && c.to === b.userId) || (c.to === user.id && c.from === b.userId)));
    if (isTestRecipe(shared) && shareTarget && !audienceExcludedUser(shareTarget)) return send(res, 403, { error: 'test-recipient-required' });
    if (user.role === 'admin' && shareTarget?.isTestProfile !== true && existing?.status !== 'approved') return send(res, 403, { error: 'admin-contact-only' });
    if ((!shareTarget && existing) || (shareTarget && (isPaused(shareTarget) || isBanned(shareTarget) || eitherBlocked(user, shareTarget)))) return send(res, 403, { error: 'recipient-unavailable', otherDeleted: !shareTarget });
    if (existing && existing.status === 'approved') {
      const message = await createMessage(existing, user, cleanText(b.text, 2000) || sharePresetText(b.preset, b.lang || user.lang), shared.id);
      return send(res, 201, { ...existing, message: publicMessage(message) });
    }
    if (existing) {
      existing.recipeId = String(shared.id); existing.updatedAt = new Date().toISOString();
      await store.saveConversation(existing);
      return send(res, 200, existing);
    }
    const c = { id: token().slice(0, 12), from: user.id, to: b.userId, recipeId: String(shared.id), status: 'pending', createdAt: new Date().toISOString() };
    conversations.push(c); await store.saveConversation(c); await trackAudience('discussion_opened', user, { subjectId: c.id, recipientId: c.to });
    await notify(c.to, 'request-received', { actorId: user.id, actorName: senderDisplayName(user), conversationId: c.id, recipeId: c.recipeId, recipeName: recipeLabel(shared) });
    return send(res, 201, c);
  }
  if (recipeMatch && req.method === 'DELETE') { const out = await createDeletionRequest(user, [{ type: 'recipe', id: recipeMatch[1] }]); return send(res, out.status, out.body); }
  const reviewDel = url.pathname.match(/^\/(?:reviews|comments)\/([^/]+)$/);
  if (reviewDel && req.method === 'PATCH') {
    if (user.role === 'admin') return send(res, 403, { error: 'admin-use-moderation' });
    const review = reviews.find((x) => x.id === reviewDel[1] && x.kind !== 'rating');
    if (!review) return send(res, 404, { error: 'not-found' });
    if (review.userId !== user.id) return send(res, 403, { error: 'forbidden' });
    if (commentMutedUntil(user)) return send(res, 403, { error: 'comment-muted', mutedUntil: commentMutedUntil(user) });
    const content = cleanText(b.content ?? b.comment ?? b.text, 1000);
    if (content.length < 2) return send(res, 400, { error: 'comment-too-short', fields: ['comment'] });
    const languageCheck = checkCommentLanguage(content);
    if (languageCheck.blocked) { const result = await applyCommentSanction(user, languageCheck.severe); return send(res, 403, { error: 'comment-language-blocked', ...result }); }
    const qualityCheck = validateCommentContent(content);
    if (!qualityCheck.ok) return send(res, 400, { error: 'comment-invalid-content', reason: qualityCheck.reason, fields: ['comment'] });
    review.comment = content; review.content = content;
    review.editedAt = new Date().toISOString(); review.updatedAt = review.editedAt;
    await store.saveReview(review);
    return send(res, 200, publicComment(review));
  }
  if (reviewDel && req.method === 'DELETE') {
    const review = reviews.find((x) => x.id === reviewDel[1] && x.kind !== 'rating');
    if (review && review.userId === user.id && user.role !== 'admin') {
      const index = reviews.indexOf(review);
      reviews.splice(index, 1);
      const persisted = await store.deleteReview(review);
      if (store.mode === 'postgres' && !persisted) { reviews.splice(index, 0, review); return send(res, 503, { error: 'persistence-failed' }); }
      return send(res, 200, { ok: true, deleted: review.id, ratingSummary: ratingSummary(review.recipeId, user) });
    }
    const out = await createDeletionRequest(user, [{ type: 'review', id: reviewDel[1] }]); return send(res, out.status, out.body);
  }
  if (url.pathname === '/profile' && req.method === 'PUT' && user.role === 'admin') { const nextFirst = typeof b.firstName === 'string' ? b.firstName.trim().slice(0, 60) : String(user.firstName || ''); const nextLast = typeof b.lastName === 'string' ? b.lastName.trim().slice(0, 60) : String(user.lastName || ''); if (!nextFirst || !nextLast) return send(res, 400, { error: 'profile-incomplete', fields: [!nextFirst && 'firstName', !nextLast && 'lastName'].filter(Boolean) }); const beforeAdmin = { firstName: user.firstName, lastName: user.lastName }; user.firstName = nextFirst; user.lastName = nextLast; const persistedAdmin = await store.saveUser(user); if (store.mode === 'postgres' && !persistedAdmin) { Object.assign(user, beforeAdmin); return send(res, 503, { error: 'persistence-failed' }); } return send(res, 200, { id: user.id, email: user.email, firstName: user.firstName, lastName: user.lastName, role: user.role, moderationStatus: user.moderationStatus, profilePaused: false, photo: null, bio: '', specialties: [], photoStatus: null, photoPending: false, pendingPhoto: null }); }
  if (url.pathname === '/profile' && req.method === 'PUT') { const beforeProfile = { firstName: user.firstName, lastName: user.lastName, bio: user.bio, specialties: user.specialties, manualCity: user.manualCity, photo: user.photo, moderationStatus: user.moderationStatus, accountStatus: user.accountStatus, reviewRequestedAt: user.reviewRequestedAt }; const nextBio = typeof b.bio === 'string' ? b.bio.trim().slice(0, 500) : String(user.bio || '').trim(); const isProfileSave = ['firstName','lastName','bio','specialties'].some((k) => k in b); if (isProfileSave) { const nextFirst = typeof b.firstName === 'string' ? b.firstName.trim() : String(user.firstName || '').trim(); const nextLast = typeof b.lastName === 'string' ? b.lastName.trim() : String(user.lastName || '').trim(); const nextSpecs = Array.isArray(b.specialties) ? b.specialties.map((x) => String(x).trim()).filter(Boolean) : (user.specialties || []); const missingFields = []; if (!nextFirst) missingFields.push('firstName'); if (!nextLast) missingFields.push('lastName'); if (!hasValidProfileBio(nextBio)) missingFields.push('bio'); if (!nextSpecs.length) missingFields.push('specialties'); if (missingFields.length) return send(res, 400, { error: 'profile-incomplete', fields: missingFields, minBioLength: PROFILE_BIO_MIN_LENGTH }); } if (typeof b.firstName === 'string' && b.firstName.trim()) user.firstName = b.firstName.trim().slice(0, 60); if (typeof b.lastName === 'string' && b.lastName.trim()) user.lastName = b.lastName.trim().slice(0, 60); user.bio = nextBio; if (Array.isArray(b.specialties)) user.specialties = b.specialties.map((x) => String(x).trim().slice(0, 40)).filter(Boolean).slice(0, 8); if (typeof b.manualCity === 'string') user.manualCity = b.manualCity.trim().replace(/\s+/g, ' ').slice(0, 60); let photoStatus = null; if (b.photo) { const v = validateImageDataUrl(b.photo); if (!v.ok) return send(res, 400, v); const c = user.role === 'admin' ? { status: 'approved', reason: 'admin-own-photo' } : await classifyFoodImage(b.photo); photoStatus = c.status; if (c.status === 'approved') user.photo = b.photo; else if (c.status === 'pending') { const item = { id: token().slice(0, 12), kind: 'profile-photo', recipeId: null, ownerId: user.id, image: b.photo, status: 'pending', reason: c.reason, createdAt: new Date().toISOString() }; moderationQueue.push(item); await store.saveModerationItem(item); await notifyAdmin({ type: 'profile-photo-pending', queueId: item.id, ownerId: user.id, firstName: user.firstName, lastName: user.lastName, email: user.email, createdAt: item.createdAt }); } } const reviewRequested = isProfileSave && user.moderationStatus === 'rejected'; if (reviewRequested) { user.moderationStatus = 'pending'; user.accountStatus = accountStatusOf(user); user.reviewRequestedAt = new Date().toISOString(); } const persistedProfile = await store.saveUser(user); if (store.mode === 'postgres' && !persistedProfile) { Object.assign(user, beforeProfile); return send(res, 503, { error: 'persistence-failed', message: 'Profil non enregistré, réessaie.' }); } if (reviewRequested) await notifyAdmin({ type: 'profile-pending-approval', userId: user.id, email: user.email, firstName: user.firstName, lastName: user.lastName, createdAt: user.createdAt }); return send(res, 200, { reviewRequested, id: user.id, email: user.email, firstName: user.firstName, lastName: user.lastName, role: user.role, moderationStatus: user.moderationStatus, profilePaused: isPaused(user), photo: user.photo || null, bio: user.bio || '', specialties: user.specialties || [], manualCity: user.manualCity || '', photoStatus, photoPending: photoStatus === 'pending', pendingPhoto: photoStatus === 'pending' ? b.photo : null }); }
  if (url.pathname === '/friends' && req.method === 'GET') { const ids = conversations.filter((c) => c.status === 'approved' && !c.adminDirect && (c.from === user.id || c.to === user.id)).map((c) => c.from === user.id ? c.to : c.from); return send(res, 200, [...new Set(ids)].filter((id) => userById(id)?.moderationStatus === 'approved' && !isPaused(userById(id)) && !isBanned(userById(id)))); } // refusé/pausé/banni/supprimé : hors liste publique

  const threadMatch = url.pathname.match(/^\/conversations\/([^/]+)\/messages$/);
  if (threadMatch && (req.method === 'GET' || req.method === 'POST')) {
    const conversation = conversations.find((c) => c.id === threadMatch[1]);
    if (!conversation) return send(res, 404, { error: 'not-found' });
    if (conversation.from !== user.id && conversation.to !== user.id) return send(res, 403, { error: 'forbidden' });
    if (conversation.status !== 'approved') return send(res, 403, { error: 'connection-not-approved', status: conversation.status });
    if (!conversation.adminDirect && isPaused(user)) return send(res, 403, { error: 'profile-paused', profilePaused: true });
    if (!conversation.adminDirect && user.moderationStatus !== 'approved') return send(res, 403, { error: 'profile-pending-approval', moderationStatus: user.moderationStatus });
    if (req.method === 'POST') { const otherUser = userById(conversation.from === user.id ? conversation.to : conversation.from); if (!otherUser) return send(res, 403, { error: 'recipient-unavailable', otherDeleted: true, replyable: false }); if (conversation.adminDirect && user.role !== 'admin' && conversation.replyable !== true) return send(res, 403, { error: 'replies-disabled', replyable: false }); if (!conversation.adminDirect && isPaused(user)) return send(res, 403, { error: 'profile-paused', profilePaused: true }); if (user.role === 'admin' && (isPaused(otherUser) || isBanned(otherUser))) return send(res, 403, { error: 'recipient-unavailable' }); if (!conversation.adminDirect && (isPaused(otherUser) || isBanned(otherUser))) return send(res, 403, { error: 'recipient-unavailable' }); if (!conversation.adminDirect && eitherBlocked(user, otherUser)) return send(res, 403, { error: 'blocked' }); if (!conversation.adminDirect && otherUser && otherUser.role === 'admin' && user.role !== 'admin') return send(res, 403, { error: 'admin-contact-only' }); }
    if (req.method === 'GET') {
      const limit = Math.min(100, Math.max(1, Number(url.searchParams.get('limit')) || 50));
      const deletedAt = convPrefs(conversation, user.id).deletedAt || null; const list = messages.filter((m) => m.conversationId === conversation.id && (m.moderationStatus || 'approved') !== 'deleted' && !(Array.isArray(m.hiddenFor) && m.hiddenFor.includes(user.id)) && (!deletedAt || String(m.createdAt) > String(deletedAt)))
        .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt))).slice(-limit);
      const pinnedMsg = conversation.pinnedMessageId ? messages.find((m) => m.id === conversation.pinnedMessageId && (m.moderationStatus || 'approved') === 'approved') : null;
      const otherUser = userById(conversation.from === user.id ? conversation.to : conversation.from);
      return send(res, 200, { conversationId: conversation.id, adminDirect: conversation.adminDirect === true, otherDeleted: !otherUser, otherName: otherUser ? senderDisplayName(otherUser) : 'Chef not found', otherPhoto: visiblePhoto(otherUser), replyable: !otherUser ? false : (conversation.adminDirect ? conversation.replyable === true : true), messages: list.map(publicMessage), pinnedMessage: pinnedMsg ? publicMessage(pinnedMsg) : null,
        unreadCount: list.filter((m) => m.recipientId === user.id && !m.readAt && (m.moderationStatus || 'approved') === 'approved').length });
    }
    if (contentRateLimited('message:' + user.id, 60)) return send(res, 429, { error: 'rate-limited' });
    const text = cleanText(b.text ?? b.message, 2000);
    const recipeId = b.recipeId ? String(b.recipeId) : null;
    if (!text && !recipeId) return send(res, 400, { error: 'message-empty', fields: ['text'] });
    if (recipeId) {
      const shared = recipes.find((r) => String(r.id) === recipeId);
      if (!shared || !isRecipePublic(shared)) return send(res, 404, { error: 'recipe-not-found' });
    }
    let replyTo = null;
    if (b.replyToId) { replyTo = messages.find((m) => m.id === String(b.replyToId) && m.conversationId === conversation.id && (m.moderationStatus || 'approved') === 'approved'); if (!replyTo) return send(res, 400, { error: 'reply-target-not-found' }); }
    const message = await createMessage(conversation, user, text, recipeId, { replyTo });
    return send(res, 201, publicMessage(message));
  }
  const threadRead = url.pathname.match(/^\/conversations\/([^/]+)\/read$/);
  if (threadRead && req.method === 'POST') {
    const conversation = conversations.find((c) => c.id === threadRead[1]);
    if (!conversation) return send(res, 404, { error: 'not-found' });
    if (conversation.from !== user.id && conversation.to !== user.id) return send(res, 403, { error: 'forbidden' });
    let marked = 0;
    for (const message of messages.filter((m) => m.conversationId === conversation.id && m.recipientId === user.id && !m.readAt)) {
      message.readAt = new Date().toISOString(); marked++; await store.saveMessage(message);
    }
    return send(res, 200, { ok: true, marked, unreadCount: 0 });
  }
  const messageAction = url.pathname.match(/^\/messages\/([^/]+)\/(reaction|pin|hide|forward|translate)$/);
  if (messageAction && req.method === 'POST') {
    const message = messages.find((m) => m.id === messageAction[1] && (m.moderationStatus || 'approved') === 'approved');
    if (!message) return send(res, 404, { error: 'not-found' });
    if (message.senderId !== user.id && message.recipientId !== user.id) return send(res, 403, { error: 'forbidden' });
    const conversation = conversations.find((c) => c.id === message.conversationId);
    if (messageAction[2] === 'reaction') {
      const allowed = ['❤️','😂','😮','😢','😡','👍'];
      if (!allowed.includes(b.emoji)) return send(res, 400, { error: 'invalid-reaction' });
      if (!Array.isArray(message.reactions)) message.reactions = [];
      const mine = message.reactions.find((r) => r.userId === user.id);
      if (mine && mine.emoji === b.emoji) message.reactions = message.reactions.filter((r) => r.userId !== user.id);
      else if (mine) mine.emoji = b.emoji;
      else message.reactions.push({ userId: user.id, emoji: b.emoji });
      await store.saveMessage(message);
      return send(res, 200, { ok: true, message: publicMessage(message) });
    }
    if (messageAction[2] === 'pin') {
      if (!conversation) return send(res, 404, { error: 'not-found' });
      conversation.pinnedMessageId = b.pinned === false ? null : message.id;
      await store.saveConversation(conversation);
      return send(res, 200, { ok: true, pinnedMessageId: conversation.pinnedMessageId, pinnedMessage: conversation.pinnedMessageId ? publicMessage(message) : null });
    }
    if (messageAction[2] === 'hide') {
      if (!Array.isArray(message.hiddenFor)) message.hiddenFor = [];
      if (!message.hiddenFor.includes(user.id)) message.hiddenFor.push(user.id);
      await store.saveMessage(message);
      return send(res, 200, { ok: true, hiddenForMe: true });
    }
    if (messageAction[2] === 'translate') {
      const targetLang = ['fr', 'en', 'es'].includes(b.targetLang) ? b.targetLang : null;
      if (!targetLang) return send(res, 400, { error: 'invalid-target-lang', fields: ['targetLang'] });
      if (!message.text) return send(res, 400, { error: 'nothing-to-translate' });
      const result = await translateTexts([message.text], targetLang, 'auto');
      if (!result.ok) return send(res, result.configured ? 502 : 501, { error: result.error, configured: result.configured });
      return send(res, 200, { ok: true, configured: true, targetLang, translatedText: result.translations[0] });
    }
    // forward : vers membres avec conversation approuvée seulement
    const ids = [...new Set((Array.isArray(b.userIds) ? b.userIds : [b.userId]).map(String).filter((id) => id && id !== user.id))].slice(0, 20);
    if (!ids.length) return send(res, 400, { error: 'invalid-recipient' });
    const results = [];
    for (const rid of ids) {
      const recipient = userById(rid);
      const conv = conversations.find((c) => c.status === 'approved' && ((c.from === user.id && c.to === rid) || (c.to === user.id && c.from === rid)));
      if (!recipient || !conv || recipient.moderationStatus !== 'approved' || isPaused(recipient) || isBanned(recipient) || eitherBlocked(user, recipient) || (recipient.role === 'admin' && user.role !== 'admin')) { results.push({ userId: rid, ok: false, error: 'connection-not-approved' }); continue; }
      const fwd = await createMessage(conv, user, message.text || (message.recipeId ? sharePresetText(b.preset, b.lang || user.lang) : ''), message.recipeId || null);
      results.push({ userId: rid, ok: true, conversationId: conv.id, message: publicMessage(fwd) });
    }
    return send(res, results.some((r) => r.ok) ? 201 : 403, { ok: results.every((r) => r.ok), results });
  }
  const messageReport = url.pathname.match(/^\/messages\/([^/]+)\/report$/);
  if (messageReport && req.method === 'POST') {
    const message = messages.find((m) => m.id === messageReport[1] && (m.moderationStatus || 'approved') === 'approved');
    if (!message) return send(res, 404, { error: 'not-found' });
    if (message.senderId !== user.id && message.recipientId !== user.id) return send(res, 403, { error: 'forbidden' });
    if (message.senderId === user.id) return send(res, 400, { error: 'cannot-report-own-content' });
    const report = await reportContent(user, 'message', message, b.reason);
    return send(res, report.duplicate ? 200 : 201, { ok: true, reported: true, duplicate: report.duplicate, reportId: report.item.id });
  }
  const messageDelete = url.pathname.match(/^\/messages\/([^/]+)$/);
  if (messageDelete && req.method === 'DELETE') {
    const message = messages.find((m) => m.id === messageDelete[1]);
    if (!message) return send(res, 404, { error: 'not-found' });
    if (message.senderId !== user.id && !['admin', 'moderator'].includes(user.role)) return send(res, 403, { error: 'forbidden' });
    // Admin connecté supprimant son propre message : direct après confirmation simple côté interface, sans e-mail niveau 2.
    if (message.senderId === user.id && user.role === 'admin') {
      message.text = ''; message.recipeId = null; message.recipeName = ''; message.recipeSlug = '';
      message.moderationStatus = 'deleted'; message.deletedAt = new Date().toISOString();
      await store.saveMessage(message);
      await deleteNotificationsWhere((n) => String(n.messageId || '') === String(message.id));
      const conv = conversations.find((c) => c.id === message.conversationId);
      if (conv && conv.pinnedMessageId === message.id) { conv.pinnedMessageId = null; await store.saveConversation(conv); }
      return send(res, 200, { ok: true, deleted: true, direct: true, id: message.id });
    }
    const out = await createDeletionRequest(user, [{ type: 'message', id: message.id }]); return send(res, out.status, out.body);
  }
  const convReplyableMatch = url.pathname.match(/^\/conversations\/([^/]+)\/replyable$/);
  if (convReplyableMatch && req.method === 'PATCH') { if (user.role !== 'admin' || user.moderationStatus !== 'approved' || emailBlocked(user)) return send(res, 403, { error: 'admin-session-required' }); const c = conversations.find((x) => x.id === convReplyableMatch[1]); if (!c) return send(res, 404, { error: 'not-found' }); if (!c.adminDirect || (c.from !== user.id && c.to !== user.id)) return send(res, 403, { error: 'admin-direct-only' }); if (typeof b.replyable !== 'boolean') return send(res, 400, { error: 'invalid-replyable', fields: ['replyable'] }); c.replyable = b.replyable; c.updatedAt = new Date().toISOString(); const persisted = await store.saveConversation(c); if (store.mode === 'postgres' && !persisted) return send(res, 503, { error: 'persistence-failed' }); return send(res, 200, { ok: true, conversationId: c.id, adminDirect: true, replyable: c.replyable }); }
  const convPrefsMatch = url.pathname.match(/^\/conversations\/([^/]+)\/preferences$/);
  if (convPrefsMatch && req.method === 'POST') { const c = conversations.find((x) => x.id === convPrefsMatch[1]); if (!c) return send(res, 404, { error: 'not-found' }); if (c.from !== user.id && c.to !== user.id) return send(res, 403, { error: 'forbidden' }); if (!c.prefs || typeof c.prefs !== 'object') c.prefs = {}; const mine = { ...(c.prefs[user.id] || {}) }; if (typeof b.pinned === 'boolean') mine.pinned = b.pinned; if (typeof b.muted === 'boolean') mine.muted = b.muted; if (b.deleted === true) { mine.deletedAt = new Date().toISOString(); mine.pinned = false; } if (b.deleted === false) mine.deletedAt = null; c.prefs[user.id] = mine; const persisted = await store.saveConversation(c); if (store.mode === 'postgres' && !persisted) return send(res, 503, { error: 'persistence-failed' }); if (b.deleted === true) await deleteNotificationsWhere((n) => n.userId === user.id && String(n.conversationId || '') === String(c.id)); return send(res, 200, { ok: true, conversationId: c.id, pinned: mine.pinned === true, muted: mine.muted === true, deleted: !!mine.deletedAt, unreadCount: unreadNotifCount(user) }); }
  const convCancel = url.pathname.match(/^\/conversations\/([^/]+)$/);
  if (convCancel && req.method === 'DELETE') { const i = conversations.findIndex((x) => x.id === convCancel[1]); if (i < 0) return send(res, 404, { error: 'not-found' }); const c = conversations[i]; if (c.from !== user.id && c.to !== user.id) return send(res, 403, { error: 'forbidden' }); conversations.splice(i, 1); for (let j = messages.length - 1; j >= 0; j--) if (messages[j].conversationId === c.id) messages.splice(j, 1); await deleteNotificationsWhere((n) => String(n.conversationId || '') === String(c.id)); await store.deleteMessagesForConversation(c.id); await store.deleteConversation(c.id); const otherId = c.from === user.id ? c.to : c.from; await notify(otherId, 'request-cancelled', { actorId: user.id, actorName: senderDisplayName(user), recipeId: c.recipeId || null }); return send(res, 200, { ok: true, cancelled: c.id }); }
  const convMatch = url.pathname.match(/^\/conversations\/([^/]+)\/(approve|reject)$/);
  if (convMatch && req.method === 'POST') { const c = conversations.find((x) => x.id === convMatch[1]); if (!c) return send(res, 404, { error: 'not-found' }); if (c.to !== user.id) return send(res, 403, { error: 'forbidden' }); if (conversationInvolvesAdmin(c)) return send(res, 403, { error: 'admin-contact-only' }); if (convMatch[2] === 'approve' && (isPaused(user) || isPaused(userById(c.from)))) return send(res, 403, { error: 'profile-paused', profilePaused: true }); if (convMatch[2] === 'approve' && !userById(c.from)) return send(res, 403, { error: 'recipient-unavailable', otherDeleted: true }); if (convMatch[2] === 'approve' && eitherBlocked(user, userById(c.from))) return send(res, 403, { error: 'blocked' }); const wasApproved = c.status === 'approved'; c.status = convMatch[2] === 'approve' ? 'approved' : 'rejected'; c.updatedAt = new Date().toISOString(); await store.saveConversation(c);
    if (c.status === 'approved' && !wasApproved && c.recipeId && !messages.some((m) => m.conversationId === c.id && String(m.recipeId) === String(c.recipeId))) {
      const sender = userById(c.from);
      if (sender) await createMessage(c, sender, '', c.recipeId);
    }
    await notify(c.from, c.status === 'approved' ? 'request-approved' : 'request-rejected', { actorId: user.id, actorName: senderDisplayName(user), conversationId: c.id, recipeId: c.recipeId || null }); return send(res, 200, c); }
  return send(res, 404, { error: 'not-found' });
  } catch (e) { return send(res, 500, { error: 'server-error' }); }
});
if (require.main === module) ready.then(async () => {
  try { await runRetentionCleanup(); } catch (e) { console.warn('[retention] nettoyage initial échoué', e.message); }
  const retentionTimer = setInterval(() => { runRetentionCleanup().catch((e) => console.warn('[retention] nettoyage quotidien échoué', e.message)); }, 24 * 60 * 60 * 1000);
  retentionTimer.unref();
  server.listen(port, () => console.log('Chefs’ Compass API', port, 'persistence:', store.mode));
});
server.ready = ready;
server.store = store;
server.users = users; // accès tests uniquement, jamais exposé en HTTP
server.runRetentionCleanup = runRetentionCleanup;
server.deletionState = state; // accès tests uniquement, jamais exposé en HTTP
module.exports = server;
