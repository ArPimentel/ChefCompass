// E-mails transactionnels ChefCompass — un seul modèle premium, FR/EN/ES.
// HTML compatible boîtes mail : tableaux + styles inline, aucun JavaScript,
// aucune image distante indispensable (le message reste beau images bloquées).
const LANGS = ['fr', 'en', 'es'];
const normalizeLang = (lang) => LANGS.includes(String(lang || '').toLowerCase()) ? String(lang).toLowerCase() : 'fr';
const escapeHtml = (value) => String(value == null ? '' : value)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const COPY = {
  fr: {
    tagline: 'Les saveurs du monde, guidées comme un chef.',
    hello: (name) => name ? `Bonjour ${name},` : 'Bonjour,',
    fallback: 'Le bouton ne fonctionne pas ? Copie ce lien dans ton navigateur :',
    ignore: 'Si tu n’es pas à l’origine de cette demande, ignore simplement cet e-mail.',
    footer: 'ChefCompass — recettes, communauté et saveurs du monde.',
    noReply: 'E-mail automatique, merci de ne pas répondre directement.',
    verify: {
      subject: 'Bienvenue sur ChefCompass — confirme ton e-mail',
      preheader: 'Plus qu’un clic pour activer ton compte ChefCompass.',
      eyebrow: 'Bienvenue dans la communauté',
      title: 'Ton voyage culinaire commence ici',
      body: 'Ton compte ChefCompass est créé. Confirme ton adresse e-mail pour sécuriser ton compte, compléter ton profil et partager tes recettes avec la communauté.',
      cta: 'Confirmer mon e-mail',
      noteTitle: 'Lien valable 24 heures',
      note: 'Pour ta sécurité, ce lien est personnel et ne peut être utilisé qu’une seule fois.',
      steps: ['Confirme ton adresse e-mail', 'Complète ton profil et ta description', 'Découvre les recettes et partage les tiennes'],
    },
    welcome: {
      subject: 'Bienvenue sur ChefCompass — ton e-mail est confirmé',
      preheader: 'Ton compte est actif : à toi les recettes du monde.',
      eyebrow: 'Compte confirmé',
      title: 'Bienvenue chez ChefCompass',
      body: 'Ton adresse e-mail est confirmée. Tu peux maintenant te connecter, compléter ton profil, enregistrer tes recettes préférées et rejoindre la communauté.',
      cta: 'Découvrir ChefCompass',
      noteTitle: 'Prochaine étape',
      note: 'Ajoute une photo et une courte description à ton profil pour apparaître dans la communauté après validation.',
      steps: ['Complète ton profil', 'Choisis tes recettes favorites', 'Partage ton premier plat'],
    },
    reset: {
      subject: 'ChefCompass — réinitialise ton mot de passe',
      preheader: 'Choisis un nouveau mot de passe en toute sécurité.',
      eyebrow: 'Sécurité du compte',
      title: 'Un nouveau mot de passe ?',
      body: 'Tu as demandé à réinitialiser ton mot de passe ChefCompass. Clique sur le bouton ci-dessous pour en choisir un nouveau.',
      cta: 'Réinitialiser mon mot de passe',
      noteTitle: 'Lien valable 1 heure',
      note: 'Ce lien est personnel et à usage unique. Tes sessions ouvertes seront fermées après le changement.',
      steps: [],
    },
    passwordChanged: {
      subject: 'ChefCompass — ton mot de passe a été modifié',
      preheader: 'Confirmation de sécurité de ton compte ChefCompass.',
      eyebrow: 'Sécurité du compte',
      title: 'Mot de passe modifié',
      body: 'Ton mot de passe ChefCompass vient d’être modifié et tes anciennes sessions ont été fermées. Tu peux te reconnecter avec ton nouveau mot de passe.',
      cta: 'Me connecter',
      noteTitle: 'Ce n’était pas toi ?',
      note: 'Si tu n’es pas à l’origine de ce changement, réinitialise immédiatement ton mot de passe depuis la page de connexion.',
      steps: [],
    },
    deleted: {
      subject: 'ChefCompass — ton compte a été supprimé',
      preheader: 'Confirmation de suppression de ton compte ChefCompass.',
      eyebrow: 'Compte supprimé',
      title: 'Ton compte a été supprimé',
      body: 'Ton compte ChefCompass et tes données personnelles ont été supprimés, comme tu l’as demandé. Merci d’avoir fait partie de la communauté.',
      cta: 'Revenir sur ChefCompass',
      noteTitle: 'Ce n’était pas toi ?',
      note: 'Si tu n’es pas à l’origine de cette suppression, contacte-nous rapidement. Tu peux aussi recréer un compte quand tu veux.',
      steps: [],
    },
  },
  en: {
    tagline: 'Flavours of the world, guided like a chef.',
    hello: (name) => name ? `Hello ${name},` : 'Hello,',
    fallback: 'Button not working? Copy this link into your browser:',
    ignore: 'If you did not make this request, simply ignore this email.',
    footer: 'ChefCompass — recipes, community and flavours of the world.',
    noReply: 'Automatic email, please do not reply directly.',
    verify: {
      subject: 'Welcome to ChefCompass — confirm your email',
      preheader: 'One click left to activate your ChefCompass account.',
      eyebrow: 'Welcome to the community',
      title: 'Your culinary journey starts here',
      body: 'Your ChefCompass account has been created. Confirm your email address to secure your account, complete your profile and share your recipes with the community.',
      cta: 'Confirm my email',
      noteTitle: 'Link valid for 24 hours',
      note: 'For your security, this link is personal and can only be used once.',
      steps: ['Confirm your email address', 'Complete your profile and description', 'Discover recipes and share your own'],
    },
    welcome: {
      subject: 'Welcome to ChefCompass — your email is confirmed',
      preheader: 'Your account is active: the world’s recipes await.',
      eyebrow: 'Account confirmed',
      title: 'Welcome to ChefCompass',
      body: 'Your email address is confirmed. You can now sign in, complete your profile, save your favourite recipes and join the community.',
      cta: 'Discover ChefCompass',
      noteTitle: 'Next step',
      note: 'Add a photo and a short description to your profile to appear in the community after approval.',
      steps: ['Complete your profile', 'Choose your favourite recipes', 'Share your first dish'],
    },
    reset: {
      subject: 'ChefCompass — reset your password',
      preheader: 'Choose a new password securely.',
      eyebrow: 'Account security',
      title: 'Need a new password?',
      body: 'You asked to reset your ChefCompass password. Click the button below to choose a new one.',
      cta: 'Reset my password',
      noteTitle: 'Link valid for 1 hour',
      note: 'This link is personal and single-use. Your open sessions will be closed after the change.',
      steps: [],
    },
    passwordChanged: {
      subject: 'ChefCompass — your password has been changed',
      preheader: 'Security confirmation for your ChefCompass account.',
      eyebrow: 'Account security',
      title: 'Password changed',
      body: 'Your ChefCompass password has just been changed and your previous sessions have been closed. You can sign in again with your new password.',
      cta: 'Sign in',
      noteTitle: 'Wasn’t you?',
      note: 'If you did not make this change, reset your password immediately from the sign-in page.',
      steps: [],
    },
    deleted: {
      subject: 'ChefCompass — your account has been deleted',
      preheader: 'Confirmation that your ChefCompass account was deleted.',
      eyebrow: 'Account deleted',
      title: 'Your account has been deleted',
      body: 'Your ChefCompass account and personal data have been deleted, as you requested. Thank you for being part of the community.',
      cta: 'Return to ChefCompass',
      noteTitle: 'Wasn’t you?',
      note: 'If you did not request this deletion, contact us quickly. You can also create a new account any time.',
      steps: [],
    },
  },
  es: {
    tagline: 'Los sabores del mundo, guiados como un chef.',
    hello: (name) => name ? `Hola ${name},` : 'Hola,',
    fallback: '¿El botón no funciona? Copia este enlace en tu navegador:',
    ignore: 'Si no hiciste esta solicitud, simplemente ignora este correo.',
    footer: 'ChefCompass — recetas, comunidad y sabores del mundo.',
    noReply: 'Correo automático, por favor no respondas directamente.',
    verify: {
      subject: 'Bienvenido a ChefCompass — confirma tu correo',
      preheader: 'Solo falta un clic para activar tu cuenta de ChefCompass.',
      eyebrow: 'Bienvenido a la comunidad',
      title: 'Tu viaje culinario empieza aquí',
      body: 'Tu cuenta de ChefCompass está creada. Confirma tu correo para proteger tu cuenta, completar tu perfil y compartir tus recetas con la comunidad.',
      cta: 'Confirmar mi correo',
      noteTitle: 'Enlace válido durante 24 horas',
      note: 'Por tu seguridad, este enlace es personal y solo puede utilizarse una vez.',
      steps: ['Confirma tu correo', 'Completa tu perfil y tu descripción', 'Descubre recetas y comparte las tuyas'],
    },
    welcome: {
      subject: 'Bienvenido a ChefCompass — tu correo está confirmado',
      preheader: 'Tu cuenta está activa: te esperan las recetas del mundo.',
      eyebrow: 'Cuenta confirmada',
      title: 'Bienvenido a ChefCompass',
      body: 'Tu correo está confirmado. Ya puedes iniciar sesión, completar tu perfil, guardar tus recetas favoritas y unirte a la comunidad.',
      cta: 'Descubrir ChefCompass',
      noteTitle: 'Siguiente paso',
      note: 'Añade una foto y una descripción breve a tu perfil para aparecer en la comunidad tras la validación.',
      steps: ['Completa tu perfil', 'Elige tus recetas favoritas', 'Comparte tu primer plato'],
    },
    reset: {
      subject: 'ChefCompass — restablece tu contraseña',
      preheader: 'Elige una nueva contraseña con seguridad.',
      eyebrow: 'Seguridad de la cuenta',
      title: '¿Una contraseña nueva?',
      body: 'Pediste restablecer tu contraseña de ChefCompass. Pulsa el botón siguiente para elegir una nueva.',
      cta: 'Restablecer mi contraseña',
      noteTitle: 'Enlace válido durante 1 hora',
      note: 'Este enlace es personal y de un solo uso. Tus sesiones abiertas se cerrarán después del cambio.',
      steps: [],
    },
    passwordChanged: {
      subject: 'ChefCompass — tu contraseña ha sido modificada',
      preheader: 'Confirmación de seguridad de tu cuenta de ChefCompass.',
      eyebrow: 'Seguridad de la cuenta',
      title: 'Contraseña modificada',
      body: 'Tu contraseña de ChefCompass acaba de modificarse y tus sesiones anteriores se han cerrado. Puedes volver a iniciar sesión con tu nueva contraseña.',
      cta: 'Iniciar sesión',
      noteTitle: '¿No fuiste tú?',
      note: 'Si no hiciste este cambio, restablece tu contraseña inmediatamente desde la página de inicio de sesión.',
      steps: [],
    },
    deleted: {
      subject: 'ChefCompass — tu cuenta ha sido eliminada',
      preheader: 'Confirmación de eliminación de tu cuenta de ChefCompass.',
      eyebrow: 'Cuenta eliminada',
      title: 'Tu cuenta ha sido eliminada',
      body: 'Tu cuenta de ChefCompass y tus datos personales han sido eliminados, como pediste. Gracias por haber formado parte de la comunidad.',
      cta: 'Volver a ChefCompass',
      noteTitle: '¿No fuiste tú?',
      note: 'Si no pediste esta eliminación, escríbenos pronto. También puedes crear una cuenta nueva cuando quieras.',
      steps: [],
    },
  },
};

function buildEmail(kind, langInput, { name = '', link = '', siteUrl = 'https://chef-compass-lille.web.app' } = {}) {
  const lang = normalizeLang(langInput);
  const copy = COPY[lang];
  const item = copy[kind] || copy.verify;
  const safeName = String(name || '').trim().slice(0, 60);
  const hello = copy.hello(safeName);
  const ctaLink = link || siteUrl;
  const stepsText = item.steps.length ? '\n' + item.steps.map((step, i) => `${i + 1}. ${step}`).join('\n') + '\n' : '';
  const text = `${hello}\n\n${item.title}\n\n${item.body}${stepsText}\n${item.cta} :\n${ctaLink}\n\n${item.noteTitle}. ${item.note}\n\n${copy.ignore}\n\n${copy.footer}`;
  const stepsHtml = item.steps.length ? `
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:24px 0 4px;border-collapse:separate;border-spacing:0 8px;">
                ${item.steps.map((step, i) => `<tr>
                  <td width="38" valign="top"><span style="display:inline-block;width:30px;height:30px;line-height:30px;border-radius:50%;background:#fff1e5;color:#c2410c;font-size:15px;font-weight:800;text-align:center;">${i + 1}</span></td>
                  <td valign="middle" style="font-size:16px;line-height:1.45;color:#4a3426;">${escapeHtml(step)}</td>
                </tr>`).join('')}
              </table>` : '';
  const html = `<!doctype html>
<html lang="${lang}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${escapeHtml(item.subject)}</title></head>
<body style="margin:0;padding:0;background:#f3e7da;font-family:Arial,Helvetica,sans-serif;color:#33261d;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${escapeHtml(item.preheader)}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3e7da;padding:28px 12px;">
    <tr><td align="center">
      <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#fffaf4;border-radius:28px;overflow:hidden;box-shadow:0 18px 48px rgba(74,44,20,.18);">
        <tr><td style="background:#241812;background:linear-gradient(135deg,#241812 0%,#4a2412 58%,#9a3412 100%);padding:34px 36px 30px;text-align:center;">
          <div style="font-size:34px;line-height:1;">🍳</div>
          <div style="margin-top:10px;font-size:32px;line-height:1.1;font-weight:900;letter-spacing:-.5px;color:#fff7ed;">Chef<span style="color:#fb923c;">Compass</span></div>
          <div style="margin-top:8px;font-size:15px;line-height:1.45;color:#fed7aa;">${escapeHtml(copy.tagline)}</div>
        </td></tr>
        <tr><td style="padding:36px 38px 14px;">
          <div style="display:inline-block;padding:7px 12px;border-radius:999px;background:#fff1e5;color:#c2410c;font-size:12px;font-weight:800;letter-spacing:1.2px;text-transform:uppercase;">${escapeHtml(item.eyebrow)}</div>
          <h1 style="margin:18px 0 14px;font-size:32px;line-height:1.16;color:#2b1b12;">${escapeHtml(item.title)}</h1>
          <p style="margin:0 0 12px;font-size:17px;line-height:1.55;color:#4a3426;"><strong>${escapeHtml(hello)}</strong></p>
          <p style="margin:0;font-size:17px;line-height:1.65;color:#5b4232;">${escapeHtml(item.body)}</p>
          ${stepsHtml}
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:30px 0 22px;"><tr><td align="center">
            <a href="${escapeHtml(ctaLink)}" style="display:inline-block;max-width:100%;padding:16px 30px;border-radius:999px;background:#ea580c;background:linear-gradient(135deg,#f97316,#c2410c);color:#ffffff;font-size:17px;font-weight:800;line-height:1.2;text-decoration:none;box-shadow:0 10px 24px rgba(194,65,12,.28);">${escapeHtml(item.cta)} &nbsp;→</a>
          </td></tr></table>
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fff4e8;border:1px solid #fed7aa;border-radius:18px;">
            <tr><td style="padding:17px 19px;">
              <div style="font-size:15px;font-weight:800;color:#9a3412;">${escapeHtml(item.noteTitle)}</div>
              <div style="margin-top:5px;font-size:15px;line-height:1.55;color:#6b4a35;">${escapeHtml(item.note)}</div>
            </td></tr>
          </table>
          <p style="margin:24px 0 7px;font-size:13px;line-height:1.55;color:#8a6a55;">${escapeHtml(copy.fallback)}</p>
          <p style="margin:0;word-break:break-all;font-size:13px;line-height:1.55;"><a href="${escapeHtml(ctaLink)}" style="color:#c2410c;text-decoration:underline;">${escapeHtml(ctaLink)}</a></p>
          <p style="margin:22px 0 0;font-size:14px;line-height:1.55;color:#8a6a55;">${escapeHtml(copy.ignore)}</p>
        </td></tr>
        <tr><td style="padding:24px 38px 32px;text-align:center;border-top:1px solid #f1dfcf;">
          <div style="font-size:14px;font-weight:700;color:#6b4a35;">${escapeHtml(copy.footer)}</div>
          <div style="margin-top:6px;font-size:12px;line-height:1.5;color:#a1836d;">${escapeHtml(copy.noReply)}</div>
          <div style="margin-top:12px;font-size:13px;"><a href="${escapeHtml(siteUrl)}" style="color:#c2410c;font-weight:700;text-decoration:none;">chef-compass-lille.web.app</a></div>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
  return { subject: item.subject, text, html, lang };
}

module.exports = { buildEmail, normalizeLang, escapeHtml };
