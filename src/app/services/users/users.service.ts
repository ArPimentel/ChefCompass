import { Injectable } from '@angular/core';
import { Subject, firstValueFrom } from 'rxjs';
import { Recipe } from '../../models/modelRecipe/recipe.model';
import { Recipes } from '../../models/modelRecipe/recipes.model';
import { RecipesService } from '../recipies/recipes.service';

export interface DemoComment {
  recipeId: number;
  content: string;
  score: number;
  date: string;
}

/**
 * Démo publique : favoris et commentaires sont stockés localement dans le
 * navigateur (localStorage), sans compte ni back-end. Ils ne sont pas
 * partagés entre utilisateurs.
 */
@Injectable({ providedIn: 'root' })
export class UsersService {
  favoriteRecipes: Recipe[] = [];
  favoriteUpdate$ = new Subject<void>();

  private favoriteIds: number[] = this.read<number[]>('chefcompass-favorites', []);
  private comments: DemoComment[] = this.read<DemoComment[]>('chefcompass-comments', []);
  private createdRecipeIds: number[] = this.read<number[]>('chefcompass-created', []);

  constructor(private recipesService: RecipesService) {}

  private read<T>(key: string, fallback: T): T {
    try {
      const raw = localStorage.getItem(key);
      return raw ? (JSON.parse(raw) as T) : fallback;
    } catch {
      return fallback;
    }
  }

  private write(key: string, value: unknown): void {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* stockage indisponible : la démo continue en mémoire */
    }
  }

  isActive(recipeId: number): boolean {
    return this.favoriteIds.includes(recipeId);
  }

  addFavorite(recipeId: number): void {
    if (this.isActive(recipeId)) {
      this.favoriteIds = this.favoriteIds.filter((id) => id !== recipeId);
    } else {
      this.favoriteIds = [...this.favoriteIds, recipeId];
    }
    this.write('chefcompass-favorites', this.favoriteIds);
    this.loadFavoriteRecipes().then(() => this.favoriteUpdate$.next());
  }

  async loadFavoriteRecipes(): Promise<void> {
    const all = await firstValueFrom(this.recipesService.getAllRecipes());
    this.favoriteRecipes = all.filter((r) => this.favoriteIds.includes(r.id));
  }

  getFavoriteRecipes(): Recipes {
    const by = (category: string) => this.favoriteRecipes.filter((r) => r.category.categoryName === category);
    return {
      desserts: by('Desserts'),
      mainDishes: by('MainDishes'),
      appetizers: by('Appetizers'),
      breakfasts: by('Breakfasts'),
      sideDishes: by('SideDishes'),
    };
  }

  addComment(recipeId: number, content: string, score = 0): void {
    this.comments = [...this.comments, { recipeId, content, score, date: new Date().toISOString() }];
    this.write('chefcompass-comments', this.comments);
  }

  getCommentsByRecipeId(recipeId: number): DemoComment[] {
    return this.comments.filter((c) => c.recipeId === recipeId);
  }

  getLatestCommentsByRecipeId(recipeId: number, count: number): DemoComment[] {
    return this.getCommentsByRecipeId(recipeId).slice(-count).reverse();
  }

  isCreateRecipe(recipeId: number): boolean {
    return this.createdRecipeIds.includes(recipeId);
  }

  createRecipeId(recipeId: number): void {
    if (!this.createdRecipeIds.includes(recipeId)) {
      this.createdRecipeIds = [...this.createdRecipeIds, recipeId];
      this.write('chefcompass-created', this.createdRecipeIds);
    }
  }
}
