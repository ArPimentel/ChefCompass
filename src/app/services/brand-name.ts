/* Nom visible de la marque : toujours « Chefs’ Compass » (pluriel).
   Les anciennes données peuvent contenir « Chef Compass »,
   « ChefCompass » ou « Chef’s Compass » : on normalise à l'affichage,
   sans toucher au domaine ni aux identifiants techniques. */
const OLD_BRAND_NAMES = ['chefcompass', 'chef compass', 'chef’s compass', "chef's compass", 'chefs compass', 'chefs’ compass (admin)', 'chefcompass (admin)'];

export function isBrandName(name: unknown): boolean {
  return OLD_BRAND_NAMES.includes(String(name || '').trim().toLowerCase());
}

export function normalizeBrandName(name: unknown): string {
  const text = String(name || '').trim();
  return isBrandName(text) ? 'Chefs’ Compass' : text;
}
