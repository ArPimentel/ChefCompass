// E-mails transactionnels Chefs’ Compass — un seul modèle premium, FR/EN/ES.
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
    footer: 'Chefs’ Compass — recettes, communauté et saveurs du monde.',
    noReply: 'E-mail automatique envoyé par Chefs’ Compass.',
    signature: 'L’équipe Chefs’ Compass',
    contact: 'Une question ? Écris-nous :',
    verify: {
      subject: 'Bienvenue sur Chefs’ Compass — confirme ton e-mail',
      preheader: 'Plus qu’un clic pour activer ton compte Chefs’ Compass.',
      eyebrow: 'Bienvenue dans la communauté',
      title: 'Ton voyage culinaire commence ici',
      body: 'Ton compte Chefs’ Compass est créé. Confirme ton adresse e-mail pour sécuriser ton compte, compléter ton profil et partager tes recettes avec la communauté.',
      cta: 'Confirmer mon e-mail',
      noteTitle: 'Lien valable 24 heures',
      note: 'Pour ta sécurité, ce lien est personnel et ne peut être utilisé qu’une seule fois.',
      steps: ['Confirme ton adresse e-mail', 'Complète ton profil et ta description', 'Découvre les recettes et partage les tiennes'],
    },
    welcome: {
      subject: 'Bienvenue sur Chefs’ Compass — ton e-mail est confirmé',
      preheader: 'Ton compte est actif : à toi les recettes du monde.',
      eyebrow: 'Compte confirmé',
      title: 'Bienvenue chez Chefs’ Compass',
      body: 'Ton adresse e-mail est confirmée et ta session est ouverte. Complète ton profil, enregistre tes recettes préférées et rejoins la communauté.',
      cta: 'Compléter mon profil',
      noteTitle: 'Prochaine étape',
      note: 'Ajoute une photo et une courte description à ton profil pour apparaître dans la communauté après validation.',
      steps: ['Complète ton profil', 'Choisis tes recettes favorites', 'Partage ton premier plat'],
    },
    reset: {
      subject: 'Chefs’ Compass — réinitialise ton mot de passe',
      preheader: 'Choisis un nouveau mot de passe en toute sécurité.',
      eyebrow: 'Sécurité du compte',
      title: 'Un nouveau mot de passe ?',
      body: 'Tu as demandé à réinitialiser ton mot de passe Chefs’ Compass. Clique sur le bouton ci-dessous pour en choisir un nouveau.',
      cta: 'Réinitialiser mon mot de passe',
      noteTitle: 'Lien valable 1 heure',
      note: 'Ce lien est personnel et à usage unique. Tes sessions ouvertes seront fermées après le changement.',
      steps: [],
    },
    passwordChanged: {
      subject: 'Chefs’ Compass — ton mot de passe a été modifié',
      preheader: 'Confirmation de sécurité de ton compte Chefs’ Compass.',
      eyebrow: 'Sécurité du compte',
      title: 'Mot de passe modifié',
      body: 'Ton mot de passe Chefs’ Compass vient d’être modifié et tes anciennes sessions ont été fermées. Tu peux te reconnecter avec ton nouveau mot de passe.',
      cta: 'Me connecter',
      noteTitle: 'Ce n’était pas toi ?',
      note: 'Si tu n’es pas à l’origine de ce changement, réinitialise immédiatement ton mot de passe depuis la page de connexion.',
      steps: [],
    },
    newDevice: {
      subject: 'Chefs’ Compass — nouvelle connexion à ton compte',
      preheader: 'Connexion depuis un appareil ou un navigateur inhabituel.',
      eyebrow: 'Sécurité du compte',
      title: 'Nouvelle connexion détectée',
      body: 'Une connexion à ton compte Chefs’ Compass vient d’avoir lieu depuis un appareil ou un navigateur que nous ne reconnaissons pas. Si c’était toi, tu n’as rien à faire. Sinon, sécurise ton compte tout de suite : change ton mot de passe et déconnecte les autres appareils.',
      cta: 'Sécuriser mon compte',
      noteTitle: 'Ce n’était pas toi ?',
      note: 'Change ton mot de passe, puis ouvre « Appareils connectés » dans ton profil pour déconnecter les sessions que tu ne reconnais pas.',
      ignore: 'Si c’était toi, ignore simplement cet e-mail : nous ne te le renverrons pas pour ce même appareil.',
      steps: [],
      labels: { device: 'Appareil', browser: 'Navigateur', location: 'Lieu approximatif', dateTime: 'Date et heure', phone: 'Téléphone', computer: 'Ordinateur', tablet: 'Tablette', changePassword: 'Changer mon mot de passe', revokeSessions: 'Voir et déconnecter mes appareils' },
    },
    deleted: {
      subject: 'Chefs’ Compass — ton compte a été supprimé',
      preheader: 'Confirmation de suppression de ton compte Chefs’ Compass.',
      eyebrow: 'Compte supprimé',
      title: 'Ton compte a été supprimé',
      body: 'Ton compte Chefs’ Compass et tes données personnelles ont été supprimés, comme tu l’as demandé. Merci d’avoir fait partie de la communauté.',
      cta: 'Revenir sur Chefs’ Compass',
      noteTitle: 'Ce n’était pas toi ?',
      note: 'Si tu n’es pas à l’origine de cette suppression, contacte-nous rapidement. Tu peux aussi recréer un compte quand tu veux.',
      steps: [],
    },
    announcement: {
      subject: 'Chefs’ Compass — annonce à la communauté',
      preheader: 'Une annonce de l’équipe Chefs’ Compass pour la communauté.',
      eyebrow: 'Annonce à la communauté',
      title: 'Un message de Chefs’ Compass',
      body: '',
      cta: 'Ouvrir Chefs’ Compass',
      noteTitle: 'À très vite dans la communauté',
      note: 'Retrouve les recettes, les membres et les nouveautés sur Chefs’ Compass.',
      steps: [],
    },
  },
  en: {
    tagline: 'Flavours of the world, guided like a chef.',
    hello: (name) => name ? `Hello ${name},` : 'Hello,',
    fallback: 'Button not working? Copy this link into your browser:',
    ignore: 'If you did not make this request, simply ignore this email.',
    footer: 'Chefs’ Compass — recipes, community and flavours of the world.',
    noReply: 'Automatic email sent by Chefs’ Compass.',
    signature: 'The Chefs’ Compass team',
    contact: 'Questions? Write to us:',
    verify: {
      subject: 'Welcome to Chefs’ Compass — confirm your email',
      preheader: 'One click left to activate your Chefs’ Compass account.',
      eyebrow: 'Welcome to the community',
      title: 'Your culinary journey starts here',
      body: 'Your Chefs’ Compass account has been created. Confirm your email address to secure your account, complete your profile and share your recipes with the community.',
      cta: 'Confirm my email',
      noteTitle: 'Link valid for 24 hours',
      note: 'For your security, this link is personal and can only be used once.',
      steps: ['Confirm your email address', 'Complete your profile and description', 'Discover recipes and share your own'],
    },
    welcome: {
      subject: 'Welcome to Chefs’ Compass — your email is confirmed',
      preheader: 'Your account is active: the world’s recipes await.',
      eyebrow: 'Account confirmed',
      title: 'Welcome to Chefs’ Compass',
      body: 'Your email address is confirmed. You can now sign in, complete your profile, save your favourite recipes and join the community.',
      cta: 'Complete my profile',
      noteTitle: 'Next step',
      note: 'Add a photo and a short description to your profile to appear in the community after approval.',
      steps: ['Complete your profile', 'Choose your favourite recipes', 'Share your first dish'],
    },
    reset: {
      subject: 'Chefs’ Compass — reset your password',
      preheader: 'Choose a new password securely.',
      eyebrow: 'Account security',
      title: 'Need a new password?',
      body: 'You asked to reset your Chefs’ Compass password. Click the button below to choose a new one.',
      cta: 'Reset my password',
      noteTitle: 'Link valid for 1 hour',
      note: 'This link is personal and single-use. Your open sessions will be closed after the change.',
      steps: [],
    },
    passwordChanged: {
      subject: 'Chefs’ Compass — your password has been changed',
      preheader: 'Security confirmation for your Chefs’ Compass account.',
      eyebrow: 'Account security',
      title: 'Password changed',
      body: 'Your Chefs’ Compass password has just been changed and your previous sessions have been closed. You can sign in again with your new password.',
      cta: 'Sign in',
      noteTitle: 'Wasn’t you?',
      note: 'If you did not make this change, reset your password immediately from the sign-in page.',
      steps: [],
    },
    newDevice: {
      subject: 'Chefs’ Compass — new sign-in to your account',
      preheader: 'Sign-in from an unusual device or browser.',
      eyebrow: 'Account security',
      title: 'New sign-in detected',
      body: 'Your Chefs’ Compass account was just signed in from a device or browser we do not recognise. If this was you, there is nothing to do. If not, secure your account now: change your password and sign out other devices.',
      cta: 'Secure my account',
      noteTitle: 'Wasn’t you?',
      note: 'Change your password, then open “Connected devices” in your profile to sign out any sessions you do not recognise.',
      ignore: 'If this was you, simply ignore this email: we will not send it again for this same device.',
      steps: [],
      labels: { device: 'Device', browser: 'Browser', location: 'Approximate location', dateTime: 'Date and time', phone: 'Phone', computer: 'Computer', tablet: 'Tablet', changePassword: 'Change my password', revokeSessions: 'View and sign out my devices' },
    },
    deleted: {
      subject: 'Chefs’ Compass — your account has been deleted',
      preheader: 'Confirmation that your Chefs’ Compass account was deleted.',
      eyebrow: 'Account deleted',
      title: 'Your account has been deleted',
      body: 'Your Chefs’ Compass account and personal data have been deleted, as you requested. Thank you for being part of the community.',
      cta: 'Return to Chefs’ Compass',
      noteTitle: 'Wasn’t you?',
      note: 'If you did not request this deletion, contact us quickly. You can also create a new account any time.',
      steps: [],
    },
    announcement: {
      subject: 'Chefs’ Compass — community announcement',
      preheader: 'An announcement from the Chefs’ Compass team for the community.',
      eyebrow: 'Community announcement',
      title: 'A message from Chefs’ Compass',
      body: '',
      cta: 'Open Chefs’ Compass',
      noteTitle: 'See you soon in the community',
      note: 'Find recipes, members and what is new on Chefs’ Compass.',
      steps: [],
    },
  },
  es: {
    tagline: 'Los sabores del mundo, guiados como un chef.',
    hello: (name) => name ? `Hola ${name},` : 'Hola,',
    fallback: '¿El botón no funciona? Copia este enlace en tu navegador:',
    ignore: 'Si no hiciste esta solicitud, simplemente ignora este correo.',
    footer: 'Chefs’ Compass — recetas, comunidad y sabores del mundo.',
    noReply: 'Correo automático enviado por Chefs’ Compass.',
    signature: 'El equipo de Chefs’ Compass',
    contact: '¿Preguntas? Escríbenos:',
    verify: {
      subject: 'Bienvenido a Chefs’ Compass — confirma tu correo',
      preheader: 'Solo falta un clic para activar tu cuenta de Chefs’ Compass.',
      eyebrow: 'Bienvenido a la comunidad',
      title: 'Tu viaje culinario empieza aquí',
      body: 'Tu cuenta de Chefs’ Compass está creada. Confirma tu correo para proteger tu cuenta, completar tu perfil y compartir tus recetas con la comunidad.',
      cta: 'Confirmar mi correo',
      noteTitle: 'Enlace válido durante 24 horas',
      note: 'Por tu seguridad, este enlace es personal y solo puede utilizarse una vez.',
      steps: ['Confirma tu correo', 'Completa tu perfil y tu descripción', 'Descubre recetas y comparte las tuyas'],
    },
    welcome: {
      subject: 'Bienvenido a Chefs’ Compass — tu correo está confirmado',
      preheader: 'Tu cuenta está activa: te esperan las recetas del mundo.',
      eyebrow: 'Cuenta confirmada',
      title: 'Bienvenido a Chefs’ Compass',
      body: 'Tu correo está confirmado. Ya puedes iniciar sesión, completar tu perfil, guardar tus recetas favoritas y unirte a la comunidad.',
      cta: 'Completar mi perfil',
      noteTitle: 'Siguiente paso',
      note: 'Añade una foto y una descripción breve a tu perfil para aparecer en la comunidad tras la validación.',
      steps: ['Completa tu perfil', 'Elige tus recetas favoritas', 'Comparte tu primer plato'],
    },
    reset: {
      subject: 'Chefs’ Compass — restablece tu contraseña',
      preheader: 'Elige una nueva contraseña con seguridad.',
      eyebrow: 'Seguridad de la cuenta',
      title: '¿Una contraseña nueva?',
      body: 'Pediste restablecer tu contraseña de Chefs’ Compass. Pulsa el botón siguiente para elegir una nueva.',
      cta: 'Restablecer mi contraseña',
      noteTitle: 'Enlace válido durante 1 hora',
      note: 'Este enlace es personal y de un solo uso. Tus sesiones abiertas se cerrarán después del cambio.',
      steps: [],
    },
    passwordChanged: {
      subject: 'Chefs’ Compass — tu contraseña ha sido modificada',
      preheader: 'Confirmación de seguridad de tu cuenta de Chefs’ Compass.',
      eyebrow: 'Seguridad de la cuenta',
      title: 'Contraseña modificada',
      body: 'Tu contraseña de Chefs’ Compass acaba de modificarse y tus sesiones anteriores se han cerrado. Puedes volver a iniciar sesión con tu nueva contraseña.',
      cta: 'Iniciar sesión',
      noteTitle: '¿No fuiste tú?',
      note: 'Si no hiciste este cambio, restablece tu contraseña inmediatamente desde la página de inicio de sesión.',
      steps: [],
    },
    newDevice: {
      subject: 'Chefs’ Compass — nuevo inicio de sesión en tu cuenta',
      preheader: 'Inicio de sesión desde un dispositivo o navegador inusual.',
      eyebrow: 'Seguridad de la cuenta',
      title: 'Nuevo inicio de sesión detectado',
      body: 'Se acaba de iniciar sesión en tu cuenta de Chefs’ Compass desde un dispositivo o navegador que no reconocemos. Si fuiste tú, no tienes que hacer nada. Si no, protege tu cuenta ahora: cambia tu contraseña y cierra la sesión en los demás dispositivos.',
      cta: 'Proteger mi cuenta',
      noteTitle: '¿No fuiste tú?',
      note: 'Cambia tu contraseña y luego abre «Dispositivos conectados» en tu perfil para cerrar las sesiones que no reconozcas.',
      ignore: 'Si fuiste tú, simplemente ignora este correo: no te lo volveremos a enviar para este mismo dispositivo.',
      steps: [],
      labels: { device: 'Dispositivo', browser: 'Navegador', location: 'Ubicación aproximada', dateTime: 'Fecha y hora', phone: 'Teléfono', computer: 'Ordenador', tablet: 'Tableta', changePassword: 'Cambiar mi contraseña', revokeSessions: 'Ver y cerrar sesión en mis dispositivos' },
    },
    deleted: {
      subject: 'Chefs’ Compass — tu cuenta ha sido eliminada',
      preheader: 'Confirmación de eliminación de tu cuenta de Chefs’ Compass.',
      eyebrow: 'Cuenta eliminada',
      title: 'Tu cuenta ha sido eliminada',
      body: 'Tu cuenta de Chefs’ Compass y tus datos personales han sido eliminados, como pediste. Gracias por haber formado parte de la comunidad.',
      cta: 'Volver a Chefs’ Compass',
      noteTitle: '¿No fuiste tú?',
      note: 'Si no pediste esta eliminación, escríbenos pronto. También puedes crear una cuenta nueva cuando quieras.',
      steps: [],
    },
    announcement: {
      subject: 'Chefs’ Compass — anuncio a la comunidad',
      preheader: 'Un anuncio del equipo de Chefs’ Compass para la comunidad.',
      eyebrow: 'Anuncio a la comunidad',
      title: 'Un mensaje de Chefs’ Compass',
      body: '',
      cta: 'Abrir Chefs’ Compass',
      noteTitle: 'Hasta pronto en la comunidad',
      note: 'Encuentra recetas, miembros y novedades en Chefs’ Compass.',
      steps: [],
    },
  },
};

// Types éditables Admin : même en-tête/titre/note premium que les autres.
const EXTRA_COPY = {
  fr: {
    profileApproved: { eyebrow:'Profil validé', title:'Bienvenue dans la communauté', cta:'Voir la communauté', noteTitle:'Visible une fois ton profil complet', note:'Complète ta bio, ta spécialité et la vérification de ton e-mail : ton profil apparaîtra alors dans la communauté.', preheader:'Ton profil Chefs’ Compass est validé.', steps:[] },
    profileRejected: { eyebrow:'Profil à compléter', title:'Encore un petit effort', cta:'Compléter mon profil', noteTitle:'Ce qu’il faut vérifier', note:'Relis ta description et tes spécialités, puis renvoie ton profil en validation.', preheader:'Ton profil Chefs’ Compass n’a pas encore été validé.', steps:[] },
    profilePhotoRejected: { eyebrow:'Photo à changer', title:'Choisis une autre photo', cta:'Changer ma photo', noteTitle:'Photo de profil', note:'Envoie une photo claire de toi depuis ton profil pour une nouvelle vérification.', preheader:'Ta photo de profil Chefs’ Compass n’a pas été validée.', steps:[] },
    banned: { eyebrow:'Compte suspendu', title:'Ton compte est suspendu', cta:'Ouvrir Chefs’ Compass', noteTitle:'Respect de la communauté', note:'Tu pourras revenir à la fin de la suspension en respectant les règles de politesse et de bon usage.', preheader:'Ton compte Chefs’ Compass est suspendu.', steps:[] },
    unbanned: { eyebrow:'Compte réactivé', title:'Bon retour parmi nous', cta:'Se connecter', noteTitle:'Ton compte est actif', note:'Tu peux te reconnecter et retrouver la communauté dès maintenant.', preheader:'Ton compte Chefs’ Compass est réactivé.', steps:[] },
  },
  en: {
    profileApproved: { eyebrow:'Profile approved', title:'Welcome to the community', cta:'See the community', noteTitle:'Visible once your profile is complete', note:'Complete your bio, specialty and email verification: your profile will then appear in the community.', preheader:'Your Chefs’ Compass profile is approved.', steps:[] },
    profileRejected: { eyebrow:'Profile to complete', title:'One more small step', cta:'Complete my profile', noteTitle:'What to check', note:'Review your description and specialties, then send your profile for approval again.', preheader:'Your Chefs’ Compass profile was not approved yet.', steps:[] },
    profilePhotoRejected: { eyebrow:'Photo to change', title:'Choose another photo', cta:'Change my photo', noteTitle:'Profile photo', note:'Send a clear photo of yourself from your profile for a new check.', preheader:'Your Chefs’ Compass profile photo was not approved.', steps:[] },
    banned: { eyebrow:'Account suspended', title:'Your account is suspended', cta:'Open Chefs’ Compass', noteTitle:'Community respect', note:'You can return when the suspension ends, respecting the community rules.', preheader:'Your Chefs’ Compass account is suspended.', steps:[] },
    unbanned: { eyebrow:'Account active again', title:'Welcome back', cta:'Sign in', noteTitle:'Your account is active', note:'You can sign in and return to the community now.', preheader:'Your Chefs’ Compass account is active again.', steps:[] },
  },
  es: {
    profileApproved: { eyebrow:'Perfil validado', title:'Bienvenido a la comunidad', cta:'Ver la comunidad', noteTitle:'Visible cuando tu perfil esté completo', note:'Completa tu biografía, tu especialidad y la verificación de tu correo: tu perfil aparecerá entonces en la comunidad.', preheader:'Tu perfil de Chefs’ Compass está validado.', steps:[] },
    profileRejected: { eyebrow:'Perfil por completar', title:'Un último esfuerzo', cta:'Completar mi perfil', noteTitle:'Qué revisar', note:'Revisa tu descripción y tus especialidades, y vuelve a enviar tu perfil a validación.', preheader:'Tu perfil de Chefs’ Compass aún no ha sido validado.', steps:[] },
    profilePhotoRejected: { eyebrow:'Foto por cambiar', title:'Elige otra foto', cta:'Cambiar mi foto', noteTitle:'Foto de perfil', note:'Envía una foto clara de ti desde tu perfil para una nueva revisión.', preheader:'Tu foto de perfil de Chefs’ Compass no ha sido validada.', steps:[] },
    banned: { eyebrow:'Cuenta suspendida', title:'Tu cuenta está suspendida', cta:'Abrir Chefs’ Compass', noteTitle:'Respeto a la comunidad', note:'Podrás volver al final de la suspensión respetando las normas de la comunidad.', preheader:'Tu cuenta de Chefs’ Compass está suspendida.', steps:[] },
    unbanned: { eyebrow:'Cuenta reactivada', title:'Bienvenido de nuevo', cta:'Iniciar sesión', noteTitle:'Tu cuenta está activa', note:'Ya puedes iniciar sesión y volver a la comunidad.', preheader:'Tu cuenta de Chefs’ Compass está reactivada.', steps:[] },
  },
};
for (const lang of LANGS) Object.assign(COPY[lang], EXTRA_COPY[lang]);
/* Type vide : même structure/design backend, titre et intitulé
   coloré écrits par l'admin (template.title / template.eyebrow). */
Object.assign(COPY.fr, { commentWarning: { eyebrow:'Avertissement', title:'Attention au langage', cta:'Ouvrir Chefs’ Compass', noteTitle:'Respect de la communauté', note:'Un prochain commentaire grossier bloquera tes commentaires pendant 24 heures.', preheader:'Ton commentaire n’a pas été publié : avertissement Chefs’ Compass.', steps:[] }, commentMuted: { eyebrow:'Commentaires bloqués 24 h', title:'Pause commentaires', cta:'Ouvrir Chefs’ Compass', noteTitle:'Respect de la communauté', note:'Tu pourras commenter à nouveau à la fin des 24 heures, en respectant les règles de politesse.', preheader:'Tes commentaires Chefs’ Compass sont bloqués pendant 24 heures.', steps:[] } });
Object.assign(COPY.en, { commentWarning: { eyebrow:'Warning', title:'Mind your language', cta:'Open Chefs’ Compass', noteTitle:'Community respect', note:'Another rude comment will block your comments for 24 hours.', preheader:'Your comment was not published: Chefs’ Compass warning.', steps:[] }, commentMuted: { eyebrow:'Comments blocked 24 h', title:'Comment pause', cta:'Open Chefs’ Compass', noteTitle:'Community respect', note:'You can comment again after 24 hours, respecting the community rules.', preheader:'Your Chefs’ Compass comments are blocked for 24 hours.', steps:[] } });
Object.assign(COPY.es, { commentWarning: { eyebrow:'Aviso', title:'Cuidado con el lenguaje', cta:'Abrir Chefs’ Compass', noteTitle:'Respeto a la comunidad', note:'Otro comentario grosero bloqueará tus comentarios durante 24 horas.', preheader:'Tu comentario no se publicó: aviso de Chefs’ Compass.', steps:[] }, commentMuted: { eyebrow:'Comentarios bloqueados 24 h', title:'Pausa de comentarios', cta:'Abrir Chefs’ Compass', noteTitle:'Respeto a la comunidad', note:'Podrás comentar de nuevo tras 24 horas, respetando las normas de la comunidad.', preheader:'Tus comentarios de Chefs’ Compass están bloqueados durante 24 horas.', steps:[] } });
Object.assign(COPY.fr, { blank: { eyebrow:'Message de Chefs’ Compass', title:'Un message pour toi', cta:'Ouvrir Chefs’ Compass', noteTitle:'À très vite dans la communauté', note:'Retrouve les recettes, les membres et les nouveautés sur Chefs’ Compass.', preheader:'Un message de l’équipe Chefs’ Compass.', steps:[] } });
Object.assign(COPY.en, { blank: { eyebrow:'Message from Chefs’ Compass', title:'A message for you', cta:'Open Chefs’ Compass', noteTitle:'See you soon in the community', note:'Find recipes, members and what is new on Chefs’ Compass.', preheader:'A message from the Chefs’ Compass team.', steps:[] } });
Object.assign(COPY.es, { blank: { eyebrow:'Mensaje de Chefs’ Compass', title:'Un mensaje para ti', cta:'Abrir Chefs’ Compass', noteTitle:'Hasta pronto en la comunidad', note:'Encuentra recetas, miembros y novedades en Chefs’ Compass.', preheader:'Un mensaje del equipo de Chefs’ Compass.', steps:[] } });
const fixBrand = (v) => String(v == null ? '' : v).replace(/ChefCompass/g, 'Chefs’ Compass').replace(/Chef[’']s Compass/g, 'Chefs’ Compass').replace(/\bChef Compass\b/g, 'Chefs’ Compass');

function renderEmail({ lang, subject, preheader, eyebrow, title, hello, body, steps = [], details = [], extraLinks = [], cta, ctaLink, noteTitle, note, siteUrl, copy }) {
  const stepsText = steps.length ? '\n' + steps.map((step, i) => `${i + 1}. ${step}`).join('\n') + '\n' : '';
  const detailsText = details.length ? '\n' + details.map((d) => `${d.label} : ${d.value}`).join('\n') + '\n' : '';
  const extraText = extraLinks.length ? extraLinks.map((l) => `${l.label} :\n${l.href}`).join('\n\n') : '';
  const text = [hello, title, body + detailsText + stepsText, `${cta} :\n${ctaLink}`, extraText, `${noteTitle}. ${note}`, copy.ignore, `${copy.signature}\n${copy.contact} contact@chef-compass.fr\n${siteUrl}`, copy.footer].filter(Boolean).join('\n\n');
  const stepsHtml = steps.length ? `
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:24px 0 4px;border-collapse:separate;border-spacing:0 8px;">
                ${steps.map((step, i) => `<tr>
                  <td width="38" valign="top"><span style="display:inline-block;width:30px;height:30px;line-height:30px;border-radius:50%;background:#fff1e5;color:#c2410c;font-size:15px;font-weight:800;text-align:center;">${i + 1}</span></td>
                  <td valign="middle" style="font-size:16px;line-height:1.45;color:#4a3426;">${escapeHtml(step)}</td>
                </tr>`).join('')}
              </table>` : '';
  const detailsHtml = details.length ? `
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:22px 0 2px;background:#fff7ed;border:1px solid #fed7aa;border-radius:18px;">
            ${details.map((d) => `<tr>
              <td style="padding:11px 18px 11px 18px;font-size:13px;font-weight:800;letter-spacing:.6px;text-transform:uppercase;color:#9a3412;white-space:nowrap;" valign="top">${escapeHtml(d.label)}</td>
              <td style="padding:11px 18px 11px 0;font-size:16px;line-height:1.45;color:#4a3426;word-break:break-word;">${escapeHtml(d.value)}</td>
            </tr>`).join('')}
          </table>` : '';
  const html = `<!doctype html>
<html lang="${lang}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:0;background:#f3e7da;font-family:Arial,Helvetica,sans-serif;color:#33261d;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${escapeHtml(preheader)}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3e7da;padding:28px 12px;">
    <tr><td align="center">
      <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#fffaf4;border-radius:28px;overflow:hidden;box-shadow:0 18px 48px rgba(74,44,20,.18);">
        <tr><td style="background:#241812;background:linear-gradient(135deg,#241812 0%,#4a2412 58%,#9a3412 100%);padding:34px 36px 30px;text-align:center;">
          <a href="https://chef-compass.fr" style="text-decoration:none;"><img src="https://chef-compass.fr/assets/icon-192.png" width="76" height="76" alt="Chefs’ Compass" style="display:block;margin:0 auto;width:76px;height:76px;border:0;border-radius:20px;background:#241812;color:#fb923c;font-size:15px;font-weight:800;line-height:76px;text-align:center;"></a>
          <div style="margin-top:10px;font-size:32px;line-height:1.1;font-weight:900;letter-spacing:-.5px;color:#fff7ed;">Chefs’ <span style="color:#fb923c;">Compass</span></div>
          <div style="margin-top:8px;font-size:15px;line-height:1.45;color:#fed7aa;">${escapeHtml(copy.tagline)}</div>
        </td></tr>
        <tr><td style="padding:36px 38px 14px;">
          <div style="display:inline-block;padding:7px 12px;border-radius:999px;background:#fff1e5;color:#c2410c;font-size:12px;font-weight:800;letter-spacing:1.2px;text-transform:uppercase;">${escapeHtml(eyebrow)}</div>
          <h1 style="margin:18px 0 14px;font-size:32px;line-height:1.16;color:#2b1b12;">${escapeHtml(title)}</h1>
          ${hello ? `<p style="margin:0 0 12px;font-size:17px;line-height:1.55;color:#4a3426;"><strong>${escapeHtml(hello)}</strong></p>` : ''}
          <p style="margin:0;font-size:17px;line-height:1.65;color:#5b4232;">${escapeHtml(body).replace(/\n/g, '<br>')}</p>
          ${detailsHtml}
          ${stepsHtml}
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:30px 0 22px;"><tr><td align="center">
            <a href="${escapeHtml(ctaLink)}" style="display:inline-block;max-width:100%;padding:16px 30px;border-radius:999px;background:#ea580c;background:linear-gradient(135deg,#f97316,#c2410c);color:#ffffff;font-size:17px;font-weight:800;line-height:1.2;text-decoration:none;box-shadow:0 10px 24px rgba(194,65,12,.28);">${escapeHtml(cta)} &nbsp;→</a>
          </td></tr></table>
          ${extraLinks.length ? `<p style="margin:0 0 20px;text-align:center;font-size:15px;line-height:1.9;">${extraLinks.map((l) => `<a href="${escapeHtml(l.href)}" style="color:#c2410c;font-weight:800;text-decoration:underline;">${escapeHtml(l.label)}</a>`).join('<br>')}</p>` : ''}
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fff4e8;border:1px solid #fed7aa;border-radius:18px;">
            <tr><td style="padding:17px 19px;">
              <div style="font-size:15px;font-weight:800;color:#9a3412;">${escapeHtml(noteTitle)}</div>
              <div style="margin-top:5px;font-size:15px;line-height:1.55;color:#6b4a35;">${escapeHtml(note)}</div>
            </td></tr>
          </table>
          <p style="margin:24px 0 7px;font-size:13px;line-height:1.55;color:#8a6a55;">${escapeHtml(copy.fallback)}</p>
          <p style="margin:0;word-break:break-all;font-size:13px;line-height:1.55;"><a href="${escapeHtml(ctaLink)}" style="color:#c2410c;text-decoration:underline;">${escapeHtml(ctaLink)}</a></p>
          ${copy.ignore ? `<p style="margin:22px 0 0;font-size:14px;line-height:1.55;color:#8a6a55;">${escapeHtml(copy.ignore)}</p>` : ''}
        </td></tr>
        <tr><td style="padding:24px 38px 32px;text-align:center;border-top:1px solid #f1dfcf;">
          <div style="font-size:16px;font-weight:800;color:#4a3426;">${escapeHtml(copy.signature)}</div>
          <div style="margin-top:7px;font-size:14px;line-height:1.55;color:#6b4a35;">${escapeHtml(copy.contact)} <a href="mailto:contact@chef-compass.fr" style="color:#c2410c;font-weight:700;text-decoration:none;">contact@chef-compass.fr</a></div>
          <div style="margin-top:10px;font-size:14px;font-weight:700;color:#6b4a35;">${escapeHtml(copy.footer)}</div>
          <div style="margin-top:6px;font-size:12px;line-height:1.5;color:#a1836d;">${escapeHtml(copy.noReply)}</div>
          <div style="margin-top:12px;font-size:13px;"><a href="${escapeHtml(siteUrl)}" style="color:#c2410c;font-weight:700;text-decoration:none;">chef-compass.fr</a></div>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
  return { subject, text, html, lang };
}

function buildEmail(kind, langInput, { name = '', link = '', siteUrl = 'https://chef-compass.fr', template = null, announcement = '', reason = '', endDate = '', duration = '', details = [], extraLinks = [] } = {}) {
  const lang = normalizeLang(langInput);
  const copy = COPY[lang];
  if (template && template.subject && template.body) {
    const { fillTemplate } = require('./email-templates');
    const vars = { prenom: String(name || '').trim().slice(0, 60), lien: link || siteUrl, annonce: String(announcement || '').slice(0, 2000), motif: String(reason || '').slice(0, 500), date_fin: String(endDate || ''), duree: String(duration || '') };
    const subject = fixBrand(fillTemplate(template.subject, vars));
    const body = fixBrand(fillTemplate(template.body, vars)).split('\n').filter((line) => !vars.lien || !line.includes(vars.lien)).join('\n').replace(/\n{3,}/g, '\n\n').trim();
    const item = copy[kind] || {}; const emailCopy = ['announcement', 'blank'].includes(kind) ? { ...copy, ignore: '' } : copy; return renderEmail({ lang, copy: emailCopy, siteUrl, subject, preheader: item.preheader || subject, eyebrow: fixBrand(String(template.eyebrow || '').trim().slice(0, 60)) || item.eyebrow || 'Chefs’ Compass', title: fixBrand(String(template.title || '').trim().slice(0, 120)) || item.title || subject, hello: '', body, steps: item.steps || [], cta: item.cta || 'Chefs’ Compass', ctaLink: link || siteUrl, noteTitle: item.noteTitle || 'Chefs’ Compass', note: item.note || copy.footer });
  }
  const item = copy[kind] || copy.verify;
  const safeName = String(name || '').trim().slice(0, 60);
  return renderEmail({
    lang, copy: item.ignore ? { ...copy, ignore: item.ignore } : copy, siteUrl, details, extraLinks,
    subject: item.subject, preheader: item.preheader, eyebrow: item.eyebrow,
    title: item.title, hello: copy.hello(safeName), body: item.body,
    steps: item.steps, cta: item.cta, ctaLink: link || siteUrl,
    noteTitle: item.noteTitle, note: item.note,
  });
}

// E-mail admin : français simple, aucun JSON, aucun détail technique.
// Le webhook de modération garde, lui, son format technique.
const ADMIN_COPY = {
  'deletion-confirmation': {
    subject: 'Chefs’ Compass — confirmation de suppression requise',
    eyebrow: 'Suppression sécurisée',
    title: 'Confirme cette suppression',
    body: (e) => `Une suppression définitive a été demandée : ${clean(e.deletionSummary || 'élément Chefs’ Compass', 300)}.${e.deletionReason ? ` Motif : ${clean(e.deletionReason, 500)}.` : ''} Rien n'a encore été supprimé.`,
    todo: 'Ouvre le lien sécurisé, saisis le mot de passe du compte administrateur, puis tape exactement SUPPRIMER. Lien valable 1 heure, utilisable une seule fois.',
  },
  'profile-pending-approval': {
    subject: 'Chefs’ Compass — un nouveau membre attend ta validation',
    eyebrow: 'Nouveau membre',
    title: 'Un profil à valider',
    body: (e) => `${personName(e)} vient de confirmer son adresse e-mail. Son profil attend ta validation avant d’apparaître dans la communauté.`,
    todo: 'Ouvre la page Admin, lis sa description, puis approuve ou refuse son profil.',
  },
  'profile-photo-pending': {
    subject: 'Chefs’ Compass — une photo de profil à vérifier',
    eyebrow: 'Photo à vérifier',
    title: 'Une photo de profil attend ton avis',
    body: (e) => `${personName(e)} a ajouté une photo de profil. Elle reste invisible tant que tu ne l’as pas validée.`,
    todo: 'Ouvre la page Admin, regarde la photo, puis approuve-la ou refuse-la.',
  },
  'image-pending': {
    subject: 'Chefs’ Compass — une photo de recette à vérifier',
    eyebrow: 'Recette à vérifier',
    title: 'Une photo de recette attend ton avis',
    body: (e) => e.recipeName
      ? `La recette « ${clean(e.recipeName, 120)} »${e.ownerName ? ` de ${clean(e.ownerName, 80)}` : ''} attend la validation de sa photo avant publication.`
      : 'Une recette attend la validation de sa photo avant publication.',
    todo: 'Ouvre la page Admin, vérifie que la photo montre bien un plat, puis approuve-la ou refuse-la.',
  },
  'content-report': {
    subject: 'Chefs’ Compass — un contenu a été signalé',
    eyebrow: 'Signalement',
    title: 'Un membre a signalé un contenu',
    body: (e) => `${e.reporterName ? clean(e.reporterName, 80) : 'Un membre'} a signalé ${e.contentType === 'comment' ? 'un commentaire' : 'un message'}. Il reste visible tant que tu n’as pas décidé.`,
    todo: 'Ouvre la page Admin, lis le contenu signalé, puis garde-le ou masque-le.',
  },
  'translation-report': {
    subject: 'Chefs’ Compass — une traduction a été signalée',
    eyebrow: 'Signalement',
    title: 'Une traduction semble incorrecte',
    body: (e) => `La traduction${e.recipeName ? ` de la recette « ${clean(e.recipeName, 120)} »` : ' d’une recette'} a été signalée par un membre.`,
    todo: 'Ouvre la page Admin pour vérifier la traduction concernée.',
  },
  'password-reset-no-email': {
    subject: 'Chefs’ Compass — un membre n’a pas reçu son e-mail',
    eyebrow: 'Aide à un membre',
    title: 'Un e-mail de mot de passe n’est pas parti',
    body: (e) => `${personName(e)} a demandé un nouveau mot de passe, mais l’e-mail n’a pas pu être envoyé.`,
    todo: 'Vérifie l’envoi des e-mails, puis préviens le membre qu’il peut réessayer.',
  },
};
const clean = (value, max) => String(value == null ? '' : value).trim().slice(0, max);
function personName(e) {
  const name = clean([e.firstName, e.lastName].filter(Boolean).join(' ') || e.ownerName || e.reporterName || '', 100);
  return name || 'Un nouveau membre';
}
function formatDateFr(value) {
  const d = value ? new Date(value) : new Date();
  if (Number.isNaN(d.getTime())) return '';
  try {
    return new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(d);
  } catch { return ''; }
}

function buildAdminEmail(event = {}, { siteUrl = 'https://chef-compass.fr' } = {}) {
  const copy = { ...COPY.fr, ignore: 'Tu reçois cet e-mail parce que tu administres Chefs’ Compass.' };
  const item = ADMIN_COPY[event.type] || {
    subject: 'Chefs’ Compass — quelque chose attend ton attention',
    eyebrow: 'À vérifier',
    title: 'Une action t’attend sur Chefs’ Compass',
    body: () => 'Un élément de la communauté attend ta vérification.',
    todo: 'Ouvre la page Admin pour voir ce qui t’attend.',
  };
  const details = [];
  const name = clean([event.firstName, event.lastName].filter(Boolean).join(' ') || event.ownerName || '', 100);
  if (name) details.push({ label: 'Membre', value: name });
  if (event.email) details.push({ label: 'E-mail', value: clean(event.email, 160) });
  if (event.recipeName) details.push({ label: 'Recette', value: clean(event.recipeName, 160) });
  if (event.deletionReason) details.push({ label: 'Motif de suppression', value: clean(event.deletionReason, 500) });
  if (event.reporterName && event.type === 'content-report') details.push({ label: 'Signalé par', value: clean(event.reporterName, 100) });
  const date = formatDateFr(event.createdAt);
  if (date) details.push({ label: 'Date', value: date });
  return renderEmail({
    lang: 'fr', copy, siteUrl,
    subject: item.subject,
    preheader: item.todo,
    eyebrow: item.eyebrow,
    title: item.title,
    hello: 'Bonjour Arturo,',
    body: item.body(event),
    details,
    cta: event.link ? 'Confirmer la suppression' : 'Ouvrir la page Admin',
    ctaLink: event.link || siteUrl.replace(/\/$/, '') + '/admin?lang=fr',
    noteTitle: 'Ce qu’il faut faire',
    note: item.todo,
  });
}

const newDeviceLabels = (lang) => COPY[normalizeLang(lang)].newDevice.labels;
module.exports = { buildEmail, buildAdminEmail, normalizeLang, escapeHtml, newDeviceLabels };
