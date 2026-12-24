// Modèles e-mails éditables depuis Admin > E-mails du site.
// Texte brut uniquement : aucun HTML accepté, rendu échappé dans emails.js.
const LANGS = ['fr', 'en', 'es'];
const KINDS = ['verify', 'welcome', 'profileApproved', 'profileRejected', 'profilePhotoRejected', 'reset', 'announcement', 'banned', 'unbanned'];
const VARIABLES = ['prenom', 'lien', 'annonce', 'motif', 'date_fin', 'duree'];

const DEFAULTS = {
  verify: {
    fr: { subject: 'Bienvenue sur Chefs’ Compass — confirme ton e-mail', body: 'Bonjour {{prenom}},\n\nTon compte Chefs’ Compass est créé. Confirme ton adresse e-mail pour sécuriser ton compte, compléter ton profil et partager tes recettes.\n\nConfirmer mon e-mail : {{lien}}\n\nLien valable 24 heures, personnel et à usage unique.' },
    en: { subject: 'Welcome to Chefs’ Compass — confirm your email', body: 'Hello {{prenom}},\n\nYour Chefs’ Compass account has been created. Confirm your email address to secure your account, complete your profile and share your recipes.\n\nConfirm my email: {{lien}}\n\nLink valid for 24 hours, personal and single-use.' },
    es: { subject: 'Bienvenido a Chefs’ Compass — confirma tu correo', body: 'Hola {{prenom}},\n\nTu cuenta de Chefs’ Compass está creada. Confirma tu correo para proteger tu cuenta, completar tu perfil y compartir tus recetas.\n\nConfirmar mi correo: {{lien}}\n\nEnlace válido durante 24 horas, personal y de un solo uso.' },
  },
  welcome: {
    fr: { subject: 'Bienvenue sur Chefs’ Compass — ton e-mail est confirmé', body: 'Bonjour {{prenom}},\n\nTon adresse e-mail est confirmée. Complète ton profil, enregistre tes recettes préférées et rejoins la communauté.\n\nCompléter mon profil : {{lien}}' },
    en: { subject: 'Welcome to Chefs’ Compass — your email is confirmed', body: 'Hello {{prenom}},\n\nYour email address is confirmed. Complete your profile, save your favourite recipes and join the community.\n\nComplete my profile: {{lien}}' },
    es: { subject: 'Bienvenido a Chefs’ Compass — tu correo está confirmado', body: 'Hola {{prenom}},\n\nTu correo está confirmado. Completa tu perfil, guarda tus recetas favoritas y únete a la comunidad.\n\nCompletar mi perfil: {{lien}}' },
  },
  profileApproved: {
    fr: { subject: 'Chefs’ Compass — ton profil est validé', body: 'Bonjour {{prenom}},\n\nBonne nouvelle : ton profil Chefs’ Compass est validé. Tu apparais maintenant dans la communauté et tu peux partager tes recettes.\n\nVoir la communauté : {{lien}}' },
    en: { subject: 'Chefs’ Compass — your profile is approved', body: 'Hello {{prenom}},\n\nGood news: your Chefs’ Compass profile is approved. You now appear in the community and can share your recipes.\n\nSee the community: {{lien}}' },
    es: { subject: 'Chefs’ Compass — tu perfil está validado', body: 'Hola {{prenom}},\n\nBuenas noticias: tu perfil de Chefs’ Compass está validado. Ya apareces en la comunidad y puedes compartir tus recetas.\n\nVer la comunidad: {{lien}}' },
  },
  profileRejected: {
    fr: { subject: 'Chefs’ Compass — ton profil n’a pas été validé', body: 'Bonjour {{prenom}},\n\nTon profil Chefs’ Compass n’a pas été validé pour le moment. Vérifie ta description et tes spécialités, puis réessaie.\n\nCompléter mon profil : {{lien}}' },
    en: { subject: 'Chefs’ Compass — your profile was not approved', body: 'Hello {{prenom}},\n\nYour Chefs’ Compass profile was not approved for now. Check your description and specialties, then try again.\n\nComplete my profile: {{lien}}' },
    es: { subject: 'Chefs’ Compass — tu perfil no ha sido validado', body: 'Hola {{prenom}},\n\nTu perfil de Chefs’ Compass no ha sido validado por ahora. Revisa tu descripción y tus especialidades, y vuelve a intentarlo.\n\nCompletar mi perfil: {{lien}}' },
  },
  profilePhotoRejected: {
    fr: { subject: 'Chefs’ Compass — ta photo de profil n’a pas été validée', body: 'Bonjour {{prenom}},\n\nTa photo de profil Chefs’ Compass n’a pas été validée.\n\nMotif : {{motif}}\n\nTu peux envoyer une autre photo depuis ton profil : {{lien}}' },
    en: { subject: 'Chefs’ Compass — your profile photo was not approved', body: 'Hello {{prenom}},\n\nYour Chefs’ Compass profile photo was not approved.\n\nReason: {{motif}}\n\nYou can send another photo from your profile: {{lien}}' },
    es: { subject: 'Chefs’ Compass — tu foto de perfil no ha sido validada', body: 'Hola {{prenom}},\n\nTu foto de perfil de Chefs’ Compass no ha sido validada.\n\nMotivo: {{motif}}\n\nPuedes enviar otra foto desde tu perfil: {{lien}}' },
  },
  reset: {
    fr: { subject: 'Chefs’ Compass — réinitialise ton mot de passe', body: 'Bonjour {{prenom}},\n\nTu as demandé à réinitialiser ton mot de passe Chefs’ Compass.\n\nRéinitialiser mon mot de passe : {{lien}}\n\nLien valable 1 heure, personnel et à usage unique. Si tu n’es pas à l’origine de cette demande, ignore cet e-mail.' },
    en: { subject: 'Chefs’ Compass — reset your password', body: 'Hello {{prenom}},\n\nYou asked to reset your Chefs’ Compass password.\n\nReset my password: {{lien}}\n\nLink valid for 1 hour, personal and single-use. If you did not make this request, ignore this email.' },
    es: { subject: 'Chefs’ Compass — restablece tu contraseña', body: 'Hola {{prenom}},\n\nPediste restablecer tu contraseña de Chefs’ Compass.\n\nRestablecer mi contraseña: {{lien}}\n\nEnlace válido durante 1 hora, personal y de un solo uso. Si no hiciste esta solicitud, ignora este correo.' },
  },
  announcement: {
    fr: { subject: 'Chefs’ Compass — annonce à la communauté', body: 'Bonjour {{prenom}},\n\n{{annonce}}' },
    en: { subject: 'Chefs’ Compass — community announcement', body: 'Hello {{prenom}},\n\n{{annonce}}' },
    es: { subject: 'Chefs’ Compass — anuncio a la comunidad', body: 'Hola {{prenom}},\n\n{{annonce}}' },
  },
  banned: {
    fr: { subject: 'Chefs’ Compass — ton compte est suspendu', body: 'Bonjour {{prenom}},\n\nTon compte Chefs’ Compass est suspendu {{duree}}.\n\nMotif : {{motif}}\n\nFin de la suspension : {{date_fin}}\n\nTu es déconnecté et tu ne pourras pas te reconnecter avant cette date. Respecte les règles de politesse et de bon usage pour revenir dans la communauté.\n\nChefs’ Compass : {{lien}}' },
    en: { subject: 'Chefs’ Compass — your account is suspended', body: 'Hello {{prenom}},\n\nYour Chefs’ Compass account is suspended {{duree}}.\n\nReason: {{motif}}\n\nSuspension ends: {{date_fin}}\n\nYou have been signed out and cannot sign in again before that date. Please respect the community rules when you return.\n\nChefs’ Compass: {{lien}}' },
    es: { subject: 'Chefs’ Compass — tu cuenta está suspendida', body: 'Hola {{prenom}},\n\nTu cuenta de Chefs’ Compass está suspendida {{duree}}.\n\nMotivo: {{motif}}\n\nFin de la suspensión: {{date_fin}}\n\nSe cerró tu sesión y no podrás volver a entrar antes de esa fecha. Respeta las normas de la comunidad al volver.\n\nChefs’ Compass: {{lien}}' },
  },
  unbanned: {
    fr: { subject: 'Chefs’ Compass — ton compte est réactivé', body: 'Bonjour {{prenom}},\n\nBonne nouvelle : la suspension de ton compte Chefs’ Compass est levée. Tu peux te reconnecter dès maintenant.\n\nSe connecter : {{lien}}' },
    en: { subject: 'Chefs’ Compass — your account is active again', body: 'Hello {{prenom}},\n\nGood news: your Chefs’ Compass suspension has been lifted. You can sign in again now.\n\nSign in: {{lien}}' },
    es: { subject: 'Chefs’ Compass — tu cuenta está reactivada', body: 'Hola {{prenom}},\n\nBuenas noticias: la suspensión de tu cuenta de Chefs’ Compass ha sido levantada. Ya puedes volver a entrar.\n\nIniciar sesión: {{lien}}' },
  },
};

const clone = (v) => JSON.parse(JSON.stringify(v));
// Marque visible : plusieurs chefs, donc « Chefs’ Compass ». Les anciens
// textes enregistrés via Admin sont normalisés à la lecture/sauvegarde.
const fixBrand = (v) => typeof v === 'string'
  ? v.replace(/ChefCompass/g, 'Chefs’ Compass').replace(/Chef[’']s Compass/g, 'Chefs’ Compass').replace(/\bChef Compass\b/g, 'Chefs’ Compass')
  : v;
const fixBrandDeep = (v) => Array.isArray(v) ? v.map(fixBrandDeep)
  : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fixBrandDeep(x)]))
  : fixBrand(v);

function mergedTemplates(saved) {
  const out = clone(DEFAULTS);
  if (!saved || typeof saved !== 'object') return out;
  for (const kind of KINDS) for (const lang of LANGS) {
    const t = saved[kind] && saved[kind][lang];
    if (t && typeof t.subject === 'string' && typeof t.body === 'string') out[kind][lang] = { subject: t.subject, body: t.body };
  }
  return fixBrandDeep(out);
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
  return errors.length ? { ok: false, errors } : { ok: true, templates: fixBrandDeep(out) };
}
function fillTemplate(text, vars) {
  return String(text || '').replace(/\{\{\s*(prenom|lien|annonce|motif|date_fin|duree)\s*\}\}/g, (_, k) => String(vars[k] == null ? '' : vars[k]));
}
module.exports = { LANGS, KINDS, VARIABLES, DEFAULTS, mergedTemplates, validateTemplates, fillTemplate };
