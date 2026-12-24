// Modification admin en lot + import/export JSON des recettes.
// Aucune création ni suppression implicite : seuls les IDs existants
// (max 50) et les champs connus ci-dessous peuvent être modifiés.
const { validateRecipePayload } = require('./recipe-validation');

const MAX_RECIPES = 50;
const BULK_FIELDS = ['recipe_type', 'country_of_origin', 'difficulty', 'prep_time', 'cook_time', 'price', 'moderationStatus', 'allergens', 'diet', 'tags'];
const IMPORT_FIELDS = ['id', 'recipe_name', 'description', 'recipe_type', 'country_of_origin', 'difficulty', 'prep_time', 'cook_time', 'price', 'servings', 'allergens', 'diet', 'tags', 'ingredients', 'steps', 'moderationStatus', 'imgUrl'];
const STATUSES = ['approved', 'pending', 'rejected'];
const DIFFICULTIES = ['', 'easy', 'medium', 'hard'];

const clone = (v) => JSON.parse(JSON.stringify(v));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const text = (v, max) => typeof v === 'string' && v.trim().length <= max ? v.trim() : null;
const stringList = (v, maxItems, maxLength) => {
  if (!Array.isArray(v) || v.length > maxItems) return null;
  const out = [];
  for (const item of v) {
    const value = typeof item === 'string' ? item : item?.allergenName || item?.dietName || item?.name;
    const clean = text(value, maxLength);
    if (clean === null || !clean) return null;
    if (!out.some((x) => x.toLowerCase() === clean.toLowerCase())) out.push(clean);
  }
  return out;
};
const minutes = (v, max) => {
  if (typeof v === 'string') {
    const m = v.trim().toLowerCase().match(/^(\d+)\s*(minutes?|mins?|h|hours?|heures?)?(?:\s*\(.*\))?$/);
    if (!m) return null;
    v = Number(m[1]) * (/^(h|hours?|heures?)$/.test(m[2] || '') ? 60 : 1);
  }
  return Number.isInteger(Number(v)) && Number(v) >= 0 && Number(v) <= max ? Number(v) : null;
};
const price = (v) => {
  if (v === '' || v === null) return '';
  const n = Number(String(v).replace(',', '.').replace(/[€\s]/g, ''));
  return Number.isFinite(n) && n >= 0 && n <= 10000 ? Math.round(n * 100) / 100 : null;
};

function normalizeField(field, value) {
  switch (field) {
    case 'recipe_name': return text(value, 80);
    case 'description': return text(value, 1000);
    case 'recipe_type': { const v = text(value, 60); return v || null; }
    case 'country_of_origin': return text(value, 80);
    case 'difficulty': return DIFFICULTIES.includes(value) ? value : null;
    case 'prep_time': return minutes(value, 480);
    case 'cook_time': return minutes(value, 1440);
    case 'price': return price(value);
    case 'servings': return Number.isInteger(Number(value)) && Number(value) >= 1 && Number(value) <= 50 ? Number(value) : null;
    case 'moderationStatus': return STATUSES.includes(value) ? value : null;
    case 'allergens': return stringList(value, 20, 80);
    case 'diet': return stringList(value, 20, 60);
    case 'tags': return stringList(value, 20, 40);
    case 'ingredients': return Array.isArray(value) && value.every((x) => typeof x === 'string' && x.trim().length <= 160) ? value.map((x) => x.trim()) : null;
    case 'steps': return Array.isArray(value) && value.every((x) => typeof x === 'string' && x.trim().length <= 500) ? value.map((x) => x.trim()) : null;
    case 'imgUrl': return text(value, 2000);
    default: return null;
  }
}

function currentValue(recipe, field) {
  const aliases = {
    recipe_name: recipe.recipe_name || recipe.recipeName || recipe.title || '',
    recipe_type: recipe.recipe_type || recipe.category?.categoryName || recipe.category || '',
    country_of_origin: recipe.country_of_origin || recipe.country?.countryName || recipe.country || '',
    difficulty: recipe.difficulty || '',
    prep_time: recipe.prep_time ?? recipe.prepTime ?? '',
    cook_time: recipe.cook_time ?? recipe.cookTime ?? '',
    price: recipe.price ?? recipe.budget ?? '',
    diet: recipe.diet || recipe.diets || [],
    tags: recipe.tags || [],
    ingredients: recipe.ingredients || [],
    steps: (recipe.steps || []).map((x) => typeof x === 'string' ? x : x.stepDescription || x.description || ''),
    imgUrl: recipe.imgUrl || recipe.picture || recipe.imageUrl || '',
  };
  const raw = field in aliases ? aliases[field] : recipe[field] ?? '';
  const normalized = normalizeField(field, raw);
  return normalized === null ? clone(raw) : normalized;
}

function exportRecipe(recipe) {
  const out = { id: String(recipe.id) };
  for (const field of IMPORT_FIELDS.slice(1)) out[field] = clone(currentValue(recipe, field));
  return out;
}

function validateIds(ids, recipes) {
  if (!Array.isArray(ids) || !ids.length || ids.length > MAX_RECIPES) return { error: 'invalid-recipe-ids', fields: ['ids'] };
  const clean = ids.map(String);
  if (new Set(clean).size !== clean.length) return { error: 'duplicate-recipe-ids', fields: ['ids'] };
  const found = clean.map((id) => recipes.find((r) => String(r.id) === id));
  const unknown = clean.filter((id, i) => !found[i]);
  if (unknown.length) return { error: 'unknown-recipe-ids', fields: ['ids'], unknownIds: unknown };
  return { ids: clean, recipes: found };
}

function buildChanges(targets, patchFor) {
  const changes = [], updated = [];
  for (const recipe of targets) {
    const patch = patchFor(recipe);
    const next = clone(recipe), diffs = [];
    for (const [field, after] of Object.entries(patch)) {
      const before = currentValue(recipe, field);
      if (!same(before, after)) diffs.push({ field, before: clone(before), after: clone(after) });
      next[field] = clone(after);
      if (field === 'recipe_name') { next.recipeName = after; next.recipeSlug = after; }
      if (field === 'price') next.budget = after;
      if (field === 'diet') next.diets = clone(after);
      if (field === 'imgUrl') { next.picture = after; next.imageUrl = after; }
    }
    if (diffs.length) {
      const changedPatch = Object.fromEntries(diffs.map((d) => [d.field, patch[d.field]]));
      const validation = validateRecipePayload(changedPatch, { partial: true }); // seuls champs réellement changés
      if (!validation.ok) return { error: 'invalid-recipe', fields: validation.fields, recipeId: String(recipe.id) };
      next.updatedAt = new Date().toISOString();
      changes.push({ id: String(recipe.id), title: currentValue(recipe, 'recipe_name'), diffs });
      updated.push(next);
    }
  }
  return { changes, updated, changedCount: updated.length, unchangedCount: targets.length - updated.length };
}

function prepareBulk(recipes, ids, rawPatch) {
  const selected = validateIds(ids, recipes);
  if (selected.error) return selected;
  if (!rawPatch || typeof rawPatch !== 'object' || Array.isArray(rawPatch)) return { error: 'invalid-patch', fields: ['patch'] };
  const keys = Object.keys(rawPatch);
  if (!keys.length || keys.some((k) => !BULK_FIELDS.includes(k))) return { error: 'invalid-patch', fields: keys.filter((k) => !BULK_FIELDS.includes(k)) };
  const patch = {};
  for (const field of keys) {
    const value = normalizeField(field, rawPatch[field]);
    if (value === null) return { error: 'invalid-patch', fields: [field] };
    patch[field] = value;
  }
  return buildChanges(selected.recipes, () => patch);
}

function prepareImport(recipes, payload) {
  const list = Array.isArray(payload) ? payload : payload?.recipes;
  if (!Array.isArray(list) || !list.length || list.length > MAX_RECIPES) return { error: 'invalid-import', fields: ['recipes'] };
  if (!Array.isArray(payload) && payload?.schema !== undefined && payload.schema !== 'chefcompass-recipes-v1') return { error: 'invalid-import-schema', fields: ['schema'] };
  const ids = list.map((r) => r?.id);
  const selected = validateIds(ids, recipes);
  if (selected.error) return selected;
  const byId = new Map(list.map((r) => [String(r.id), r]));
  for (const item of list) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return { error: 'invalid-import', fields: ['recipes'] };
    const unknown = Object.keys(item).filter((k) => !IMPORT_FIELDS.includes(k));
    if (unknown.length) return { error: 'unknown-import-fields', fields: unknown, recipeId: String(item.id) };
    for (const field of Object.keys(item).filter((k) => k !== 'id')) {
      if (normalizeField(field, item[field]) === null) return { error: 'invalid-import', fields: [field], recipeId: String(item.id) };
    }
  }
  return buildChanges(selected.recipes, (recipe) => {
    const item = byId.get(String(recipe.id)), patch = {};
    for (const field of Object.keys(item).filter((k) => k !== 'id')) patch[field] = normalizeField(field, item[field]);
    return patch;
  });
}

module.exports = { MAX_RECIPES, BULK_FIELDS, IMPORT_FIELDS, exportRecipe, prepareBulk, prepareImport };
