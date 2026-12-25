import { Injectable } from '@angular/core';
import { BehaviorSubject, Subject, firstValueFrom } from 'rxjs';
import { Recipe } from '../../models/recipe/recipe.model';
import { Recipes } from '../../models/recipe/recipes.model';
import { RecipesService, DEMO_PROFILES, storedAuthorName, authorInitials, authorColor, isDemoProfileName } from '../recipes/recipes.service';
import { ApiService } from '../api/api.service';
import { ToastService } from '../toast/toast.service';

export interface DemoComment {
  id?: string;
  recipeId: number;
  content: string;
  score: number;
  date: string;
  author?: string;
  authorPhoto?: string | null;
  userId?: string;
  server?: boolean;
  demo?: boolean;
}

/**
 * Favoris : stockés localement et, si un jeton de session existe,
 * synchronisés avec l'API (GET/POST/DELETE /favorites). Sans jeton ou
 * API injoignable, ils restent locaux et l'état de sync le dit
 * honnêtement (favoriteSync$), jamais un faux « synchronisé ».
 * Commentaires : serveur Neon via l'API quand la recette y existe ;
 * repli local seulement pour une recette locale sans identifiant API.
 */
@Injectable({ providedIn: 'root' })
export class UsersService {
  favoriteRecipes: Recipe[] = [];
  favoriteUpdate$ = new Subject<void>();
  /** État réel de la synchronisation des favoris avec l'API. */
  readonly favoriteSync$ = new BehaviorSubject<'local' | 'syncing' | 'synced' | 'error'>('local');

  private favoriteIds: number[] = this.readFavorites();
  private comments: DemoComment[] = this.read<DemoComment[]>('chefcompass-comments', []);
  private createdRecipeIds: number[] = this.read<number[]>('chefcompass-created', []);

  constructor(private recipesService: RecipesService, private api: ApiService, private toast: ToastService) {
    if (this.api.enabled && this.api.hasToken) void this.syncFavoritesFromApi();
  }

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
    const adding = !this.isActive(recipeId);
    this.favoriteIds = adding
      ? [...this.favoriteIds, recipeId]
      : this.favoriteIds.filter((id) => id !== recipeId);
    this.write(this.favoritesKey(), this.favoriteIds);
    if (this.api.enabled && this.api.hasToken) {
      this.favoriteSync$.next('syncing');
      const apiId = this.recipesService.apiIdFor(recipeId);
      const call = adding ? this.api.addFavorite(apiId) : this.api.removeFavorite(apiId);
      call
        .then(() => this.favoriteSync$.next('synced'))
        .catch(() => this.favoriteSync$.next('error'));
    } else {
      this.favoriteSync$.next('local');
    }
    this.toast.show(adding ? 'Added to favourites' : 'Removed from favourites', 'success');
    this.loadFavoriteRecipes().then(() => this.favoriteUpdate$.next());
  }

  /**
   * Fusionne les favoris API et locaux (union, sans doublon), renvoie
   * à l'API ceux qui n'y sont pas encore. Retourne true seulement si
   * l'API a répondu ; en cas d'échec, le local reste la référence et
   * l'état passe à 'error'.
   */
  async syncFavoritesFromApi(): Promise<boolean> {
    if (!this.api.enabled || !this.api.hasToken) {
      this.favoriteSync$.next('local');
      return false;
    }
    this.favoriteSync$.next('syncing');
    try {
      const remote: any[] = await this.api.favorites();
      const all = await firstValueFrom(this.recipesService.getAllRecipes());
      const numericByApiId = new Map<string, number>();
      for (const r of all) numericByApiId.set(r.apiId || String(r.id), r.id);
      const remoteNumeric = (Array.isArray(remote) ? remote : [])
        .map((id) => numericByApiId.get(String(id)))
        .filter((id): id is number => typeof id === 'number');
      const merged = Array.from(new Set([...this.favoriteIds, ...remoteNumeric]));
      const remoteSet = new Set((Array.isArray(remote) ? remote : []).map(String));
      const localOnly = merged.filter((id) => !remoteSet.has(this.recipesService.apiIdFor(id)));
      for (const id of localOnly) await this.api.addFavorite(this.recipesService.apiIdFor(id));
      this.favoriteIds = merged;
      this.write(this.favoritesKey(), this.favoriteIds);
      await this.loadFavoriteRecipes();
      this.favoriteUpdate$.next();
      this.favoriteSync$.next('synced');
      return true;
    } catch {
      this.favoriteSync$.next('error');
      return false;
    }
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
      { recipeId, author: a.name, demo: true, score: 0, date: '',
        content: 'Example comment: I tried this recipe and loved the flavours!' },
      { recipeId, author: b.name, demo: true, score: 0, date: '',
        content: 'Example comment: clear steps, I will make it again this weekend.' },
    ];
  }

  exampleCommentsFor(recipeId: number): DemoComment[] { return this.exampleComments(recipeId); }

  getCommentsByRecipeId(recipeId: number): DemoComment[] {
    const local = this.comments.filter((c) => c.recipeId === recipeId)
      .map((c) => ({ ...c, author: c.author || this.localProfileName }));
    return local;
  }

  /** Note moyenne réelle seulement : les exemples démo ne comptent jamais. */
  averageRating(recipeId: number): number {
    const scored = this.getCommentsByRecipeId(recipeId).filter((c) => !c.demo && c.score > 0);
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

  private accountId(): string {
    try { return (JSON.parse(localStorage.getItem('chefcompass-user') || '{}').id || '').trim(); } catch { return ''; }
  }
  private favoritesKey(): string { const id = this.accountId(); return id ? 'chefcompass-favorites-account-' + id : 'chefcompass-favorites-guest'; }
  private readFavorites(): number[] {
    const legacy = this.read<number[]>('chefcompass-favorites', []);
    if (legacy.length && !localStorage.getItem('chefcompass-favorites-guest') && !this.accountId()) {
      localStorage.setItem('chefcompass-favorites-guest', JSON.stringify(legacy));
    }
    return this.read<number[]>(this.favoritesKey(), []);
  }
  mergeGuestFavoritesIntoAccount(accountId: string): number {
    const id = (accountId || '').trim();
    if (!id || id.includes('@')) return 0;
    const guest = this.read<number[]>('chefcompass-favorites-guest', []);
    const legacy = this.read<number[]>('chefcompass-favorites', []);
    const oldEmail = (localStorage.getItem('chefcompass-account-email') || '').trim().toLowerCase();
    const oldAccount = oldEmail ? this.read<number[]>('chefcompass-favorites-account-' + oldEmail, []) : [];
    const accountKey = 'chefcompass-favorites-account-' + id;
    const account = this.read<number[]>(accountKey, []);
    const merged = Array.from(new Set([...account, ...oldAccount, ...guest, ...legacy]));
    const added = merged.length - account.length;
    localStorage.setItem(accountKey, JSON.stringify(merged));
    if (oldEmail) localStorage.removeItem('chefcompass-favorites-account-' + oldEmail);
    localStorage.removeItem('chefcompass-account-email');
    localStorage.removeItem('userEmail'); localStorage.removeItem('userPassword');
    localStorage.removeItem('chefcompass-favorites-guest');
    localStorage.removeItem('chefcompass-favorites');
    this.favoriteIds = merged;
    this.favoriteUpdate$.next();
    return added;
  }
  setGuestMode(): void {
    localStorage.removeItem('chefcompass-account-email');
    localStorage.removeItem('userEmail'); localStorage.removeItem('userPassword');
    this.favoriteIds = this.read<number[]>('chefcompass-favorites-guest', []);
    this.favoriteUpdate$.next();
  }
}
