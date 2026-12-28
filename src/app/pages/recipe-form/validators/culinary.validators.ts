import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

// Dictionnaire cuisine extensible FR/EN/ES. Ajouter un mot = ajouter une entrée ici.
export const CULINARY = {
  ingredients: ['tomate','oignon','ail','poulet','boeuf','poisson','riz','pates','pâtes','farine','sucre','sel','poivre','huile','beurre','lait','oeuf','œuf','fromage','citron','persil','basilic','carotte','pomme','banane','chocolat','miel','avocat','thon','saumon','crevette','lentille','pois','haricot','courgette','aubergine','poivron','champignon','tomato','onion','garlic','chicken','beef','fish','rice','pasta','flour','sugar','salt','pepper','oil','butter','milk','egg','cheese','lemon','parsley','basil','carrot','apple','banana','chocolate','honey','avocado','tuna','salmon','shrimp','lentil','bean','zucchini','eggplant','pepper','mushroom','cebolla','ajo','pollo','carne','pescado','arroz','harina','azucar','azúcar','sal','pimienta','aceite','mantequilla','leche','huevo','queso','limon','limón','perejil','albahaca','zanahoria','manzana','platano','plátano','miel','aguacate','atun','atún','salmon','salmón','camaron','camarón','lenteja','frijol','calabacin','calabacín','berenjena','pimiento','champiñon','champiñón'],
  units: ['g','kg','mg','ml','cl','l','cuillere','cuillère','cuilleres','cuillères','tasse','tasses','pincee','pincée','piece','pièce','pieces','pièces','tranche','tranches','gousse','gousses','sachet','boite','boîte','cup','cups','tbsp','tsp','tablespoon','teaspoon','pinch','piece','pieces','slice','slices','clove','cloves','can','cucharada','cucharadas','cucharadita','taza','tazas','pizca','pieza','piezas','rodaja','rodajas','diente','dientes','lata'],
  verbs: ['melanger','mélanger','ajouter','cuire','faire','verser','couper','hacher','melange','mélange','ajoute','cuis','verse','coupe','hache','prechauffer','préchauffer','enfourner','laisser','remuer','assaisonner','servir','mixer','battre','eplucher','éplucher','rincer','egoutter','égoutter','griller','frire','bouillir','mijoter','mix','add','cook','pour','cut','chop','preheat','bake','leave','stir','season','serve','blend','beat','peel','rinse','drain','grill','fry','boil','simmer','mezclar','añadir','anadir','cocinar','verter','cortar','picar','precalentar','hornear','dejar','remover','sazonar','servir','batir','pelar','enjuagar','escurrir','asar','freir','freír','hervir'],
  utensils: ['four','poele','poêle','casserole','bol','couteau','planche','fouet','spatule','moule','plat','oven','pan','pot','bowl','knife','board','whisk','spatula','mold','dish','horno','sarten','sartén','olla','cuenco','cuchillo','tabla','batidor','espatula','espátula','molde','plato'],
  techniques: ['dorer','carameliser','caraméliser','mariner','rotir','rôtir','vapeur','bain-marie','golden','caramelize','marinate','roast','steam','dorado','caramelizar','marinar','asar','vapor']
};
const norm = (s: string) => (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const words = (s: string) => norm(s).split(/[^a-zñ]+/).filter(Boolean);
const dict = new Set([...CULINARY.ingredients, ...CULINARY.units, ...CULINARY.verbs, ...CULINARY.utensils, ...CULINARY.techniques].map(norm));
export function isGibberish(s: string): boolean {
  const t = (s || '').trim();
  if (!t || /^\d+$/.test(t)) return true;
  if (/(.)\1\1/i.test(t)) return true;
  if (/qwerty|azerty|asdf|zxcv|ndjd/i.test(t)) return true;
  const ws = words(t);
  if (!ws.length) return true;
  return ws.some((w) => w.length > 2 && !/[aeiouyàâéèêëîïôöùûü]/i.test(w));
}
export function hasCulinaryWord(s: string): boolean { return words(s).some((w) => dict.has(w)); }
export const culinaryTitleValidator: ValidatorFn = (c: AbstractControl): ValidationErrors | null => {
  const v = String(c.value || '').trim();
  if (!v) return null;
  return isGibberish(v) ? { culinaryTitle: true } : null; // noms de plats réels acceptés (Pabellón criollo…) sans mot cuisine imposé
};
export const culinaryIngredientValidator: ValidatorFn = (c: AbstractControl): ValidationErrors | null => {
  const v = String(c.value || '').trim();
  if (!v) return null;
  return isGibberish(v) || !CULINARY.ingredients.some((i) => norm(v).includes(norm(i))) ? { culinaryIngredient: true } : null;
};
export const culinaryQuantityValidator: ValidatorFn = (c: AbstractControl): ValidationErrors | null => {
  const v = String(c.value || '').trim();
  if (!v) return null;
  const m = v.match(/^(\d+(?:[.,]\d+)?(?:\/\d+)?)\s*([a-zàâéèêëîïôöùûüñ]+)?$/i);
  if (!m) return { culinaryQuantity: true };
  const n = parseFloat(m[1].replace(',', '.'));
  if (!(n > 0 && n <= 10000)) return { culinaryQuantity: true };
  return m[2] && !CULINARY.units.some((u) => norm(u) === norm(m[2])) ? { culinaryQuantity: true } : null;
};
export const culinaryStepValidator: ValidatorFn = (c: AbstractControl): ValidationErrors | null => {
  const v = String(c.value || '').trim();
  if (!v) return null;
  const hasVerb = CULINARY.verbs.some((verb) => norm(v).includes(norm(verb)));
  return v.length < 12 || isGibberish(v) || !hasVerb ? { culinaryStep: true } : null;
};
// Exemples : valide « Poulet citron », « 200 g », « Mélanger le poulet avec le citron puis cuire 20 minutes ».
// Invalides : « Ndjd », « 5788 », « xxxxx », « 999999 kg », « abc def ghi ».

// DE + structure autres langues : ajouter ici les mots, même format.
CULINARY.ingredients.push('tomate','zwiebel','knoblauch','hahnchen','hähnchen','rind','fisch','reis','nudeln','mehl','zucker','salz','pfeffer','ol','öl','butter','milch','ei','kase','käse','zitrone','petersilie','basilikum','karotte','apfel','banane','schokolade','honig','avocado','thunfisch','lachs','garnele','linse','bohne','zucchini','aubergine','paprika','pilz');
CULINARY.units.push('essloffel','esslöffel','teeloffel','teelöffel','tasse','prise','stuck','stück','scheibe','zehe','dose');
CULINARY.verbs.push('mischen','hinzufugen','hinzufügen','kochen','giessen','gießen','schneiden','hacken','vorheizen','backen','lassen','ruhren','rühren','wurzen','würzen','servieren','mixen','schlagen','schalen','schälen','spulen','spülen','abtropfen','grillen','braten','kochen','simmern');
CULINARY.utensils.push('ofen','pfanne','topf','schussel','schüssel','messer','brett','schneebesen','spatel','form','teller');
CULINARY.techniques.push('goldbraun','karamellisieren','marinieren','rosten','rösten','dampf');
