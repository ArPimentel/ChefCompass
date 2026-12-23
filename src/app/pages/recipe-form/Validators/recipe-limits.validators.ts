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
 * Quantité plausible : un nombre (ou une fraction) positif suivi d'une
 * unité de cuisine connue, ou une mesure sans nombre (« une pincée »).
 * Les plafonds dépendent de l'unité : 5 000 g passe, 5 000 kg non.
 */
const UNIT_CAPS: Record<string, number> = {
  g: 10000, gramme: 10000, grammes: 10000, gramo: 10000, gramos: 10000,
  kg: 50, kilo: 50, kilos: 50, kilogramme: 50, kilogrammes: 50,
  mg: 100000,
  ml: 10000, cl: 1000, l: 50, litre: 50, litres: 50, litro: 50, litros: 50,
  cup: 50, cups: 50, tasse: 50, tasses: 50, taza: 50, tazas: 50,
  tbsp: 100, tsp: 100, tablespoon: 100, tablespoons: 100,
  teaspoon: 100, teaspoons: 100,
  cuillere: 100, cuilleres: 100, cucharada: 100, cucharadas: 100,
  cucharadita: 100, cucharaditas: 100, essloffel: 100, teeloffel: 100,
  piece: 100, pieces: 100, pieza: 100, piezas: 100, stuck: 100,
  tranche: 100, tranches: 100, slice: 100, slices: 100,
  rodaja: 100, rodajas: 100, scheibe: 100,
  gousse: 100, gousses: 100, clove: 100, cloves: 100,
  diente: 100, dientes: 100, zehe: 100,
  sachet: 50, sachets: 50, boite: 50, boites: 50, can: 50, cans: 50,
  lata: 50, latas: 50, dose: 50,
  pincee: 20, pincees: 20, pinch: 20, pinches: 20, pizca: 20, pizcas: 20,
};
const NUMBERLESS = new Set([
  'pincee', 'pincees', 'pinch', 'pinches', 'pizca', 'pizcas',
  'un peu', 'a little', 'un poco', 'au gout', 'to taste', 'al gusto',
  'quelques', 'a few', 'unos', 'unas',
  'une pincee', 'una pizca', 'a pinch',
]);

function normalize(value: string): string {
  return value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
}

export const plausibleQuantityValidator: ValidatorFn = (control) => {
  const raw = String(control.value || '').trim();
  if (!raw) return null;
  if (raw.length > RECIPE_LIMITS.quantityMaxLength) return { plausibleQuantity: true };
  const text = normalize(raw).replace(/\s+/g, ' ');
  if (NUMBERLESS.has(text)) return null;
  // « 200 g », « 1,5 kg », « 1/2 tasse », « 2 », « 2-3 gousses ».
  const match = text.match(/^(\d+(?:[.,]\d+)?(?:\s*\/\s*\d+)?)(?:\s*-\s*(\d+(?:[.,]\d+)?))?\s*(?:de\s+|of\s+)?([a-z]+)?$/);
  if (!match) return { plausibleQuantity: true };
  const parse = (part: string): number => part.includes('/')
    ? Number(part.split('/')[0]) / Number(part.split('/')[1])
    : Number(part.replace(',', '.'));
  const amount = Math.max(parse(match[1]), match[2] ? parse(match[2]) : 0);
  if (!(amount > 0)) return { plausibleQuantity: true };
  const unit = match[3] || '';
  if (!unit) return amount <= 100 ? null : { plausibleQuantity: true };
  const cap = UNIT_CAPS[unit];
  return cap !== undefined && amount <= cap ? null : { plausibleQuantity: true };
};
