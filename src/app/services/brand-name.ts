/* Nom visible de la marque : toujours « Chefs’ Compass » (pluriel).
   Les anciennes données peuvent contenir « Chef Compass »,
   « ChefCompass », « Chefs' Compass » ou un suffixe « (admin) » :
   on normalise à l'affichage, sans toucher au domaine ni aux
   identifiants techniques. */
function compactBrandName(name: unknown): string {
  return String(name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\(admin\)\s*$/i, '')
    .replace(/\badmin\s*$/i, '')
    .replace(/[^a-z0-9]/g, '');
}

export function isBrandName(name: unknown): boolean {
  return ['chefcompass', 'chefscompass'].includes(compactBrandName(name));
}

export function normalizeBrandName(name: unknown): string {
  const text = String(name || '').trim();
  return isBrandName(text) ? 'Chefs’ Compass' : text;
}
