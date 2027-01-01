// Boutiques « Où trouver ? », trois états :
// - hidden  : visible par l'admin seulement ;
// - listed  : simple adresse publique, sans accord, sans logo, sans prix
//             et jamais présentée comme partenaire ;
// - partner : accord enregistré (date + personne qui a dit oui).
const STATUSES = ['hidden', 'listed', 'partner'];
const FAMILIES = ['meat', 'fish', 'produce', 'dairy', 'bakery', 'drinks', 'grocery'];
// Fiches de départ, aucune boutique contactée : adresse publique affichée
// (accord d'Arturo, 1er janvier 2027), jamais « partenaire ».
// Coordonnées : Base Adresse Nationale (Géoplateforme), 1er janvier 2027.
// Vides quand le service ne trouve que la rue : à relever devant la boutique.
const draft = (id, name, kind, address, postalCode, city, families, lat = null, lng = null) => ({ id, name, kind, address, postalCode, city, families,
  lat, lng, phone: '', website: '', hours: '', baskets: [], agreementDate: '', agreementName: '', status: lat === null ? 'hidden' : 'listed' });
const DEFAULT_SHOPS = [
  draft('comment-ca-vrac', 'Comment ça vrac ? L’épicerie d’antan', 'Épicerie locale et vrac', '5 place Désiré Bouchée', '59800', 'Lille', ['grocery', 'produce', 'bakery', 'drinks'], 50.640458, 3.081702),
  draft('epicerie-equitable', 'L’Épicerie Équitable', 'Commerce équitable', 'Halles de Wazemmes, 25 place de la Nouvelle Aventure', '59000', 'Lille', ['grocery'], 50.626359, 3.049297),
  draft('superquinquin', 'SuperQuinquin', 'Supermarché coopératif', '53-55 rue Pierre Legrand', '59800', 'Lille', FAMILIES.slice()),
  draft('boucherie-orloff', 'Boucherie Orloff', 'Boucherie', '3 place Antoine Tacq', '59000', 'Lille', ['meat'], 50.620861, 3.035346),
  draft('au-boucher-d-arras', 'Au Boucher d’Arras', 'Boucherie', '24 rue du Vaisseau le Vengeur', '59000', 'Lille', ['meat']),
  draft('day-by-day-lille', 'day by day Gambetta', 'Épicerie vrac', '384 rue Léon Gambetta', '59000', 'Lille', ['grocery'], 50.626708, 3.047842),
  draft('day-by-day-croix', 'day by day Croix', 'Épicerie vrac', '29 place de la République', '59170', 'Croix', ['grocery', 'produce', 'bakery', 'drinks'], 50.674841, 3.147871),
  draft('biocoop-vert-tige', 'Biocoop Vert’Tige Sébastopol', 'Magasin bio', '23 rue des Postes', '59000', 'Lille', ['grocery', 'produce', 'dairy'], 50.627564, 3.057682),
  draft('biocoop-molinel', 'Biocoop Molinel', 'Magasin bio', '86 rue du Molinel', '59800', 'Lille', ['grocery', 'produce', 'dairy'], 50.634011, 3.066684),
  draft('naturalia-gambetta', 'Naturalia Gambetta', 'Magasin bio', '342 rue Léon Gambetta', '59000', 'Lille', ['grocery', 'produce', 'dairy'], 50.627164, 3.048964),
];
const text = (value, max) => String(value ?? '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const number = (value) => (value === '' || value === null || value === undefined ? null : Number(String(value).replace(',', '.')));
function validDay(value, now) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = Date.parse(value + 'T00:00:00Z');
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value && time <= now + 86400000;
}
function cleanWebsite(value) {
  const raw = text(value, 200);
  if (!raw) return '';
  try { const url = new URL(raw); return url.protocol === 'https:' ? url.href : null; } catch { return null; }
}
/** Nettoie une fiche ; errors liste les champs à corriger. */
function validateShop(input = {}, now = Date.now()) {
  const errors = [];
  const shop = {
    name: text(input.name, 80), kind: text(input.kind, 60), address: text(input.address, 120),
    postalCode: text(input.postalCode, 10), city: text(input.city, 60),
    families: [...new Set(Array.isArray(input.families) ? input.families : [])].filter((f) => FAMILIES.includes(f)),
    lat: number(input.lat), lng: number(input.lng), phone: text(input.phone, 25), website: cleanWebsite(input.website),
    hours: text(input.hours, 160), baskets: [],
    agreementDate: text(input.agreementDate, 10), agreementName: text(input.agreementName, 80), status: STATUSES.includes(input.status) ? input.status : 'hidden',
  };
  if (shop.name.length < 2) errors.push('name');
  if (shop.address.length < 3) errors.push('address');
  if (!/^\d{5}$/.test(shop.postalCode)) errors.push('postalCode');
  if (shop.city.length < 2) errors.push('city');
  if (!shop.families.length) errors.push('families');
  const noPlace = shop.lat === null && shop.lng === null;
  if (!noPlace && !(shop.lat !== null && shop.lng !== null && Math.abs(shop.lat) <= 90 && Math.abs(shop.lng) <= 180)) errors.push('position');
  if (shop.phone && !/^\+?[\d .()-]{8,25}$/.test(shop.phone)) errors.push('phone');
  if (shop.website === null) { errors.push('website'); shop.website = ''; }
  if (shop.agreementDate && !validDay(shop.agreementDate, now)) errors.push('agreementDate');
  const seen = new Set();
  for (const item of (Array.isArray(input.baskets) ? input.baskets : []).slice(0, 60)) {
    const basket = { recipe: text(item?.recipe, 120).toLowerCase(), price: number(item?.price), servings: number(item?.servings), date: text(item?.date, 10) };
    const ok = basket.recipe && !seen.has(basket.recipe) && basket.price > 0 && basket.price <= 500
      && Number.isInteger(basket.servings) && basket.servings >= 1 && basket.servings <= 48 && validDay(basket.date, now);
    if (!ok) { if (!errors.includes('baskets')) errors.push('baskets'); continue; }
    seen.add(basket.recipe);
    shop.baskets.push({ ...basket, price: Math.round(basket.price * 100) / 100 });
  }
  if (shop.status !== 'hidden' && noPlace) errors.push('position');
  if (shop.status === 'partner') {
    if (!shop.agreementDate && !errors.includes('agreementDate')) errors.push('agreementDate');
    if (shop.agreementName.length < 2) errors.push('agreementName');
  }
  return { ok: errors.length === 0, errors, shop };
}
const isPartner = (shop) => shop?.status === 'partner' && Boolean(shop.agreementDate) && Boolean(shop.agreementName);
const isPublic = (shop) => (shop?.status === 'listed' || isPartner(shop)) && Number.isFinite(shop.lat) && Number.isFinite(shop.lng);
/** Vue publique : jamais le nom ni la date de l'accord ; prix, horaires
 *  et coordonnées de contact seulement s'ils sont donnés par la boutique. */
function publicShop(s) {
  const partner = isPartner(s);
  return { id: s.id, name: s.name, kind: s.kind, address: s.address, postalCode: s.postalCode, city: s.city, families: s.families,
    lat: s.lat, lng: s.lng, partner, phone: partner ? s.phone : '', website: partner ? s.website : '', hours: partner ? s.hours : '', baskets: partner ? s.baskets : [] };
}
module.exports = { FAMILIES, STATUSES, DEFAULT_SHOPS, validateShop, isPublic, publicShop };
