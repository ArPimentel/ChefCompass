import { Component, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { RecipesService, recipeAuthor, authorInitials, storedAuthorName, authorColor, isDemoProfileName, DEMO_PROFILES, demoProfile, optimizedRecipeImage, recipeImageFallback } from 'src/app/services/recipes/recipes.service';
import { UsersService, DemoComment } from 'src/app/services/users/users.service';
import { ConverterRecipesService } from 'src/app/services/converter/converter-recipes.service';
import { Recipe } from 'src/app/models/modelRecipe/recipe.model';
import { LanguageService } from '../../services/language/language.service'; import { LoginModalService } from 'src/app/services/login-modal/login-modal.service';
import { OverlayScrollHandle, OverlayScrollService } from 'src/app/services/overlay-scroll/overlay-scroll.service';
import { ApiError, ApiService } from 'src/app/services/api/api.service';

/**
 * Page Community branchée API :
 * - profils approuvés réels (GET /community/profiles) affichés en premier ;
 * - profils d'exemple démo toujours étiquetés « Demo profile », et seuls
 *   affichés comme fallback si l'API est injoignable ;
 * - demande de conversation réelle (POST /conversations/requests ou
 *   /conversations/share-recipe) vers un profil approuvé, avec jeton ;
 *   vers un profil démo, demande simulée locale étiquetée, jamais un
 *   faux envoi. Demandes entrantes approuvables (approve/reject API).
 * - pas de messagerie privée dans le backend : le fil reste un état de
 *   demande honnête, le composer reste verrouillé.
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
  private commentOverlays: Record<number, OverlayScrollHandle> = {};
  tab: 'chat' | 'recipes' = 'recipes';
  pendingRecipe: Recipe | null = null;
  /** Destinataire choisi explicitement pour la recette à partager. */
  recipientName = '';
  shareSent = false;    
  withName = '';
  private pendingShareSlug = '';
  /** Profils approuvés renvoyés par l'API (vide si aucun / injoignable). */
  apiProfiles: any[] = [];
  apiProfilesState: 'loading' | 'api' | 'demo' = 'loading';
  conversationsList: any[] = [];
  contactError = '';
  contactBusy = false;
  recipientFilter = '';

  constructor(
    private recipesService: RecipesService,
    public userService: UsersService,
    public converter: ConverterRecipesService,
    private route: ActivatedRoute,
    public language: LanguageService, private loginModal: LoginModalService, private api: ApiService, private overlayScroll: OverlayScrollService
  ) {}

  imageSrc(recipe: Recipe): string { return optimizedRecipeImage(recipe?.imageUrl, 1000); }
  onImageError(event: Event): void { recipeImageFallback(event); }
  ngOnInit(): void {
    this.pendingShareSlug = this.route.snapshot.queryParamMap.get('share') || '';
    this.withName = this.route.snapshot.queryParamMap.get('with') || '';
    const authorParam = this.route.snapshot.queryParamMap.get('author') || '';
    if (authorParam) { this.tab = 'recipes'; this.filter = authorParam; }
    if (this.withName || this.pendingShareSlug) this.tab = 'chat';
    void this.loadApiCommunity();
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

  async loadApiCommunity(): Promise<void> {
    try {
      if (this.api.hasToken) {
        try {
          await this.api.session();
          const me = await this.api.profile();
          this.api.updateSessionUser({ id: me.id, email: me.email, firstName: me.firstName, lastName: me.lastName, role: me.role, moderationStatus: me.moderationStatus, photo: me.photo ?? null, bio: me.bio || '', specialties: me.specialties || [] });
          try { localStorage.removeItem('chefcompass-local-profile'); } catch {}
        } catch (e) { if ((e as ApiError)?.status === 401) this.api.clearSession(); }
      }
      const profiles = await this.api.communityProfiles();
      this.apiProfiles = Array.isArray(profiles) ? profiles : [];
      const me: any = this.api.currentUser;
      if (me?.id && me.moderationStatus === 'approved' && !this.apiProfiles.some((x: any) => String(x.id) === String(me.id))) this.apiProfiles = [me, ...this.apiProfiles];
      this.apiProfilesState = 'api';
    } catch {
      this.apiProfiles = [];
      this.apiProfilesState = 'demo';
    }
    await this.loadConversations();
  }
  async loadConversations(): Promise<void> {
    if (!this.api.hasToken) { this.conversationsList = []; return; }
    try {
      const list = await this.api.conversations();
      this.conversationsList = Array.isArray(list) ? list : [];
    } catch { this.conversationsList = []; }
  }
  get myId(): string { return this.api.currentUser?.id || ''; }
  get myStatus(): string { return this.api.currentUser?.moderationStatus || ''; }
  conversationWith(userId: string): any | null {
    if (!userId || !this.myId) return null;
    return this.conversationsList.find((c) =>
      (c.from === this.myId && c.to === userId) || (c.to === this.myId && c.from === userId)) || null;
  }
  /** Demandes entrantes en attente, à approuver/refuser via l'API. */
  get incomingRequests(): { id: string; name: string; recipeName: string }[] {
    return this.conversationsList
      .filter((c) => c.to === this.myId && c.status === 'pending')
      .map((c) => {
        const sender = this.apiProfiles.find((profile) => String(profile.id) === String(c.from));
        const name = sender ? [sender.firstName, sender.lastName].filter(Boolean).join(' ').trim() : 'Approved member';
        const recipe = c.recipeId ? this.recipes.find((r) => (r.apiId || String(r.id)) === String(c.recipeId)) : null;
        return { id: String(c.id), name, recipeName: recipe ? this.converter.getFormattedRecipeName(recipe.recipeName) : '' };
      });
  }
  async decideIncoming(id: string, approve: boolean): Promise<void> {
    if (this.contactBusy) return;
    this.contactBusy = true; this.contactError = '';
    try {
      if (approve) await this.api.approveConversation(id);
      else await this.api.rejectConversation(id);
      await this.loadConversations();
    } catch {
      this.contactError = 'The API did not answer: the request was not changed. Try again.';
    } finally { this.contactBusy = false; }
  }

  /**
   * Tous les profils : les 8 profils d'exemple (toujours affichés, même
   * avant chargement des recettes) + le profil local d'Arturo s'il existe.
   * Présence online/offline d'exemple, stable par profil, étiquetée démo :
   * aucun membre réel n'est connecté, vrai statut avec comptes/back-end.
   */
  get profiles(): { id: string; name: string; initials: string; count: number; isOwn: boolean; requested: boolean; requestStatus: string; attachedRecipe: string; color: string; isDemo: boolean; specialty: string; online: boolean; photo: string; bio: string }[] {
    const byName = new Map<string, number>();
    for (const r of this.recipes) byName.set(this.authorOf(r), (byName.get(this.authorOf(r)) || 0) + 1);
    const mine = storedAuthorName();
    // 1) Profils approuvés réels de l'API, en premier.
    const real = this.apiProfiles.map((profile) => {
      const name = [profile.firstName, profile.lastName].filter(Boolean).join(' ').trim() || 'Approved member';
      const id = String(profile.id || '');
      const conversation = this.conversationWith(id);
      return {
        id, name, initials: authorInitials(name),
        count: this.recipes.filter((r) => String(r.ownerId || '') === id).length || byName.get(name) || 0,
        color: authorColor(name), isDemo: false, isOwn: !!id && id === this.myId,
        specialty: (profile.specialties || []).join(', ') || 'Approved profile',
        online: false, photo: profile.photo || '', bio: profile.bio || '',
        requested: !!conversation && conversation.status !== 'rejected',
        requestStatus: conversation?.status || '',
        attachedRecipe: conversation?.recipeId
          ? (this.recipes.find((r) => (r.apiId || String(r.id)) === String(conversation.recipeId))
              ? this.converter.getFormattedRecipeName(this.recipes.find((r) => (r.apiId || String(r.id)) === String(conversation.recipeId))!.recipeName)
              : '')
          : '',
      };
    });
    const realNames = new Set(real.map((profile) => profile.name.toLowerCase()));
    // 2) Profils d'exemple démo étiquetés (fallback / illustration).
    const names = new Set<string>(DEMO_PROFILES.map((profile) => profile.name));
    for (const name of byName.keys()) names.add(name);
    if (mine && !this.api.hasToken) names.add(mine);
    const demo = [...names]
      .filter((name) => !realNames.has(name.toLowerCase()))
      .map((name) => {
        const demoProfileEntry = demoProfile(name);
        const isOwn = name === 'You' || (!!mine && mine.toLowerCase() === name.toLowerCase() && !this.api.hasToken);
        return {
          id: '', name, count: byName.get(name) || 0, initials: authorInitials(name),
          color: authorColor(name), isDemo: !!demoProfileEntry, isOwn,
          specialty: demoProfileEntry?.specialty || (isOwn ? 'Your recipes from this browser' : 'Recipe creator'),
          online: isOwn ? true : !!demoProfileEntry?.online, photo: '', bio: '',
          requested: this.hasConnectRequest(name), requestStatus: this.hasConnectRequest(name) ? 'pending' : '',
          attachedRecipe: this.attachedRecipeName(name),
        };
      });
    // 3) Mon profil en attente de validation : visible pour moi, pas public.
    const pendingOwn = this.api.hasToken && this.myStatus === 'pending' && mine && !realNames.has(mine.toLowerCase())
      ? [{
          id: this.myId, name: mine, initials: authorInitials(mine), count: byName.get(mine) || 0,
          color: authorColor(mine), isDemo: false, isOwn: true,
          specialty: 'Profile awaiting approval', online: false, photo: '', bio: '',
          requested: false, requestStatus: '', attachedRecipe: '',
        }]
      : [];
    return [...real, ...pendingOwn, ...demo]
      .sort((a, b) => Number(a.isDemo) - Number(b.isDemo) || Number(a.isOwn) - Number(b.isOwn) || a.name.localeCompare(b.name));
  }

  get withInitials(): string { return authorInitials(this.withName); }
  get withIsOwn(): boolean {
    if (this.withPerson) return this.withPerson.isOwn;
    const mine = storedAuthorName();
    return this.withName === 'You' || (!!mine && mine.toLowerCase() === this.withName.toLowerCase());
  }
  get withRequested(): boolean { return this.hasConnectRequest(this.withName); }
  get withPerson() { return this.profiles.find((profile) => profile.name === this.withName) || null; }
  get withIsReal(): boolean { return !!this.withPerson?.id && !this.withPerson?.isDemo; }
  get withStatus(): string { return this.withPerson?.requestStatus || ''; }

  private readRequests(): Record<string, { status: string; date: string; recipeSlug?: string; recipeName?: string }> {
    try { return JSON.parse(localStorage.getItem('chefcompass-connect-requests') || '{}'); } catch { return {}; }
  }
  private writeRequests(all: Record<string, unknown>): void {
    try { localStorage.setItem('chefcompass-connect-requests', JSON.stringify(all)); } catch { /* mémoire seulement */ }
  }
  hasConnectRequest(name: string): boolean {
    const real = this.apiProfiles.find((profile) =>
      [profile.firstName, profile.lastName].filter(Boolean).join(' ').trim().toLowerCase() === (name || '').toLowerCase());
    if (real) {
      const conversation = this.conversationWith(String(real.id));
      return !!conversation && conversation.status !== 'rejected';
    }
    return !!this.readRequests()[name];
  }
  attachedRecipeName(name: string): string {
    const slug = this.readRequests()[name]?.recipeSlug;
    if (!slug) return '';
    const r = this.recipes.find((x) => x.recipeSlug === slug);
    return r ? this.converter.getFormattedRecipeName(r.recipeName) : (this.readRequests()[name]?.recipeName || '');
  }
  get recipientRequested(): boolean { return !!this.recipientName && this.hasConnectRequest(this.recipientName); }
  get recipientProfile() { return this.profiles.find((p) => p.name === this.recipientName) || null; }
  /** Profils à qui on peut envoyer : tout le monde sauf soi-même. */
  get recipientSearchIsSelf() { const q=this.recipientFilter.trim().toLowerCase(); return !!q && this.profiles.some(p=>p.isOwn && p.name.toLowerCase().includes(q)); }
  get recipientChoices() { const q = this.recipientFilter.trim().toLowerCase(); return this.profiles.filter((p) => !p.isOwn && (!q || p.name.toLowerCase().includes(q))); }

  chooseRecipient(name: string): void { this.recipientName = name; this.shareSent = false;     }
  backToRecipientChoice(): void { this.recipientName = ''; this.shareSent = false;     }

  /**
   * Envoie la demande de connexion AVEC la recette jointe :
   * profil approuvé réel -> API ; profil démo -> simulation locale
   * étiquetée. En cas d'échec API, aucun faux envoi.
   */
  async sendRequestWithRecipe(): Promise<void> {
    if (!this.recipientName || !this.pendingRecipe || this.contactBusy) return;
    this.contactError = '';
    const recipient = this.recipientProfile;
    if (recipient?.id && !recipient.isDemo) {
      if (!this.api.hasToken) { this.openLogin(); return; }
      this.contactBusy = true;
      try {
        await this.api.shareRecipe(recipient.id, this.recipesService.apiIdFor(this.pendingRecipe.id));
        await this.loadConversations();
        this.shareSent = true;
      } catch (e) {
        const err = e as ApiError;
        this.contactError = err?.status === 403
          ? 'Your profile is awaiting approval: conversation requests are blocked until an administrator approves it. Nothing was sent.'
          : 'The API did not answer: nothing was sent. Try again.';
      } finally { this.contactBusy = false; }
      return;
    }
    const all = this.readRequests();
    all[this.recipientName] = {
      status: 'pending', date: new Date().toISOString(),
      recipeSlug: this.pendingRecipe.recipeSlug,
      recipeName: this.converter.getFormattedRecipeName(this.pendingRecipe.recipeName),
    };
    this.writeRequests(all);
    this.shareSent = true;
  }
  async cancelRequest(name: string): Promise<void> {
    const person = this.profiles.find((profile) => profile.name === name);
    this.contactError = '';
    if (person?.id && !person.isDemo && !person.isOwn) {
      if (this.contactBusy) return;
      this.contactBusy = true;
      try {
        await this.api.deleteFriend(person.id);
        await this.loadConversations();
        if (name === this.recipientName) this.shareSent = false;
      } catch {
        this.contactError = 'The API did not answer: the request was not cancelled. Try again.';
      } finally { this.contactBusy = false; }
      return;
    }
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
  get withOnline(): boolean { return this.withIsOwn && !this.api.hasToken ? true : !!demoProfile(this.withName)?.online; }
  get withSpecialty(): string { return this.withPerson?.specialty || demoProfile(this.withName)?.specialty || ''; }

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
    if (this.openComments[recipe.id]) {
      this.openComments[recipe.id] = false;
      this.commentOverlays[recipe.id]?.release(true);
      delete this.commentOverlays[recipe.id];
    } else {
      this.commentOverlays[recipe.id] = this.overlayScroll.acquire();
      this.openComments[recipe.id] = true;
    }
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
  openLogin(): void { this.loginModal.open(); }  get isGuest(): boolean { return !(this.api.hasToken && !!this.api.currentUser?.id); }
  get sentRequests() { return this.profiles.filter((p) => p.requested && !p.isOwn); }}
