// Modération Chefs’ Compass — 0 € strict, aucun service payant, aucune clé inventée.
// - Validation photo serveur : type réel (magic bytes), taille, dimensions.
// - Reconnaissance IA plats : provider HTTP configurable par variables d'environnement
//   (IMAGE_MODERATION_URL / IMAGE_MODERATION_API_KEY). Sans provider configuré,
//   l'image part en file de modération manuelle (pending), jamais publiée automatiquement.
// - Notification admin : webhook (MODERATION_WEBHOOK_URL) et/ou e-mail Resend
//   (RESEND_API_KEY + ADMIN_NOTIFICATION_EMAIL, repli ADMIN_EMAIL) si
//   configurés ; sinon journal serveur honnête. ADMIN_NOTIFICATION_EMAIL ne
//   sert qu'au destinataire : le rôle admin reste lié à ADMIN_EMAIL seul.
const { buildAdminEmail } = require('./emails');
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MIN_DIM = 200;
const MAX_DIM = 6000;

function parseDataUrl(value) {
  if (typeof value !== 'string') return null;
  const m = value.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!m) return null;
  let buf;
  try { buf = Buffer.from(m[2], 'base64'); } catch { return null; }
  return { mime: m[1], buf };
}

function sniffType(buf) {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buf.length >= 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}

function dimensions(buf, type) {
  try {
    if (type === 'image/png' && buf.length >= 24 && buf.toString('ascii', 12, 16) === 'IHDR') {
      return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
    }
    if (type === 'image/jpeg') {
      let i = 2;
      while (i + 9 < buf.length) {
        if (buf[i] !== 0xff) { i++; continue; }
        const marker = buf[i + 1];
        if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
          return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
        }
        const len = buf.readUInt16BE(i + 2);
        if (len < 2) break;
        i += 2 + len;
      }
      return null;
    }
    if (type === 'image/webp' && buf.length >= 30) {
      const chunk = buf.toString('ascii', 12, 16);
      if (chunk === 'VP8X') return { width: 1 + buf.readUIntLE(24, 3), height: 1 + buf.readUIntLE(27, 3) };
      if (chunk === 'VP8L') {
        const b = buf.readUInt32LE(21);
        return { width: 1 + (b & 0x3fff), height: 1 + ((b >> 14) & 0x3fff) };
      }
      if (chunk === 'VP8 ') return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
    }
  } catch { return null; }
  return null;
}

// Valide une photo envoyée en data URL. Retourne {ok, mime, bytes, width, height} ou {ok:false, error}.
function validateImageDataUrl(value) {
  const parsed = parseDataUrl(value);
  if (!parsed) return { ok: false, error: 'image-type-not-allowed' }; // jpeg/png/webp base64 uniquement
  const { mime, buf } = parsed;
  if (buf.length === 0 || buf.length > MAX_IMAGE_BYTES) return { ok: false, error: 'image-too-large', maxBytes: MAX_IMAGE_BYTES };
  const real = sniffType(buf);
  if (!real || real !== mime) return { ok: false, error: 'image-content-mismatch' }; // extension/MIME mensonger refusé
  const dim = dimensions(buf, real);
  if (!dim) return { ok: false, error: 'image-unreadable' };
  if (dim.width < MIN_DIM || dim.height < MIN_DIM) return { ok: false, error: 'image-too-small', minDimension: MIN_DIM, ...dim };
  if (dim.width > MAX_DIM || dim.height > MAX_DIM) return { ok: false, error: 'image-dimensions-too-large', maxDimension: MAX_DIM, ...dim };
  return { ok: true, mime: real, bytes: buf.length, ...dim };
}

// Reconnaissance IA : le provider configuré reçoit {image, task:'food-or-not'} et doit
// répondre {food:boolean, score:0..1, labels?:string[]}. Sans provider ou en cas de
// doute/erreur : pending (modération manuelle), jamais approved par défaut.
async function classifyFoodImage(imageDataUrl) {
  const url = process.env.IMAGE_MODERATION_URL;
  if (!url) return { status: 'pending', reason: 'ai-not-configured' };
  const threshold = Math.min(0.99, Math.max(0.5, Number(process.env.IMAGE_MODERATION_THRESHOLD) || 0.7));
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    let res;
    try {
      res = await fetch(url, {
        method: 'POST', signal: ctrl.signal,
        headers: { 'Content-Type': 'application/json', ...(process.env.IMAGE_MODERATION_API_KEY ? { Authorization: 'Bearer ' + process.env.IMAGE_MODERATION_API_KEY } : {}) },
        body: JSON.stringify({ image: imageDataUrl, task: 'food-or-not' }),
      });
    } finally { clearTimeout(timer); }
    if (!res.ok) return { status: 'pending', reason: 'ai-provider-error' };
    const data = await res.json().catch(() => ({}));
    const score = Number(data.score);
    const labels = Array.isArray(data.labels) ? data.labels.map((x) => String(x).slice(0, 60)).slice(0, 10) : [];
    if (data.food === true && score >= threshold) return { status: 'approved', reason: 'ai-food', score, labels };
    if (data.food === false && score >= threshold) return { status: 'rejected', reason: 'ai-not-food', score, labels };
    return { status: 'pending', reason: 'ai-uncertain', score: Number.isFinite(score) ? score : null, labels };
  } catch {
    return { status: 'pending', reason: 'ai-provider-unreachable' };
  }
}

// Destinataire des e-mails admin/modération : boîte dédiée prioritaire,
// repli sur ADMIN_EMAIL. Ne change jamais qui obtient le rôle admin.
function adminNotificationEmail(env = process.env) {
  return String(env.ADMIN_NOTIFICATION_EMAIL || env.ADMIN_EMAIL || '').trim().toLowerCase();
}

// Notification admin honnête : webhook et/ou Resend si configurés, sinon journal.
async function notifyAdmin(event) {
  const channels = [];
  if (process.env.MODERATION_WEBHOOK_URL) {
    try {
      const res = await fetch(process.env.MODERATION_WEBHOOK_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(event) });
      if (res.ok) channels.push('webhook');
    } catch { /* journal ci-dessous */ }
  }
  const notificationEmail = adminNotificationEmail();
  if (process.env.RESEND_API_KEY && notificationEmail) {
    try {
      // E-mail admin lisible par un humain : modèle premium, français simple,
      // aucun JSON ni détail technique (le webhook garde son format).
      const configured = String(process.env.FRONTEND_URL || '').replace(/\/$/, '');
      const siteUrl = !configured || configured.includes('arpimentel.github.io') ? 'https://chef-compass.fr' : configured;
      const message = buildAdminEmail(event, { siteUrl });
      const res = await fetch(process.env.RESEND_API_URL || 'https://api.resend.com/emails', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + process.env.RESEND_API_KEY },
        body: JSON.stringify({
          from: String(process.env.MAIL_FROM || process.env.ADMIN_EMAIL_FROM || 'Chefs’ Compass <onboarding@resend.dev>').replace(/ChefCompass/g, 'Chefs’ Compass').replace(/Chef[’']s Compass/g, 'Chefs’ Compass').replace(/\bChef Compass\b/g, 'Chefs’ Compass'),
          to: [notificationEmail],
          subject: message.subject,
          text: message.text,
          html: message.html,
        }),
      });
      if (res.ok) channels.push('email');
    } catch { /* journal ci-dessous */ }
  }
  if (!channels.length) {
    console.log('[moderation] notification admin (aucun canal configuré, journal seulement):', JSON.stringify(event));
    return { sent: false, channel: 'log' };
  }
  return { sent: true, channel: channels.join('+') };
}

module.exports = { validateImageDataUrl, classifyFoodImage, notifyAdmin, adminNotificationEmail, MAX_IMAGE_BYTES, MIN_DIM, MAX_DIM };
