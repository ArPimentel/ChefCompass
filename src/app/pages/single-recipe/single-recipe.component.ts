import { ShareService } from 'src/app/services/share/share.service';
import { Component, OnDestroy, OnInit } from '@angular/core';
import { ActivatedRoute, ParamMap, Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { RecipesService, recipeAuthor, authorInitials, authorColor, isDemoProfileName, recipeVersions, optimizedRecipeImage, recipeImageFallback } from 'src/app/services/recipes/recipes.service';
import { ConverterRecipesService } from 'src/app/services/converter/converter-recipes.service';
import { faStar, faTrashCan } from '@fortawesome/free-regular-svg-icons';
import { faStar as faStarSolid, faPlusMinus, faStarHalfAlt } from '@fortawesome/free-solid-svg-icons';
import { UsersService } from 'src/app/services/users/users.service';
import { Recipe } from 'src/app/models/modelRecipe/recipe.model';
import { DeleteRecipeService } from '../../services/delete/delete-recipe.service';
import { LanguageService } from '../../services/language/language.service';
import { OverlayScrollHandle, OverlayScrollService } from '../../services/overlay-scroll/overlay-scroll.service';
import { AuthUserService } from '../../services/auth-user/auth-user.service';
import { LoginModalService } from '../../services/login-modal/login-modal.service';
import { SeoService } from '../../services/seo/seo.service';
@Component({ selector: 'app-single-recipe', templateUrl: './single-recipe.component.html', styleUrls: ['./single-recipe.component.scss'] })
export class SingleRecipeComponent implements OnInit, OnDestroy {
  recipe!: Recipe; otherVersions: Recipe[] = []; routeSubscription!: Subscription; commentText = ''; isLoading = true;
  isUserCreateRecipe = false; confirmDelete = false;
  private confirmOverlay: OverlayScrollHandle | null = null; rating = 0; tempRating = 0; isCommentTooShort = false;
  faStar = faStar; faStarSolid = faStarSolid; faPlusMinus = faPlusMinus; faTrash = faTrashCan; faStarHalf = faStarHalfAlt;
  constructor(public language: LanguageService, private recipesService: RecipesService, private route: ActivatedRoute, public converter: ConverterRecipesService, public userService: UsersService, public deleteService: DeleteRecipeService, private router: Router, private overlayScroll: OverlayScrollService, public share: ShareService, public auth: AuthUserService, private loginModal: LoginModalService, private seo: SeoService) {}
  ngOnInit(): void {
    this.routeSubscription = this.route.paramMap.subscribe((params: ParamMap) => {
      const name = params.get('name');
      if (!name) { this.router.navigate(['/recipes']); return; }
      this.recipesService.getAllRecipes().subscribe((all) => {
        const wanted = name.toLowerCase();
        const recipe = all.find((r) => r.recipeSlug.toLowerCase() === wanted)
          || all.find((r) => r.recipeName.toLowerCase() === wanted);
        if (recipe) {
          this.recipe = recipe; this.isLoading = false;
          this.isUserCreateRecipe = this.recipesService.isLocalRecipe(recipe.id);
          // Un plat, plusieurs versions : les autres auteurs du même plat.
          this.otherVersions = recipeVersions(recipe, all).filter((v) => v.id !== recipe.id);
          this.seo.setRecipe(recipe, this.language.t(this.converter.getFormattedRecipeName(recipe.recipeName)), this.language.t(recipe.description), this.language.lang);
        } else this.router.navigate(['/recipes']);
      });
    });
  }
  ngOnDestroy(): void { this.routeSubscription?.unsubscribe(); this.confirmOverlay?.release(false); }
  imageSrc(recipe: Recipe): string { return optimizedRecipeImage(recipe?.imageUrl, 1000); }
  onImageError(event: Event): void { recipeImageFallback(event); }
  get authorName(): string { return this.recipe ? recipeAuthor(this.recipe) : ''; }
  get authorInitials(): string { return authorInitials(this.authorName); }
  get isDemoAuthor(): boolean { return isDemoProfileName(this.authorName); }
  get authorColor(): string { return authorColor(this.authorName); }
  /** Garde l'onglet d'origine : détail depuis Favoris reste dans Favoris. */
  get versionBase(): string { return this.router.url.startsWith('/favourites') ? '/favourites' : '/recipes'; }
  versionAuthor(v: Recipe): string { return recipeAuthor(v); }
  versionInitials(v: Recipe): string { return authorInitials(recipeAuthor(v)); }
  versionColor(v: Recipe): string { return authorColor(recipeAuthor(v)); }
  versionIsDemo(v: Recipe): boolean { return isDemoProfileName(recipeAuthor(v)); }
  versionRating(v: Recipe): number { return this.userService.averageRating(v.id); }
  setTempRating(rating: number, event: any): void { const rect = (event.target as HTMLElement).getBoundingClientRect(); this.tempRating = event.clientX - rect.left > rect.width / 2 ? rating : rating - 0.5; }
  resetTempRating(): void { this.tempRating = this.rating; }
  setRating(rating: number, event: any): void { const rect = (event.target as HTMLElement).getBoundingClientRect(); this.rating = event.clientX - rect.left > rect.width / 2 ? rating : rating - 0.5; this.tempRating = this.rating; }
  getStarType(i: number): any { return this.tempRating >= i ? this.faStarSolid : this.tempRating >= i - 0.5 ? this.faStarHalf : this.faStar; }
  getStarTypeForComment(i: number, score: number): any { return score >= i ? this.faStarSolid : score >= i - 0.5 ? this.faStarHalf : this.faStar; }
  get commenterName(): string {
    const u = this.auth.currentUser;
    return [u?.firstName, u?.lastName].filter(Boolean).join(' ').trim() || this.auth.getUserFirstName() || 'You';
  }
  get commenterInitials(): string { return authorInitials(this.commenterName); }
  get commenterColor(): string { return authorColor(this.commenterName); }
  openLogin(mode: 'login' | 'signup', event: Event): void {
    this.loginModal.open({ mode }, event.currentTarget as HTMLElement);
  }
  addComment(recipeId: number, comment: string): void {
    if (!this.auth.isLoggedIn()) return;
    if (comment.trim().length < 5) { this.isCommentTooShort = true; return; }
    this.userService.addComment(recipeId, comment.trim(), this.rating);
    this.commentText = ''; this.rating = 0; this.tempRating = 0; this.isCommentTooShort = false;
  }
  askDelete(): void {
    this.confirmOverlay = this.overlayScroll.acquire();
    this.confirmDelete = true;
  }
  cancelDelete(): void {
    this.confirmDelete = false;
    this.confirmOverlay?.release(true);
    this.confirmOverlay = null;
  }
  /** Supprimer : seulement ta recette locale, après confirmation claire. */
  deleteMine(): void {
    this.confirmOverlay?.release(false);
    this.confirmOverlay = null;
    if (!this.recipesService.isLocalRecipe(this.recipe.id)) return;
    const name = this.authorName;
    if (this.recipesService.deleteLocalRecipe(this.recipe.id)) this.userService.forgetRecipe(this.recipe.id);
    try { sessionStorage.setItem('chefcompass-flash', 'Your recipe has been deleted.'); } catch {}
    this.router.navigate(['/profile', name]);
  }
}
