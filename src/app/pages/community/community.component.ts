import { Component, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { RecipesService, recipeAuthor, authorInitials, storedAuthorName, authorColor, isDemoProfileName, DEMO_PROFILES, demoProfile, optimizedRecipeImage, recipeImageFallback } from 'src/app/services/recipies/recipes.service';
import { UsersService, DemoComment } from 'src/app/services/users/users.service';
import { ConverterRecipesService } from 'src/app/services/converter/converter-recipes.service';
import { Recipe } from 'src/app/models/modelRecipe/recipe.model';
import { LanguageService } from '../../services/language/language.service'; import { BsModalService } from 'ngx-bootstrap/modal'; import { LoginModalComponent } from 'src/app/component/login-modal/login-modal.component';

/**
 * Page Community (démo publique, sans back-end) :
 * - profils réels présents dans les données (auteurs des recettes) et
 *   leurs recettes partagées ; aucun faux membre ;
 * - pas de prénom libre dans le chat : une conversation s'adresse à une
 *   vraie personne, via son profil, après demande de connexion approuvée ;
 * - en démo, la demande est simulée/étiquetée et le fil est un aperçu
 *   honnête verrouillé en attente d'approbation ; conversation privée et
 *   envoi de recettes réels viendront avec le back-end et les comptes ;
 * - les recettes locales sont signées par le profil local créé une fois.
 */
@Component({
  selector: 'app-community',
  templateUrl: './community.component.html',
  styleUrls: ['./community.component.scss'],
})
export class CommunityComponent implements OnInit {
  recipes: Recipe[] = [];
  filter = '';
  shownCount = 8;
  isLoading = true;
  commentDrafts: Record<number, string> = {};
  commentErrors: Record<number, string> = {};
  openComments: Record<number, boolean> = {};
  tab: 'chat' | 'recipes' = 'recipes';
  pendingRecipe: Recipe | null = null;
  /** Destinataire choisi explicitement pour la recette à partager. */
  recipientName = '';
  shareSent = false;    
  withName = '';
  private pendingShareSlug = '';

  constructor(
    private recipesService: RecipesService,
    public userService: UsersService,
    public converter: ConverterRecipesService,
    private route: ActivatedRoute,
    public language: LanguageService, private modalService: BsModalService
  ) {}

  imageSrc(recipe: Recipe): string { return optimizedRecipeImage(recipe?.imageUrl, 1000); }
  onImageError(event: Event): void { recipeImageFallback(event); }
  ngOnInit(): void {
    this.pendingShareSlug = this.route.snapshot.queryParamMap.get('share') || '';
    this.withName = this.route.snapshot.queryParamMap.get('with') || '';
    const authorParam = this.route.snapshot.queryParamMap.get('author') || '';
    if (authorParam) { this.tab = 'recipes'; this.filter = authorParam; }
    if (this.withName || this.pendingShareSlug) this.tab = 'chat';
    this.recipesService.getAllRecipes().subscribe((all) => {
      // Les recettes ajoutées depuis ce navigateur d'abord (id = Date.now()).
      this.recipes = [...all].sort((a, b) => Number(this.isLocal(b)) - Number(this.isLocal(a)));
      this.isLoading = false;
      if (this.pendingShareSlug) {
        this.pendingRecipe = this.recipes.find((r) => r.recipeSlug === this.pendingShareSlug) || null;
        // Aucun destinataire deviné : Arturo doit choisir à qui envoyer.
      }
    });
  }

  /**
   * Tous les profils : les 8 profils d'exemple (toujours affichés, même
   * avant chargement des recettes) + le profil local d'Arturo s'il existe.
   * Présence online/offline d'exemple, stable par profil, étiquetée démo :
   * aucun membre réel n'est connecté, vrai statut avec comptes/back-end.
   */
  get profiles(): { name: string; initials: string; count: number; isOwn: boolean; requested: boolean; attachedRecipe: string; color: string; isDemo: boolean; specialty: string; online: boolean }[] {
    const byName = new Map<string, number>();
    for (const r of this.recipes) byName.set(this.authorOf(r), (byName.get(this.authorOf(r)) || 0) + 1);
    const mine = storedAuthorName();
    const names = new Set<string>(DEMO_PROFILES.map((p) => p.name));
    for (const name of byName.keys()) names.add(name);
    if (mine) names.add(mine);
    return [...names].map((name) => {
      const demo = demoProfile(name);
      const isOwn = name === 'You' || (!!mine && mine.toLowerCase() === name.toLowerCase());
      return {
        name, count: byName.get(name) || 0, initials: authorInitials(name),
        color: authorColor(name), isDemo: !!demo, isOwn,
        specialty: demo?.specialty || (isOwn ? 'Your recipes from this browser' : 'Recipe creator'),
        // Profil local : présent dans ce navigateur. Exemples : état stable.
        online: isOwn ? true : !!demo?.online,
        requested: this.hasConnectRequest(name), attachedRecipe: this.attachedRecipeName(name),
      };
    }).sort((a, b) => Number(b.online) - Number(a.online) || Number(a.isOwn) - Number(b.isOwn) || a.name.localeCompare(b.name));
  }

  get withInitials(): string { return authorInitials(this.withName); }
  get withIsOwn(): boolean {
    const mine = storedAuthorName();
    return this.withName === 'You' || (!!mine && mine.toLowerCase() === this.withName.toLowerCase());
  }
  get withRequested(): boolean { return this.hasConnectRequest(this.withName); }

  private readRequests(): Record<string, { status: string; date: string; recipeSlug?: string; recipeName?: string }> {
    try { return JSON.parse(localStorage.getItem('chefcompass-connect-requests') || '{}'); } catch { return {}; }
  }
  private writeRequests(all: Record<string, unknown>): void {
    try { localStorage.setItem('chefcompass-connect-requests', JSON.stringify(all)); } catch { /* mémoire seulement */ }
  }
  hasConnectRequest(name: string): boolean { return !!this.readRequests()[name]; }
  attachedRecipeName(name: string): string {
    const slug = this.readRequests()[name]?.recipeSlug;
    if (!slug) return '';
    const r = this.recipes.find((x) => x.recipeSlug === slug);
    return r ? this.converter.getFormattedRecipeName(r.recipeName) : (this.readRequests()[name]?.recipeName || '');
  }
  get recipientRequested(): boolean { return !!this.recipientName && this.hasConnectRequest(this.recipientName); }
  get recipientProfile() { return this.profiles.find((p) => p.name === this.recipientName) || null; }
  /** Profils à qui on peut envoyer : tout le monde sauf soi-même. */
  get recipientChoices() { return this.profiles.filter((p) => !p.isOwn); }

  chooseRecipient(name: string): void { this.recipientName = name; this.shareSent = false;     }
  backToRecipientChoice(): void { this.recipientName = ''; this.shareSent = false;     }

  /** Envoie (démo locale) la demande de connexion AVEC la recette jointe. */
  sendRequestWithRecipe(): void {
    if (!this.recipientName || !this.pendingRecipe) return;
    const all = this.readRequests();
    all[this.recipientName] = {
      status: 'pending', date: new Date().toISOString(),
      recipeSlug: this.pendingRecipe.recipeSlug,
      recipeName: this.converter.getFormattedRecipeName(this.pendingRecipe.recipeName),
    };
    this.writeRequests(all);
    this.shareSent = true;
  }
  cancelRequest(name: string): void {
    const all = this.readRequests(); delete all[name]; this.writeRequests(all);
    if (name === this.recipientName) this.shareSent = false;    
  }

  openConversation(name: string): void { this.withName = name; this.tab = 'chat'; }



  isLocal(recipe: Recipe): boolean {
    return recipe.id > 1_000_000_000_000 || this.userService.isCreateRecipe(recipe.id);
  }

  authorOf(recipe: Recipe): string {
    return recipeAuthor(recipe);
  }

  initialsOf(recipe: Recipe): string {
    return authorInitials(this.authorOf(recipe));
  }
  colorOf(recipe: Recipe): string { return authorColor(this.authorOf(recipe)); }
  isDemoAuthor(recipe: Recipe): boolean { return isDemoProfileName(this.authorOf(recipe)); }
  get withColor(): string { return authorColor(this.withName); }
  get withOnline(): boolean { return this.withIsOwn ? true : !!demoProfile(this.withName)?.online; }
  get withSpecialty(): string { return demoProfile(this.withName)?.specialty || ''; }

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

  get pagedRecipes(): Recipe[] { return this.visibleRecipes.slice(0, this.shownCount); }
  showMore(): void { this.shownCount += 8; }
  onFilterChange(): void { this.shownCount = 8; }
  backToTop(): void { window.scrollTo({ top: 0, behavior: 'smooth' }); }

  get localCount(): number {
    return this.recipes.filter((r) => this.isLocal(r)).length;
  }

  get countryCount(): number {
    return new Set(this.recipes.map((r) => r.country?.countryName).filter(Boolean)).size;
  }

  get commentCount(): number {
    return this.userService.localCommentCount();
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
  openLogin(): void { this.modalService.show(LoginModalComponent); }  get isGuest(): boolean { return !localStorage.getItem('chefcompass-account-email'); }}
