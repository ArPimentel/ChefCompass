/** « Où trouver ? » : rayons d'une recette, distance et tri, sans réseau. */
export type Family = 'meat' | 'fish' | 'produce' | 'dairy' | 'bakery' | 'drinks' | 'grocery';
export const FAMILIES: Family[] = ['meat', 'fish', 'produce', 'dairy', 'bakery', 'drinks', 'grocery'];
export const FAMILY_LABELS: Record<Family, string> = {
  meat: 'Meat counter', fish: 'Fish counter', produce: 'Fruit and vegetables', dairy: 'Dairy and eggs',
  bakery: 'Bread and bakery', drinks: 'Drinks', grocery: 'Groceries',
};
export interface ShopBasket { recipe: string; price: number; servings: number; date: string; }
export interface Shop {
  id: string; name: string; kind: string; address: string; postalCode: string; city: string; families: Family[];
  lat: number; lng: number; partner: boolean; preview: boolean; phone: string; website: string; hours: string; baskets: ShopBasket[];
}
export interface Position { lat: number; lng: number; }

export function plain(value: string): string {
  return String(value || '').toLowerCase().replace(/œ/g, 'oe').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
}
/* Ordre important : une « sauce poisson » ou un « bouillon de bœuf »
   s'achète à l'épicerie, pas chez le poissonnier ni le boucher. */
const RULES: [RegExp, Family | null][] = [
  [/^(warm |hot |cold )?water$|^eau\b|^agua\b|skewer/, null],
  [/^pepper$|salt and pepper|bread ?crumbs|sauce|salsa|broth|stock|bouillon|caldo|powder|poudre|polvo|paste|canned|conserve|dried|seche|vinegar|vinaigre|vinagre|flour|farine|harina|syrup|sirop|almond milk|coconut|black pepper|white pepper|pepper flakes|poivre|pimienta|pickled|pie crust|noodle/, 'grocery'],
  [/beef|veal|pork|chicken|bacon|ham\b|lamb|duck|sausage|ground meat|boeuf|veau|porc|poulet|lard|jambon|agneau|canard|saucisse|viande|\bres\b|cerdo|pollo|jamon|cordero|carne|ternera/, 'meat'],
  [/fish|salmon|tuna|shrimp|mussel|scallop|seafood|cod\b|poisson|saumon|thon\b|crevette|moule|saint jacques|cabillaud|pescado|atun|camaron|gamba|mejillon/, 'fish'],
  [/butter(?!cream)|milk|cheese|cream|yogurt|egg|mozzarella|mascarpone|ricotta|parmesan|beurre|lait\b|fromage|creme|yaourt|oeuf|maroilles|cheddar|mantequilla|leche|queso|nata\b|huevo/, 'dairy'],
  [/baguette|bread(?!crumb)|bagel|naan|gingerbread|pain\b|brioche|\bpan\b/, 'bakery'],
  [/\bbeer|wine|biere|\bvin\b|cerveza|vino/, 'drinks'],
  [/onion|garlic|shallot|potato|tomato|carrot|celery|spinach|broccoli|sprout|mushroom|pepper|cucumber|avocado|lemon|lime|apple|banana|berr|strawberr|pineapple|fruit|vegetable|basil|parsley|cilantro|coriander|thyme|mint|dill|chive|ginger|bean|peas|chil|oignon|\bail\b|echalote|pomme|tomate|carotte|celeri|epinard|brocoli|chou|champignon|poivron|concombre|avocat|citron|banane|fraise|ananas|legume|basilic|persil|thym|menthe|aneth|ciboulette|gingembre|haricot|cebolla|\bajo\b|patata|\bpapa|zanahoria|limon|manzana|verdura|perejil|tomillo/, 'produce'],
];
export function ingredientFamily(name: string): Family | null {
  const text = plain(name);
  if (!text) return null;
  for (const [rule, family] of RULES) if (rule.test(text)) return family;
  return 'grocery';
}
/** Rayons utiles pour la recette, dans un ordre stable. */
export function recipeFamilies(names: string[]): Family[] {
  const found = new Set(names.map(ingredientFamily));
  return FAMILIES.filter((family) => found.has(family));
}
/** Distance à vol d'oiseau, en mètres. */
export function distance(a: Position, b: Position): number {
  const rad = (deg: number) => deg * Math.PI / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 12742000 * Math.asin(Math.min(1, Math.sqrt(h)));
}
/** Ville ou code postal tapé à la main ; « 59 » accepte tout le Nord. */
export function inCity(shop: Shop, query: string): boolean {
  const wanted = plain(query);
  return !wanted || (/^\d+$/.test(wanted) ? shop.postalCode.startsWith(wanted) : plain(shop.city).includes(wanted));
}
/** Au-delà, une boutique n'est plus « près de chez toi ». */
export const NEARBY_METERS = 5000;
/** Boutiques proches, la plus proche d'abord. Une ville cherchée garde aussi ses boutiques éloignées du centre. */
export function nearbyShops(shops: Shop[], from: Position, city = ''): { shop: Shop; meters: number }[] {
  return shops.map((shop) => ({ shop, meters: distance(from, shop) }))
    .filter(({ shop, meters }) => meters <= NEARBY_METERS || (!!city && plain(shop.city) === plain(city)))
    .sort((a, b) => a.meters - b.meters || a.shop.name.localeCompare(b.shop.name));
}

export interface Place extends Position { label: string; city: string; }
interface AddressHit {
  geometry: { coordinates: [number, number] };
  properties: { label: string; name: string; city: string; postcode: string; type: string };
}
const SHORT: Record<string, string> = { bd: 'boulevard', bld: 'boulevard', blvd: 'boulevard', av: 'avenue', ave: 'avenue', pl: 'place', r: 'rue', st: 'saint', ste: 'sainte' };
const VAGUE = new Set(['rue', 'avenue', 'boulevard', 'place', 'route', 'chemin', 'allee', 'quai', 'square', 'impasse', 'de', 'du', 'des', 'la', 'le', 'les', 'l', 'd', 'a', 'au', 'aux', 'en', 'bis', 'ter', 'france']);
const words = (value: string): string[] => plain(value).split(' ').filter(Boolean).map((word) => SHORT[word] || word);

/** Une faute de frappe est acceptée dans un mot d'au moins cinq lettres. */
function sameWord(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.min(a.length, b.length) < 5 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0; while (i < a.length && a[i] === b[i]) i++;
  let j = 0; while (j < Math.min(a.length, b.length) - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
  return Math.max(a.length, b.length) - i - j <= 1;
}
const allIn = (wanted: string[], text: string[]): boolean => wanted.every((w) => text.some((t) => sameWord(w, t)));
const toPlace = (hit: AddressHit): Place => ({
  lng: hit.geometry.coordinates[0], lat: hit.geometry.coordinates[1], label: hit.properties.label, city: hit.properties.city,
});

/** La ville tapée seule (« Dunkerque », « 59140 », « Lille 59800 »), sinon null. */
export function pickCity(query: string, hits: AddressHit[]): Place | null {
  const code = plain(query).match(/\b\d{5}\b/)?.[0];
  const name = words(query).filter((w) => w !== code);
  const hit = name.length
    ? hits.find((h) => { const city = words(h.properties.city); return city.length === name.length && allIn(name, city); })
    : hits.find((h) => !!code && h.properties.postcode === code);
  return hit ? { ...toPlace(hit), label: hit.properties.city } : null;
}

/** Le service classe « Rue Gambetta, Lillebonne » avant la rue Léon Gambetta
 *  de Lille, et remplace une rue inconnue par une autre. On vérifie donc que
 *  les mots tapés sont bien dans le nom de la rue et de la ville. */
export function pickStreet(query: string, hits: AddressHit[], near: Position): Place | null {
  const code = plain(query).match(/\b\d{5}\b/)?.[0];
  const typed = words(query).filter((w) => !/^\d+$/.test(w) && w !== 'bis' && w !== 'ter');
  const streets = hits.filter((h) => h.properties.type !== 'municipality');
  const inNamedCity = streets.find((h) => {
    const city = words(h.properties.city);
    if (!allIn(city, typed)) return false;
    const street = typed.filter((w) => !city.some((c) => sameWord(c, w)));
    return street.some((w) => !VAGUE.has(w)) && allIn(street, words(h.properties.name));
  });
  if (inNamedCity) return toPlace(inNamedCity);
  if (!typed.some((w) => !VAGUE.has(w))) return null;
  // Sans ville : la rue de ce nom la plus proche des boutiques.
  return streets.filter((h) => (!code || h.properties.postcode === code) && allIn(typed, words(h.properties.name)))
    .map(toPlace).sort((a, b) => distance(near, a) - distance(near, b))[0] || null;
}

async function askAddressService(query: string, options: string): Promise<AddressHit[]> {
  const ctrl = new AbortController(); const timer = setTimeout(() => ctrl.abort(), 10000);
  try {
    const res = await fetch('https://data.geopf.fr/geocodage/search?q=' + encodeURIComponent(query.trim()) + options, { signal: ctrl.signal });
    if (!res.ok) throw new Error('address-service');
    return (await res.json())?.features || [];
  } finally { clearTimeout(timer); }
}
/** Rue ou ville tapée à la main → position, par le service public des
 *  adresses. Seuls le texte tapé et le centre des boutiques partent. */
export async function findPlace(query: string, near: Position): Promise<(Place & { isCity: boolean }) | null> {
  const around = '&limit=20&lat=' + near.lat.toFixed(3) + '&lon=' + near.lng.toFixed(3);
  const code = plain(query).match(/\b\d{5}\b/)?.[0];
  // Lille a plusieurs codes postaux : un code tapé fait oublier la bonne rue
  // au service, on la cherche donc aussi sans lui.
  const named = words(query).filter((w) => w !== code).join(' ');
  const [cities, streets, others] = await Promise.all([
    askAddressService(query, '&type=municipality&limit=5'),
    askAddressService(named || query, around),
    code && named ? askAddressService(query, around) : [],
  ]);
  const city = pickCity(query, cities);
  if (city) return { ...city, isCity: true };
  if (code && !named) {
    // « 59800 » : le service ne connaît que le code principal d'une ville.
    const town = streets.find((h) => h.properties.postcode === code)?.properties.city;
    const found = town && pickCity(town, await askAddressService(town, '&type=municipality&limit=5'));
    return found ? { ...found, isCity: true } : null;
  }
  const street = pickStreet(query, [...streets, ...others], near);
  return street && { ...street, isCity: false };
}
/** Itinéraire : l'adresse suffit, la position de la personne n'est pas transmise. */
export function directionsUrl(shop: Shop): string {
  return 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(shop.name + ', ' + shop.address + ', ' + shop.postalCode + ' ' + shop.city);
}
