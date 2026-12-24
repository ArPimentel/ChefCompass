// Modèles e-mails éditables depuis Admin > E-mails du site.
// Texte brut uniquement : aucun HTML accepté, rendu échappé dans emails.js.
const LANGS = ['fr', 'en', 'es'];
const KINDS = ['verify', 'welcome', 'profileApproved', 'profileRejected', 'profilePhotoRejected', 'reset', 'announcement', 'banned', 'unbanned'];
const VARIABLES = ['prenom', 'lien', 'annonce', 'motif', 'date_fin', 'duree'];

const DEFAULTS = {
  verify: {
    fr: { subject: 'Bienvenue sur ChefCompass — confirme ton e-mail', body: 'Bonjour {{prenom}},\n\nTon compte ChefCompass est créé. Confirme ton adresse e-mail pour sécuriser ton compte, compléter ton profil et partager tes recettes.\n\nConfirmer mon e-mail : {{lien}}\n\nLien valable 24 heures, personnel et à usage unique.' },
    en: { subject: 'Welcome to ChefCompass — confirm your email', body: 'Hello {{prenom}},\n\nYour ChefCompass account has been created. Confirm your email address to secure your account, complete your profile and share your recipes.\n\nConfirm my email: {{lien}}\n\nLink valid for 24 hours, personal and single-use.' },
    es: { subject: 'Bienvenido a ChefCompass — confirma tu correo', body: 'Hola {{prenom}},\n\nTu cuenta de ChefCompass está creada. Confirma tu correo para proteger tu cuenta, completar tu perfil y compartir tus recetas.\n\nConfirmar mi correo: {{lien}}\n\nEnlace válido durante 24 horas, personal y de un solo uso.' },
  },
  welcome: {
    fr: { subject: 'Bienvenue sur ChefCompass — ton e-mail est confirmé', body: 'Bonjour {{prenom}},\n\nTon adresse e-mail est confirmée. Complète ton profil, enregistre tes recettes préférées et rejoins la communauté.\n\nCompléter mon profil : {{lien}}' },
    en: { subject: 'Welcome to ChefCompass — your email is confirmed', body: 'Hello {{prenom}},\n\nYour email address is confirmed. Complete your profile, save your favourite recipes and join the community.\n\nComplete my profile: {{lien}}' },
    es: { subject: 'Bienvenido a ChefCompass — tu correo está confirmado', body: 'Hola {{prenom}},\n\nTu correo está confirmado. Completa tu perfil, guarda tus recetas favoritas y únete a la comunidad.\n\nCompletar mi perfil: {{lien}}' },
  },
  profileApproved: {
    fr: { subject: 'ChefCompass — ton profil est validé', body: 'Bonjour {{prenom}},\n\nBonne nouvelle : ton profil ChefCompass est validé. Tu apparais maintenant dans la communauté et tu peux partager tes recettes.\n\nVoir la communauté : {{lien}}' },
    en: { subject: 'ChefCompass — your profile is approved', body: 'Hello {{prenom}},\n\nGood news: your ChefCompass profile is approved. You now appear in the community and can share your recipes.\n\nSee the community: {{lien}}' },
    es: { subject: 'ChefCompass — tu perfil está validado', body: 'Hola {{prenom}},\n\nBuenas noticias: tu perfil de ChefCompass está validado. Ya apareces en la comunidad y puedes compartir tus recetas.\n\nVer la comunidad: {{lien}}' },
  },
  profileRejected: {
    fr: { subject: 'ChefCompass — ton profil n’a pas été validé', body: 'Bonjour {{prenom}},\n\nTon profil ChefCompass n’a pas été validé pour le moment. Vérifie ta description et tes spécialités, puis réessaie.\n\nCompléter mon profil : {{lien}}' },
    en: { subject: 'ChefCompass — your profile was not approved', body: 'Hello {{prenom}},\n\nYour ChefCompass profile was not approved for now. Check your description and specialties, then try again.\n\nComplete my profile: {{lien}}' },
    es: { subject: 'ChefCompass — tu perfil no ha sido validado', body: 'Hola {{prenom}},\n\nTu perfil de ChefCompass no ha sido validado por ahora. Revisa tu descripción y tus especialidades, y vuelve a intentarlo.\n\nCompletar mi perfil: {{lien}}' },
  },
  profilePhotoRejected: {
    fr: { subject: 'ChefCompass — ta photo de profil n’a pas été validée', body: 'Bonjour {{prenom}},\n\nTa photo de profil ChefCompass n’a pas été validée.\n\nMotif : {{motif}}\n\nTu peux envoyer une autre photo depuis ton profil : {{lien}}' },
    en: { subject: 'ChefCompass — your profile photo was not approved', body: 'Hello {{prenom}},\n\nYour ChefCompass profile photo was not approved.\n\nReason: {{motif}}\n\nYou can send another photo from your profile: {{lien}}' },
    es: { subject: 'ChefCompass — tu foto de perfil no ha sido validada', body: 'Hola {{prenom}},\n\nTu foto de perfil de ChefCompass no ha sido validada.\n\nMotivo: {{motif}}\n\nPuedes enviar otra foto desde tu perfil: {{lien}}' },
  },
  reset: {
    fr: { subject: 'ChefCompass — réinitialise ton mot de passe', body: 'Bonjour {{prenom}},\n\nTu as demandé à réinitialiser ton mot de passe ChefCompass.\n\nRéinitialiser mon mot de passe : {{lien}}\n\nLien valable 1 heure, personnel et à usage unique. Si tu n’es pas à l’origine de cette demande, ignore cet e-mail.' },
    en: { subject: 'ChefCompass — reset your password', body: 'Hello {{prenom}},\n\nYou asked to reset your ChefCompass password.\n\nReset my password: {{lien}}\n\nLink valid for 1 hour, personal and single-use. If you did not make this request, ignore this email.' },
    es: { subject: 'ChefCompass — restablece tu contraseña', body: 'Hola {{prenom}},\n\nPediste restablecer tu contraseña de ChefCompass.\n\nRestablecer mi contraseña: {{lien}}\n\nEnlace válido durante 1 hora, personal y de un solo uso. Si no hiciste esta solicitud, ignora este correo.' },
  },
  announcement: {
    fr: { subject: 'ChefCompass — annonce à la communauté', body: 'Bonjour {{prenom}},\n\n{{annonce}}' },
    en: { subject: 'ChefCompass — community announcement', body: 'Hello {{prenom}},\n\n{{annonce}}' },
    es: { subject: 'ChefCompass — anuncio a la comunidad', body: 'Hola {{prenom}},\n\n{{annonce}}' },
  },
  banned: {
    fr: { subject: 'ChefCompass — ton compte est suspendu', body: 'Bonjour {{prenom}},\n\nTon compte ChefCompass est suspendu {{duree}}.\n\nMotif : {{motif}}\n\nFin de la suspension : {{date_fin}}\n\nTu es déconnecté et tu ne pourras pas te reconnecter avant cette date. Respecte les règles de politesse et de bon usage pour revenir dans la communauté.\n\nChefCompass : {{lien}}' },
    en: { subject: 'ChefCompass — your account is suspended', body: 'Hello {{prenom}},\n\nYour ChefCompass account is suspended {{duree}}.\n\nReason: {{motif}}\n\nSuspension ends: {{date_fin}}\n\nYou have been signed out and cannot sign in again before that date. Please respect the community rules when you return.\n\nChefCompass: {{lien}}' },
    es: { subject: 'ChefCompass — tu cuenta está suspendida', body: 'Hola {{prenom}},\n\nTu cuenta de ChefCompass está suspendida {{duree}}.\n\nMotivo: {{motif}}\n\nFin de la suspensión: {{date_fin}}\n\nSe cerró tu sesión y no podrás volver a entrar antes de esa fecha. Respeta las normas de la comunidad al volver.\n\nChefCompass: {{lien}}' },
  },
  unbanned: {
    fr: { subject: 'ChefCompass — ton compte est réactivé', body: 'Bonjour {{prenom}},\n\nBonne nouvelle : la suspension de ton compte ChefCompass est levée. Tu peux te reconnecter dès maintenant.\n\nSe connecter : {{lien}}' },
    en: { subject: 'ChefCompass — your account is active again', body: 'Hello {{prenom}},\n\nGood news: your ChefCompass suspension has been lifted. You can sign in again now.\n\nSign in: {{lien}}' },
    es: { subject: 'ChefCompass — tu cuenta está reactivada', body: 'Hola {{prenom}},\n\nBuenas noticias: la suspensión de tu cuenta de ChefCompass ha sido levantada. Ya puedes volver a entrar.\n\nIniciar sesión: {{lien}}' },
  },
};

const clone = (v) => JSON.parse(JSON.stringify(v));
function mergedTemplates(saved) {
  const out = clone(DEFAULTS);
  if (!saved || typeof saved !== 'object') return out;
  for (const kind of KINDS) for (const lang of LANGS) {
    const t = saved[kind] && saved[kind][lang];
    if (t && typeof t.subject === 'string' && typeof t.body === 'string') out[kind][lang] = { subject: t.subject, body: t.body };
  }
  return out;
}
function validateTemplates(input) {
  const errors = [];
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { ok: false, errors: ['templates'] };
  const out = {};
  for (const kind of KINDS) {
    out[kind] = {};
    for (const lang of LANGS) {
      const t = input[kind] && input[kind][lang];
      const subject = t && typeof t.subject === 'string' ? t.subject.trim() : '';
      const body = t && typeof t.body === 'string' ? t.body.trim() : '';
      const bad = !subject || subject.length > 160 || /[\r\n<>]/.test(subject)
        || body.length < 10 || body.length > 4000 || /<\/?[a-z][^>]*>/i.test(body)
        || /javascript\s*:/i.test(body);
      const vars = [...(subject + body).matchAll(/\{\{\s*([a-zA-Z]+)\s*\}\}/g)].map((m) => m[1]);
      const unknown = vars.some((v) => !VARIABLES.includes(v));
      const needsLink = ['verify', 'reset'].includes(kind) && !body.includes('{{lien}}');
      const needsAnnouncement = kind === 'announcement' && !body.includes('{{annonce}}');
      if (bad || unknown || needsLink || needsAnnouncement) errors.push(kind + '.' + lang);
      out[kind][lang] = { subject, body };
    }
  }
  return errors.length ? { ok: false, errors } : { ok: true, templates: out };
}
function fillTemplate(text, vars) {
  return String(text || '').replace(/\{\{\s*(prenom|lien|annonce|motif|date_fin|duree)\s*\}\}/g, (_, k) => String(vars[k] == null ? '' : vars[k]));
}
module.exports = { LANGS, KINDS, VARIABLES, DEFAULTS, mergedTemplates, validateTemplates, fillTemplate };
