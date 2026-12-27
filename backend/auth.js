// Auth externe Chefs’ Compass — tout est configurable par variables
// d'environnement, rien n'est simulé :
// - E-mail de confirmation : Resend (RESEND_API_KEY, expéditeur MAIL_FROM).
//   Sans clé : inscription bloquée honnêtement (sauf ADMIN_EMAIL), aucun compte non vérifié utilisable.
// - Google : vérification du ID token via l'endpoint tokeninfo de Google,
//   audience = GOOGLE_CLIENT_ID. Sans client id : googleConfigured=false.
// - reCAPTCHA (création de compte) : siteverify si RECAPTCHA_SECRET présent,
//   sinon aucun contrôle et recaptchaConfigured=false (réponse honnête).
// Les URLs *_URL ci-dessous ne servent qu'aux tests (stub local) ; en
// production, laisser les valeurs par défaut Google/Resend.
const { buildEmail, normalizeLang, newDeviceLabels, escapeHtml } = require('./emails');

function getAuthConfig(env = process.env) {
  const emailConfigured = Boolean(env.RESEND_API_KEY);
  return {
    emailConfigured,
    emailVerificationRequired: true, // toujours bloquant ; sans Resend, inscription refusée pour tous, admin compris
    googleConfigured: Boolean(env.GOOGLE_CLIENT_ID),
    // Identifiants publics destinés au front, pas des secrets :
    googleClientId: env.GOOGLE_CLIENT_ID || null,
    recaptchaConfigured: Boolean(env.RECAPTCHA_SECRET),
    recaptchaSiteKey: env.RECAPTCHA_SITE_KEY || null,
    imageModerationConfigured: Boolean(env.IMAGE_MODERATION_URL),
    translationConfigured: Boolean(env.TRANSLATION_URL),
    databaseConfigured: Boolean(env.DATABASE_URL),
    adminConfigured: Boolean(env.ADMIN_EMAIL),
  };
}

async function fetchWithTimeout(url, options, fetchImpl, timeoutMs = 8000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetchImpl(url, { ...options, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
}

// reCAPTCHA : non configuré => ok avec configured=false (le front sait qu'il
// n'y a pas de captcha). Configuré => fail-closed (token absent/invalide ou
// Google injoignable = refus), jamais de contournement silencieux.
async function verifyRecaptcha(tokenValue, remoteIp, env = process.env, fetchImpl = fetch) {
  if (!env.RECAPTCHA_SECRET) return { ok: true, configured: false };
  if (!tokenValue) return { ok: false, configured: true, error: 'recaptcha-required' };
  try {
    const params = new URLSearchParams({ secret: env.RECAPTCHA_SECRET, response: String(tokenValue) });
    if (remoteIp) params.set('remoteip', String(remoteIp));
    const res = await fetchWithTimeout(
      env.RECAPTCHA_VERIFY_URL || 'https://www.google.com/recaptcha/api/siteverify',
      { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: params.toString() },
      fetchImpl);
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.success === true) return { ok: true, configured: true };
    return { ok: false, configured: true, error: 'recaptcha-failed' };
  } catch {
    return { ok: false, configured: true, error: 'recaptcha-unreachable' };
  }
}

// Google ID token : vérifié côté serveur via tokeninfo (signature, audience,
// émetteur, expiration, e-mail vérifié). Le front seul ne fait jamais foi.
async function verifyGoogleIdToken(idToken, env = process.env, fetchImpl = fetch) {
  if (!env.GOOGLE_CLIENT_ID) return { ok: false, configured: false, error: 'google-not-configured' };
  if (!idToken) return { ok: false, configured: true, error: 'google-token-required' };
  try {
    const base = env.GOOGLE_TOKENINFO_URL || 'https://oauth2.googleapis.com/tokeninfo';
    const res = await fetchWithTimeout(base + '?id_token=' + encodeURIComponent(String(idToken)), {}, fetchImpl);
    const data = await res.json().catch(() => ({}));
    const emailVerified = data.email_verified === true || data.email_verified === 'true';
    const valid = res.ok
      && data.aud === env.GOOGLE_CLIENT_ID
      && (data.iss === 'accounts.google.com' || data.iss === 'https://accounts.google.com')
      && Number(data.exp) * 1000 > Date.now()
      && typeof data.email === 'string' && data.email.includes('@')
      && typeof data.sub === 'string' && data.sub.length > 0
      && emailVerified;
    if (!valid) return { ok: false, configured: true, error: 'google-token-invalid' };
    return {
      ok: true,
      configured: true,
      profile: {
        email: data.email.trim().toLowerCase(),
        sub: data.sub || null,
        firstName: String(data.given_name || '').slice(0, 60),
        lastName: String(data.family_name || '').slice(0, 60),
      },
    };
  } catch {
    return { ok: false, configured: true, error: 'google-unreachable' };
  }
}

// Lien de confirmation : EMAIL_VERIFICATION_URL (route front dédiée) si défini,
// sinon l'endpoint API via PUBLIC_API_URL, sinon le front avec ?verify-email-token=
// (le front appelle alors POST /auth/verify-email). Le token brut ne transite
// que dans cet e-mail ; seul son hash est stocké côté serveur.
function frontendUrl(env = process.env) {
  const configured = String(env.FRONTEND_URL || '').replace(/\/$/, '');
  // Le site public canonique est Firebase ; l'ancienne démo GitHub Pages ne
  // doit plus recevoir les liens personnels des e-mails.
  if (!configured || configured.includes('arpimentel.github.io')) return 'https://chef-compass.fr';
  return configured;
}

function verificationLink(rawToken, env = process.env, lang = 'fr') {
  const encoded = encodeURIComponent(rawToken);
  const language = normalizeLang(lang);
  if (env.EMAIL_VERIFICATION_URL) {
    return env.EMAIL_VERIFICATION_URL + (env.EMAIL_VERIFICATION_URL.includes('?') ? '&' : '?') + 'token=' + encoded + '&lang=' + language;
  }
  if (env.PUBLIC_API_URL) return env.PUBLIC_API_URL.replace(/\/$/, '') + '/auth/verify-email?token=' + encoded;
  return frontendUrl(env) + '/?lang=' + language + '&verify-email-token=' + encoded;
}

async function sendEmail(to, kind, lang, options, env, fetchImpl) { // options.template = modèle Admin
  if (!env.RESEND_API_KEY || !to) return false;
  const siteUrl = frontendUrl(env);
  const message = buildEmail(kind, lang, { ...options, siteUrl });
  try {
    const res = await fetchWithTimeout(env.RESEND_API_URL || 'https://api.resend.com/emails', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + env.RESEND_API_KEY },
      body: JSON.stringify({
        from: String(env.MAIL_FROM || env.ADMIN_EMAIL_FROM || 'Chefs’ Compass <onboarding@resend.dev>').replace(/ChefCompass/g, 'Chefs’ Compass').replace(/Chef[’']s Compass/g, 'Chefs’ Compass').replace(/\bChef Compass\b/g, 'Chefs’ Compass'),
        to: [to],
        subject: message.subject,
        text: message.text,
        html: message.html,
      }),
    }, fetchImpl);
    return res.ok;
  } catch {
    return false;
  }
}

// Envoi réel via Resend uniquement. Retourne true seulement si Resend accepte.
// Sans RESEND_API_KEY : false, aucun faux envoi. Note : avec l'expéditeur
// onboarding@resend.dev, Resend n'envoie qu'au propriétaire du compte ; pour
// envoyer à tout le monde, vérifier un domaine et définir MAIL_FROM.
async function sendVerificationEmail(user, rawToken, env = process.env, fetchImpl = fetch, template = null) {
  const lang = normalizeLang(user && user.lang);
  return sendEmail(user && user.email, 'verify', lang,
    { name: user && user.firstName, link: verificationLink(rawToken, env, lang), template }, env, fetchImpl);
}

async function sendWelcomeEmail(user, env = process.env, fetchImpl = fetch, template = null) {
  const lang = normalizeLang(user && user.lang);
  return sendEmail(user && user.email, 'welcome', lang,
    { name: user && user.firstName, link: frontendUrl(env) + '/mon-profil?lang=' + lang + '&welcome=1', template }, env, fetchImpl);
}

async function sendPasswordResetEmail(user, rawToken, env = process.env, fetchImpl = fetch, template = null) {
  const lang = normalizeLang(user && user.lang);
  const link = frontendUrl(env) + '/?lang=' + lang + '&reset-password-token=' + encodeURIComponent(rawToken);
  return sendEmail(user && user.email, 'reset', lang, { name: user && user.firstName, link, template }, env, fetchImpl);
}

async function sendPasswordChangedEmail(user, env = process.env, fetchImpl = fetch) {
  const lang = normalizeLang(user && user.lang);
  return sendEmail(user && user.email, 'passwordChanged', lang,
    { name: user && user.firstName, link: frontendUrl(env) + '/mon-profil?lang=' + lang }, env, fetchImpl);
}

// Confirmation de suppression de compte, envoyée après effacement réel.
async function sendAccountDeletedEmail(email, lang = 'fr', env = process.env, fetchImpl = fetch) {
  const language = normalizeLang(lang);
  return sendEmail(email, 'deleted', language,
    { link: frontendUrl(env) + '/?lang=' + language }, env, fetchImpl);
}

async function sendTemplateEmail(user, kind, template, { link = '', announcement = '', reason = '', endDate = '', duration = '' } = {}, env = process.env, fetchImpl = fetch) {
  const lang = normalizeLang(user && user.lang);
  return sendEmail(user && user.email, kind, lang, { name: user && user.firstName, link: link || frontendUrl(env) + '/?lang=' + lang, template, announcement, reason, endDate, duration }, env, fetchImpl);
}

// Alerte sécurité : connexion depuis un appareil/navigateur inhabituel.
// Ville/pays seulement si déjà connus (en-têtes hébergeur ou géoloc IP
// existante) : jamais inventés, jamais d'IP dans l'e-mail.
async function sendNewDeviceLoginEmail(user, info = {}, env = process.env, fetchImpl = fetch) {
  const lang = normalizeLang(user && user.lang);
  const labels = newDeviceLabels(lang);
  const d = info.device || {};
  const deviceLabel = [d.model || d.brand || labels[d.device] || '', d.os || ''].filter(Boolean).join(' · ');
  let countryName = '';
  const country = String((info.location && info.location.country) || '').toUpperCase();
  if (/^[A-Z]{2}$/.test(country)) { try { countryName = new Intl.DisplayNames([lang], { type: 'region' }).of(country) || country; } catch { countryName = country; } }
  const locationLabel = [String((info.location && info.location.city) || '').trim(), countryName].filter(Boolean).join(', ');
  const at = info.at instanceof Date ? info.at : new Date(info.at || Date.now());
  const locale = lang === 'fr' ? 'fr-FR' : lang === 'es' ? 'es-ES' : 'en-GB';
  let dateLabel = at.toISOString();
  try { dateLabel = new Intl.DateTimeFormat(locale, { dateStyle: 'full', timeStyle: 'short', timeZone: 'Europe/Paris' }).format(at) + ' (Europe/Paris)'; } catch { /* repli ISO */ }
  const details = [
    ...(deviceLabel ? [{ label: labels.device, value: deviceLabel }] : []),
    ...(d.browser && d.browser !== 'Browser' ? [{ label: labels.browser, value: d.browser }] : []),
    ...(locationLabel ? [{ label: labels.location, value: locationLabel }] : []),
    { label: labels.dateTime, value: dateLabel },
  ];
  const base = frontendUrl(env);
  return sendEmail(user && user.email, 'newDevice', lang, {
    name: user && user.firstName,
    link: base + '/securite?lang=' + lang,
    details,
    extraLinks: [
      { label: labels.changePassword, href: base + '/securite?lang=' + lang + '&action=password' },
      { label: labels.revokeSessions, href: base + '/securite?lang=' + lang },
    ],
  }, env, fetchImpl);
}

// Message du formulaire Contactez-nous : envoi Resend existant vers
// contact@chef-compass.fr, réponse directe à l'adresse du visiteur.
async function sendContactEmail(contact, env = process.env, fetchImpl = fetch) {
  if (!env.RESEND_API_KEY || !contact) return false;
  const name = String(contact.name || '').trim().slice(0, 80);
  const email = String(contact.email || '').trim().slice(0, 254);
  const message = String(contact.message || '').trim().slice(0, 3000);
  if (!name || !email || !message) return false;
  try {
    const res = await fetchWithTimeout(env.RESEND_API_URL || 'https://api.resend.com/emails', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + env.RESEND_API_KEY },
      body: JSON.stringify({
        from: String(env.MAIL_FROM || env.ADMIN_EMAIL_FROM || 'Chefs’ Compass <onboarding@resend.dev>').replace(/ChefCompass/g, 'Chefs’ Compass').replace(/Chef[’']s Compass/g, 'Chefs’ Compass').replace(/\bChef Compass\b/g, 'Chefs’ Compass'),
        to: ['contact@chef-compass.fr'],
        reply_to: email,
        subject: 'Contact Chefs’ Compass — ' + name,
        text: 'Nom : ' + name + '\nE-mail : ' + email + '\n\n' + message,
        html: '<p><strong>Nom :</strong> ' + escapeHtml(name) + '<br><strong>E-mail :</strong> ' + escapeHtml(email) + '</p><p>' + escapeHtml(message).replace(/\n/g, '<br>') + '</p>',
      }),
    }, fetchImpl);
    return res.ok;
  } catch {
    return false;
  }
}
module.exports = { getAuthConfig, sendNewDeviceLoginEmail, sendTemplateEmail, verifyRecaptcha, verifyGoogleIdToken, sendVerificationEmail, sendWelcomeEmail, verificationLink, sendPasswordResetEmail, sendPasswordChangedEmail, sendAccountDeletedEmail, sendContactEmail, frontendUrl };
