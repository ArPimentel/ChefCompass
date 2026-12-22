import { Component, ElementRef, OnInit } from '@angular/core';
import { Recipes } from 'src/app/models/modelRecipe/recipes.model';
import { RecipesService } from 'src/app/services/recipies/recipes.service';

@Component({
  selector: 'app-all-recipes',
  templateUrl: './all-recipes.component.html',
  styleUrls: ['./all-recipes.component.scss'],
})
export class AllRecipesComponent implements OnInit {
  recipes!: Recipes;
  taste = '';
  readonly tastes = [
    { key: '', label: 'Everything' },
    { key: 'cheese', label: 'Savoury' },
    { key: 'chocolate', label: 'Sweet' },
    { key: 'spicy', label: 'Spicy' },
    { key: 'lemon', label: 'Fresh' },
  ];

  constructor(private recipesService: RecipesService) {}

  ngOnInit(): void {
    this.recipesService.recipesSubject.subscribe((updatedRecipes: Recipes) => {
      this.recipes = updatedRecipes;
    });
  }

  /* Choix de goût participatif : filtre réel via la recherche existante. */
  get activeFilters(): {key:string;value:string;label:string}[] { const p=new URLSearchParams(window.location.search); const out:{key:string;value:string;label:string}[]=[]; p.forEach((v,k)=>v.split(',').filter(Boolean).forEach(x=>out.push({key:k,value:x,label:(k==='allergenNames'?'Sans ':k==='maxTime'?'≤ ':k==='maxPrice'?'≤ ':'')+x+(k==='maxTime'?' min':k==='maxPrice'?' €':'')}))); return out; }   removeFilter(key:string,value:string):void{const p=new URLSearchParams(window.location.search);const vals=(p.get(key)||'').split(',').filter(x=>x&&x!==value);if(vals.length)p.set(key,vals.join(','));else p.delete(key);window.location.href=window.location.pathname+(p.toString()?'?'+p.toString():'');}   clearFilters():void{window.location.href=window.location.pathname;}   chooseTaste(key: string): void {
    removeFilter(key:string,value:string):void{const p=new URLSearchParams(window.location.search);const vals=(p.get(key)||'').split(',').filter(x=>x&&x!==value);if(vals.length)p.set(key,vals.join(','));else p.delete(key);window.location.href=window.location.pathname+(p.toString()?'?'+p.toString():'');} clearFilters():void{window.location.href=window.location.pathname;} chooseTaste(key:string):void{ this.taste = key;
    this.recipesService.setSearchQuery(key);
    this.recipesService.loadRecipes(key);
  }
}
