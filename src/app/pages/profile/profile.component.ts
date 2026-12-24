import { Component, OnDestroy, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { RecipesService, recipeAuthor, authorInitials, storedAuthorName, demoProfile, authorColor, optimizedRecipeImage, recipeImageFallback } from 'src/app/services/recipes/recipes.service';
import { UsersService } from 'src/app/services/users/users.service';
import { ConverterRecipesService } from 'src/app/services/converter/converter-recipes.service';
import { Recipe } from 'src/app/models/modelRecipe/recipe.model';
import { faStar } from '@fortawesome/free-regular-svg-icons';
import { faStar as faStarSolid } from '@fortawesome/free-solid-svg-icons'; import { LoginModalService } from 'src/app/services/login-modal/login-modal.service';
import { ApiError, ApiService } from 'src/app/services/api/api.service';
import { OverlayScrollHandle, OverlayScrollService } from 'src/app/services/overlay-scroll/overlay-scroll.service';
import { AuthUserService } from 'src/app/services/auth-user/auth-user.service';

interface ConnectRequest { status: 'pending'; date: string; recipeSlug?: string; recipeName?: string; }

/**
 * Page profil d'un créateur, branchée API :
 * - profil approuvé réel (GET /community/profiles) : bio, spécialités,
 *   photo, et « Connect » envoie une vraie demande
 *   (POST /conversations/requests), annulable via DELETE /friends/:id ;
 * - profil d'exemple démo étiqueté : demande simulée locale, jamais un
 *   faux envoi ; API injoignable = fallback démo étiqueté ;
 * - mon profil connecté : statut pending/approved réel, édition via
 *   /mon-profil (API) ; sans compte, profil local démo de ce navigateur.
 */
@Component({
  selector: 'app-profile',
  templateUrl: './profile.component.html',
  styleUrls: ['./profile.component.scss'],
})
export class ProfileComponent implements OnInit, OnDestroy {
  name = '';
  recipes: Recipe[] = [];
  isLoading = true;
  request: ConnectRequest | null = null;
  faStar = faStar;
  faStarSolid = faStarSolid;
  allRecipes: Recipe[] = [];
  confirmDeleteId: number | null = null;   showGuestGate = false;    
  editingProfile = false;
  editName = ''; editSpecialty = ''; editPhoto = ''; editPhotoName = '';
  profileSaved = false;
  /** Profil approuvé réel résolu via l'API, si ce nom y correspond. */
  apiProfile: any = null;
  apiState: 'loading' | 'api' | 'demo' = 'loading';
  conversation: any = null;
  ownPendingPhoto = '';
  contactError = '';
  contactBusy = false;
  private guestGateOverlay: OverlayScrollHandle | null = null;
  private guestGateOpener: HTMLElement | null = null;
  private confirmOverlay: OverlayScrollHandle | null = null;
  private editOverlay: OverlayScrollHandle | null = null;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private recipesService: RecipesService,
    public userService: UsersService,
    public converter: ConverterRecipesService, private loginModal: LoginModalService, public api: ApiService, private overlayScroll: OverlayScrollService, private auth: AuthUserService
  ) {}

  imageSrc(recipe: Recipe): string { return optimizedRecipeImage(recipe?.imageUrl, 1000); }
  thumbSrc(recipe: Recipe): string { return optimizedRecipeImage(recipe?.imageUrl, 400); }
  onImageError(event: Event): void { recipeImageFallback(event); }
  ngOnInit(): void {
    this.name = decodeURIComponent(this.route.snapshot.paramMap.get('name') || '');
    this.request = this.readRequests()[this.name] || null;
    this.recipesService.getAllRecipes().subscribe((all) => {
      this.allRecipes = all;
      this.recipes = all.filter((r) => recipeAuthor(r).toLowerCase() === this.name.toLowerCase()
        || (!!this.api.currentUser?.id && String(r.ownerId || '') === String(this.api.currentUser.id) && this.isOwnProfile));
      this.mergeOwnRecipes();
      this.isLoading = false;
    });
    void this.loadApiProfile();
    void this.loadRealSentRequests();
  }

  async loadApiProfile(): Promise<void> {
    try {
      if (this.api.hasToken) {
        try {
          const state = await this.auth.validateSessionOnLoad();
          if (state !== 'valid') throw new ApiError(401, { error: 'session-ended' });
          const me = await this.api.profile();
          this.ownPendingPhoto = me.pendingPhoto || '';
          this.api.updateSessionUser({ id: me.id, email: me.email, firstName: me.firstName, lastName: me.lastName, role: me.role, moderationStatus: me.moderationStatus, photo: me.photo ?? null, bio: me.bio || '', specialties: me.specialties || [] });
          try { localStorage.removeItem('chefcompass-local-profile'); } catch {}
          const myName = [me.firstName, me.lastName].filter(Boolean).join(' ').trim();
          if (myName.toLowerCase() === this.name.toLowerCase() || String(me.firstName || '').toLowerCase() === this.name.toLowerCase()) {
            await this.loadOwnRecipes();
          }
        } catch (e) {
          if ((e as ApiError)?.status === 401) this.api.clearSession();
        }
      }
      const profiles = await this.api.communityProfiles();
      this.apiState = 'api';
      const list = Array.isArray(profiles) ? profiles : [];
      const me: any = this.api.currentUser;
      if (me?.id && me.moderationStatus === 'approved' && !list.some((x: any) => String(x.id) === String(me.id))) list.push(me);
      this.apiProfile = list.find((profile: any) =>
        [profile.firstName, profile.lastName].filter(Boolean).join(' ').trim().toLowerCase() === this.name.toLowerCase() ||
        String(profile.firstName || '').toLowerCase() === this.name.toLowerCase()) || null;
      if (this.apiProfile) {
        this.recipes = this.allRecipes.filter((r) =>
          String(r.ownerId || '') === String(this.apiProfile.id) || recipeAuthor(r).toLowerCase() === this.name.toLowerCase());
        if (this.isOwnProfile && !this.ownRecipesLoaded) await this.loadOwnRecipes();
        this.mergeOwnRecipes();
      }
    } catch {
      this.apiState = 'demo';
      this.apiProfile = null;
    }
    await this.loadConversation();
  }
  /** Propriétaire : toutes tes recettes, publiées ET en attente/refusées,
   *  compteur réel — la liste publique seule ne montre que les approuvées. */
  ownApiRecipes: Recipe[] = [];
  ownRecipesLoaded = false;
  async loadOwnRecipes(): Promise<void> {
    try {
      const list = await this.api.myRecipes();
      this.ownApiRecipes = (Array.isArray(list) ? list : []).map((r: any) => this.recipesService.normalizeApiRecipe(r));
      this.ownRecipesLoaded = true;
      this.mergeOwnRecipes();
    } catch { /* la liste publique reste affichée */ }
  }
  private mergeOwnRecipes(): void {
    // Liste propriétaire autoritaire : publiées + en attente + refusées.
    // Elle remplace le filtre public par nom, qui donnait un faux 0 quand
    // la seule recette attendait encore l'approbation de sa photo.
    if (!this.ownRecipesLoaded) return;
    this.recipes = [...this.ownApiRecipes];
  }
  get displayRecipes(): Recipe[] { return this.ownRecipesLoaded ? this.ownApiRecipes : this.recipes; }
  get recipeCount(): number { return this.displayRecipes.length; }
  recipeStatus(recipe: Recipe): string {
    return recipe.moderationStatus === 'approved' ? 'Published'
      : recipe.moderationStatus === 'rejected' ? 'Refused after checking'
      : 'Waiting for photo approval';
  }
  async loadConversation(): Promise<void> {
    this.conversation = null;
    if (!this.api.hasToken || !this.apiProfile) return;
    try {
      const list = await this.api.conversations();
      const myId = this.api.currentUser?.id || '';
      this.conversation = (Array.isArray(list) ? list : []).find((c: any) =>
        (c.from === myId && String(c.to) === String(this.apiProfile.id)) ||
        (c.to === myId && String(c.from) === String(this.apiProfile.id))) || null;
    } catch { this.conversation = null; }
  }
  get isRealProfile(): boolean { return !!this.apiProfile; }
  get realSpecialty(): string { return (this.apiProfile?.specialties || []).join(', '); }
  get realBio(): string { return this.apiProfile?.bio || ''; }
  get ownBioValid(): boolean { return String(this.api.currentUser?.bio || '').trim().length >= 30; }
  get myStatus(): string { return this.api.currentUser?.moderationStatus || ''; }
  get isLoggedIn(): boolean { return this.auth.isLoggedIn(); }
  get isCheckingSession(): boolean { return this.auth.isCheckingSession; }
  logout(): void { this.auth.logout(); this.router.navigate(['/']); }
  get initials(): string { return authorInitials(this.name); }
  get isDemoProfile(): boolean { return !!demoProfile(this.name); }
  get specialty(): string { return this.realSpecialty || demoProfile(this.name)?.specialty || ''; }
  /** Présence d'exemple stable (démo), vrai statut avec comptes/back-end. */
  get online(): boolean { return this.isOwnProfile ? true : !!demoProfile(this.name)?.online; }
  get avatarColor(): string { return authorColor(this.name); }
  get isOwnProfile(): boolean {
    // Source de vérité : session serveur validée uniquement. Un nom/photo
    // restés dans le navigateur ne créent jamais un « Mon profil » fantôme.
    if (!this.isLoggedIn || !this.api.currentUser?.id) return false;
    if (this.apiProfile) return String(this.apiProfile.id) === String(this.api.currentUser.id);
    const realName = [this.api.currentUser.firstName, this.api.currentUser.lastName].filter(Boolean).join(' ').trim();
    return !!realName && realName.toLowerCase() === this.name.toLowerCase();
  }
  get isGuestOwnName(): boolean {
    if (this.isLoggedIn || this.isCheckingSession) return false;
    const mine = storedAuthorName();
    return this.name === 'You' || (!!mine && mine.toLowerCase() === this.name.toLowerCase());
  }
  get photo(): string { return this.apiProfile?.photo || this.recipes.find((r) => r.authorPhoto)?.authorPhoto || ''; }

  /** Mon profil : favoris, demandes envoyées, modification du profil local.
   *  500 favoris : jamais tout le DOM d'un coup — recherche instantanée
   *  (titre/auteur, accents ignorés) + lots de 12 puis 24, compteur réel. */
  get myFavorites(): Recipe[] { return this.allRecipes.filter((r) => this.userService.isActive(r.id)); }
  favQuery = '';
  favShown = 12;
  private norm(v: string): string { return String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); }
  get filteredFavorites(): Recipe[] {
    const q = this.norm(this.favQuery).trim();
    const list = this.myFavorites;
    if (!q) return list;
    return list.filter((r) => this.norm(`${r.recipeName} ${r.author || ''}`).includes(q));
  }
  get pagedFavorites(): Recipe[] { return this.filteredFavorites.slice(0, this.favShown); }
  get favRemaining(): number { return Math.max(0, this.filteredFavorites.length - this.favShown); }
  onFavQuery(value: string): void { this.favQuery = value; this.favShown = 12; }
  /** X sur un favori : confirmation inline avant retrait réel. */
  confirmRemoveFavoriteId: number | null = null;
  askRemoveFavorite(recipe: Recipe, event: Event): void {
    event.preventDefault(); event.stopPropagation();
    this.confirmRemoveFavoriteId = recipe.id;
  }
  cancelRemoveFavorite(): void { this.confirmRemoveFavoriteId = null; }
  confirmRemoveFavorite(recipe: Recipe): void {
    if (this.userService.isActive(recipe.id)) this.userService.addFavorite(recipe.id);
    this.confirmRemoveFavoriteId = null;
  }
  showMoreFavorites(): void { this.favShown += 24; }
  trackRecipe(_i: number, r: Recipe): string { return String(r.recipeSlug || r.id); }
  /** Mes recettes partagées : même principe, lots de 12. */
  sharedShown = 12;
  get pagedDisplayRecipes(): Recipe[] { return this.displayRecipes.slice(0, this.sharedShown); }
  get sharedRemaining(): number { return Math.max(0, this.displayRecipes.length - this.sharedShown); }
  showMoreShared(): void { this.sharedShown += 24; }
  get sentRequests(): { name: string; recipeName: string }[] {
    return Object.entries(this.readRequests()).map(([name, r]) => ({ name, recipeName: r.recipeName || '' }));
  }
  /** Demandes réelles envoyées (API), pour mon profil connecté. */
  realSentRequests: { name: string; status: string }[] = [];
  async loadRealSentRequests(): Promise<void> {
    if (!this.api.hasToken) { this.realSentRequests = []; return; }
    try {
      const [list, profiles] = await Promise.all([this.api.conversations(), this.api.communityProfiles()]);
      const myId = this.api.currentUser?.id || '';
      const nameById = new Map<string, string>((Array.isArray(profiles) ? profiles : []).map((profile: any) => [
        String(profile.id), [profile.firstName, profile.lastName].filter(Boolean).join(' ').trim(),
      ]));
      this.realSentRequests = (Array.isArray(list) ? list : [])
        .filter((c: any) => !c.adminDirect && c.from === myId)
        .map((c: any) => ({ name: nameById.get(String(c.to)) || 'Approved member', status: c.status || 'pending' }));
    } catch { this.realSentRequests = []; }
  }
  cancelSentRequest(name: string): void {
    const all = this.readRequests(); delete all[name];
    try { localStorage.setItem('chefcompass-connect-requests', JSON.stringify(all)); } catch {}
  }
  private localProfile(): { name: string; specialty: string; photo: string } {
    try { return JSON.parse(localStorage.getItem('chefcompass-local-profile') || '{}'); } catch { return { name: '', specialty: '', photo: '' }; }
  }
  get ownSpecialty(): string { return this.isLoggedIn ? (this.api.currentUser?.specialties || []).join(', ') : ''; }
  get ownPhoto(): string { return this.isLoggedIn ? (this.api.currentUser?.photo || this.ownPendingPhoto || this.photo) : this.photo; }
  startEditProfile(): void {
    this.editOverlay = this.overlayScroll.acquire();
    const lp = this.localProfile();
    this.editName = lp.name || this.name; this.editSpecialty = lp.specialty || ''; this.editPhoto = lp.photo || '';
    this.editingProfile = true; this.profileSaved = false;
  }
  profilePhotoError = '';
  /** Caméra ou galerie : JPG/PNG/WebP, 5 Mo max, compression 400 px. */
  onProfilePhotoFile(file: File): void {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
      this.profilePhotoError = 'Photo refused: JPG, PNG or WebP, 5 MB maximum.';
      return;
    }
    this.editPhotoName = file.name;
    this.profilePhotoError = '';
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        if (img.width < 200 || img.height < 200) { this.profilePhotoError = 'Photo refused: too small, 200×200 pixels minimum.'; return; }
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
    this.editOverlay?.release(name.toLowerCase() === this.name.toLowerCase()); this.editOverlay = null;
    if (name.toLowerCase() !== this.name.toLowerCase()) this.router.navigate(['/profile', name]);
    else this.name = name;
  }
  /** Modifier/supprimer : seulement tes recettes locales, jamais celles des exemples. */
  isMine(recipe: Recipe): boolean { return this.isOwnProfile && this.recipesService.isLocalRecipe(recipe.id); }
  askDelete(recipe: Recipe): void {
    this.confirmOverlay = this.overlayScroll.acquire();
    this.confirmDeleteId = recipe.id;
  }
  cancelDelete(): void {
    this.confirmDeleteId = null;
    this.confirmOverlay?.release(true);
    this.confirmOverlay = null;
  }
  deleteMine(recipe: Recipe): void {
    if (this.recipesService.deleteLocalRecipe(recipe.id)) this.userService.forgetRecipe(recipe.id);
    this.confirmDeleteId = null;
    this.confirmOverlay?.release(false);
    this.confirmOverlay = null;
  }

  private readRequests(): Record<string, ConnectRequest> {
    try { return JSON.parse(localStorage.getItem('chefcompass-connect-requests') || '{}'); } catch { return {}; }
  }

  confirmBlock = false;
  blockedDone = false;
  async blockThisMember(): Promise<void> {
    if (!this.isRealProfile || this.contactBusy) return;
    this.contactBusy = true; this.contactError = '';
    try {
      await this.api.blockUser(String(this.apiProfile.id));
      this.blockedDone = true; this.confirmBlock = false; this.conversation = null;
    } catch { this.contactError = 'This member was not blocked. Please try again.'; }
    finally { this.contactBusy = false; }
  }

  async sendConnectRequest(): Promise<void> {
    this.contactError = '';
    if (this.isRealProfile) {
      if (this.isGuest) { localStorage.setItem('chefcompass-pending-chat', this.name); this.openGuestGate(); return; }
      if (this.contactBusy) return;
      this.contactBusy = true;
      try {
        this.conversation = await this.api.requestConversation(String(this.apiProfile.id));
      } catch (e) {
        const err = e as ApiError;
        this.contactError = err?.status === 403
          ? 'Your profile is awaiting approval: conversation requests are blocked until an administrator approves it. Nothing was sent.'
          : 'Nothing has been sent. Please try again.';
      } finally { this.contactBusy = false; }
      return;
    }
    if (this.isGuest) { localStorage.setItem('chefcompass-pending-chat', this.name); this.openGuestGate(); return; }
    this.request = { status: 'pending', date: new Date().toISOString() };
    const all = this.readRequests();
    all[this.name] = this.request;
    try { localStorage.setItem('chefcompass-connect-requests', JSON.stringify(all)); } catch { /* mémoire seulement */ }
  }

  async cancelConnectRequest(): Promise<void> {
    this.contactError = '';
    if (this.isRealProfile) {
      if (this.contactBusy) return;
      this.contactBusy = true;
      try {
        await this.api.deleteFriend(String(this.apiProfile.id));
        this.conversation = null;
      } catch {
        this.contactError = 'The request was not cancelled. Please try again.';
      } finally { this.contactBusy = false; }
      return;
    }
    this.request = null;
    const all = this.readRequests();
    delete all[this.name];
    try { localStorage.setItem('chefcompass-connect-requests', JSON.stringify(all)); } catch { /* mémoire seulement */ }
  }

  private openGuestGate(): void {
    this.guestGateOpener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    this.guestGateOverlay = this.overlayScroll.acquire({ lockPage: true, opener: this.guestGateOpener });
    this.showGuestGate = true;
  }
  closeGuestGate(): void {
    this.showGuestGate = false;
    this.guestGateOverlay?.release(true);
    this.guestGateOverlay = null;
  }
  cancelEditProfile(): void {
    this.editingProfile = false;
    this.editOverlay?.release(true);
    this.editOverlay = null;
  }
  ngOnDestroy(): void {
    this.guestGateOverlay?.release(false);
    this.confirmOverlay?.release(false);
    this.editOverlay?.release(false);
  }
  openLogin(mode: 'login' | 'signup'): void {
    localStorage.setItem('chefcompass-pending-chat', this.name);
    // Ouvrir login avant de fermer guest-gate : la capture scroll/focus
    // d'origine est conservée dans la pile partagée, sans saut intermédiaire.
    this.loginModal.open({ mode }, this.guestGateOpener);
    this.showGuestGate = false;
    this.guestGateOverlay?.release(false);
    this.guestGateOverlay = null;
  }
  get ownRecipes(): Recipe[] { return this.recipes; }  get isGuest(): boolean { return !this.isLoggedIn && !this.isCheckingSession; }}
