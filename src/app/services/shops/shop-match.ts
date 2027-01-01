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
/** Rue tapée à la main → position, par le service public des adresses.
 *  Seul le texte tapé part, avec le centre des boutiques pour choisir la
 *  bonne « rue Gambetta ». Une ville seule ne suffit pas : pas de distance. */
export async function findStreet(query: string, near: Position): Promise<(Position & { label: string }) | null> {
  const url = 'https://data.geopf.fr/geocodage/search?limit=1&lat=' + near.lat.toFixed(3) + '&lon=' + near.lng.toFixed(3) + '&q=' + encodeURIComponent(query.trim());
  const ctrl = new AbortController(); const timer = setTimeout(() => ctrl.abort(), 10000);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) throw new Error('address-service');
    const found = (await res.json())?.features?.[0];
    if (!found || found.properties.score < 0.5 || found.properties.type === 'municipality') return null;
    return { lng: found.geometry.coordinates[0], lat: found.geometry.coordinates[1], label: found.properties.label };
  } finally { clearTimeout(timer); }
}
/** Itinéraire : l'adresse suffit, la position de la personne n'est pas transmise. */
export function directionsUrl(shop: Shop): string {
  return 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(shop.name + ', ' + shop.address + ', ' + shop.postalCode + ' ' + shop.city);
}
