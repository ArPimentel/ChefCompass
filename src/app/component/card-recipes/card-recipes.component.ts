import { ShareService } from 'src/app/services/share/share.service';
import { Component, OnInit } from '@angular/core';
import { Input } from '@angular/core';
import { ConverterRecipesService } from 'src/app/services/converter/converter-recipes.service';
import { RecipesService, recipeAuthor, authorInitials, authorColor, isDemoProfileName, recipeVersions, optimizedRecipeImage, recipeImageFallback } from 'src/app/services/recipes/recipes.service';
import { UsersService } from 'src/app/services/users/users.service';
import { faStar } from '@fortawesome/free-regular-svg-icons';
import { faStar as faStarSolid } from '@fortawesome/free-solid-svg-icons';
import { Recipe } from 'src/app/models/recipe/recipe.model';
import { ApiService } from 'src/app/services/api/api.service';
import { LanguageService } from 'src/app/services/language/language.service';
@Component({
  selector: 'app-card-recipes',
  templateUrl: './card-recipes.component.html',
  styleUrls: ['./card-recipes.component.scss'],
})
export class CardRecipesComponent implements OnInit {
  @Input() recipe!: Recipe;
  /** Vrai seulement dans un carrousel de plus d'une recette :
   *  zones gauche/droite de l'image = précédent/suivant (desktop). */
  @Input() carouselNav = false;
  /** Versions du même plat par d'autres auteurs (badge sur la carte). */
  versions: Recipe[] = [];
  /** Prix lisible dans la langue choisie : 5,50 € ou €5.50. */
  money(value: number | undefined): string { return new Intl.NumberFormat(this.language.lang, { style: 'currency', currency: 'EUR' }).format(Number(value) || 0); }
  constructor(
    public converter: ConverterRecipesService,
    public userService: UsersService,
    public recipeService: RecipesService,
    public share: ShareService,
    private api: ApiService,
    private language: LanguageService
  ) {}
  ngOnInit(): void {
    this.recipeService.getAllRecipes().subscribe((all) => {
      this.versions = recipeVersions(this.recipe, all);
    });
  }
  get versionAuthors(): { name: string; initials: string; color: string }[] {
    return this.versions.slice(0, 3).map((v) => {
      const name = recipeAuthor(v);
      return { name, initials: authorInitials(name), color: authorColor(name) };
    });
  }
  get authorName(): string { return recipeAuthor(this.recipe); }
  get authorInitials(): string { return authorInitials(this.authorName); }
  get authorColor(): string { return authorColor(this.authorName); }
  get isDemoAuthor(): boolean { return isDemoProfileName(this.authorName); }
  get imageSrc(): string { return optimizedRecipeImage(this.recipe.imageUrl, 800); }
  onImageError(event: Event): void { recipeImageFallback(event); }
  deleted = false;
  deleting = false;
  get isAdmin(): boolean { return this.api.isAdmin; }
  async adminDelete(event: Event): Promise<void> {
    event.stopPropagation(); event.preventDefault();
    if (this.deleting) return;
    try { if (!window.confirm(this.language.t('Request deletion of this recipe? Nothing will be deleted yet. An email will be sent to the admin: deletion only happens after opening that email, entering the admin password and typing exactly SUPPRIMER.'))) return; } catch { return; }
    this.deleting = true;
    try {
      await this.api.deleteRecipe(String(this.recipe.apiId || this.recipe.id));
      try { window.alert(this.language.t('Deletion requested: check the admin email to confirm. Nothing is deleted yet.')); } catch {}
    } catch {
      try { window.alert(this.language.t('The recipe was not deleted. Please try again.')); } catch {}
    } finally { this.deleting = false; }
  }
  faStar = faStar;
  faStarSolid = faStarSolid;
}
