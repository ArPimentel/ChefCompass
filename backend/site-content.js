// Contenu du site éditable depuis Admin > Contenu du site, sans Git.
// Texte brut uniquement : aucun HTML/script accepté, rendu Angular échappé.
const LANGS = ['fr', 'en', 'es'];

const DEFAULTS = {
  home: {
    fr: { title: "Bienvenue sur Chef's Compass", slogan: 'Les saveurs du monde depuis ta cuisine', subtitle: 'Bienvenue sur Chef’s Compass. Explore les saveurs et l’inspiration du bout des doigts' },
    en: { title: "Welcome to Chef's Compass", slogan: 'Global flavours from your kitchen', subtitle: "Welcome to Chef's Compass. Explore flavors and inspiration at your fingertips" },
    es: { title: "Bienvenido a Chef's Compass", slogan: 'Los sabores del mundo desde tu cocina', subtitle: 'Bienvenido a Chef’s Compass. Explora sabores e inspiración al alcance de tu mano' },
  },
  maintenance: {
    enabled: false,
    text: {
      fr: 'Nous améliorons ChefCompass. Si quelque chose ne fonctionne pas, recharge la page dans quelques minutes.',
      en: 'We are improving ChefCompass. If something does not work, please reload in a few minutes.',
      es: 'Estamos mejorando ChefCompass. Si algo no funciona, recarga la página en unos minutos.',
    },
  },
  primaryColor: '#f96b11',
  bannerImage: '',
};

const clone = (v) => JSON.parse(JSON.stringify(v));
const plain = (v, max) => typeof v === 'string' && v.trim().length >= 2 && v.trim().length <= max
  && !/[<>]/.test(v) && !/javascript\s*:/i.test(v);
const validColor = (v) => typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v.trim());
const validBanner = (v) => v === '' || (typeof v === 'string' && v.length <= 900000
  && (/^https:\/\/[^\s"'<>]+$/i.test(v) || /^data:image\/(jpeg|png|webp);base64,[a-zA-Z0-9+/=]+$/.test(v)));

function mergedContent(saved) {
  const out = clone(DEFAULTS);
  if (!saved || typeof saved !== 'object') return out;
  for (const lang of LANGS) {
    const h = saved.home && saved.home[lang];
    if (h) for (const k of ['title', 'slogan', 'subtitle']) if (typeof h[k] === 'string') out.home[lang][k] = h[k];
    const t = saved.maintenance && saved.maintenance.text && saved.maintenance.text[lang];
    if (typeof t === 'string') out.maintenance.text[lang] = t;
  }
  if (saved.maintenance && typeof saved.maintenance.enabled === 'boolean') out.maintenance.enabled = saved.maintenance.enabled;
  if (validColor(saved.primaryColor)) out.primaryColor = saved.primaryColor.trim().toLowerCase();
  if (validBanner(saved.bannerImage)) out.bannerImage = saved.bannerImage;
  return out;
}

function validateContent(input) {
  const errors = [];
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { ok: false, errors: ['content'] };
  const out = clone(DEFAULTS);
  for (const lang of LANGS) {
    const h = input.home && input.home[lang];
    for (const [k, max] of [['title', 90], ['slogan', 120], ['subtitle', 240]]) {
      const v = h && typeof h[k] === 'string' ? h[k].trim() : '';
      if (!plain(v, max)) errors.push('home.' + lang + '.' + k); else out.home[lang][k] = v;
    }
    const t = input.maintenance && input.maintenance.text && typeof input.maintenance.text[lang] === 'string'
      ? input.maintenance.text[lang].trim() : '';
    if (!plain(t, 240)) errors.push('maintenance.text.' + lang); else out.maintenance.text[lang] = t;
  }
  if (!input.maintenance || typeof input.maintenance.enabled !== 'boolean') errors.push('maintenance.enabled');
  else out.maintenance.enabled = input.maintenance.enabled;
  if (!validColor(input.primaryColor)) errors.push('primaryColor');
  else out.primaryColor = input.primaryColor.trim().toLowerCase();
  const banner = typeof input.bannerImage === 'string' ? input.bannerImage.trim() : null;
  if (banner === null || !validBanner(banner)) errors.push('bannerImage'); else out.bannerImage = banner;
  return errors.length ? { ok: false, errors } : { ok: true, content: out };
}

module.exports = { LANGS, DEFAULTS, mergedContent, validateContent };
