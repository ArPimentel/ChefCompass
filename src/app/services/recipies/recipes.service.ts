import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, Observable, Subject, map, shareReplay } from 'rxjs';
import { Recipe } from '../../models/modelRecipe/recipe.model';
import { Recipes } from '../../models/modelRecipe/recipes.model';

/**
 * Démo publique (GitHub Pages) : les recettes viennent du fichier local
 * assets/data/recipes.json, sans back-end. Recherche et filtres sont
 * appliqués côté client.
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
};

/**
 * Profils d'exemple de la démo (demande d'Arturo, 21/12/2026) : pour que
 * le principe auteur -> profil -> connexion avant chat soit compréhensible,
 * les 49 recettes sont réparties entre 8 profils d'exemple, étiquetés
 * « Demo profile » partout dans l'interface. Ce ne sont pas de vrais
 * membres ; les vrais comptes viendront avec le back-end.
 * Répartition stable et logique (pays / catégorie), jamais aléatoire :
 * même recette = même auteur à chaque visite.
 */
export interface DemoProfile { name: string; specialty: string; color: string; online: boolean; }
export const DEMO_PROFILES: DemoProfile[] = [
  { name: 'Sofia M.', specialty: 'Italian kitchen', color: '#2E7D32', online: true },
  { name: 'Camille R.', specialty: 'French & Belgian classics', color: '#6E1F2B', online: false },
  { name: 'Emma L.', specialty: 'Desserts & baking', color: '#AD1457', online: true },
  { name: 'Noah B.', specialty: 'Breakfasts', color: '#E65100', online: false },
  { name: 'Lucas P.', specialty: 'Side dishes', color: '#1565C0', online: true },
  { name: 'Mia S.', specialty: 'Fresh sides & salads', color: '#00838F', online: false },
  { name: 'Diego L.', specialty: 'World flavours', color: '#C62828', online: true },
  { name: 'Léa D.', specialty: 'Appetizers & sharing', color: '#6A1B9A', online: false },
];
/** Ancien auteur unique, conservé pour les liens déjà partagés. */
export const DEMO_AUTHOR = 'ChefCompass';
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

export function normalizeCategory(raw: string): string {
  return CATEGORY_ALIASES[(raw || '').trim().toLowerCase()] || raw;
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
  private recipesUrl = 'assets/data/recipes.json';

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

  private allRecipes$: Observable<Recipe[]>;

  constructor(private http: HttpClient) {
    this.allRecipes$ = this.http
      .get<any[]>(this.recipesUrl)
      .pipe(
        map((raw) => [...raw.map((r) => this.toRecipe(r)), ...this.localRecipes()]),
        shareReplay(1)
      );
    this.loadRecipes();
  }

  private toRecipe(raw: any): Recipe {
    const categoryName = normalizeCategory(raw.recipe_type);
    return {
      id: raw.recipe_id,
      recipeName: raw.recipe_name,
      recipeSlug: raw.recipe_name,
      category: { id: 0, categoryName },
      country: { id: 0, countryName: raw.country_of_origin },
      prepTime: parseMinutes(raw.prep_time),
      cookTime: parseMinutes(raw.cook_time),
      price: raw.price,
      imageUrl: raw.imgUrl,
      description: raw.description,
      author: demoAuthorFor(raw.country_of_origin, categoryName, raw.recipe_id),
      allergens: (raw.allergens || []).map((a: string, i: number) => ({ id: i, allergenName: a })),
      diets: (raw.diet || []).map((d: string, i: number) => ({ id: i, dietName: d })),
      steps: (raw.steps || []).map((s: string, i: number) => ({ id: i, stepDescription: s })),
      ingredientRecipes: (raw.ingredients || []).map((ing: string, i: number) => {
        const sep = ing.indexOf(':');
        return {
          ingredient: { id: i, ingredientName: sep > 0 ? ing.slice(0, sep).trim() : ing },
          quantity: sep > 0 ? ing.slice(sep + 1).trim() : '',
        };
      }),
    } as Recipe;
  }

  getRecipes(): Observable<Recipe[]> {
    return this.allRecipes$;
  }

  getAllRecipes(): Observable<Recipe[]> {
    return this.getRecipes();
  }

  getRecipeBySlug(slug: string): Observable<Recipe> {
    return this.getRecipeByName(slug);
  }

  getRecipeByName(nameId: string): Observable<any> {
    return this.getAllRecipes().pipe(
      map((recipes) => recipes.find((r) => r.recipeSlug.toLowerCase() === (nameId || '').toLowerCase()))
    );
  }

  getRecipeById(id: number): Observable<any> {
    return this.getAllRecipes().pipe(map((recipes) => recipes.find((r) => r.id === id)));
  }

  getRecipeByCategory(category: string): Observable<Recipe[]> {
    const wanted = normalizeCategory(category);
    return this.getAllRecipes().pipe(map((recipes) => recipes.filter((r) => r.category.categoryName === wanted)));
  }

  private localRecipes(): Recipe[] {
    try {
      const list: Recipe[] = JSON.parse(localStorage.getItem('chefcompass-local-recipes') || '[]');
      const name = storedAuthorName();
      return list.map((r) => (r.author ? r : { ...r, author: name || 'You' }));
    } catch { return []; }
  }
  addLocalRecipe(recipe: Recipe): void {
    const all = this.localRecipes(); all.push(recipe);
    localStorage.setItem('chefcompass-local-recipes', JSON.stringify(all));
    this.allRecipes$ = this.http.get<any[]>(this.recipesUrl).pipe(
      map((raw) => [...raw.map((r) => this.toRecipe(r)), ...this.localRecipes()]), shareReplay(1));
    this.loadRecipes();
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
    const params = new URLSearchParams(param);
    const split = (key: string) =>
      (params.get(key) || '')
        .split(',')
        .map((v) => v.trim().toLowerCase())
        .filter(Boolean);
    const countries = split('countryNames');
    const allergens = split('allergenNames');
    const diets = split('dietNames');
    const q = query.trim().toLowerCase();

    this.getAllRecipes().subscribe((all) => {
      const filtered = all.filter((r) => {
        if (q) {
          const haystack = [
            r.recipeName.replace(/-/g, ' '),
            r.description,
            r.country.countryName || '',
            ...r.ingredientRecipes.map((i) => i.ingredient.ingredientName),
          ]
            .join(' ')
            .toLowerCase();
          if (!haystack.includes(q)) return false;
        }
        if (countries.length && !countries.includes((r.country.countryName || '').toLowerCase())) return false;
        if (diets.length && !r.diets.some((d) => diets.includes(d.dietName.toLowerCase()))) return false;
        // Allergènes sélectionnés = à exclure.
        if (
          allergens.length &&
          r.allergens.some((a) => allergens.some((sel) => a.allergenName.toLowerCase().includes(sel)))
        ) {
          return false;
        }
        return true;
      });

      this.recipes = {
        desserts: filtered.filter((r) => r.category.categoryName === 'Desserts'),
        mainDishes: filtered.filter((r) => r.category.categoryName === 'MainDishes'),
        appetizers: filtered.filter((r) => r.category.categoryName === 'Appetizers'),
        breakfasts: filtered.filter((r) => r.category.categoryName === 'Breakfasts'),
        sideDishes: filtered.filter((r) => r.category.categoryName === 'SideDishes'),
      };
      this.recipesSubject.next(this.recipes);
    });
  }

  updateRecipes(updatedRecipes: Recipes): void {
    this.recipes = updatedRecipes;
    this.recipesSubject.next(this.recipes);
  }
}
