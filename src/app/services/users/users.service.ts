import { Injectable } from '@angular/core';
import { Subject, firstValueFrom } from 'rxjs';
import { Recipe } from '../../models/modelRecipe/recipe.model';
import { Recipes } from '../../models/modelRecipe/recipes.model';
import { RecipesService, DEMO_PROFILES, storedAuthorName, authorInitials, authorColor, isDemoProfileName } from '../recipies/recipes.service';
import { ApiService } from '../api/api.service';

export interface DemoComment {
  recipeId: number;
  content: string;
  score: number;
  date: string;
  author?: string;
  demo?: boolean;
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

  private favoriteIds: number[] = this.readFavorites();
  private comments: DemoComment[] = this.read<DemoComment[]>('chefcompass-comments', []);
  private createdRecipeIds: number[] = this.read<number[]>('chefcompass-created', []);

  constructor(private recipesService: RecipesService, private api: ApiService) {}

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
    this.write(this.favoritesKey(), this.favoriteIds);
    if (this.api.enabled && this.api.hasToken) {
      const call = this.isActive(recipeId) ? this.api.addFavorite(String(recipeId)) : this.api.removeFavorite(String(recipeId));
      call.catch(() => { /* hors ligne : le local reste la référence démo */ });
    }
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

  /** Après suppression de ta recette : favori et commentaires locaux retirés aussi. */
  forgetRecipe(recipeId: number): void {
    this.favoriteIds = this.favoriteIds.filter((id) => id !== recipeId);
    this.write(this.favoritesKey(), this.favoriteIds);
    this.comments = this.comments.filter((c) => c.recipeId !== recipeId);
    this.write('chefcompass-comments', this.comments);
    this.loadFavoriteRecipes().then(() => this.favoriteUpdate$.next());
  }

  /** Ton profil local, pour signer commentaires et notes. */
  get localProfileName(): string { return storedAuthorName() || 'You'; }
  get localProfileInitials(): string { return authorInitials(this.localProfileName); }
  get localProfileColor(): string { return authorColor(this.localProfileName); }

  addComment(recipeId: number, content: string, score = 0): void {
    this.comments = [...this.comments, {
      recipeId, content, score, date: new Date().toISOString(), author: this.localProfileName,
    }];
    this.write('chefcompass-comments', this.comments);
  }

  /** Commentaires d'exemple signés par les profils démo, étiquetés démo. */
  private exampleComments(recipeId: number): DemoComment[] {
    const a = DEMO_PROFILES[Math.abs(recipeId) % DEMO_PROFILES.length];
    const b = DEMO_PROFILES[(Math.abs(recipeId) + 3) % DEMO_PROFILES.length];
    return [
      { recipeId, author: a.name, demo: true, score: 4 + (Math.abs(recipeId) % 3) * 0.5, date: '',
        content: 'Example comment: I tried this recipe and loved the flavours!' },
      { recipeId, author: b.name, demo: true, score: 3.5 + (Math.abs(recipeId) % 4) * 0.5, date: '',
        content: 'Example comment: clear steps, I will make it again this weekend.' },
    ];
  }

  getCommentsByRecipeId(recipeId: number): DemoComment[] {
    const local = this.comments.filter((c) => c.recipeId === recipeId)
      .map((c) => ({ ...c, author: c.author || this.localProfileName }));
    return [...this.exampleComments(recipeId), ...local];
  }

  /** Note moyenne d'une version précise (commentaires d'exemple + les tiens). */
  averageRating(recipeId: number): number {
    const scored = this.getCommentsByRecipeId(recipeId).filter((c) => c.score > 0);
    if (!scored.length) return 0;
    return Math.round((scored.reduce((sum, c) => sum + c.score, 0) / scored.length) * 10) / 10;
  }

  localCommentCount(recipeId?: number): number {
    return recipeId == null ? this.comments.length
      : this.comments.filter((c) => c.recipeId === recipeId).length;
  }

  commentAuthor(comment: DemoComment): string { return comment.author || this.localProfileName; }
  commentInitials(comment: DemoComment): string { return authorInitials(this.commentAuthor(comment)); }
  commentColor(comment: DemoComment): string { return authorColor(this.commentAuthor(comment)); }
  commentIsDemo(comment: DemoComment): boolean {
    return !!comment.demo || isDemoProfileName(this.commentAuthor(comment));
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

  private accountEmail(): string { return (localStorage.getItem('chefcompass-account-email') || '').trim().toLowerCase(); }
  private favoritesKey(): string { const e = this.accountEmail(); return e ? 'chefcompass-favorites-account-' + e : 'chefcompass-favorites-guest'; }
  private readFavorites(): number[] {
    const legacy = this.read<number[]>('chefcompass-favorites', []);
    if (legacy.length && !localStorage.getItem('chefcompass-favorites-guest') && !this.accountEmail()) {
      localStorage.setItem('chefcompass-favorites-guest', JSON.stringify(legacy));
    }
    return this.read<number[]>(this.favoritesKey(), []);
  }
  mergeGuestFavoritesIntoAccount(email: string): number {
    const e = (email || '').trim().toLowerCase();
    if (!e) return 0;
    const guest = this.read<number[]>('chefcompass-favorites-guest', []);
    const legacy = this.read<number[]>('chefcompass-favorites', []);
    const accountKey = 'chefcompass-favorites-account-' + e;
    const account = this.read<number[]>(accountKey, []);
    const merged = Array.from(new Set([...account, ...guest, ...legacy]));
    const added = merged.length - account.length;
    localStorage.setItem(accountKey, JSON.stringify(merged));
    localStorage.setItem('chefcompass-account-email', e);
    localStorage.removeItem('chefcompass-favorites-guest');
    localStorage.removeItem('chefcompass-favorites');
    this.favoriteIds = merged;
    this.favoriteUpdate$.next();
    return added;
  }
  setGuestMode(): void {
    localStorage.removeItem('chefcompass-account-email');
    this.favoriteIds = this.read<number[]>('chefcompass-favorites-guest', []);
    this.favoriteUpdate$.next();
  }
}
