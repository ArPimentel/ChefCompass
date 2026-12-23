import { ShareService } from 'src/app/services/share/share.service';
import { Component, OnInit } from '@angular/core';
import { Input } from '@angular/core';
import { ConverterRecipesService } from 'src/app/services/converter/converter-recipes.service';
import { RecipesService, recipeAuthor, authorInitials, authorColor, isDemoProfileName, recipeVersions, optimizedRecipeImage, recipeImageFallback } from 'src/app/services/recipes/recipes.service';
import { UsersService } from 'src/app/services/users/users.service';
import { faStar } from '@fortawesome/free-regular-svg-icons';
import { faStar as faStarSolid } from '@fortawesome/free-solid-svg-icons';
import { Recipe } from 'src/app/models/modelRecipe/recipe.model';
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
  constructor(
    public converter: ConverterRecipesService,
    public userService: UsersService,
    public recipeService: RecipesService,
    public share: ShareService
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
  faStar = faStar;
  faStarSolid = faStarSolid;
}
