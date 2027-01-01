// Catalogue de recettes : données de référence locales, fusion avec
// l'API quand elle répond, auteurs de démonstration étiquetés, prix
// estimés et choix d'image (avec fallback) pour les cartes.
import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, Observable, Subject, filter, firstValueFrom, map, take } from 'rxjs';
import { RECIPE_TITLES_FR, RECIPE_TITLES_ES, INGREDIENTS_FR, INGREDIENTS_ES } from '../language/translations/recipe-names-ingredients';
import { ApiService } from '../api/api.service';
import { Recipe } from '../../models/recipe/recipe.model';
import { Recipes } from '../../models/recipe/recipes.model';

/**
 * Recettes : API Chefs’ Compass d'abord (GET /recipes, approuvées seulement).
 * Si l'API est injoignable ou vide, fallback honnête sur le fichier local
 * assets/data/recipes.json, étiqueté démo dans l'interface (source$).
 * Recherche et filtres restent appliqués côté client.
 */
const CATEGORY_ALIASES: Record<string, string> = {
  dessert: 'Desserts',
  desserts: 'Desserts',
  maindish: 'MainDishes',
  maindishes: 'MainDishes',
  'main dish': 'MainDishes',
  appetizer: 'Appetizers',
  appetizers: 'Appetizers',
  breakfast: 'Breakfasts',
  breakfasts: 'Breakfasts',
  sidedish: 'SideDishes',
  sidedishes: 'SideDishes',
  'side-dish': 'SideDishes',
  entree: 'Appetizers', entrees: 'Appetizers', entrada: 'Appetizers', entradas: 'Appetizers', aperitif: 'Appetizers', aperitivos: 'Appetizers',
  plat: 'MainDishes', plats: 'MainDishes', 'plat principal': 'MainDishes', 'plato principal': 'MainDishes', 'platos principales': 'MainDishes',
  postre: 'Desserts', postres: 'Desserts',
  'petit dejeuner': 'Breakfasts', 'petits dejeuners': 'Breakfasts', desayuno: 'Breakfasts', desayunos: 'Breakfasts',
  accompagnement: 'SideDishes', accompagnements: 'SideDishes', acompanamiento: 'SideDishes', acompanamientos: 'SideDishes', guarnicion: 'SideDishes',
};

/** Recherche insensible aux accents/casse/ponctuation : « creme » trouve « Crème ». */
export function normalizeSearchText(value: unknown): string {
  return String(value || '')
    .replace(/œ/gi, 'oe').replace(/æ/gi, 'ae').replace(/ß/g, 'ss')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[-_]+/g, ' ')
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ').trim();
}

/**
 * Profils d'exemple de la démo (demande d'Arturo, 21/12/2026) : pour que
 * le principe auteur -> profil -> connexion avant chat soit compréhensible,
 * les 49 recettes sont réparties entre 8 profils d'exemple, étiquetés
 * « Example profile » partout dans l'interface. Ce ne sont pas de vrais
 * membres ; les vrais comptes viendront avec le back-end.
 * Répartition stable et logique (pays / catégorie), jamais aléatoire :
 * même recette = même auteur à chaque visite.
 */
export interface DemoProfile { name: string; specialty: string; color: string; online: boolean; }
export const DEMO_PROFILES: DemoProfile[] = [
  { name: 'Sofia M.', specialty: 'Italian kitchen', color: '#2E7D32', online: true },
  { name: 'Camille R.', specialty: 'French & Belgian classics', color: '#6E1F2B', online: false },
  { name: 'Emma L.', specialty: 'Desserts & baking', color: '#D84315', online: true },
  { name: 'Noah B.', specialty: 'Breakfasts', color: '#E65100', online: false },
  { name: 'Lucas P.', specialty: 'Side dishes', color: '#1565C0', online: true },
  { name: 'Mia S.', specialty: 'Fresh sides & salads', color: '#00838F', online: false },
  { name: 'Diego L.', specialty: 'World flavours', color: '#C62828', online: true },
  { name: 'Léa D.', specialty: 'Appetizers & sharing', color: '#00695C', online: false },
];
/** Ancien auteur unique, conservé pour les liens déjà partagés. */
export const DEMO_AUTHOR = 'Chefs’ Compass';
export function demoProfile(name: string): DemoProfile | undefined {
  return DEMO_PROFILES.find((p) => p.name.toLowerCase() === (name || '').trim().toLowerCase());
}
export function isDemoProfileName(name: string): boolean { return !!demoProfile(name); }
/**
 * Présence d'exemple de la démo (demande d'Arturo, 21/12/2026) : point
 * vert online / gris offline, stable par profil. Ce n'est pas un vrai
 * statut de connexion : aucun membre réel n'est connecté, le vrai
 * statut viendra avec les comptes et le back-end.
 */
export function demoPresenceOnline(name: string): boolean { return !!demoProfile(name)?.online; }
/** Couleur d'avatar stable : celle du profil d'exemple, orange sinon. */
export function authorColor(name: string): string { return demoProfile(name)?.color || '#F96B11'; }
/** Auteur d'exemple d'une recette démo, déterminé par pays puis catégorie. */
export function demoAuthorFor(country: string, category: string, id: number): string {
  const c = (country || '').trim().toLowerCase();
  if (c === 'italy') return 'Sofia M.';
  if (c === 'france' || c === 'belgium') return 'Camille R.';
  if (category === 'Desserts') return 'Emma L.';
  if (category === 'Breakfasts') return 'Noah B.';
  if (category === 'SideDishes') return id % 2 === 0 ? 'Lucas P.' : 'Mia S.';
  if (category === 'Appetizers' && c !== 'mexico') return 'Léa D.';
  return 'Diego L.';
}

/** Prénom Community stocké dans ce navigateur (chat), s'il existe. */
export function storedAuthorName(): string {
  try { return (localStorage.getItem('chefcompass-chat-name') || '').trim(); } catch { return ''; }
}

/** Auteur à afficher pour une recette, jamais inventé. */
export function recipeAuthor(recipe: Recipe): string {
  const author = (recipe.author || '').trim();
  if (author) return author;
  // Ancienne recette locale sans auteur : signée du prénom Community si connu.
  return storedAuthorName() || 'You';
}

/** Initiales pour l'avatar quand il n'y a pas de photo de profil. */
export function authorInitials(name: string): string {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return parts.slice(0, 2).map((p) => p[0].toUpperCase()).join('');
}

/**
 * Un plat, plusieurs versions (demande d'Arturo, 21/12/2026) :
 * plusieurs chefs peuvent partager le même plat. Chaque version est une
 * recette à part entière, signée par son auteur, avec son slug unique,
 * sa note, ses commentaires et son favori. Le dishKey regroupe les
 * versions du même plat (même nom, accents et « Classic » ignorés),
 * y compris pour les recettes locales ajoutées depuis ce navigateur :
 * ajouter « Guacamole » crée ta version du guacamole.
 */
export function dishKeyForName(name: string): string {
  return (name || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[-_]+/g, ' ')
    .replace(/^classic\s+/, '')
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ').trim();
}
export function recipeDishKey(recipe: Recipe): string {
  return recipe.dishKey || dishKeyForName(recipe.recipeName);
}
/** Toutes les versions du même plat que cette recette, elle comprise. */
export function recipeVersions(recipe: Recipe, all: Recipe[]): Recipe[] {
  const key = recipeDishKey(recipe);
  return all.filter((r) => recipeDishKey(r) === key);
}
function authorSlug(name: string): string {
  return dishKeyForName(name).replace(/ /g, '-') || 'you';
}
/** Slug unique par version : le plat garde son slug, les autres versions
 *  portent l'auteur (guacamole--lea-d), pour ouvrir la bonne version. */
function uniqueSlugs(recipes: Recipe[]): Recipe[] {
  const seen = new Set<string>();
  return recipes.map((r) => {
    let slug = (r.recipeSlug || r.recipeName || '').trim();
    if (seen.has(slug.toLowerCase())) {
      slug = `${slug}--${authorSlug(recipeAuthor(r))}`;
      if (seen.has(slug.toLowerCase())) slug = `${slug}-${Math.abs(r.id)}`;
    }
    seen.add(slug.toLowerCase());
    return slug === r.recipeSlug ? r : { ...r, recipeSlug: slug };
  });
}

export type RecipeDifficulty = 'easy' | 'medium' | 'hard';
/** Difficulté estimée honnêtement depuis les données réelles : nombre
 *  d'étapes, d'ingrédients et temps total. Aucun champ inventé. */
export function recipeDifficulty(recipe: Recipe): RecipeDifficulty {
  if (recipe.difficulty === 'easy' || recipe.difficulty === 'medium' || recipe.difficulty === 'hard') return recipe.difficulty;
  const total = (recipe.prepTime || 0) + (recipe.cookTime || 0);
  const score = (recipe.steps?.length || 0) + (recipe.ingredientRecipes?.length || 0) / 2 + total / 45;
  return score <= 11 ? 'easy' : score <= 17 ? 'medium' : 'hard';
}
/** Image allégée quand le CDN le permet (Pexels : 0,4 à 2,8 Mo en
 *  pleine taille -> ~800 px compressé pour une carte). Les autres
 *  URLs restent intactes ; le fallback logo couvre les liens cassés. */
export function optimizedRecipeImage(url: string | undefined, width = 800): string {
  const value = (url || '').trim();
  if (!value) return 'assets/recipe-fallback.svg';
  try {
    const parsed = new URL(value);
    if (parsed.hostname === 'images.pexels.com') {
      parsed.searchParams.set('auto', 'compress');
      parsed.searchParams.set('cs', 'tinysrgb');
      parsed.searchParams.set('w', String(width));
      return parsed.toString();
    }
  } catch { /* URL locale/data : inchangée */ }
  return value.startsWith('/assets/') ? value.slice(1) : value;
}
export const RECIPE_IMAGE_FALLBACK = 'assets/recipe-fallback.svg';
export function recipeImageFallback(event: Event): void {
  const img = event.target as HTMLImageElement;
  if (img && !img.src.endsWith(RECIPE_IMAGE_FALLBACK)) {
    img.src = RECIPE_IMAGE_FALLBACK;
    img.classList.add('recipe-img--fallback');
  }
}

export function normalizeCategory(raw: string): string {
  return CATEGORY_ALIASES[normalizeSearchText(raw)] || CATEGORY_ALIASES[(raw || '').trim().toLowerCase()] || raw;
}

/**
 * Migration du seed démo (21/12/2026) : d'anciennes versions de la démo
 * ont pu laisser des copies de recettes démo dans
 * `chefcompass-local-recipes` (ex. l'arepa sans photo, repli logo
 * orange). Au chargement, ces copies sont reconnues — même id que le
 * seed, même slug/nom, auteur démo ou absent — et remplacées par la
 * version fraîche de recipes.json, marquée `demoSeed`. Les recettes
 * vraiment créées par l'utilisateur (id Date.now(), auteur personnel)
 * ne sont jamais touchées, pas plus que favoris, commentaires et
 * profil, stockés sous d'autres clés et rattachés par id : ils
 * pointent simplement sur la recette démo rafraîchie.
 */
export function isStaleDemoCopy(local: Recipe, seed: Recipe): boolean {
  if (local.demoSeed) return true;
  const sameDish = dishKeyForName(local.recipeSlug || local.recipeName) === dishKeyForName(seed.recipeSlug || seed.recipeName)
    || dishKeyForName(local.recipeName) === dishKeyForName(seed.recipeName);
  if (!sameDish) return false;
  const author = (local.author || '').trim();
  return !author || author === DEMO_AUTHOR || author === seed.author || isDemoProfileName(author);
}

/** Remplace les copies démo périmées par le seed frais ; renvoie la liste migrée. */
export function migrateSeedCopies(local: Recipe[], seed: Recipe[]): Recipe[] {
  const seedById = new Map(seed.map((r) => [r.id, r]));
  return local.map((entry) => {
    const fresh = seedById.get(entry.id);
    return fresh && isStaleDemoCopy(entry, fresh) ? { ...fresh, demoSeed: true } : entry;
  });
}

/** Id numérique stable (négatif) pour un id API non numérique. */
function stableNumericId(value: string): number {
  let h = 0;
  for (let i = 0; i < value.length; i++) h = (Math.imul(h, 31) + value.charCodeAt(i)) | 0;
  return -Math.abs(h || 1);
}

function parseMinutes(value: unknown): number {
  if (typeof value === 'number') return value;
  const text = String(value || '').toLowerCase();
  const hours = text.match(/(\d+)\s*(h|hour)/);
  const minutes = text.match(/(\d+)\s*(min|minute)/);
  if (hours || minutes) {
    return (hours ? parseInt(hours[1], 10) * 60 : 0) + (minutes ? parseInt(minutes[1], 10) : 0);
  }
  const first = text.match(/\d+/);
  return first ? parseInt(first[0], 10) : 0;
}

@Injectable({ providedIn: 'root' })
export class RecipesService {
  // Version du seed dans l'URL : force les navigateurs qui ont une
  // ancienne copie en cache HTTP à recharger recipes.json (photo arepa).
  private recipesUrl = 'assets/data/recipes.json?v=2027-01-01-nord-prix';

  public recipes: Recipes = {
    desserts: [],
    mainDishes: [],
    appetizers: [],
    breakfasts: [],
    sideDishes: [],
  };

  recipesSubject: BehaviorSubject<Recipes> = new BehaviorSubject<Recipes>(this.recipes);

  private modalOpenSubject = new BehaviorSubject<boolean>(false);
  modalOpen$ = this.modalOpenSubject.asObservable();

  private searchQuerySubject = new Subject<string>();
  searchQuery$ = this.searchQuerySubject.asObservable();

  private recipesCache$ = new BehaviorSubject<Recipe[] | null>(null);
  /** Recettes approuvées fraîchement créées/modifiées : indexées tout de
   *  suite en recherche, même si le rechargement API tarde ou échoue. */
  private optimisticApproved = new Map<string, Recipe>();
  private lastQuery = '';
  private lastParam = '';

  /** Provenance réelle des recettes affichées, pour l'étiquette honnête. */
  readonly source$ = new BehaviorSubject<'loading' | 'api' | 'waking' | 'demo'>('loading');
  private waking = false;
  private wakeFailed = false;
  get source(): 'loading' | 'api' | 'waking' | 'demo' { return this.source$.value; }

  constructor(private http: HttpClient, private api: ApiService) {
    void this.refreshAll();
  }

  /**
   * Seed frais + recettes locales de l'utilisateur. La migration des
   * copies démo périmées (localStorage) a lieu ici, à chaque
   * chargement, avant toute émission : l'arepa affiche sa photo même
   * dans un navigateur qui avait l'ancienne version sans photo.
   */
  private mergeOptimistic(recipes: Recipe[]): Recipe[] {
    const known = new Set(recipes.map((r) => String(r.apiId || r.id)));
    const missing = [...this.optimisticApproved.values()].filter((r) => !known.has(String(r.apiId || r.id)));
    return missing.length ? uniqueSlugs([...recipes, ...missing]) : recipes;
  }

  private async loadAllRecipes(): Promise<Recipe[]> {
    if (this.api.enabled) {
      try {
        const [recipesResult, profilesResult] = await Promise.allSettled([
          this.api.recipes(),
          this.api.communityProfiles('', 50, 0),
        ]);
        if (recipesResult.status === 'fulfilled' && Array.isArray(recipesResult.value) && recipesResult.value.length) {
          const authorByOwner = new Map<string, string>();
          const profileList = profilesResult.status === 'fulfilled'
            ? (Array.isArray(profilesResult.value) ? profilesResult.value : profilesResult.value?.profiles)
            : null;
          if (Array.isArray(profileList)) {
            for (const profile of profileList) {
              const name = [profile.firstName, profile.lastName].filter(Boolean).join(' ').trim();
              if (profile.id && name) authorByOwner.set(String(profile.id), name);
            }
          }
          const seed = recipesResult.value.map((r: any) => this.toRecipe(r, 'api', authorByOwner));
          this.rememberApiIds(seed);
          this.source$.next('api');
          return this.mergeOptimistic(uniqueSlugs([...seed, ...this.migratedUserRecipes(seed)]));
        }
      } catch { /* fallback démo ci-dessous, étiqueté */ }
    }
    const raw = await firstValueFrom(this.http.get<any[]>(this.recipesUrl));
    const seed = this.withDemoVersions(raw.map((r) => this.toRecipe(r, 'demo')));
    this.source$.next(this.api.enabled && !this.wakeFailed ? 'waking' : 'demo');
    void this.recoverWhenAwake();
    return this.mergeOptimistic(uniqueSlugs([...seed, ...this.migratedUserRecipes(seed)]));
  }

  /** API endormie : dès qu'elle répond, les vraies recettes remplacent les exemples, sans recharger la page. */
  private async recoverWhenAwake(): Promise<void> {
    if (this.waking || this.wakeFailed || !this.api.enabled) return;
    this.waking = true;
    const awake = await this.api.waitUntilAwake();
    this.waking = false;
    if (awake) {
      this.wakeFailed = true; // une seule reprise : pas de boucle si /recipes échoue encore
      await this.refreshAll();
      this.wakeFailed = this.source !== 'api';
    } else {
      this.wakeFailed = true;
      this.source$.next('demo');
    }
  }

  /** Correspondance id numérique front -> id API, pour les favoris sync. */
  private rememberApiIds(recipes: Recipe[]): void {
    try {
      const map: Record<string, string> = JSON.parse(localStorage.getItem('chefcompass-recipe-api-ids') || '{}');
      for (const r of recipes) if (r.apiId) map[String(r.id)] = r.apiId;
      localStorage.setItem('chefcompass-recipe-api-ids', JSON.stringify(map));
    } catch { /* stockage indisponible */ }
  }
  apiIdFor(recipeId: number): string {
    try {
      const map = JSON.parse(localStorage.getItem('chefcompass-recipe-api-ids') || '{}');
      return map[String(recipeId)] || String(recipeId);
    } catch { return String(recipeId); }
  }

  /**
   * Normalise une recette API ou du seed local. L'API renvoie le format
   * du seed (recipe_id, recipe_name, imgUrl...) plus id/ownerId/
   * moderationStatus ; les recettes créées via le formulaire gardent le
   * même format. Les formes camelCase sont aussi acceptées.
   */
  private toRecipe(raw: any, source: 'api' | 'demo' = 'demo', authorByOwner?: Map<string, string>): Recipe {
    const apiId = raw.id != null ? String(raw.id) : (raw.recipe_id != null ? String(raw.recipe_id) : undefined);
    const numericId = raw.recipe_id != null ? Number(raw.recipe_id)
      : (apiId && /^\d+$/.test(apiId) ? Number(apiId) : stableNumericId(apiId || raw.recipe_name || raw.recipeName || 'recipe'));
    const name = raw.recipe_name || raw.recipeName || raw.title || 'recipe';
    const categoryName = normalizeCategory(raw.recipe_type || raw.category?.categoryName || raw.category || 'MainDishes');
    const countryName = raw.country_of_origin || raw.country?.countryName || raw.country || '';
    const ownerId = raw.ownerId ?? null;
    const servings = raw.servings || 4;
    const price = Number(raw.price) || 0;
    const ingredientList = (raw.ingredients || raw.ingredientRecipes || []).map((ing: any, i: number) => {
      if (typeof ing === 'string') {
        const sep = ing.indexOf(':');
        return {
          ingredient: { id: i, ingredientName: sep > 0 ? ing.slice(0, sep).trim() : ing },
          quantity: sep > 0 ? ing.slice(sep + 1).trim() : '',
        };
      }
      return {
        ingredient: { id: i, ingredientName: ing.ingredient?.ingredientName || ing.name || ing.ingredientName || '' },
        quantity: ing.quantity || '',
      };
    });
    return {
      id: numericId,
      apiId,
      ownerId,
      moderationStatus: raw.moderationStatus,
      ownerModerationStatus: raw.ownerModerationStatus,
      ownerProfilePaused: raw.ownerProfilePaused === true,
      isTestRecipe: raw.isTestRecipe === true,
      ownerIsTestProfile: raw.ownerIsTestProfile === true,
      source,
      createdAt: raw.createdAt || raw.created_at || undefined,
      updatedAt: raw.updatedAt || raw.updated_at || undefined,
      recipeName: name,
      recipeSlug: raw.recipeSlug || name,
      category: { id: 0, categoryName },
      country: { id: 0, countryName },
      prepTime: parseMinutes(raw.prep_time ?? raw.prepTime),
      cookTime: parseMinutes(raw.cook_time ?? raw.cookTime),
      price,
      servings,
      // Prix exact par portion : l'ancien arrondi à 0,50 € faussait le total.
      pricePerServing: price ? Math.round(price / servings * 100) / 100 : 0,
      imageUrl: raw.imgUrl || raw.imageUrl || raw.picture || raw.image || '',
      description: raw.description || '',
      // Recette de référence : auteur d'exemple étiqueté démo (comme avant).
      // Recette d'un membre approuvé : son vrai nom si le profil est public,
      // sinon une mention générique, jamais un nom inventé.
      author: (raw.author || '').trim() || (ownerId
        ? (authorByOwner?.get(String(ownerId)) || 'Approved member')
        : numericId === 28 ? 'Emma L.'
        : numericId === 38 || numericId === 50 ? 'Diego L.'
        : demoAuthorFor(countryName, categoryName, numericId)),
      authorPhoto: raw.authorPhoto || undefined,
      dishKey: raw.dishKey || dishKeyForName(name),
      allergens: (raw.allergens || []).map((a: any, i: number) => ({ id: i, allergenName: typeof a === 'string' ? a : a.allergenName || '' })),
      diets: (raw.diet || raw.diets || []).map((d: any, i: number) => ({ id: i, dietName: typeof d === 'string' ? d : d.dietName || '' })),
      steps: (raw.steps || []).map((step: any, i: number) => ({ id: i, stepDescription: typeof step === 'string' ? step : step.stepDescription || '' })),
      ingredientRecipes: ingredientList,
      difficulty: ['easy','medium','hard'].includes(raw.difficulty) ? raw.difficulty : '',
      tags: Array.isArray(raw.tags) ? raw.tags.map(String) : [],
      ratingSummary: raw.ratingSummary || undefined,
    } as Recipe;
  }

  /** Normalise une recette API (Mes recettes propriétaire, tous statuts). */
  normalizeApiRecipe(raw: any): Recipe { return this.toRecipe(raw, 'api'); }

  /**
   * Quelques variantes démo étiquetées (profils d'exemple déjà étiquetés,
   * aucun faux membre réel) pour montrer le modèle « un plat, plusieurs
   * versions » sur des plats connus. Pas de duplication en masse des 49.
   */
  private withDemoVersions(base: Recipe[]): Recipe[] {
    const specs: { from: number; author: string; prep?: number; cook?: number }[] = [
      { from: 4, author: 'Léa D.', prep: 12 },   // Guacamole, version Léa
      { from: 4, author: 'Mia S.', prep: 8 },    // Guacamole, version Mia
      { from: 3, author: 'Camille R.', cook: 50 }, // Spaghetti bolognese, version Camille
      { from: 1, author: 'Emma L.', prep: 25 },  // Chocolate cake, version Emma
      { from: 13, author: 'Mia S.', prep: 8 },   // Pancakes, version Mia
    ];
    const variants = specs.flatMap((spec, i) => {
      const src = base.find((r) => r.id === spec.from);
      if (!src) return [];
      return [{
        ...src,
        id: -(1000 + spec.from * 10 + i),
        author: spec.author,
        authorPhoto: undefined,
        demoVersion: true,
        prepTime: spec.prep ?? src.prepTime,
        cookTime: spec.cook ?? src.cookTime,
        description: `Example version example — same dish, ${spec.author}'s version. ${src.description}`,
      } as Recipe];
    });
    return [...base, ...variants];
  }

  getRecipes(): Observable<Recipe[]> {
    return this.recipesCache$.pipe(filter((list): list is Recipe[] => !!list));
  }

  getAllRecipes(): Observable<Recipe[]> {
    return this.getRecipes();
  }

  getRecipeBySlug(slug: string): Observable<Recipe> {
    return this.getRecipeByName(slug);
  }

  getRecipeByName(nameId: string): Observable<any> {
    return this.getAllRecipes().pipe(
      map((recipes) => {
        const wanted = (nameId || '').toLowerCase();
        // Slug exact d'abord (la bonne version), sinon ancien lien par nom de plat.
        return recipes.find((r) => r.recipeSlug.toLowerCase() === wanted)
          || recipes.find((r) => recipeDishKey(r) === dishKeyForName(nameId || ''));
      })
    );
  }

  getRecipeById(id: number): Observable<any> {
    return this.getAllRecipes().pipe(map((recipes) => recipes.find((r) => r.id === id)));
  }

  getRecipeByCategory(category: string): Observable<Recipe[]> {
    const wanted = normalizeCategory(category);
    return this.getAllRecipes().pipe(map((recipes) => recipes.filter((r) => r.category.categoryName === wanted)));
  }

  /** Contenu brut de chefcompass-local-recipes, copies démo migrées comprises. */
  private rawLocalRecipes(): Recipe[] {
    try {
      const list: Recipe[] = JSON.parse(localStorage.getItem('chefcompass-local-recipes') || '[]');
      return Array.isArray(list) ? list : [];
    } catch { return []; }
  }
  /** Tes recettes créées dans ce navigateur, jamais les copies du seed démo. */
  private localRecipes(): Recipe[] {
    const name = storedAuthorName();
    return this.rawLocalRecipes()
      .filter((r) => !r.demoSeed)
      .map((r) => (r.author ? r : { ...r, author: name || 'You' }));
  }
  /**
   * Migration au chargement : les copies démo périmées du localStorage
   * sont remplacées par le seed frais (photo arepa comprise) et
   * réécrites marquées demoSeed ; tes recettes, favoris, commentaires
   * et profil ne sont pas touchés. Renvoie tes seules recettes, à
   * ajouter au seed sans doublon.
   */
  private migratedUserRecipes(seed: Recipe[]): Recipe[] {
    const raw = this.rawLocalRecipes();
    const migrated = migrateSeedCopies(raw, seed);
    if (JSON.stringify(migrated) !== JSON.stringify(raw)) {
      try { localStorage.setItem('chefcompass-local-recipes', JSON.stringify(migrated)); } catch { /* mémoire seulement */ }
    }
    const name = storedAuthorName();
    return migrated
      .filter((r) => !r.demoSeed)
      .map((r) => (r.author ? r : { ...r, author: name || 'You' }));
  }
  /** Écrit tes recettes en préservant les copies démo migrées déjà stockées. */
  private writeUserRecipes(userRecipes: Recipe[]): void {
    const demoCopies = this.rawLocalRecipes().filter((r) => r.demoSeed);
    localStorage.setItem('chefcompass-local-recipes', JSON.stringify([...demoCopies, ...userRecipes]));
  }
  addLocalRecipe(recipe: Recipe): void {
    const all = this.localRecipes(); all.push(recipe);
    this.writeUserRecipes(all);
    this.refreshAll();
  }
  /** Recette locale de ce navigateur ? Seules celles-ci sont modifiables/supprimables. */
  isLocalRecipe(id: number): boolean {
    return this.localRecipes().some((r) => r.id === id);
  }
  /** Recharge les recettes (API ou fallback) et réapplique recherche/filtres en cours. */
  async refreshAll(): Promise<void> {
    try {
      const all = await this.loadAllRecipes();
      this.recipesCache$.next(all);
      this.loadRecipes(this.lastQuery, this.lastParam);
    } catch { /* le cache existant reste affiché, aucun faux vide */ }
  }
  /**
   * Indexation immédiate après création/modification : approuvée = visible
   * en recherche/liste sans attendre le rechargement ; en attente/refusée =
   * retirée du public (visible seulement dans Mes recettes du propriétaire).
   */
  upsertApiRecipe(raw: any): void {
    if (!raw) return;
    const recipe = this.toRecipe(raw, 'api');
    const key = String(recipe.apiId || recipe.id);
    const current = this.recipesCache$.value || [];
    if (recipe.moderationStatus === 'approved') {
      this.optimisticApproved.set(key, recipe);
      this.rememberApiIds([recipe]);
      const rest = current.filter((r) => String(r.apiId || r.id) !== key);
      this.recipesCache$.next(uniqueSlugs([...rest, recipe]));
    } else {
      this.optimisticApproved.delete(key);
      this.recipesCache$.next(current.filter((r) => String(r.apiId || r.id) !== key));
    }
    this.loadRecipes(this.lastQuery, this.lastParam);
  }
  /** Oublie une recette supprimée pour qu'elle ne réapparaisse pas en recherche. */
  forgetApiRecipe(id: string | number): void {
    const key = String(id);
    this.optimisticApproved.delete(key);
    const current = this.recipesCache$.value;
    if (current) this.recipesCache$.next(current.filter((r) => String(r.apiId || r.id) !== key && String(r.id) !== key));
    this.loadRecipes(this.lastQuery, this.lastParam);
  }
  /** Modifie une de tes recettes locales, enregistrée dans ce navigateur. */
  updateLocalRecipe(recipe: Recipe): boolean {
    const all = this.localRecipes();
    const i = all.findIndex((r) => r.id === recipe.id);
    if (i < 0) return false;
    all[i] = { ...recipe, dishKey: dishKeyForName(recipe.recipeName) };
    this.writeUserRecipes(all);
    this.refreshAll();
    return true;
  }
  /** Supprime une de tes recettes locales partout (liste, communauté, profil). */
  deleteLocalRecipe(id: number): boolean {
    const all = this.localRecipes();
    if (!all.some((r) => r.id === id)) return false;
    this.writeUserRecipes(all.filter((r) => r.id !== id));
    this.refreshAll();
    return true;
  }
  /** Met à jour auteur/photo sur toutes tes recettes locales (profil modifié). */
  updateLocalAuthor(name: string, photo: string): void {
    const all = this.localRecipes().map((r) => ({ ...r, author: name, authorPhoto: photo || undefined }));
    if (all.length) this.writeUserRecipes(all);
    this.refreshAll();
  }
  saveRecipe(_recipe: any): Observable<any> { throw new Error('Démo — nécessite le back-end'); }

  openModal(): void {
    this.modalOpenSubject.next(true);
  }

  closeModal(): void {
    this.modalOpenSubject.next(false);
  }

  setSearchQuery(query: string): void {
    this.searchQuerySubject.next(query);
  }

  loadRecipes(query = '', param = ''): void {
    this.lastQuery = query; this.lastParam = param;
    const current = this.recipesCache$.value;
    if (current) { this.applyFilters(current, query, param); return; }
    this.getAllRecipes().pipe(take(1)).subscribe((all) => this.applyFilters(all, query, param));
  }

  private applyFilters(all: Recipe[], query: string, param: string): void {
    const params = new URLSearchParams(param);
    const split = (key: string) => (params.get(key) || '').split(',').map((v) => normalizeSearchText(v)).filter(Boolean);
    const countries = split('countryNames');
    const allergens = split('allergenNames');
    const diets = split('dietNames');
    const maxTime = Number(params.get('maxTime') || 0);
    const difficulty = (params.get('difficulty') || '').toLowerCase();
    const maxPrice = Number(params.get('maxPrice') || 0);
    const mainIngredient = normalizeSearchText(params.get('mainIngredient') || '');
    const q = normalizeSearchText(query);
    const tokens = q.split(' ').filter(Boolean);
    const myId = String(this.api.currentUser?.id || '');

    const haystackFor = (r: Recipe): string => {
      const ingredients = r.ingredientRecipes.map((i) => i.ingredient.ingredientName);
      const translated = [
        RECIPE_TITLES_FR[r.recipeName], RECIPE_TITLES_ES[r.recipeName],
        ...ingredients.flatMap((name) => [INGREDIENTS_FR[name], INGREDIENTS_ES[name]]),
      ];
      return normalizeSearchText([
        r.recipeName, r.recipeSlug, r.description, r.country.countryName || '',
        r.category.categoryName, recipeAuthor(r), ...ingredients, ...translated,
      ].join(' '));
    };

    let filtered = all.filter((r) => {
      // Public/recherche : approuvées seulement. En attente = Mes recettes propriétaire.
      if (!this.api.isAdmin && r.moderationStatus && r.moderationStatus !== 'approved') return false;
      if (tokens.length) {
        const haystack = haystackFor(r);
        if (!tokens.every((token) => haystack.includes(token))) return false;
      }
      if (maxTime && (r.prepTime || 0) + (r.cookTime || 0) > maxTime) return false;
      if (difficulty && recipeDifficulty(r) !== difficulty) return false;
      if (maxPrice && Number(r.price || 0) > maxPrice) return false;
      if (mainIngredient && !r.ingredientRecipes.some((i) =>
        normalizeSearchText(i.ingredient.ingredientName).includes(mainIngredient)
        || normalizeSearchText(INGREDIENTS_FR[i.ingredient.ingredientName] || '').includes(mainIngredient)
        || normalizeSearchText(INGREDIENTS_ES[i.ingredient.ingredientName] || '').includes(mainIngredient))) return false;
      if (countries.length && !countries.includes(normalizeSearchText(r.country.countryName || ''))) return false;
      if (diets.length && !r.diets.some((d) => diets.includes(normalizeSearchText(d.dietName)))) return false;
      if (allergens.length && r.allergens.some((a) => allergens.some((sel) => normalizeSearchText(a.allergenName).includes(sel)))) return false;
      return true;
    });

    if (q) {
      // Recherche : toutes les versions correspondantes restent visibles
      // (une recette fraîchement ajoutée du même plat n'est pas masquée),
      // titre exact d'abord, puis tes recettes.
      const score = (r: Recipe): number => {
        const title = normalizeSearchText(r.recipeName);
        const translated = [RECIPE_TITLES_FR[r.recipeName], RECIPE_TITLES_ES[r.recipeName]].map((x) => normalizeSearchText(x || ''));
        return (title === q || translated.includes(q) ? 0 : title.startsWith(q) ? 1 : 2)
          + (myId && String(r.ownerId || '') === myId ? 0 : 0.5);
      };
      filtered = [...filtered].sort((a, b) => score(a) - score(b));
    }
    // Liste sans recherche : une carte par plat, mais la version
    // membre approuvée la plus récente représente le plat. Avant,
    // la première recette rencontrée gagnait : l'arepa de référence
    // masquait celle qu'Arturo venait de publier et faire approuver.
    const representative = new Map<string, Recipe>();
    const rank = (r: Recipe): number =>
      (r.ownerId ? 2 : r.source === 'api' ? 1 : 0) * 1e15
      + (Date.parse(r.createdAt || '') || 0);
    for (const r of filtered) {
      const key = recipeDishKey(r);
      const current = representative.get(key);
      if (!current || rank(r) > rank(current)) representative.set(key, r);
    }
    const grouped = (q || mainIngredient) ? filtered
      : [...representative.values()].sort((a, b) =>
          (Date.parse(b.createdAt || '') || 0) - (Date.parse(a.createdAt || '') || 0));
    const bucket = (r: Recipe): string => {
      const category = normalizeCategory(r.category.categoryName || '');
      return ['Desserts', 'MainDishes', 'Appetizers', 'Breakfasts', 'SideDishes'].includes(category) ? category : 'MainDishes';
    };
    this.recipes = {
      desserts: grouped.filter((r) => bucket(r) === 'Desserts'),
      mainDishes: grouped.filter((r) => bucket(r) === 'MainDishes'),
      appetizers: grouped.filter((r) => bucket(r) === 'Appetizers'),
      breakfasts: grouped.filter((r) => bucket(r) === 'Breakfasts'),
      sideDishes: grouped.filter((r) => bucket(r) === 'SideDishes'),
    };
    this.recipesSubject.next(this.recipes);
  }

  updateRecipes(updatedRecipes: Recipes): void {
    this.recipes = updatedRecipes;
    this.recipesSubject.next(this.recipes);
  }
}
