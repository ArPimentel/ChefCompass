import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

/**
 * Limites réalistes d'une recette, identiques côté navigateur et côté
 * API (backend/server.js applique les mêmes bornes). Le but n'est pas
 * de brider un vrai cuisinier, mais d'empêcher les valeurs impossibles
 * (préparation de 3 jours, 500 portions, 9 999 kg) avant l'envoi.
 */
export const RECIPE_LIMITS = {
  titleMin: 3,
  titleMax: 80,
  descriptionMin: 20,
  descriptionMax: 1000,
  authorMin: 2,
  authorMax: 30,
  prepMinutesMax: 480, // 8 h de préparation maximum
  cookMinutesMax: 1440, // 24 h de cuisson maximum
  servingsMin: 1,
  servingsMax: 50,
  ingredientMax: 60,
  quantityMaxLength: 40,
  stepMin: 10,
  stepMax: 500,
  ingredientsMax: 50,
  stepsMax: 50,
} as const;

/** Nombre entier dans une borne ; vide = laissé à Validators.required. */
export function integerBetween(min: number, max: number): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const raw = control.value;
    if (raw === '' || raw === null || raw === undefined) return null;
    const value = Number(raw);
    return Number.isInteger(value) && value >= min && value <= max
      ? null
      : { integerBetween: { min, max } };
  };
}

/**
 * Règle stricte (Arturo, 2026-12-24) : nom, quantité et unité sont
 * TOUJOURS séparés. « Viande 200g » ou « 200 g viande » dans le nom est
 * refusé ; la quantité est un nombre > 0 (décimal ou fraction) et
 * l'unité vient obligatoirement de la liste du formulaire.
 */
export const INGREDIENT_UNITS = ['g', 'kg', 'ml', 'l', 'cup', 'tablespoon', 'piece', 'pinch'] as const;

/** Plafonds plausibles par unité canonique : 5 000 g oui, 5 000 kg non. */
const UNIT_CAPS: Record<string, number> = {
  g: 10000, kg: 50, ml: 10000, l: 50,
  cup: 50, tablespoon: 100, piece: 100, pinch: 20,
};

/** Libellés FR/EN/ES des unités de la liste → unité canonique. */
const UNIT_ALIASES: Record<string, string> = {
  g: 'g', gramme: 'g', grammes: 'g', gramo: 'g', gramos: 'g',
  kg: 'kg', kilo: 'kg', kilos: 'kg', kilogramme: 'kg', kilogrammes: 'kg',
  ml: 'ml', l: 'l', litre: 'l', litres: 'l', litro: 'l', litros: 'l',
  cup: 'cup', cups: 'cup', tasse: 'cup', tasses: 'cup', taza: 'cup', tazas: 'cup',
  tablespoon: 'tablespoon', tablespoons: 'tablespoon',
  'cuillere a soupe': 'tablespoon', 'cuilleres a soupe': 'tablespoon',
  cucharada: 'tablespoon', cucharadas: 'tablespoon',
  piece: 'piece', pieces: 'piece', pieza: 'piece', piezas: 'piece',
  pinch: 'pinch', pinches: 'pinch', pincee: 'pinch', pincees: 'pinch', pizca: 'pinch', pizcas: 'pinch',
};

function normalize(value: string): string {
  return value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().replace(/\s+/g, ' ');
}

const AMOUNT_RE = /^(\d+(?:[.,]\d+)?|\d+\s*\/\s*\d+)$/;
function parseAmount(part: string): number {
  const clean = part.replace(/\s+/g, '');
  return clean.includes('/')
    ? Number(clean.split('/')[0]) / Number(clean.split('/')[1])
    : Number(clean.replace(',', '.'));
}

/** Nom seul : aucune quantité ni unité intégrée, dans aucun sens. */
export const ingredientNameValidator: ValidatorFn = (control) => {
  const raw = String(control.value || '').trim();
  if (!raw) return null;
  const text = normalize(raw);
  const unitWords = Object.keys(UNIT_ALIASES).sort((a, b) => b.length - a.length).join('|');
  const numberWords = 'un|une|deux|trois|quatre|cinq|one|two|three|four|five|uno|una|dos|tres|cuatro|cinco';
  const embedded =
    /\d/.test(text) // « Viande 200g », « 200 g viande », « Viande 200 »
    || text.includes(':')
    || new RegExp(`(^|\\s)(${unitWords})(\\s|$)`).test(text) // « Viande g », « g viande »
    || new RegExp(`\\b(${numberWords})\\s+(${unitWords})\\b`).test(text); // « deux tasses de farine »
  return embedded ? { ingredientQuantityInName: true } : null;
};

/** Quantité seule : nombre > 0, décimal ou fraction, sans lettre. */
export const strictAmountValidator: ValidatorFn = (control) => {
  const raw = String(control.value || '').trim();
  if (!raw) return null;
  return AMOUNT_RE.test(raw) && parseAmount(raw) > 0 ? null : { strictAmount: true };
};

/** Unité seule : obligatoirement une unité de la liste. */
export const ingredientUnitValidator: ValidatorFn = (control) => {
  const raw = String(control.value || '').trim();
  if (!raw) return null;
  return (INGREDIENT_UNITS as readonly string[]).includes(raw) ? null : { ingredientUnit: true };
};

/**
 * Quantité complète « nombre + unité de la liste », plausible.
 * Refuse : sans nombre (« une pincée »), sans unité (« 200 »),
 * unité hors liste (« 2 gousses »), 0, négatif, plafond dépassé.
 */
export const plausibleQuantityValidator: ValidatorFn = (control) => {
  const raw = String(control.value || '').trim();
  if (!raw) return null;
  if (raw.length > RECIPE_LIMITS.quantityMaxLength) return { plausibleQuantity: true };
  const text = normalize(raw);
  const match = text.match(/^(\d+(?:[.,]\d+)?|\d+\s*\/\s*\d+)\s+([a-z ]+)$/);
  if (!match) return { plausibleQuantity: true };
  const amount = parseAmount(match[1]);
  const unit = UNIT_ALIASES[match[2].trim()];
  if (!(amount > 0) || !unit) return { plausibleQuantity: true };
  return amount <= UNIT_CAPS[unit] ? null : { plausibleQuantity: true };
};
