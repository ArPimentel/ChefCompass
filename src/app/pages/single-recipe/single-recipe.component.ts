import { Component, OnDestroy, OnInit } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { ActivatedRoute, ParamMap, Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { RecipesService, recipeAuthor, authorInitials, authorColor, isDemoProfileName } from 'src/app/services/recipies/recipes.service';
import { ConverterRecipesService } from 'src/app/services/converter/converter-recipes.service';
import { faStar, faTrashCan } from '@fortawesome/free-regular-svg-icons';
import { faStar as faStarSolid, faPlusMinus, faStarHalfAlt } from '@fortawesome/free-solid-svg-icons';
import { UsersService } from 'src/app/services/users/users.service';
import { Recipe } from 'src/app/models/modelRecipe/recipe.model';
import { DeleteRecipeService } from '../../services/delete/delete-recipe.service';
import { WarningModalComponent } from '../../component/warning-modal/warning-modal.component';
import { SuccessModalComponent } from '../../component/success-modal/success-modal.component';
@Component({ selector: 'app-single-recipe', templateUrl: './single-recipe.component.html', styleUrls: ['./single-recipe.component.scss'] })
export class SingleRecipeComponent implements OnInit, OnDestroy {
  recipe!: Recipe; routeSubscription!: Subscription; commentText = ''; isLoading = true;
  isUserCreateRecipe = false; rating = 0; tempRating = 0; isCommentTooShort = false;
  faStar = faStar; faStarSolid = faStarSolid; faPlusMinus = faPlusMinus; faTrash = faTrashCan; faStarHalf = faStarHalfAlt;
  constructor(private recipesService: RecipesService, private route: ActivatedRoute, public converter: ConverterRecipesService, public userService: UsersService, public deleteService: DeleteRecipeService, private router: Router, private dialog: MatDialog) {}
  ngOnInit(): void {
    this.routeSubscription = this.route.paramMap.subscribe((params: ParamMap) => {
      const name = params.get('name');
      if (!name) { this.router.navigate(['/recipes']); return; }
      this.recipesService.getRecipeByName(name).subscribe((recipe: Recipe) => {
        if (recipe) { this.recipe = recipe; this.isLoading = false; this.isUserCreateRecipe = this.userService.isCreateRecipe(recipe.id); }
        else this.router.navigate(['/recipes']);
      });
    });
  }
  ngOnDestroy(): void { this.routeSubscription?.unsubscribe(); }
  get authorName(): string { return this.recipe ? recipeAuthor(this.recipe) : ''; }
  get authorInitials(): string { return authorInitials(this.authorName); }
  get isDemoAuthor(): boolean { return isDemoProfileName(this.authorName); }
  get authorColor(): string { return authorColor(this.authorName); }
  setTempRating(rating: number, event: any): void { const rect = (event.target as HTMLElement).getBoundingClientRect(); this.tempRating = event.clientX - rect.left > rect.width / 2 ? rating : rating - 0.5; }
  resetTempRating(): void { this.tempRating = this.rating; }
  setRating(rating: number, event: any): void { const rect = (event.target as HTMLElement).getBoundingClientRect(); this.rating = event.clientX - rect.left > rect.width / 2 ? rating : rating - 0.5; this.tempRating = this.rating; }
  getStarType(i: number): any { return this.tempRating >= i ? this.faStarSolid : this.tempRating >= i - 0.5 ? this.faStarHalf : this.faStar; }
  getStarTypeForComment(i: number, score: number): any { return score >= i ? this.faStarSolid : score >= i - 0.5 ? this.faStarHalf : this.faStar; }
  addComment(recipeId: number, comment: string): void {
    if (comment.trim().length < 5) { this.isCommentTooShort = true; return; }
    this.userService.addComment(recipeId, comment.trim(), this.rating);
    this.commentText = ''; this.rating = 0; this.tempRating = 0; this.isCommentTooShort = false;
  }
  deleteRecipe(id: number): void {
    this.deleteService.deleteById(id).subscribe(() => {
      const dialogRef = this.dialog.open(SuccessModalComponent, { data: { message: 'Demo — deleting a recipe requires the back-end, nothing was deleted.' } });
      setTimeout(() => dialogRef.close(), 4000);
    });
  }
  openWarningModal(): void {
    const dialogRef = this.dialog.open(WarningModalComponent, { data: { message: 'Demo — deleting a recipe requires the back-end.' } });
    dialogRef.afterClosed().subscribe((result) => { if (result) this.deleteRecipe(this.recipe.id); });
  }
}
