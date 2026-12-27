import { Component, HostListener, OnInit, OnDestroy } from '@angular/core';
import { FilterSelectOption } from '../../component/filter-select/filter-select.component';
import { UsersService } from 'src/app/services/users/users.service';
import { Subscription } from 'rxjs';
import { Recipes } from 'src/app/models/recipe/recipes.model';
import { ApiService } from 'src/app/services/api/api.service';

@Component({
  selector: 'app-favorites',
  templateUrl: './favorites.component.html',
  styleUrls: ['./favorites.component.scss'],
})
export class FavoritesComponent implements OnInit, OnDestroy {
  favoriteRecipes!: Recipes;
  searchQuery = '';
  recipeScope: 'real' | 'test' = 'real';
  get canSeeTestRecipes(): boolean { const u:any=this.api.currentUser; return u?.role==='admin' || u?.isTestProfile===true; }
  private inScope(r:any): boolean { return this.canSeeTestRecipes && this.recipeScope==='test' ? r?.isTestRecipe===true : r?.isTestRecipe!==true; }
  filtersOpen = false;
  openFilterSelect = '';
  selectedCategory = '';
  selectedCountry = '';
  selectedMaxTime = '';
  selectedMainIngredient = '';
  selectedSort = '';
  private filtersHistoryEntry = false;
  private consumingFiltersHistory = false;

  private readonly groups = ['appetizers', 'breakfasts', 'mainDishes', 'sideDishes', 'desserts'];
  readonly categoryOptions: FilterSelectOption[] = [
    { value: 'appetizers', label: 'Appetizers' },
    { value: 'breakfasts', label: 'Breakfasts' },
    { value: 'mainDishes', label: 'Main dishes' },
    { value: 'sideDishes', label: 'Side dishes' },
    { value: 'desserts', label: 'Desserts' },
  ];
  readonly maxTimeOptions: FilterSelectOption[] = [
    { value: '15', label: 'Up to 15 min' },
    { value: '30', label: 'Up to 30 min' },
    { value: '60', label: 'Up to 1 hour' },
    { value: '120', label: 'Up to 2 hours' },
  ];
  readonly sortOptions: FilterSelectOption[] = [
    { value: 'top', label: 'Top rated' },
    { value: 'popular', label: 'Popular' },
    { value: 'quick', label: 'Quickest' },
    { value: 'title', label: 'Title' },
  ];

  private get allFavorites(): any[] {
    const r: any = this.favoriteRecipes;
    if (!r) return [];
    return this.groups.flatMap((key) => (r[key] || []).filter((recipe:any)=>this.inScope(recipe)).map((recipe: any) => ({ ...recipe, __group: key })));
  }

  get countryOptions(): FilterSelectOption[] {
    const countries = new Set<string>();
    for (const recipe of this.allFavorites) {
      const country = String(recipe.country?.countryName || '').trim();
      if (country) countries.add(country);
    }
    return [...countries].sort((a, b) => a.localeCompare(b)).map((country) => ({ value: country, label: country }));
  }

  get mainIngredientOptions(): FilterSelectOption[] {
    const ingredients = new Set<string>();
    for (const recipe of this.allFavorites) {
      for (const item of recipe.ingredientRecipes || []) {
        const name = String(item.ingredient?.ingredientName || item.ingredient?.name || '').trim();
        if (name) ingredients.add(name);
      }
    }
    return [...ingredients].sort((a, b) => a.localeCompare(b)).map((name) => ({ value: name, label: name }));
  }

  get activeFilterCount(): number {
    return [this.selectedCategory, this.selectedCountry, this.selectedMaxTime, this.selectedMainIngredient, this.selectedSort]
      .filter(Boolean).length;
  }

  get filteredFavorites(): Recipes {
    const r: any = this.favoriteRecipes;
    if (!r) return r;
    const q = this.normalize(this.searchQuery);
    const out: any = {};
    for (const key of this.groups) {
      if (this.selectedCategory && this.selectedCategory !== key) {
        out[key] = [];
        continue;
      }
      out[key] = (r[key] || []).filter((recipe: any) => this.inScope(recipe) && this.matches(recipe, q));
      out[key] = this.sortRecipes(out[key]);
    }
    out.drinks = [];
    return out;
  }

  private matches(recipe: any, query: string): boolean {
    if (query && !this.normalize(JSON.stringify(recipe)).includes(query)) return false;
    if (this.selectedCountry && recipe.country?.countryName !== this.selectedCountry) return false;
    if (this.selectedMaxTime && (recipe.prepTime || 0) + (recipe.cookTime || 0) > Number(this.selectedMaxTime)) return false;
    if (this.selectedMainIngredient) {
      const names = (recipe.ingredientRecipes || []).map((item: any) =>
        this.normalize(item.ingredient?.ingredientName || item.ingredient?.name || ''));
      if (!names.includes(this.normalize(this.selectedMainIngredient))) return false;
    }
    return true;
  }

  private sortRecipes(recipes: any[]): any[] {
    const out = [...recipes];
    if (this.selectedSort === 'top') out.sort((a, b) => (b.ratingSummary?.bayesian || b.ratingSummary?.average || 0) - (a.ratingSummary?.bayesian || a.ratingSummary?.average || 0));
    else if (this.selectedSort === 'popular') out.sort((a, b) => (b.ratingSummary?.count || 0) - (a.ratingSummary?.count || 0));
    else if (this.selectedSort === 'quick') out.sort((a, b) => ((a.prepTime || 0) + (a.cookTime || 0)) - ((b.prepTime || 0) + (b.cookTime || 0)));
    else if (this.selectedSort === 'title') out.sort((a, b) => String(a.recipeName || '').localeCompare(String(b.recipeName || '')));
    return out;
  }

  openFilters(): void {
    if (this.filtersOpen) return;
    this.filtersOpen = true;
    if (typeof window !== 'undefined' && !this.filtersHistoryEntry) {
      window.history.pushState(
        { ...(window.history.state || {}), ccFavoritesFilters: true },
        '',
        window.location.href,
      );
      this.filtersHistoryEntry = true;
    }
  }

  closeFilters(consumeHistory = true): void {
    if (!this.filtersOpen) return;
    this.filtersOpen = false;
    if (consumeHistory && this.filtersHistoryEntry && typeof window !== 'undefined') {
      const steps = this.openFilterSelect ? 2 : 1;
      this.filtersHistoryEntry = false;
      this.openFilterSelect = '';
      this.consumingFiltersHistory = true;
      window.history.go(-steps);
    }
  }

  onFilterSelectOpenChange(key: string, open: boolean): void {
    this.openFilterSelect = open ? key : (this.openFilterSelect === key ? '' : this.openFilterSelect);
  }

  clearFilters(): void {
    this.selectedCategory = '';
    this.selectedCountry = '';
    this.selectedMaxTime = '';
    this.selectedMainIngredient = '';
    this.selectedSort = '';
  }

  @HostListener('window:popstate')
  onFiltersPopState(): void {
    if (this.consumingFiltersHistory) {
      this.consumingFiltersHistory = false;
      return;
    }
    if (this.openFilterSelect) return;
    if (this.filtersOpen && this.filtersHistoryEntry && !(window.history.state as any)?.ccFavoritesFilters) {
      this.filtersHistoryEntry = false;
      this.closeFilters(false);
    } else if (!this.filtersOpen && (window.history.state as any)?.ccFavoritesFilters) {
      window.history.back();
    }
  }

  @HostListener('document:keydown.escape')
  onEscapeFilters(): void {
    if (!this.openFilterSelect) this.closeFilters();
  }

  get searchSuggestions(): string[] {
    const query = this.normalize(this.searchQuery);
    if (!query || !this.favoriteRecipes) return [];
    const values = new Set<string>();
    for (const recipe of this.allFavorites) {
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
    return this.groups.some((k) => Array.isArray(r[k]) && r[k].some((recipe:any)=>this.inScope(recipe)));
  }
  private favoriteUpdateSubscription!: Subscription;

  constructor(private userService: UsersService, public api: ApiService) {}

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
