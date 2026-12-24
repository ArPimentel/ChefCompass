import { Component, OnInit } from '@angular/core';
import { Recipes } from 'src/app/models/modelRecipe/recipes.model';
import { RecipesService } from 'src/app/services/recipes/recipes.service';
@Component({ selector: 'app-all-recipes', templateUrl: './all-recipes.component.html', styleUrls: ['./all-recipes.component.scss'] })
export class AllRecipesComponent implements OnInit {
  recipes!: Recipes;
  taste = '';
  readonly tastes = [{key:'',label:'Everything',icon:'✦'},{key:'savoury',label:'Savoury',icon:'🧂'},{key:'sweet',label:'Sweet',icon:'🍯'},{key:'spicy',label:'Spicy',icon:'🌶'},{key:'fresh',label:'Fresh',icon:'🍋'}];
  constructor(private recipesService: RecipesService) {}
  ngOnInit(): void { this.recipesService.recipesSubject.subscribe((updatedRecipes: Recipes) => { this.recipes = updatedRecipes; }); this.recipesService.loadRecipes(''); }
  private tasteOf(recipe: any, category: string): string { const n = ((recipe.recipeName || '') + ' ' + (recipe.description || '')).toLowerCase(); if (/spicy|piment|chili|harissa|curry|jalape/.test(n)) return 'spicy'; if (category === 'desserts' || /tiramisu|chocolate|chocolat|cake|gâteau|gateau|sweet|miel|honey|caramel|vanille|vanilla|fraise|strawberry/.test(n)) return 'sweet'; if (/salad|salade|lemon|citron|mint|menthe|cucumber|concombre|fresh|frais|guacamole|ceviche/.test(n) || category === 'appetizers') return 'fresh'; return 'savoury'; }
  private demoRating(recipe: any): number { const s = String(recipe.id || recipe.recipeName || ''); let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 997; return Math.round((3.8 + (h % 13) / 10) * 10) / 10; }
  private prepare(list: any[], category: string): any[] { return (list || []).map(r => ({ ...r, taste: this.tasteOf(r, category), demoRating: this.demoRating(r), demoReviews: 12 + (Math.round(this.demoRating(r) * 37) % 180) })).filter(r => !this.taste || r.taste === this.taste).sort((a, b) => b.demoRating - a.demoRating || b.demoReviews - a.demoReviews); }
  private _dispCache: {src:any,taste:string,out:Recipes}|null=null;
  get displayedRecipes(): Recipes { if (!this.recipes) return this.recipes; if (this._dispCache && this._dispCache.src===this.recipes && this._dispCache.taste===this.taste) return this._dispCache.out; const out = { desserts: this.prepare(this.recipes.desserts as any[], 'desserts'), mainDishes: this.prepare(this.recipes.mainDishes as any[], 'mainDishes'), appetizers: this.prepare(this.recipes.appetizers as any[], 'appetizers'), breakfasts: this.prepare(this.recipes.breakfasts as any[], 'breakfasts'), sideDishes: this.prepare((this.recipes as any).sideDishes || [], 'sideDishes') } as Recipes; this._dispCache={src:this.recipes,taste:this.taste,out}; return out; }
  get activeFilters(): { key: string, value: string, label: string }[] { const p = new URLSearchParams(window.location.search); const out: { key: string, value: string, label: string }[] = []; p.forEach((v, k) => v.split(',').filter(Boolean).forEach(x => out.push({ key: k, value: x, label: (k === 'allergenNames' ? 'Sans ' : k === 'maxTime' || k === 'maxPrice' ? '≤ ' : '') + x + (k === 'maxTime' ? ' min' : k === 'maxPrice' ? ' €' : '') }))); return out; }
  removeFilter(key: string, value: string): void { const p = new URLSearchParams(window.location.search); const vals = (p.get(key) || '').split(',').filter(x => x && x !== value); if (vals.length) p.set(key, vals.join(',')); else p.delete(key); window.location.href = window.location.pathname + (p.toString() ? '?' + p.toString() : ''); }
  get isEmpty(): boolean { const d = this.displayedRecipes; return !!d && !([d.desserts, d.mainDishes, d.appetizers, d.breakfasts].some(list => list && list.length)); }
  clearFilters(): void { this.taste = ''; window.location.href = window.location.pathname; }
  chooseTaste(key: string): void { this.taste = key && this.taste === key ? '' : key; }
}
