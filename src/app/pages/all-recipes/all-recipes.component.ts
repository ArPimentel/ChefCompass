import { Component, HostListener, OnInit } from '@angular/core';
import { Recipes } from 'src/app/models/recipe/recipes.model';
import { RecipesService } from 'src/app/services/recipes/recipes.service';
import { ApiService } from 'src/app/services/api/api.service';
@Component({ selector: 'app-all-recipes', templateUrl: './all-recipes.component.html', styleUrls: ['./all-recipes.component.scss'] })
export class AllRecipesComponent implements OnInit {
  recipes!: Recipes;
  taste = ''; sortMode = ''; minRating = 0;
  recipeScope: 'real' | 'test' = 'real';
  get canSeeTestRecipes(): boolean { const u:any=this.api.currentUser; return u?.role==='admin' || u?.isTestProfile===true; }
  private inScope(r:any): boolean { return this.canSeeTestRecipes && this.recipeScope==='test' ? r?.isTestRecipe===true : r?.isTestRecipe!==true; }
  // Filtres personnalisés, même logique que Communauté (2026-12-25) :
  // brouillon dans le panneau, Appliquer/Réinitialiser, chips actifs.
  filtersOpen = false;
  appliedCategories = new Set<string>(); appliedCountries = new Set<string>();
  draftCategories = new Set<string>(); draftCountries = new Set<string>();
  readonly categoryBuckets: { key: string; label: string }[] = [
    { key: 'appetizers', label: 'Appetizers' }, { key: 'mainDishes', label: 'Main dishes' },
    { key: 'sideDishes', label: 'Side dishes' }, { key: 'desserts', label: 'Desserts' },
    { key: 'breakfasts', label: 'Breakfasts' },
  ];
  readonly tastes = [{key:'',label:'Everything',icon:'✦'},{key:'savoury',label:'Savoury',icon:'🧂'},{key:'sweet',label:'Sweet',icon:'🍯'},{key:'spicy',label:'Spicy',icon:'🌶'},{key:'fresh',label:'Fresh',icon:'🍋'},{key:'north',label:'Northern cuisine',icon:'🧡'}];
  constructor(private recipesService: RecipesService, public api: ApiService) {}
  ngOnInit(): void { this.recipesService.recipesSubject.subscribe((updatedRecipes: Recipes) => { this.recipes = updatedRecipes; }); this.recipesService.loadRecipes(''); void this.recipesService.refreshAll(); }
  private tasteOf(recipe: any, category: string): string { const n = ((recipe.recipeName || '') + ' ' + (recipe.description || '')).toLowerCase(); if (/spicy|piment|chili|harissa|curry|jalape/.test(n)) return 'spicy'; if (category === 'desserts' || /tiramisu|chocolate|chocolat|cake|gâteau|gateau|sweet|miel|honey|caramel|vanille|vanilla|fraise|strawberry/.test(n)) return 'sweet'; if (/salad|salade|lemon|citron|mint|menthe|cucumber|concombre|fresh|frais|guacamole|ceviche/.test(n) || category === 'appetizers') return 'fresh'; return 'savoury'; }
  private prepare(list: any[], category: string): any[] { let out = (list || []).map(r => ({ ...r, taste: this.tasteOf(r, category) })).filter(r => !this.taste || (this.taste === 'north' ? (r.tags || []).includes('north') : r.taste === this.taste)).filter(r => !this.minRating || (r.ratingSummary?.average || 0) >= this.minRating);
    if (this.sortMode === 'top') out = [...out].sort((a,b) => (b.ratingSummary.bayesian||0)-(a.ratingSummary.bayesian||0));
    if (this.sortMode === 'popular') out = [...out].sort((a,b) => (b.ratingSummary?.count||0)-(a.ratingSummary?.count||0));
    if (this.sortMode === 'gems') out = out.filter(r => r.ratingSummary?.badge === 'gem').sort((a,b) => (b.ratingSummary.bayesian||0)-(a.ratingSummary.bayesian||0));
    return out; }
  private _dispCache: {src:any,key:string,out:Recipes}|null=null;
  get displayedRecipes(): Recipes { if (!this.recipes) return this.recipes; const key=this.recipeScope+'|'+this.canSeeTestRecipes+'|'+this.taste+'|'+this.sortMode+'|'+this.minRating+'|'+[...this.appliedCategories].join(',')+'|'+[...this.appliedCountries].join(','); if (this._dispCache && this._dispCache.src===this.recipes && this._dispCache.key===key) return this._dispCache.out; const bucket = (list: any[], key: string) => (!this.appliedCategories.size || this.appliedCategories.has(key))
      ? this.prepare((list || []).filter((r: any) => this.inScope(r)).filter((r: any) => !this.appliedCountries.size || this.appliedCountries.has(r.country?.countryName || '')), key) : [];
    const out = { desserts: bucket(this.recipes.desserts as any[], 'desserts'), mainDishes: bucket(this.recipes.mainDishes as any[], 'mainDishes'), appetizers: bucket(this.recipes.appetizers as any[], 'appetizers'), breakfasts: bucket(this.recipes.breakfasts as any[], 'breakfasts'), sideDishes: bucket((this.recipes as any).sideDishes || [], 'sideDishes') } as Recipes; this._dispCache={src:this.recipes,key,out}; return out; }
  get activeFilters(): { key: string, value: string, label: string }[] { const p = new URLSearchParams(window.location.search); const out: { key: string, value: string, label: string }[] = []; p.forEach((v, k) => v.split(',').filter(Boolean).forEach(x => out.push({ key: k, value: x, label: (k === 'allergenNames' ? 'Sans ' : k === 'maxTime' || k === 'maxPrice' ? '≤ ' : '') + x + (k === 'maxTime' ? ' min' : k === 'maxPrice' ? ' €' : '') }))); return out; }
  removeFilter(key: string, value: string): void { const p = new URLSearchParams(window.location.search); const vals = (p.get(key) || '').split(',').filter(x => x && x !== value); if (vals.length) p.set(key, vals.join(',')); else p.delete(key); window.location.href = window.location.pathname + (p.toString() ? '?' + p.toString() : ''); }
  get isEmpty(): boolean { const d = this.displayedRecipes; return !!d && !([d.desserts, d.mainDishes, d.appetizers, d.breakfasts, (d as any).sideDishes].some(list => list && list.length)); }
  clearFilters(): void { this.taste = ''; this.sortMode=''; this.minRating=0; this.resetFilters(); window.location.href = window.location.pathname; }
  chooseTaste(key: string): void { this.taste = key && this.taste === key ? '' : key; }
  private get allList(): any[] { if (!this.recipes) return []; return [...(this.recipes.appetizers||[]), ...(this.recipes.mainDishes||[]), ...((this.recipes as any).sideDishes||[]), ...(this.recipes.desserts||[]), ...(this.recipes.breakfasts||[])].filter((r:any)=>this.inScope(r)); }
  get categoryOptions() { return this.categoryBuckets.map((b) => ({ ...b, count: (((this.recipes as any)?.[b.key] || []) as any[]).filter((r:any)=>this.inScope(r)).length })).filter((o) => o.count > 0); }
  get countryOptions() { const counts = new Map<string, number>(); for (const r of this.allList) { const c = r.country?.countryName; if (c) counts.set(c, (counts.get(c) || 0) + 1); } return [...counts.entries()].map(([key, count]) => ({ key, count })).sort((a, b) => a.key.localeCompare(b.key)); }
  get activeFilterCount(): number { return this.appliedCategories.size + this.appliedCountries.size; }
  get draftResultCount(): number { let n = 0; for (const b of this.categoryBuckets) { if (this.draftCategories.size && !this.draftCategories.has(b.key)) continue; n += (((this.recipes as any)?.[b.key] || []) as any[]).filter((r:any)=>this.inScope(r)).filter((r: any) => !this.draftCountries.size || this.draftCountries.has(r.country?.countryName || '')).length; } return n; }
  categoryLabel(key: string): string { return this.categoryBuckets.find((b) => b.key === key)?.label || key; }
  openFilters(): void { this.draftCategories = new Set(this.appliedCategories); this.draftCountries = new Set(this.appliedCountries); this.filtersOpen = true; }
  closeFilters(): void { this.filtersOpen = false; }
  toggleDraft(set: Set<string>, key: string): void { set.has(key) ? set.delete(key) : set.add(key); }
  applyFilters(): void { this.appliedCategories = new Set(this.draftCategories); this.appliedCountries = new Set(this.draftCountries); this.filtersOpen = false; }
  resetFilters(): void { this.draftCategories.clear(); this.draftCountries.clear(); this.appliedCategories.clear(); this.appliedCountries.clear(); }
  removeActiveFilter(kind: 'category' | 'country', key: string): void { (kind === 'category' ? this.appliedCategories : this.appliedCountries).delete(key); this.appliedCategories = new Set(this.appliedCategories); this.appliedCountries = new Set(this.appliedCountries); }
  @HostListener('document:keydown.escape') onEscapeFilters(): void { this.filtersOpen = false; }
}
