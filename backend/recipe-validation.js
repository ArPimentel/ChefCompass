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

// Règle stricte (Arturo, 2026-12-24) : nom, quantité et unité toujours
// séparés. Unités = liste du formulaire (g, kg, ml, l, cup, tablespoon,
// piece, pinch) et leurs libellés FR/EN/ES. Rien d'autre.
const UNIT_CAPS = { g: 10000, kg: 50, ml: 10000, l: 50, cup: 50, tablespoon: 100, piece: 100, pinch: 20 };
const UNIT_ALIASES = {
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

const normalize = (value) => String(value || '').toLowerCase()
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().replace(/\s+/g, ' ');

/** Nom seul : « Viande 200g », « 200 g viande », « Viande g » refusés. */
function ingredientNameOk(raw) {
  const text = normalize(raw);
  if (!text || /\d/.test(text) || text.includes(':')) return false;
  const unitWords = Object.keys(UNIT_ALIASES).sort((a, b) => b.length - a.length).join('|');
  return !new RegExp(`(^|\\s)(${unitWords})(\\s|$)`).test(text);
}

/**
 * Quantité complète stricte : nombre > 0 (décimal ou fraction) + unité
 * de la liste, plafond plausible. Refuse « une pincée » (sans nombre),
 * « 200 » (sans unité), « 2 gousses » (hors liste), 0 et négatifs.
 */
function plausibleQuantity(raw) {
  const text = normalize(raw);
  if (!text || text.length > LIMITS.quantityMaxLength) return false;
  const match = text.match(/^(\d+(?:[.,]\d+)?|\d+\s*\/\s*\d+)\s+([a-z ]+)$/);
  if (!match) return false;
  const clean = match[1].replace(/\s+/g, '');
  const amount = clean.includes('/')
    ? Number(clean.split('/')[0]) / Number(clean.split('/')[1])
    : Number(clean.replace(',', '.'));
  const unit = UNIT_ALIASES[match[2].trim()];
  return amount > 0 && !!unit && amount <= UNIT_CAPS[unit];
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
    const amount = item.amount ?? item.quantityAmount;
    const unit = item.unit ?? item.quantityUnit;
    return {
      name: String(item.ingredient?.ingredientName || item.ingredientName || item.name || '').trim(),
      quantity: amount !== undefined || unit !== undefined
        ? `${String(amount ?? '').trim()} ${String(unit ?? '').trim()}`.trim()
        : String(item.quantity || '').trim(),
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
      return name.length >= 2 && name.length <= LIMITS.ingredientMax && ingredientNameOk(name) && plausibleQuantity(quantity);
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

module.exports = { LIMITS, plausibleQuantity, ingredientNameOk, validateRecipePayload };
