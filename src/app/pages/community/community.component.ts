import { Component, OnInit } from '@angular/core';
import { RecipesService } from 'src/app/services/recipies/recipes.service';
import { UsersService, DemoComment } from 'src/app/services/users/users.service';
import { ConverterRecipesService } from 'src/app/services/converter/converter-recipes.service';
import { Recipe } from 'src/app/models/modelRecipe/recipe.model';

/**
 * Page Community (démo publique, sans back-end) :
 * - les recettes partagées = les 49 recettes de la démo + les recettes
 *   ajoutées par l'utilisateur, stockées dans ce navigateur ;
 * - les commentaires sont ceux du mécanisme localStorage existant
 *   (UsersService), par recette ;
 * - aucun faux membre, aucun faux chiffre : les compteurs affichés sont
 *   calculés depuis les vraies données locales.
 */
@Component({
  selector: 'app-community',
  templateUrl: './community.component.html',
  styleUrls: ['./community.component.scss'],
})
export class CommunityComponent implements OnInit {
  recipes: Recipe[] = [];
  filter = '';
  isLoading = true;
  commentDrafts: Record<number, string> = {};
  commentErrors: Record<number, string> = {};
  openComments: Record<number, boolean> = {};

  constructor(
    private recipesService: RecipesService,
    public userService: UsersService,
    public converter: ConverterRecipesService
  ) {}

  ngOnInit(): void {
    this.recipesService.getAllRecipes().subscribe((all) => {
      // Les recettes ajoutées depuis ce navigateur d'abord (id = Date.now()).
      this.recipes = [...all].sort((a, b) => Number(this.isLocal(b)) - Number(this.isLocal(a)));
      this.isLoading = false;
    });
  }

  isLocal(recipe: Recipe): boolean {
    return recipe.id > 1_000_000_000_000 || this.userService.isCreateRecipe(recipe.id);
  }

  authorOf(recipe: Recipe): string {
    const author = (recipe as any).author;
    if (author) return String(author);
    return this.isLocal(recipe) ? 'You — shared from this browser' : 'Community';
  }

  get visibleRecipes(): Recipe[] {
    const q = this.filter.trim().toLowerCase();
    if (!q) return this.recipes;
    return this.recipes.filter((r) =>
      [r.recipeName.replace(/-/g, ' '), r.description, r.country?.countryName || '', this.authorOf(r)]
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }

  get localCount(): number {
    return this.recipes.filter((r) => this.isLocal(r)).length;
  }

  get countryCount(): number {
    return new Set(this.recipes.map((r) => r.country?.countryName).filter(Boolean)).size;
  }

  get commentCount(): number {
    return this.recipes.reduce((sum, r) => sum + this.userService.getCommentsByRecipeId(r.id).length, 0);
  }

  commentsOf(recipe: Recipe): DemoComment[] {
    return this.userService.getLatestCommentsByRecipeId(recipe.id, 5);
  }

  toggleComments(recipe: Recipe): void {
    this.openComments[recipe.id] = !this.openComments[recipe.id];
  }

  addComment(recipe: Recipe): void {
    const text = (this.commentDrafts[recipe.id] || '').trim();
    if (text.length < 5) {
      this.commentErrors[recipe.id] = 'Comment must be at least 5 characters.';
      return;
    }
    this.userService.addComment(recipe.id, text, 0);
    this.commentDrafts[recipe.id] = '';
    this.commentErrors[recipe.id] = '';
    this.openComments[recipe.id] = true;
  }
}
