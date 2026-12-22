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
  chooseTaste(key: string): void {
    this.taste = key;
    this.recipesService.setSearchQuery(key);
    this.recipesService.loadRecipes(key);
  }
}
