import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { RecipesService, recipeAuthor, authorInitials, storedAuthorName, demoProfile, authorColor, optimizedRecipeImage, recipeImageFallback } from 'src/app/services/recipies/recipes.service';
import { UsersService } from 'src/app/services/users/users.service';
import { ConverterRecipesService } from 'src/app/services/converter/converter-recipes.service';
import { Recipe } from 'src/app/models/modelRecipe/recipe.model';
import { faStar } from '@fortawesome/free-regular-svg-icons';
import { faStar as faStarSolid } from '@fortawesome/free-solid-svg-icons'; import { BsModalService } from 'ngx-bootstrap/modal'; import { LoginModalComponent } from 'src/app/component/login-modal/login-modal.component';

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
  allRecipes: Recipe[] = [];
  confirmDeleteId: number | null = null;   showGuestGate = false;    
  editingProfile = false;
  editName = ''; editSpecialty = ''; editPhoto = '';
  profileSaved = false;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private recipesService: RecipesService,
    public userService: UsersService,
    public converter: ConverterRecipesService, private modalService: BsModalService
  ) {}

  imageSrc(recipe: Recipe): string { return optimizedRecipeImage(recipe?.imageUrl, 1000); }
  onImageError(event: Event): void { recipeImageFallback(event); }
  ngOnInit(): void {
    this.name = decodeURIComponent(this.route.snapshot.paramMap.get('name') || '');
    this.request = this.readRequests()[this.name] || null;
    this.recipesService.getAllRecipes().subscribe((all) => {
      this.allRecipes = all;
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

  /** Mon profil : favoris, demandes envoyées, modification du profil local. */
  get myFavorites(): Recipe[] { return this.allRecipes.filter((r) => this.userService.isActive(r.id)); }
  get sentRequests(): { name: string; recipeName: string }[] {
    return Object.entries(this.readRequests()).map(([name, r]) => ({ name, recipeName: r.recipeName || '' }));
  }
  cancelSentRequest(name: string): void {
    const all = this.readRequests(); delete all[name];
    try { localStorage.setItem('chefcompass-connect-requests', JSON.stringify(all)); } catch {}
  }
  private localProfile(): { name: string; specialty: string; photo: string } {
    try { return JSON.parse(localStorage.getItem('chefcompass-local-profile') || '{}'); } catch { return { name: '', specialty: '', photo: '' }; }
  }
  get ownSpecialty(): string { return this.localProfile().specialty || ''; }
  get ownPhoto(): string { return this.localProfile().photo || this.photo; }
  startEditProfile(): void {
    const lp = this.localProfile();
    this.editName = lp.name || this.name; this.editSpecialty = lp.specialty || ''; this.editPhoto = lp.photo || '';
    this.editingProfile = true; this.profileSaved = false;
  }
  onProfilePhoto(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const scale = Math.min(1, 400 / Math.max(img.width, img.height));
        canvas.width = Math.round(img.width * scale); canvas.height = Math.round(img.height * scale);
        canvas.getContext('2d')?.drawImage(img, 0, 0, canvas.width, canvas.height);
        this.editPhoto = canvas.toDataURL('image/jpeg', 0.82);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  }
  saveProfile(): void {
    const name = this.editName.trim().slice(0, 30);
    if (!name) return;
    try {
      localStorage.setItem('chefcompass-local-profile', JSON.stringify({ name, specialty: this.editSpecialty.trim(), photo: this.editPhoto }));
      localStorage.setItem('chefcompass-chat-name', name);
    } catch { /* stockage plein : profil non enregistré */ return; }
    this.recipesService.updateLocalAuthor(name, this.editPhoto);
    this.editingProfile = false; this.profileSaved = true;
    if (name.toLowerCase() !== this.name.toLowerCase()) this.router.navigate(['/profile', name]);
    else this.name = name;
  }
  /** Modifier/supprimer : seulement tes recettes locales, jamais celles des exemples. */
  isMine(recipe: Recipe): boolean { return this.isOwnProfile && this.recipesService.isLocalRecipe(recipe.id); }
  deleteMine(recipe: Recipe): void {
    if (this.recipesService.deleteLocalRecipe(recipe.id)) this.userService.forgetRecipe(recipe.id);
    this.confirmDeleteId = null;
  }

  private readRequests(): Record<string, ConnectRequest> {
    try { return JSON.parse(localStorage.getItem('chefcompass-connect-requests') || '{}'); } catch { return {}; }
  }

  sendConnectRequest(): void { if (this.isGuest) { localStorage.setItem('chefcompass-pending-chat', this.name); this.showGuestGate = true; return; }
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

  openLogin(mode: 'login' | 'signup'): void {
    localStorage.setItem('chefcompass-pending-chat', this.name);
    this.showGuestGate = false;
    this.modalService.show(LoginModalComponent, { initialState: { mode } });
  }
  get ownRecipes(): Recipe[] { return this.recipes; }  get isGuest(): boolean { return !localStorage.getItem('chefcompass-account-email'); }}
