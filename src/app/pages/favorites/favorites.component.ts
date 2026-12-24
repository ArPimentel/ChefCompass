import { Component, OnInit, OnDestroy } from '@angular/core';
import { UsersService } from 'src/app/services/users/users.service';
import { Subscription } from 'rxjs';
import { Recipes } from 'src/app/models/recipe/recipes.model';

@Component({
  selector: 'app-favorites',
  templateUrl: './favorites.component.html',
  styleUrls: ['./favorites.component.scss'],
})
export class FavoritesComponent implements OnInit, OnDestroy {
  favoriteRecipes!: Recipes;
  searchQuery = '';
  get filteredFavorites(): Recipes {
    const r:any=this.favoriteRecipes; if(!r) return r;
    const q=this.normalize(this.searchQuery); if(!q) return r;
    const out:any={};
    for(const k of ['appetizers','breakfasts','mainDishes','sideDishes','desserts','drinks']) out[k]=(r[k]||[]).filter((x:any)=>this.normalize(JSON.stringify(x)).includes(q));
    return out;
  }
  get searchSuggestions(): string[] {
    const query = this.normalize(this.searchQuery);
    if (!query || !this.favoriteRecipes) return [];
    const values = new Set<string>();
    const groups: any = this.favoriteRecipes;
    for (const key of ['appetizers','breakfasts','mainDishes','sideDishes','desserts','drinks']) {
      for (const recipe of groups[key] || []) {
        const candidates = [
          recipe.recipeName,
          recipe.category?.categoryName,
          recipe.country?.countryName,
          ...(recipe.tags || []),
          ...(recipe.ingredientRecipes || []).map((item: any) => item.ingredient?.ingredientName || item.ingredient?.name),
        ];
        for (const value of candidates) {
          const text = String(value || '').trim();
          if (text && this.normalize(text).includes(query) && this.normalize(text) !== query) values.add(text);
        }
      }
    }
    return [...values].slice(0, 6);
  }
  clearSearch(): void { this.searchQuery = ''; }
  chooseSuggestion(suggestion: string): void { this.searchQuery = suggestion; }
  private normalize(value: string): string {
    return String(value || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  }
  syncState: 'local' | 'syncing' | 'synced' | 'error' = 'local';
  get hasFavorites(): boolean {
    const r: any = this.favoriteRecipes;
    if (!r) return false;
    return ['appetizers','breakfasts','mainDishes','sideDishes','desserts','drinks']
      .some((k) => Array.isArray(r[k]) && r[k].length > 0);
  }
  private favoriteUpdateSubscription!: Subscription;

  constructor(private userService: UsersService) {}

  ngOnInit(): void {
    this.userService.favoriteSync$.subscribe((state) => { this.syncState = state; });
    void this.userService.syncFavoritesFromApi();
    this.loadFavoriteRecipes();
    this.favoriteUpdateSubscription = this.userService.favoriteUpdate$.subscribe(() => {
      this.loadFavoriteRecipes();
    });
  }

  ngOnDestroy(): void {
    this.favoriteUpdateSubscription.unsubscribe();
  }

  loadFavoriteRecipes(): void {
    this.userService
      .loadFavoriteRecipes()
      .then(() => {
        this.favoriteRecipes = this.userService.getFavoriteRecipes();
      })
      .catch((error) => {
        console.error('Error loading favorite recipes:', error);
      });
  }
}
