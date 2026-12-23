// Validation recette côté API : mêmes bornes réalistes que le
// formulaire Angular (recipe-limits.validators.ts). Le navigateur peut
// être contourné, donc le serveur revérifie tout avant d'enregistrer.
const LIMITS = {
  titleMin: 3, titleMax: 80,
  descriptionMin: 20, descriptionMax: 1000,
  prepMinutesMax: 480, cookMinutesMax: 1440,
  servingsMin: 1, servingsMax: 50,
  ingredientMax: 60, quantityMaxLength: 40,
  stepMin: 10, stepMax: 500,
  ingredientsMax: 50, stepsMax: 50,
};

const UNIT_CAPS = {
  g: 10000, gramme: 10000, grammes: 10000, gramo: 10000, gramos: 10000,
  kg: 50, kilo: 50, kilos: 50, kilogramme: 50, kilogrammes: 50, mg: 100000,
  ml: 10000, cl: 1000, l: 50, litre: 50, litres: 50, litro: 50, litros: 50,
  cup: 50, cups: 50, tasse: 50, tasses: 50, taza: 50, tazas: 50,
  tbsp: 100, tsp: 100, tablespoon: 100, tablespoons: 100,
  teaspoon: 100, teaspoons: 100, cuillere: 100, cuilleres: 100,
  cucharada: 100, cucharadas: 100, cucharadita: 100, cucharaditas: 100,
  essloffel: 100, teeloffel: 100,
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
  'une pincee', 'una pizca', 'a pinch', 'un peu', 'a little', 'un poco',
  'au gout', 'to taste', 'al gusto', 'quelques', 'a few', 'unos', 'unas',
]);

const normalize = (value) => String(value || '').toLowerCase()
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().replace(/\s+/g, ' ');

function plausibleQuantity(raw) {
  const text = normalize(raw);
  if (!text || text.length > LIMITS.quantityMaxLength) return false;
  if (NUMBERLESS.has(text)) return true;
  const match = text.match(/^(\d+(?:[.,]\d+)?(?:\s*\/\s*\d+)?)(?:\s*-\s*(\d+(?:[.,]\d+)?))?\s*(?:de\s+|of\s+)?([a-z]+)?$/);
  if (!match) return false;
  const parse = (part) => part.includes('/')
    ? Number(part.split('/')[0]) / Number(part.split('/')[1])
    : Number(part.replace(',', '.'));
  const amount = Math.max(parse(match[1]), match[2] ? parse(match[2]) : 0);
  if (!(amount > 0)) return false;
  if (!match[3]) return amount <= 100;
  const cap = UNIT_CAPS[match[3]];
  return cap !== undefined && amount <= cap;
}

function integerBetween(value, min, max) {
  const number = Number(value);
  return Number.isInteger(number) && number >= min && number <= max;
}

function ingredientParts(item) {
  if (typeof item === 'string') {
    const at = item.lastIndexOf(':');
    return at < 0 ? { name: item.trim(), quantity: '' }
      : { name: item.slice(0, at).trim(), quantity: item.slice(at + 1).trim() };
  }
  if (item && typeof item === 'object') {
    return {
      name: String(item.ingredient?.ingredientName || item.ingredientName || item.name || '').trim(),
      quantity: String(item.quantity || '').trim(),
    };
  }
  return { name: '', quantity: '' };
}

function stepText(item) {
  return typeof item === 'string' ? item.trim()
    : String(item?.stepDescription || item?.description || '').trim();
}

/**
 * partial=false (création) : titre, description, portions, ingrédients
 * et étapes sont obligatoires. partial=true (modification) : seuls les
 * champs présents sont contrôlés, avec les mêmes bornes.
 */
function validateRecipePayload(body, { partial = false } = {}) {
  const fields = [];
  const has = (...keys) => keys.some((key) => body[key] !== undefined);
  const pick = (...keys) => keys.map((key) => body[key]).find((value) => value !== undefined);

  const title = pick('recipe_name', 'recipeName', 'title');
  if (!partial || title !== undefined) {
    const value = String(title || '').trim();
    if (value.length < LIMITS.titleMin || value.length > LIMITS.titleMax) fields.push('title');
  }
  if (!partial || body.description !== undefined) {
    const value = String(body.description || '').trim();
    if (value.length < LIMITS.descriptionMin || value.length > LIMITS.descriptionMax) fields.push('description');
  }
  const prep = pick('prep_time', 'prepTime');
  if (prep !== undefined && prep !== '' && !integerBetween(prep, 0, LIMITS.prepMinutesMax)) fields.push('prepTime');
  const cook = pick('cook_time', 'cookTime');
  if (cook !== undefined && cook !== '' && !integerBetween(cook, 0, LIMITS.cookMinutesMax)) fields.push('cookTime');
  if (!partial || body.servings !== undefined) {
    if (!integerBetween(body.servings, LIMITS.servingsMin, LIMITS.servingsMax)) fields.push('servings');
  }
  const ingredients = pick('ingredients', 'ingredientRecipes');
  if (!partial || ingredients !== undefined) {
    const list = Array.isArray(ingredients) ? ingredients : [];
    // Même ingrédient : 2 lignes maximum (accents/casse ignorés), la 3e est refusée.
    const counts = {};
    list.forEach((item) => {
      const key = normalize(ingredientParts(item).name).replace(/[.,;:]+$/, '');
      if (key) counts[key] = (counts[key] || 0) + 1;
    });
    const noTriple = Object.values(counts).every((count) => count <= 2);
    const valid = list.length >= 1 && list.length <= LIMITS.ingredientsMax && noTriple && list.every((item) => {
      const { name, quantity } = ingredientParts(item);
      return name.length >= 2 && name.length <= LIMITS.ingredientMax && plausibleQuantity(quantity);
    });
    if (!valid) fields.push('ingredients');
  }
  if (!partial || body.steps !== undefined) {
    const list = Array.isArray(body.steps) ? body.steps : [];
    const valid = list.length >= 1 && list.length <= LIMITS.stepsMax && list.every((item) => {
      const value = stepText(item);
      return value.length >= LIMITS.stepMin && value.length <= LIMITS.stepMax;
    });
    if (!valid) fields.push('steps');
  }
  return { ok: fields.length === 0, fields };
}

module.exports = { LIMITS, plausibleQuantity, validateRecipePayload };
