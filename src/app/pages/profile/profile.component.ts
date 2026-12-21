import { Component, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { RecipesService, recipeAuthor, authorInitials, storedAuthorName, demoProfile, authorColor } from 'src/app/services/recipies/recipes.service';
import { UsersService } from 'src/app/services/users/users.service';
import { ConverterRecipesService } from 'src/app/services/converter/converter-recipes.service';
import { Recipe } from 'src/app/models/modelRecipe/recipe.model';
import { faStar } from '@fortawesome/free-regular-svg-icons';
import { faStar as faStarSolid } from '@fortawesome/free-solid-svg-icons';

interface ConnectRequest { status: 'pending'; date: string; recipeSlug?: string; recipeName?: string; }

/**
 * Page profil d'un créateur (démo honnête, sans back-end) :
 * - ses recettes, ajoutables librement à ses favoris, sans connexion ;
 * - « Connect » envoie une demande simulée, étiquetée démo, stockée dans
 *   ce navigateur (état envoyé / en attente, annulable) ;
 * - les 8 auteurs des 49 recettes sont des profils d'exemple étiquetés
 *   « Demo profile », pas de vrais membres ;
 * - la conversation privée et l'envoi de recettes n'existent qu'après
 *   approbation de l'autre personne : approbation réelle et messagerie
 *   viendront avec le back-end et les comptes. Aucun faux utilisateur.
 */
@Component({
  selector: 'app-profile',
  templateUrl: './profile.component.html',
  styleUrls: ['./profile.component.scss'],
})
export class ProfileComponent implements OnInit {
  name = '';
  recipes: Recipe[] = [];
  isLoading = true;
  request: ConnectRequest | null = null;
  faStar = faStar;
  faStarSolid = faStarSolid;

  constructor(
    private route: ActivatedRoute,
    private recipesService: RecipesService,
    public userService: UsersService,
    public converter: ConverterRecipesService
  ) {}

  ngOnInit(): void {
    this.name = decodeURIComponent(this.route.snapshot.paramMap.get('name') || '');
    this.request = this.readRequests()[this.name] || null;
    this.recipesService.getAllRecipes().subscribe((all) => {
      this.recipes = all.filter((r) => recipeAuthor(r).toLowerCase() === this.name.toLowerCase());
      this.isLoading = false;
    });
  }

  get initials(): string { return authorInitials(this.name); }
  get isDemoProfile(): boolean { return !!demoProfile(this.name); }
  get specialty(): string { return demoProfile(this.name)?.specialty || ''; }
  /** Présence d'exemple stable (démo), vrai statut avec comptes/back-end. */
  get online(): boolean { return this.isOwnProfile ? true : !!demoProfile(this.name)?.online; }
  get avatarColor(): string { return authorColor(this.name); }
  get isOwnProfile(): boolean {
    const mine = storedAuthorName();
    return this.name === 'You' || (!!mine && mine.toLowerCase() === this.name.toLowerCase());
  }
  get photo(): string { return this.recipes.find((r) => r.authorPhoto)?.authorPhoto || ''; }

  private readRequests(): Record<string, ConnectRequest> {
    try { return JSON.parse(localStorage.getItem('chefcompass-connect-requests') || '{}'); } catch { return {}; }
  }

  sendConnectRequest(): void {
    this.request = { status: 'pending', date: new Date().toISOString() };
    const all = this.readRequests();
    all[this.name] = this.request;
    try { localStorage.setItem('chefcompass-connect-requests', JSON.stringify(all)); } catch { /* mémoire seulement */ }
  }

  cancelConnectRequest(): void {
    this.request = null;
    const all = this.readRequests();
    delete all[this.name];
    try { localStorage.setItem('chefcompass-connect-requests', JSON.stringify(all)); } catch { /* mémoire seulement */ }
  }
}
