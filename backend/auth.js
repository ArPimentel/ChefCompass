// Auth externe ChefCompass — tout est configurable par variables
// d'environnement, rien n'est simulé :
// - E-mail de confirmation : Resend (RESEND_API_KEY, expéditeur MAIL_FROM).
//   Sans clé : inscription bloquée honnêtement (sauf ADMIN_EMAIL), aucun compte non vérifié utilisable.
// - Google : vérification du ID token via l'endpoint tokeninfo de Google,
//   audience = GOOGLE_CLIENT_ID. Sans client id : googleConfigured=false.
// - reCAPTCHA (création de compte) : siteverify si RECAPTCHA_SECRET présent,
//   sinon aucun contrôle et recaptchaConfigured=false (réponse honnête).
// Les URLs *_URL ci-dessous ne servent qu'aux tests (stub local) ; en
// production, laisser les valeurs par défaut Google/Resend.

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
function verificationLink(rawToken, env = process.env) {
  const encoded = encodeURIComponent(rawToken);
  if (env.EMAIL_VERIFICATION_URL) {
    return env.EMAIL_VERIFICATION_URL + (env.EMAIL_VERIFICATION_URL.includes('?') ? '&' : '?') + 'token=' + encoded;
  }
  if (env.PUBLIC_API_URL) return env.PUBLIC_API_URL.replace(/\/$/, '') + '/auth/verify-email?token=' + encoded;
  const front = (env.FRONTEND_URL || 'https://chef-compass-lille.web.app').replace(/\/$/, '');
  return front + '/?verify-email-token=' + encoded;
}

// Envoi réel via Resend uniquement. Retourne true seulement si Resend accepte.
// Sans RESEND_API_KEY : false, aucun faux envoi. Note 0 € : avec l'expéditeur
// onboarding@resend.dev, Resend n'envoie qu'au propriétaire du compte ; pour
// envoyer à tout le monde, vérifier un domaine (gratuit) et définir MAIL_FROM.
async function sendVerificationEmail(user, rawToken, env = process.env, fetchImpl = fetch) {
  if (!env.RESEND_API_KEY) return false;
  const link = verificationLink(rawToken, env);
  try {
    const res = await fetchWithTimeout(env.RESEND_API_URL || 'https://api.resend.com/emails', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + env.RESEND_API_KEY },
      body: JSON.stringify({
        from: env.MAIL_FROM || env.ADMIN_EMAIL_FROM || 'ChefCompass <onboarding@resend.dev>',
        to: [user.email],
        subject: 'ChefCompass — confirme ton adresse e-mail',
        text: 'Bienvenue sur ChefCompass !\n\nConfirme ton adresse e-mail en ouvrant ce lien (valable 24 h) :\n'
          + link + '\n\nSi tu n\'as pas créé de compte, ignore ce message.',
        html: '<p>Bienvenue sur ChefCompass !</p><p>Confirme ton adresse e-mail (lien valable 24 h) :</p>'
          + '<p><a href="' + link + '">Confirmer mon adresse e-mail</a></p>'
          + '<p>Si tu n\'as pas créé de compte, ignore ce message.</p>',
      }),
    }, fetchImpl);
    return res.ok;
  } catch {
    return false;
  }
}

async function sendPasswordResetEmail(user, rawToken, env = process.env, fetchImpl = fetch) {
  if (!env.RESEND_API_KEY) return false;
  const front = (env.FRONTEND_URL || 'https://chef-compass-lille.web.app').replace(/\/$/, '');
  const link = front + '/?reset-password-token=' + encodeURIComponent(rawToken);
  try {
    const res = await fetchWithTimeout(env.RESEND_API_URL || 'https://api.resend.com/emails', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + env.RESEND_API_KEY },
      body: JSON.stringify({ from: env.MAIL_FROM || 'ChefCompass <onboarding@resend.dev>', to: [user.email],
        subject: 'ChefCompass — réinitialise ton mot de passe',
        text: 'Ouvre ce lien pour choisir un nouveau mot de passe (valable 1 h, usage unique) :\n' + link + '\n\nSi tu n\'as rien demandé, ignore ce message.',
        html: '<p>Ouvre ce lien pour choisir un nouveau mot de passe (valable 1 h, usage unique) :</p><p><a href="' + link + '">Réinitialiser mon mot de passe</a></p><p>Si tu n\'as rien demandé, ignore ce message.</p>' }),
    }, fetchImpl);
    return res.ok;
  } catch { return false; }
}
// Confirmation de suppression de compte, envoyée après effacement réel.
// Langue choisie par l'utilisateur dans l'interface (fr par défaut).
async function sendAccountDeletedEmail(email, lang = 'fr', env = process.env, fetchImpl = fetch) {
  if (!env.RESEND_API_KEY || !email) return false;
  const texts = {
    fr: ['ChefCompass — ton compte a été supprimé', 'Ton compte ChefCompass et tes données personnelles ont été supprimés, comme tu l\'as demandé.\n\nSi tu n\'es pas à l\'origine de cette suppression, écris-nous vite. Tu peux recréer un compte quand tu veux.'],
    en: ['ChefCompass — your account has been deleted', 'Your ChefCompass account and personal data have been deleted, as you requested.\n\nIf you did not ask for this deletion, contact us quickly. You can create a new account any time.'],
    es: ['ChefCompass — tu cuenta ha sido eliminada', 'Tu cuenta de ChefCompass y tus datos personales han sido eliminados, como pediste.\n\nSi no pediste esta eliminación, escríbenos pronto. Puedes crear una cuenta nueva cuando quieras.'],
  };
  const [subject, text] = texts[lang] || texts.fr;
  try {
    const res = await fetchWithTimeout(env.RESEND_API_URL || 'https://api.resend.com/emails', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + env.RESEND_API_KEY },
      body: JSON.stringify({ from: env.MAIL_FROM || 'ChefCompass <onboarding@resend.dev>', to: [email], subject, text,
        html: '<p>' + text.replace(/\n\n/g, '</p><p>').replace(/\n/g, '<br>') + '</p>' }),
    }, fetchImpl);
    return res.ok;
  } catch { return false; }
}
module.exports = { getAuthConfig, verifyRecaptcha, verifyGoogleIdToken, sendVerificationEmail, verificationLink, sendPasswordResetEmail, sendAccountDeletedEmail };
