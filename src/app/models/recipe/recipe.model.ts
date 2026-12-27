import { Allergen } from './allergen.model';
import { Diet } from './diet.model';
import { Step } from './step.model';
import { IngredientRecipe } from './ingredient-list.model';
import { Category } from './category.model';
import { Country } from './country.model';

export interface Recipe {
  id: number;
  recipeName: string;
  recipeSlug: string;
  category: Category;
  country: Country;
  prepTime: number;
  cookTime: number;
  price: number;
  servings?: number;
  pricePerServing?: number;
  imageUrl: string;
  description: string;
  allergens: Allergen[];
  diets: Diet[];
  steps: Step[];
  ingredientRecipes: IngredientRecipe[];
  /** Prénom de la personne qui a créé la recette (démo : « Chefs’ Compass »). */
  author?: string;
  /** Photo de profil de l'auteur, si disponible (sinon avatar initiales). */
  authorPhoto?: string;
  /** Plat commun : même dishKey = versions du même plat par des auteurs différents. */
  dishKey?: string;
  /** Variante créée pour la démo, étiquetée comme exemple dans l'interface. */
  demoVersion?: boolean;
  /**
   * Copie migrée d'une recette du seed démo (recipes.json) retrouvée dans
   * localStorage : elle est rafraîchie depuis le seed à chaque chargement
   * et ne compte jamais comme recette créée par l'utilisateur.
   */
  demoSeed?: boolean;
  /** Identifiant API d'origine (chaîne) quand la recette vient du backend. */
  apiId?: string;
  /** Propriétaire API, null pour les recettes de référence. */
  ownerId?: string | null;
  /** Statut de modération API (approved/pending/rejected), si connu. */
  moderationStatus?: string;
  difficulty?: 'easy' | 'medium' | 'hard' | '';
  tags?: string[];
  ownerModerationStatus?: string;
  ownerProfilePaused?: boolean;
  isTestRecipe?: boolean;
  ownerIsTestProfile?: boolean;
  /** Provenance affichée honnêtement : api, demo (fallback local) ou local. */
  source?: 'api' | 'demo' | 'local';
  /** Dates réelles API (jamais inventées) pour JSON-LD. */
  createdAt?: string;
  updatedAt?: string;
  ratingSummary?: { average: number; count: number; distribution: Record<number, number>; bayesian: number; badge: 'gem'|'top-rated'|'popular'|null; myRating: number; myRatingUpdatedAt?: string | null };
}
