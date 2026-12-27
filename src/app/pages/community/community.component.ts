import { AfterViewChecked, Component, ElementRef, HostListener, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { ActivatedRoute, ParamMap, Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { RecipesService, recipeAuthor, authorInitials, storedAuthorName, authorColor, isDemoProfileName, DEMO_PROFILES, demoProfile, optimizedRecipeImage, recipeImageFallback } from 'src/app/services/recipes/recipes.service';
import { UsersService, DemoComment } from 'src/app/services/users/users.service';
import { ConverterRecipesService } from 'src/app/services/converter/converter-recipes.service';
import { Recipe } from 'src/app/models/recipe/recipe.model';
import { LanguageService } from '../../services/language/language.service'; import { LoginModalService } from 'src/app/services/login-modal/login-modal.service';
import { OverlayScrollHandle, OverlayScrollService } from 'src/app/services/overlay-scroll/overlay-scroll.service';
import { ApiError, ApiService } from 'src/app/services/api/api.service';
import { isBrandName, normalizeBrandName } from 'src/app/services/brand-name';
import { firstCompletion, matchingSuggestions, uniqueSuggestions } from 'src/app/services/autocomplete';

/**
 * Page Community branchée API :
 * - profils approuvés réels (GET /community/profiles) affichés en premier ;
 * - profils d'exemple démo toujours étiquetés « Example profile », et seuls
 *   affichés comme fallback si l'API est injoignable ;
 * - demande de conversation réelle (POST /conversations/requests ou
 *   /conversations/share-recipe) vers un profil approuvé, avec jeton ;
 *   vers un profil démo, demande simulée locale étiquetée, jamais un
 *   faux envoi. Demandes entrantes approuvables (approve/reject API).
 * - messagerie privée réelle après demande approuvée : fil, envoi,
 *   lecture, non-lus, recette jointe, signalement/suppression.
 */
@Component({
  selector: 'app-community',
  templateUrl: './community.component.html',
  styleUrls: ['./community.component.scss'],
})
export class CommunityComponent implements OnInit, OnDestroy, AfterViewChecked {
  recipes: Recipe[] = [];
  /* Filtres créations membres : brouillon dans le panneau, appliqués
     seulement via « Appliquer les filtres ». Catégorie + pays combinables. */
  creationFiltersOpen = false;
  private creationFiltersOverlay: OverlayScrollHandle | null = null;
  private creationFiltersHistoryEntry = false;
  private ignoreNextCreationFiltersPop = false;
  /* Tactile : un défilement ne sélectionne jamais. Seul un tap net
     (déplacement <= 10 px) produit un clic ; après un geste de scroll,
     tout clic synthétique est avalé pendant 700 ms. */
  private touchGesture: { id: number; x: number; y: number; moved: boolean } | null = null;
  private suppressTouchClickUntil = 0;
  private readonly onCreationFiltersPopState = (event: PopStateEvent) => {
    if (this.ignoreNextCreationFiltersPop) { this.ignoreNextCreationFiltersPop = false; return; }
    if (this.creationFiltersOpen) {
      // Retour Android/geste : fermer seulement les filtres, rester Communauté.
      this.creationFiltersHistoryEntry = false;
      this.finishCloseCreationFilters();
    } else if ((event.state as any)?.ccCommunityFilters) {
      // Entrée filtres périmée après navigation : la sauter, aucun piège.
      window.history.back();
    }
  };
  draftCategories = new Set<string>(); draftCountries = new Set<string>();
  appliedCategories = new Set<string>(); appliedCountries = new Set<string>();
  readonly creationCategoryKeys = ['Appetizers','Breakfasts','MainDishes','SideDishes','Desserts'];
  showBackToTop = false;
  isLoading = true;
  commentDrafts: Record<number, string> = {};
  commentRatings: Record<number, number> = {};
  commentErrors: Record<number, string> = {};
  openComments: Record<number, boolean> = {};
  private commentOverlays: Record<number, OverlayScrollHandle> = {};
  tab: 'chat' | 'recipes' = 'recipes';
  /** Page /conversations à part : Mes discussions + Invitations. */
  conversationsPage = false; conversationsBackLink = '/community';
  view: 'conversations' | 'invitations' = 'conversations';
  pendingRecipe: Recipe | null = null;
  /** Destinataire choisi explicitement pour la recette à partager. */
  recipientName = '';
  shareSent = false;    
  withName = '';
  withConversationId = '';
  withId = '';
  private routeSub: Subscription | null = null;
  private routeReady = false;
  private pollTick = 0;
  private pendingShareSlug = '';
  /** Profils approuvés renvoyés par l'API (vide si aucun / injoignable). */
  apiProfiles: any[] = [];
  apiProfilesState: 'loading' | 'api' | 'demo' = 'loading';
  /** Pagination serveur Communauté : lots de 20, recherche, compteur. */
  peopleSearch = ''; peopleTotal = 0;
  profileScope: 'real' | 'test' = 'real';
  get canSeeTestProfiles(): boolean { const u:any=this.api.currentUser; return u?.role==='admin' || u?.isTestProfile===true; }
  private profileInScope(x:any): boolean { return this.canSeeTestProfiles && this.profileScope==='test' ? x?.isTestProfile===true : x?.isTestProfile!==true; }
  private recipeInScope(r:any): boolean { return this.canSeeTestProfiles && this.profileScope==='test' ? r?.isTestRecipe===true : r?.isTestRecipe!==true; } peopleHasMore = false; peopleLoading = false;
  private peopleOffset = 0; private peopleHidden = 0;
  private peopleTimer: any = null; private peopleObserver: IntersectionObserver | null = null;
  conversationsList: any[] = [];
  contactError = '';
  contactBusy = false;
  recipientFilter = '';
  messages: any[] = [];
  messageDraft = '';
  messagesLoading = false;
  messageBusy = false;
  messageError = '';
  reportedMessages = new Set<string>();
  ownRecipeCount: number | null = null;
  serverComments: Record<number, DemoComment[]> = {};
  commentBusy: Record<number, boolean> = {};
  reportedComments = new Set<string>();
  private messageTimer: any = null;
  private readonly onVisibility = () => {
    if (document.hidden) return;
    void this.refreshPresence();
    if (this.tab === 'chat' && this.withName && this.withConversation) void this.loadMessages(false);
    else if (this.api.hasToken) void this.loadConversations();
  };
  menuConversation: any | null = null;
  confirmDeleteConversation: any | null = null;
  private longPressTimer: any = null;
  private menuOverlay: OverlayScrollHandle | null = null;
  private longPressFired = false;
  /** Menu message style Instagram (appui long / clic droit). */
  menuMessage: any | null = null;
  replyingTo: any | null = null;
  pinnedMessage: any | null = null;
  forwardMessageTarget: any | null = null;
  forwardSelected = new Set<string>();
  translatedMessages: Record<string, string> = {};
  readonly reactionEmojis = ['❤️', '😂', '😮', '😢', '😡', '👍'];
  private messagePressTimer: any = null; private messagePressStart: {x:number;y:number}|null = null;
  private messagePressMessage: any = null; private messagePressStartedAt = 0; private messagePressFired = false;
  /** Fenêtre chat flottante : agrandie / réduite / masquée (saisie toujours visible). */
  chatWindowState: 'expanded' | 'compact' | 'hidden' = 'expanded';
  /** Décalage vertical pendant le swipe sur la poignée (suivi du doigt, doux). */
  chatDragDelta = 0;
  private chatDragStartY: number | null = null;
  private chatDragMoved = false;
  @ViewChild('chatThread') private chatThread?: ElementRef<HTMLElement>;
  /** Bouton flottant ↓ visible seulement quand on a remonté le fil. */
  showChatScrollDown = false;
  /** Fiche utilisateur de la discussion (façon Instagram). */
  userSheetOpen = false;
  sheetTab: 'media' | 'links' = 'media';
  sheetOptionsOpen = false;
  sheetPrivacyOpen = false;
  sheetConfirmBlock = false;
  sheetBusy = false;
  sheetNotice = '';
  withBlocked = false;
  /** Recherche dans la discussion : surlignage + navigation entre résultats. */
  chatSearchOpen = false;
  chatSearchQuery = '';
  chatSearchIndex = 0;
  /** Fermeture animée des menus discussion (280ms, sans clignotement). */
  menuClosing = false;
  private menuCloseTimer: any = null;
  private menuOpenedAt = 0;
  private menuOpenedAtPerf = 0;
  /** Ouverture souris dès l'appui : le click du relâchement est avalé. */
  private menuOpenedByMouseAt = 0;
  /** Menu ouvert pendant que le doigt/bouton est encore appuyé :
      le fond reste inerte jusqu'au relâchement complet, sinon le
      click/pointerup du relâchement tombe sur le fond inséré sous
      le doigt et referme aussitôt la liste (bug vidéo Arturo). */
  menuReleaseGuard = false;
  private menuGuardPointerId: number | null = null;
  private menuGuardTimer: any = null;
  private messagePressPointerId: number | null = null;
  private messagePressPointerType = '';
  private menuDragStartY: number | null = null;
  private chatStickToBottom = true;
  private chatBodyClassOn = false;

  ngAfterViewChecked(): void { this.syncChatBodyClass(); }
  /** Fil ouvert = page figée en mobile (CSS plein écran), footer masqué. */
  private syncChatBodyClass(): void {
    const on = !!this.withName;
    if (on === this.chatBodyClassOn) return;
    this.chatBodyClassOn = on;
    try { document.body.classList.toggle('chat-open-mobile', on); } catch { /* tests */ }
  }
  private isMobileChat(): boolean {
    try { return window.matchMedia('(max-width: 768px) and (pointer: coarse)').matches; } catch { return false; }
  }
  onChatThreadScroll(): void {
    const el = this.chatThread?.nativeElement;
    if (!el) return;
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    this.chatStickToBottom = distance <= 80;
    this.showChatScrollDown = distance > 160;
  }
  scrollChatToBottom(smooth = false): void {
    this.chatStickToBottom = true;
    this.showChatScrollDown = false;
    const run = () => {
      const el = this.chatThread?.nativeElement;
      if (!el) return;
      const reduced = (() => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } })();
      el.scrollTo({ top: el.scrollHeight, behavior: smooth && !reduced ? 'smooth' : 'auto' });
      this.showChatScrollDown = false;
    };
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => requestAnimationFrame(run));
    else setTimeout(run, 0);
  }
  private resetChatScroll(): void { this.chatStickToBottom = true; this.showChatScrollDown = false; }

  /** Swipe bas = réduire puis masquer ; swipe haut = rouvrir puis agrandir. */
  stepChatWindow(direction: 1 | -1): void {
    const order: Array<'expanded' | 'compact' | 'hidden'> = ['expanded', 'compact', 'hidden'];
    const next = Math.min(order.length - 1, Math.max(0, order.indexOf(this.chatWindowState) + direction));
    this.chatWindowState = order[next];
  }
  toggleChatWindow(): void {
    this.chatWindowState = this.chatWindowState === 'expanded' ? 'compact' : 'expanded';
  }
  onChatHandlePointerDown(event: PointerEvent): void {
    this.chatDragStartY = event.clientY; this.chatDragDelta = 0; this.chatDragMoved = false;
    (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
  }
  onChatHandlePointerMove(event: PointerEvent): void {
    if (this.chatDragStartY === null) return;
    const delta = event.clientY - this.chatDragStartY;
    if (Math.abs(delta) > 6) this.chatDragMoved = true;
    /* Suivi amorti du doigt : la fenêtre accompagne sans sauter. */
    this.chatDragDelta = Math.max(-90, Math.min(90, delta * 0.55));
  }
  onChatHandlePointerUp(event: PointerEvent): void {
    if (this.chatDragStartY === null) return;
    const delta = event.clientY - this.chatDragStartY;
    this.chatDragStartY = null; this.chatDragDelta = 0;
    if (delta >= 44 && this.isMobileChat()) { this.chatDragMoved = false; this.backToConversations(); return; }
    if (delta >= 44) this.stepChatWindow(1);
    else if (delta <= -44) this.stepChatWindow(-1);
    else if (!this.chatDragMoved) this.toggleChatWindow();
    this.chatDragMoved = false;
  }
  onChatHandlePointerCancel(): void { this.chatDragStartY = null; this.chatDragDelta = 0; this.chatDragMoved = false; }

  constructor(
    private recipesService: RecipesService,
    public userService: UsersService,
    public converter: ConverterRecipesService,
    private route: ActivatedRoute, private router: Router,
    public language: LanguageService, private loginModal: LoginModalService, private api: ApiService, private overlayScroll: OverlayScrollService
  ) {}

  imageSrc(recipe: Recipe): string { return optimizedRecipeImage(recipe?.imageUrl, 1000); }
  onImageError(event: Event): void { recipeImageFallback(event); }
  ngOnInit(): void {
    // Route lazy : data portée par la route parente (/conversations)
    this.conversationsPage = this.route.snapshot.data['conversationsPage'] === true
      || this.route.parent?.snapshot.data['conversationsPage'] === true;
    if (this.conversationsPage) this.tab = 'chat';
    if (this.route.snapshot.queryParamMap.get('from') === 'profile') this.conversationsBackLink = '/mon-profil';
    this.applyRouteParams(this.route.snapshot.queryParamMap, false);
    this.routeReady = true;
    this.routeSub = this.route.queryParamMap.subscribe((params) => {
      if (this.routeReady) this.applyRouteParams(params, true);
    });
    void this.loadApiCommunity();
    window.addEventListener('popstate', this.onCreationFiltersPopState);
    document.addEventListener('visibilitychange', this.onVisibility);
    this.messageTimer = setInterval(() => {
      if (document.hidden) return; // onglet masqué : pas de polling
      this.pollTick++;
      if (this.pollTick % 4 === 0) void this.refreshPresence();
      if (this.tab === 'chat' && this.withName && this.withConversation) void this.loadMessages(false);
      else if (this.pollTick % 4 === 0 && this.api.hasToken) void this.loadConversations();
    }, 3000);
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

  private applyRouteParams(params: ParamMap, reload: boolean): void {
    if (!this.isAdmin && params.get('view') === 'invitations') this.view = 'invitations';
    else if (params.get('conversation') || params.get('with') || params.get('withId')) this.view = 'conversations';
    this.pendingShareSlug = params.get('share') || '';
    const nextName = params.get('with') || '';
    const nextConversationId = params.get('conversation') || '';
    const nextId = params.get('withId') || '';
    const changed = nextName !== this.withName || nextConversationId !== this.withConversationId || nextId !== this.withId;
    this.withName = nextName;
    this.withConversationId = nextConversationId;
    this.withId = nextId;
    const authorParam = params.get('author') || '';
    if (authorParam) { this.tab = 'recipes'; this.peopleSearch = authorParam; }
    if (this.withName || this.withConversationId || this.withId || this.pendingShareSlug) this.tab = 'chat';
    if (reload && changed) {
      this.chatWindowState = 'expanded'; this.resetChatScroll(); this.messages = []; this.messageError = '';
      void this.loadConversations().then(() => this.resolveRouteConversation()).then(() => this.loadMessages(true));
    }
  }
  private resolveRouteConversation(): void {
    const c = this.withConversation;
    if (c && c.status === 'approved' && c.otherDeleted !== true && c.otherName !== 'Chef not found') {
      this.withConversationId = String(c.id);
      this.withName = c.otherName || this.withName || 'Chefs’ Compass';
      return;
    }
    // Lien/notification périmé : conversation supprimée, compte parti ou
    // accès perdu = retour à la liste. Jamais de fil Chefs’ Compass
    // verrouillé fabriqué à partir d'un id mort.
    if (this.withConversationId) { this.backToConversations(); return; }
    if (this.withId && !this.withName) {
      const person = this.apiProfiles.find((x: any) => String(x.id) === this.withId);
      if (person) this.withName = [person.firstName, person.lastName].filter(Boolean).join(' ').trim();
      else this.backToConversations();
      return;
    }
    if (isBrandName(this.withName) && !c) this.backToConversations();
  }

  /** Pastilles vertes synchronisées sans recharger : lecture légère backend. */
  async refreshPresence(): Promise<void> {
    try {
      const r: any = await this.api.presence();
      const map = new Map<string, boolean>((Array.isArray(r?.presence) ? r.presence : []).map((x: any) => [String(x.id), x.online === true]));
      if (!map.size) return;
      if (this.apiProfiles.some((x: any) => map.has(String(x.id)) && x.online !== map.get(String(x.id))))
        this.apiProfiles = this.apiProfiles.map((x: any) => map.has(String(x.id)) ? { ...x, online: map.get(String(x.id)) } : x);
      if (this.conversationsList.some((c: any) => !this.convIsBrand(c) && map.has(String(c.otherId)) && c.otherOnline !== map.get(String(c.otherId))))
        this.conversationsList = this.conversationsList.map((c: any) => this.convIsBrand(c) ? c : (map.has(String(c.otherId)) ? { ...c, otherOnline: map.get(String(c.otherId)) } : c));
    } catch { /* prochain cycle */ }
  }

  ngOnDestroy(): void { window.removeEventListener('popstate', this.onCreationFiltersPopState); this.creationFiltersOverlay?.release(false); this.creationFiltersOverlay = null; this.routeSub?.unsubscribe(); this.withName = ''; this.syncChatBodyClass(); this.menuOverlay?.release(false); this.menuOverlay = null; document.removeEventListener('visibilitychange', this.onVisibility); if (this.messageTimer) clearInterval(this.messageTimer); clearTimeout(this.menuCloseTimer); clearTimeout(this.longPressTimer); clearTimeout(this.messagePressTimer); clearTimeout(this.menuGuardTimer); clearTimeout(this.peopleTimer); this.peopleObserver?.disconnect(); }

  async loadApiCommunity(): Promise<void> {
    if (!this.api.hasToken) { try { localStorage.removeItem('chefcompass-local-profile'); } catch {} }
    try {
      if (this.api.hasToken) {
        try {
          await this.api.session();
          const me = await this.api.profile();
          this.api.updateSessionUser({ id: me.id, email: me.email, firstName: me.firstName, lastName: me.lastName, role: me.role, moderationStatus: me.moderationStatus, isTestProfile: me.isTestProfile === true, photo: me.photo ?? null, bio: me.bio || '', specialties: me.specialties || [] });
          if (this.isAdmin) this.view = 'conversations';
          try { localStorage.removeItem('chefcompass-local-profile'); } catch {}
        } catch (e) { if ((e as ApiError)?.status === 401) this.api.clearSession(); }
      }
      await this.loadPeople(true);
      const me: any = this.api.currentUser;
      if (!this.peopleSearch && me?.id && me.role !== 'admin' && me.moderationStatus === 'approved' && String(me.bio || '').trim().length >= 30 && (me.specialties || []).some((x: any) => String(x || '').trim()) && !this.apiProfiles.some((x: any) => String(x.id) === String(me.id))) this.apiProfiles = [me, ...this.apiProfiles];
      this.apiProfilesState = 'api';
    } catch {
      this.apiProfiles = [];
      this.apiProfilesState = 'demo';
    }
    await this.loadConversations();
    if (this.api.hasToken) {
      try {
        const mine = await this.api.myRecipes();
        this.ownRecipeCount = Array.isArray(mine) ? mine.length : null;
      } catch { this.ownRecipeCount = null; }
    }
    this.resolveRouteConversation();
    if (this.withName || this.withConversationId || this.withId) await this.loadMessages(true);
  }
  /** Profil affichable publiquement : approuvé, bio >= 30, spécialité, non pausé. */
  private isPublicProfile(x: any): boolean {
    return !!x && x.role !== 'admin' && x.moderationStatus === 'approved' &&
      x.profilePaused !== true && String(x.bio || '').trim().length >= 30 &&
      (x.specialties || []).some((v: any) => String(v || '').trim());
  }
  async loadPeople(reset: boolean): Promise<void> {
    if (this.peopleLoading) return;
    this.peopleLoading = true;
    try {
      if (reset) { this.peopleOffset = 0; this.peopleHidden = 0; }
      const data: any = await this.api.communityProfiles(this.peopleSearch.trim(), 20, this.peopleOffset);
      const rawPage = (Array.isArray(data?.profiles) ? data.profiles : (Array.isArray(data) ? data : []));
      this.peopleOffset += rawPage.length;
      // Jamais de profil en attente/incomplet/pausé dans la liste publique,
      // même si un ancien backend le renvoie encore (déploiement décalé).
      const page = rawPage.filter((x: any) => this.isPublicProfile(x));
      this.peopleHidden += rawPage.length - page.length;
      const seen = new Set((reset ? [] : this.apiProfiles).map((x: any) => String(x.id)));
      this.apiProfiles = [...(reset ? [] : this.apiProfiles), ...page.filter((x: any) => !seen.has(String(x.id)))];
      // Compteur cohérent : total serveur moins les profils masqués vus,
      // jamais moins que le nombre réellement affiché. Démo non comptée.
      this.peopleTotal = Math.max(this.apiProfiles.length, Number(data?.total ?? 0) - this.peopleHidden);
      this.peopleHasMore = data?.hasMore === true;
    } finally { this.peopleLoading = false; setTimeout(() => this.peopleSentinel(document.querySelector('.people_more')), 0); }
  }
  onPeopleSearch(): void {
    clearTimeout(this.peopleTimer);
    this.peopleTimer = setTimeout(() => { void this.loadPeople(true).catch(() => {}); }, 300);
  }
  loadMorePeople(): void { if (this.peopleHasMore && !this.peopleLoading) void this.loadPeople(false).catch(() => {}); }
  /** Sentinelle défilement infini (le bouton Charger plus reste en secours). */
  peopleSentinel(el: HTMLElement | null): void {
    this.peopleObserver?.disconnect(); this.peopleObserver = null;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    this.peopleObserver = new IntersectionObserver((entries) => { if (entries.some((e) => e.isIntersecting)) this.loadMorePeople(); }, { rootMargin: '400px' });
    this.peopleObserver.observe(el);
  }
  get peopleShown(): number { return Math.min(this.apiProfiles.length, Math.max(this.peopleTotal, this.apiProfiles.length)); }
  async loadConversations(): Promise<void> {
    if (!this.api.hasToken) { this.conversationsList = []; return; }
    try {
      const list = await this.api.conversations();
      const next = Array.isArray(list) ? list : [];
      if (!this.sameData(next, this.conversationsList)) this.conversationsList = next;
      if (this.menuConversation) this.menuConversation = this.conversationsList.find((c) => String(c.id) === String(this.menuConversation.id)) || this.menuConversation;
    } catch { /* erreur passagère : garder la liste affichée, pas de flash vide */ }
  }
  get isAdmin(): boolean { return this.api.currentUser?.role === 'admin'; }
  get myId(): string { return this.api.currentUser?.id || ''; }
  get myStatus(): string { return this.api.currentUser?.moderationStatus || ''; }
  conversationWith(userId: string): any | null {
    if (!userId || !this.myId) return null;
    return this.conversationsList.find((c) =>
      (c.from === this.myId && c.to === userId) || (c.to === this.myId && c.from === userId)) || null;
  }
  /** Demandes entrantes en attente, à approuver/refuser via l'API. */
  get incomingRequests(): { id: string; name: string; recipeName: string; otherDeleted: boolean }[] {
    if (this.isAdmin) return [];
    return this.conversationsList
      .filter((c) => !c.adminDirect && c.to === this.myId && c.status === 'pending')
      .map((c) => {
        const sender = this.apiProfiles.find((profile) => String(profile.id) === String(c.from));
        const name = c.otherDeleted || c.otherName === 'Chef not found' ? this.language.t('Chef not found') : (sender ? [sender.firstName, sender.lastName].filter(Boolean).join(' ').trim() : (c.otherName || 'Approved member'));
        const recipe = c.recipeId ? this.recipes.find((r) => (r.apiId || String(r.id)) === String(c.recipeId)) : null;
        return { id: String(c.id), name, otherDeleted: c.otherDeleted === true, recipeName: recipe ? this.converter.getFormattedRecipeName(recipe.recipeName) : '' };
      });
  }
  /** Invitations envoyées en attente (jamais le fil admin direct). */
  get sentInvitations(): { id: string; name: string; recipeName: string; to: string; otherDeleted: boolean }[] {
    if (this.isAdmin) return [];
    return this.conversationsList
      .filter((c) => !c.adminDirect && c.from === this.myId && c.status === 'pending')
      .map((c) => {
        const recipe = c.recipeId ? this.recipes.find((r) => (r.apiId || String(r.id)) === String(c.recipeId)) : null;
        return { id: String(c.id), otherDeleted: c.otherDeleted === true, name: c.otherDeleted || c.otherName === 'Chef not found' ? this.language.t('Chef not found') : (c.otherName || 'Approved member'), to: String(c.to || ''),
          recipeName: recipe ? this.converter.getFormattedRecipeName(recipe.recipeName) : '' };
      });
  }
  async cancelSentInvitation(inv: { name: string; to: string }): Promise<void> {
    if (this.contactBusy) return;
    this.contactBusy = true; this.contactError = '';
    try { await this.api.deleteFriend(inv.to); await this.loadConversations(); }
    catch { this.contactError = 'The request was not cancelled. Please try again.'; }
    finally { this.contactBusy = false; }
  }
  async decideIncoming(id: string, approve: boolean): Promise<void> {
    if (this.contactBusy) return;
    this.contactBusy = true; this.contactError = '';
    try {
      if (approve) await this.api.approveConversation(id);
      else await this.api.rejectConversation(id);
      await this.loadConversations();
      if (approve) {
        const conv = this.conversationsList.find((c) => String(c.id) === String(id));
        if (conv) { this.view = 'conversations'; this.openConversationById(conv); return; }
      }
      if (this.withName) await this.loadMessages(true);
    } catch {
      this.contactError = 'Nothing was changed. Please try again.';
    } finally { this.contactBusy = false; }
  }

  /**
   * Tous les profils : les 8 profils d'exemple (toujours affichés, même
   * avant chargement des recettes) + le profil local d'Arturo s'il existe.
   * Présence online/offline d'exemple, stable par profil, étiquetée démo :
   * aucun membre réel n'est connecté, vrai statut avec comptes/back-end.
   */
  get profiles(): { id: string; name: string; initials: string; count: number; isOwn: boolean; requested: boolean; requestStatus: string; attachedRecipe: string; unreadCount: number; color: string; isDemo: boolean; specialty: string; online: boolean; photo: string; bio: string; moderationStatus?: string; profilePaused?: boolean; isTestProfile?: boolean }[] {
    const byName = new Map<string, number>();
    for (const r of this.recipes) byName.set(this.authorOf(r), (byName.get(this.authorOf(r)) || 0) + 1);
    // 1) Profils publics réels de l'API (approuvés + complets), en premier.
    // Un profil en attente/incomplet, même le sien, n'apparaît jamais ici.
    const real = this.apiProfiles.filter((profile) => this.isPublicProfile(profile) && this.profileInScope(profile)).map((profile) => {
      const name = normalizeBrandName([profile.firstName, profile.lastName].filter(Boolean).join(' ').trim()) || 'Approved member';
      const id = String(profile.id || '');
      const conversation = this.conversationWith(id);
      return {
        id, name, initials: authorInitials(name),
        count: (id && id === this.myId && this.ownRecipeCount !== null ? this.ownRecipeCount : this.recipes.filter((r) => String(r.ownerId || '') === id).length || byName.get(name) || 0),
        color: authorColor(name), isDemo: false, isOwn: !!id && id === this.myId,
        specialty: (profile.specialties || []).join(', ') || 'Member profile',
        online: !!profile.online, photo: profile.photo || '', bio: profile.bio || '', moderationStatus: profile.moderationStatus || '', profilePaused: profile.profilePaused === true, isTestProfile: profile.isTestProfile === true,
        requested: !this.isAdmin && !!conversation && !conversation.adminDirect && conversation.status !== 'rejected',
        requestStatus: conversation?.adminDirect ? conversation.status : (conversation && !(this.isAdmin && conversation.status === 'pending') ? conversation.status : ''),
        attachedRecipe: conversation?.recipeId
          ? (this.recipes.find((r) => (r.apiId || String(r.id)) === String(conversation.recipeId))
              ? this.converter.getFormattedRecipeName(this.recipes.find((r) => (r.apiId || String(r.id)) === String(conversation.recipeId))!.recipeName)
              : '')
          : '', unreadCount: Number(conversation?.unreadCount || 0),
      };
    });
    const realNames = new Set(real.map((profile) => profile.name.toLowerCase()));
    // 2) Profils d'exemple démo étiquetés (fallback / illustration).
    // Seuls les profils d'exemple connus : un nom local (ancien compte
    // fantôme, auteur d'une recette locale) n'est jamais un membre.
    const names = new Set<string>(DEMO_PROFILES.map((profile) => profile.name));
    const pq = this.peopleSearch.trim().toLowerCase();
    const demo = (this.canSeeTestProfiles && this.profileScope==='test' ? [] : [...names])
      .filter((name) => !realNames.has(name.toLowerCase()) && (!pq || name.toLowerCase().includes(pq)))
      .map((name) => {
        const demoProfileEntry = demoProfile(name);
        const isOwn = false;
        return {
          id: '', name, count: byName.get(name) || 0, initials: authorInitials(name),
          color: authorColor(name), isDemo: !!demoProfileEntry, isOwn,
          specialty: demoProfileEntry?.specialty || (isOwn ? 'Your recipes' : 'Recipe creator'),
          online: false, photo: '', bio: '',
          requested: !this.isAdmin && this.hasConnectRequest(name), requestStatus: !this.isAdmin && this.hasConnectRequest(name) ? 'pending' : '',
          attachedRecipe: this.isAdmin ? '' : this.attachedRecipeName(name), unreadCount: 0,
        };
      });
    return [...real, ...demo]
      .sort((a, b) => Number(a.isDemo) - Number(b.isDemo) || Number(a.isOwn) - Number(b.isOwn) || a.name.localeCompare(b.name));
  }

  get withDisplayName(): string { return this.withOtherDeleted || this.withName === 'Chef not found' ? this.language.t('Chef not found') : this.withName; }
  get withInitials(): string { return authorInitials(this.withDisplayName); }
  get withIsOwn(): boolean {
    // Sans session serveur validée, aucun profil local n'est « moi ».
    return !!this.withPerson?.isOwn;
  }
  get withIsAdminDirect(): boolean { return !!this.withConversation?.adminDirect; }
  /** Fil Chefs’ Compass : non répondable membre par défaut ; exception
      seulement si l'admin a activé le mode modérateur (replyable). */
  get withOtherDeleted(): boolean { return this.withConversation?.otherDeleted === true || this.withConversation?.otherName === 'Chef not found'; }
  get repliesDisabled(): boolean { return this.withOtherDeleted || (this.withIsAdminDirect && !this.isAdmin && this.withConversation?.replyable !== true); }
  get canReply(): boolean { return this.canChat && !this.repliesDisabled; }
  replyableBusy = false;
  async toggleReplyable(): Promise<void> {
    const c = this.withConversation; if (!c || !this.isAdmin || !c.adminDirect || this.replyableBusy) return;
    const next = c.replyable !== true; this.replyableBusy = true;
    try { const r = await this.api.setConversationReplyable(String(c.id), next); c.replyable = r?.replyable === true; }
    catch { this.messageError = 'Nothing was changed. Please try again.'; }
    finally { this.replyableBusy = false; }
  }
  /** Logo seulement si l'AUTRE est l'admin (membre -> Chefs’ Compass), jamais
      quand l'admin parle à un membre : l'autre garde photo/initiales. */
  get withIsBrand(): boolean {
    const c = this.withConversation;
    if (c) return this.convIsBrand(c);
    return isBrandName(this.withName);
  }
  get withRequested(): boolean { return this.withIsAdminDirect || this.hasConnectRequest(this.withName); }
  get withPerson() { return this.profiles.find((profile) => profile.name === this.withName) || null; }
  get withIsReal(): boolean { return !!this.withPerson?.id && !this.withPerson?.isDemo; }
  get withStatus(): string { return this.withIsAdminDirect ? 'approved' : (this.withPerson?.requestStatus || ''); }
  get withConversation(): any | null {
    if (this.withConversationId) return this.conversationsList.find((c) => String(c.id) === this.withConversationId) || null;
    if (this.withId) return this.conversationWith(this.withId);
    if (isBrandName(this.withName)) return this.conversationsList.find((c) => this.convIsBrand(c)) || null;
    const person = this.withPerson;
    return person?.id ? this.conversationWith(person.id) : null;
  }
  get inboxConversations(): any[] {
    return this.conversationsList.filter((c) => c.status === 'approved');
  }
  /** Avatar liste conversations (style Instagram) : photo, sinon initiales. */
  convInitials(c: any): string { return authorInitials(c?.otherName || 'Chefs’ Compass'); }
  personInitials(name: string): string { return authorInitials(name || 'Chefs’ Compass'); }
  convIsBrand(c: any): boolean {
    if (c?.otherRole === 'admin' || isBrandName(c?.otherName)) return true;
    // Ancien payload sans otherRole : fil admin direct vu par un membre = logo ;
    // vu par l'admin, l'autre est un membre (photo/initiales), pas le logo.
    return !!c?.adminDirect && !c?.otherRole && !this.isAdmin;
  }
  convPreview(c: any): string {
    const last = c?.lastMessage; if (!last) return '';
    const text = last.text || (last.recipeName ? '🍽 ' + last.recipeName : '');
    if (!text) return '';
    const mine = last.senderId && this.myId && String(last.senderId) === String(this.myId);
    const you = this.language.lang === 'fr' ? 'Toi : ' : this.language.lang === 'es' ? 'Tú: ' : 'You: ';
    return (mine ? you : '') + text;
  }
  /** Heure style Instagram : aujourd'hui HH:mm, hier, jour, puis date. */
  convTime(c: any): string {
    const raw = c?.lastMessage?.createdAt || c?.updatedAt || c?.createdAt; if (!raw) return '';
    const d = new Date(raw); if (isNaN(d.getTime())) return '';
    const now = new Date(); const startOf = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
    const days = Math.round((startOf(now) - startOf(d)) / 86400000);
    const loc = this.language.lang;
    try {
      if (days <= 0) return new Intl.DateTimeFormat(loc, { hour: '2-digit', minute: '2-digit' }).format(d);
      if (days === 1) return loc === 'fr' ? 'Hier' : loc === 'es' ? 'Ayer' : 'Yesterday';
      if (days < 7) return new Intl.DateTimeFormat(loc, { weekday: 'short' }).format(d);
      return new Intl.DateTimeFormat(loc, { day: 'numeric', month: 'short' }).format(d);
    } catch { return this.language.formatDate(raw); }
  }
  /* Ne jamais annuler menuCloseTimer ici : si la fermeture douce est
     interrompue, menuClosing reste vrai et le menu suivant s'ouvre
     invisible (bug ordinateur Arturo : 1er clic rien, 2e clic liste
     qui disparaît). Ces fonctions ne gèrent que l'appui long. */
  startLongPress(c: any, event?: Event): void { this.longPressFired = false; clearTimeout(this.longPressTimer); clearTimeout(this.messagePressTimer); const pointerId = (event as PointerEvent | undefined)?.pointerId; this.longPressTimer = setTimeout(() => { this.longPressFired = true; this.armMenuReleaseGuard(pointerId); this.showConversationMenu(c); }, 550); }
  cancelLongPress(): void { clearTimeout(this.longPressTimer); clearTimeout(this.messagePressTimer); }
  /* Trois points, liste des discussions et message intérieur :
     même comportement simple. Un seul click ouvre immédiatement ;
     fermeture par X, choix ou clic extérieur franc sur le fond. */
  openConversationMenu(c: any, event: Event): void {
    event.preventDefault(); event.stopPropagation();
    this.showConversationMenu(c);
  }
  showConversationMenu(c: any): void {
    clearTimeout(this.menuCloseTimer); clearTimeout(this.longPressTimer);
    clearTimeout(this.messagePressTimer); clearTimeout(this.menuGuardTimer);
    this.menuClosing = false; this.menuReleaseGuard = false;
    this.menuConversation = c; this.syncMenuOverlay();
  }
  closeConversationMenu(): void {
    clearTimeout(this.menuCloseTimer);
    this.menuClosing = false; this.menuReleaseGuard = false;
    this.menuConversation = null; this.syncMenuOverlay();
  }
  onConversationMenuBackdropClick(event: Event): void {
    if (event.target !== event.currentTarget) return;
    event.preventDefault(); event.stopPropagation(); this.closeConversationMenu();
  }
  askDeleteConversation(): void {
    clearTimeout(this.menuCloseTimer);
    this.menuClosing = false; this.menuReleaseGuard = false;
    this.confirmDeleteConversation = this.menuConversation;
    this.menuConversation = null; this.syncMenuOverlay();
  }
  closeConfirmDelete(): void {
    clearTimeout(this.menuCloseTimer);
    this.menuClosing = false; this.menuReleaseGuard = false;
    this.confirmDeleteConversation = null; this.syncMenuOverlay();
  }
  onConfirmDeleteBackdropClick(event: Event): void {
    if (event.target !== event.currentTarget) return;
    event.preventDefault(); event.stopPropagation(); this.closeConfirmDelete();
  }
  private syncMenuOverlay(): void {
    const open = !!(this.menuConversation || this.confirmDeleteConversation || this.menuMessage);
    if (open && !this.menuOverlay) this.menuOverlay = this.overlayScroll.acquire({ lockPage: false }); // iOS Safari: body fixed figeait les menus
    if (!open && this.menuOverlay) { this.menuOverlay.release(); this.menuOverlay = null; }
  }
  async setConversationPref(c: any, prefs: { pinned?: boolean; muted?: boolean; deleted?: boolean }): Promise<void> {
    this.menuConversation = null; this.confirmDeleteConversation = null;
    this.menuClosing = false; this.menuReleaseGuard = false; this.syncMenuOverlay();
    try {
      await this.api.conversationPreferences(String(c.id), prefs);
      if (prefs.deleted === true) {
        this.conversationsList = this.conversationsList.filter((x) => String(x.id) !== String(c.id));
        if (this.withConversationId === String(c.id)) this.backToConversations();
      }
      await this.loadConversations();
    }
    catch { this.contactError = 'Nothing was changed. Please try again.'; }
  }
  openConversationById(c: any): void {
    if (this.longPressFired) { this.longPressFired = false; return; }
    this.withConversationId = String(c.id); this.withId = ''; this.withName = c.otherName || 'Chefs’ Compass';
    this.chatWindowState = 'expanded'; this.resetChatScroll();
    this.tab = 'chat'; this.view = 'conversations'; this.messages = []; void this.loadMessages(true);
  }
  get canChat(): boolean {
    return !!this.withConversation && this.withConversation.status === 'approved' && (this.withIsAdminDirect || this.withIsReal || !!this.withConversationId) && !(this.withIsOwn && !this.withConversationId);
  }
  async loadMessages(markRead: boolean): Promise<void> {
    const conversation = this.withConversation;
    if (!conversation || conversation.status !== 'approved') { this.messages = []; return; }
    const stick = markRead || this.chatStickToBottom;
    if (markRead) this.messagesLoading = true;
    try {
      const data = await this.api.messages(String(conversation.id));
      if (typeof data?.replyable === 'boolean') conversation.replyable = data.replyable;
      if (typeof data?.adminDirect === 'boolean') conversation.adminDirect = data.adminDirect;
      if (data?.otherName) conversation.otherName = data.otherName;
      if ('otherPhoto' in (data || {})) conversation.otherPhoto = data.otherPhoto;
      const nextMessages = Array.isArray(data?.messages) ? data.messages : [];
      if (!this.sameData(nextMessages, this.messages)) this.messages = nextMessages;
      const nextPinned = data?.pinnedMessage || null;
      if (!this.sameData(nextPinned, this.pinnedMessage)) this.pinnedMessage = nextPinned;
      this.messageError = '';
      if (markRead || Number(data?.unreadCount || 0) > 0) {
        await this.api.markConversationRead(String(conversation.id)).catch(() => null);
        conversation.unreadCount = 0;
      }
    } catch {
      if (markRead) this.messageError = 'Messages could not be loaded. Please try again.';
    } finally {
      this.messagesLoading = false;
      /* Ouverture = dernier message ; polling = suivre seulement si
         déjà en bas, sinon le bouton ↓ signale les nouveautés. */
      if (stick && !this.menuMessage && !this.menuConversation) this.scrollChatToBottom(false);
      else setTimeout(() => this.onChatThreadScroll(), 0);
    }
  }
  async sendMessage(): Promise<void> {
    const conversation = this.withConversation;
    const text = this.messageDraft.trim();
    if (!conversation || !this.canReply || !text || this.messageBusy) return;
    this.messageBusy = true; this.messageError = '';
    try {
      const sent = await this.api.sendMessage(String(conversation.id), { text, ...(this.replyingTo ? { replyToId: String(this.replyingTo.id) } : {}) });
      this.messages = [...this.messages, sent];
      this.scrollChatToBottom(true);
      this.messageDraft = ''; this.replyingTo = null;
      await this.loadConversations();
    } catch {
      this.messageError = 'Your message was not sent. Please try again.';
    } finally { this.messageBusy = false; }
  }
  async sendPendingRecipeMessage(): Promise<void> {
    const conversation = this.withConversation;
    if (!conversation || !this.canReply || !this.pendingRecipe || this.messageBusy) return;
    this.messageBusy = true; this.messageError = '';
    try {
      const sent = await this.api.sendMessage(String(conversation.id), {
        recipeId: this.recipesService.apiIdFor(this.pendingRecipe.id),
      });
      this.messages = [...this.messages, sent];
      this.scrollChatToBottom(true);
      this.pendingRecipe = null;
      await this.loadConversations();
    } catch {
      this.messageError = 'The recipe was not sent. Please try again.';
    } finally { this.messageBusy = false; }
  }
  isOwnMessage(message: any): boolean { return !!this.myId && String(message?.senderId || '') === this.myId; }
  /** Avatar de chaque message : photo auteur, initiales, ou logo Chefs’ Compass. */
  messageIsBrand(message: any): boolean {
    return message?.senderRole === 'admin' || isBrandName(message?.senderName);
  }
  displayNameKey(name: string): string { return name === 'Chef not found' ? this.language.t('Chef not found') : name; }
  messageAuthorName(message: any): string {
    if (this.messageIsBrand(message)) return 'Chefs’ Compass';
    if (message?.senderName === 'Chef not found') return this.language.t('Chef not found');
    return normalizeBrandName(message?.senderName || (this.isOwnMessage(message) ? storedAuthorName() : this.withName) || 'Chefs’ Compass');
  }
  messageAvatarPhoto(message: any): string {
    if (this.messageIsBrand(message)) return '';
    if (message?.senderName === 'Chef not found') return '';
    return String(message?.senderPhoto || (this.isOwnMessage(message) ? this.api.currentUser?.photo : this.withPerson?.photo) || '');
  }
  messageAvatarInitials(message: any): string { return authorInitials(this.messageAuthorName(message)); }
  messageAvatarColor(message: any): string { return authorColor(this.messageAuthorName(message)); }
  /** Même auteur à moins de 5 minutes : messages visuellement groupés. */
  private sameMessageGroup(a: any, b: any): boolean {
    if (!a || !b || String(a.senderId || '') !== String(b.senderId || '')) return false;
    const ta = new Date(a.createdAt).getTime(), tb = new Date(b.createdAt).getTime();
    return Number.isFinite(ta) && Number.isFinite(tb) && Math.abs(tb - ta) <= 5 * 60 * 1000;
  }
  messageGroupClass(index: number): string {
    const prev = this.sameMessageGroup(this.messages[index - 1], this.messages[index]);
    const next = this.sameMessageGroup(this.messages[index], this.messages[index + 1]);
    return prev && next ? 'chat_message--group-middle' : prev ? 'chat_message--group-last' : next ? 'chat_message--group-first' : 'chat_message--group-single';
  }
  /**
   * Séparateur jour/heure regroupé (pas d'heure sur chaque message) :
   * au début de la conversation, puis nouveau séparateur si écart
   * d'au moins 1 heure avec le message précédent ou changement de jour.
   */
  showTimeSeparator(index: number): boolean {
    const current = new Date(this.messages[index]?.createdAt).getTime();
    if (!Number.isFinite(current)) return false;
    if (index <= 0) return true;
    const previous = new Date(this.messages[index - 1]?.createdAt).getTime();
    if (!Number.isFinite(previous)) return true;
    if (current - previous >= 60 * 60 * 1000) return true;
    const a = new Date(previous), b = new Date(current);
    return a.getFullYear() !== b.getFullYear() || a.getMonth() !== b.getMonth() || a.getDate() !== b.getDate();
  }
  /** Libellé du séparateur : Aujourd'hui/Hier/date · heure. */
  timeSeparatorLabel(message: any): string {
    const d = new Date(message?.createdAt);
    if (isNaN(d.getTime())) return this.language.formatDate(message?.createdAt);
    const startOfDay = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
    const days = Math.round((startOfDay(new Date()) - startOfDay(d)) / 86400000);
    const day = days === 0 ? this.language.t('Today')
      : days === 1 ? this.language.t('Yesterday')
      : this.language.formatDate(message?.createdAt);
    try {
      const time = new Intl.DateTimeFormat(this.language.lang, { hour: '2-digit', minute: '2-digit' }).format(d);
      return day + ' · ' + time;
    } catch { return day; }
  }
  startMessagePress(message: any, event: Event): void {
    if (message?.moderationStatus !== 'approved') return;
    const e = event as PointerEvent;
    /* Souris (ordinateur) : menu dès l'appui, comme les trois points.
       Tactile : appui maintenu 2 s, tap court sans menu. */
    if (e.pointerType === 'mouse' && !(event.target as HTMLElement)?.closest('a')) {
      event.preventDefault(); event.stopPropagation();
      this.menuOpenedByMouseAt = Date.now();
      this.armMenuReleaseGuard(e.pointerId);
      this.cancelMenuClose(); clearTimeout(this.messagePressTimer);
      this.markMenuOpened(); this.menuMessage = message; this.syncMenuOverlay();
      return;
    }
    /* Décision Arturo : appui tactile maintenu 2 secondes, puis
       liste affichée en permanence. Pas d'ouverture anticipée par
       tap, contextmenu natif ou pointercancel avant 2 s.
       Seuil de mouvement 24 px : petit tremblement toléré, vrai
       scroll annule. Capture du pointeur sur la bulle : le
       relâchement reste rattaché au message, pas au fond du menu
       inséré dessous. */
    this.messagePressStart = { x: e.clientX || 0, y: e.clientY || 0 };
    this.messagePressMessage = message;
    this.messagePressStartedAt = Date.now();
    this.messagePressFired = false;
    this.messagePressPointerId = typeof e.pointerId === 'number' ? e.pointerId : null;
    this.messagePressPointerType = e.pointerType || '';
    try { (event.currentTarget as HTMLElement)?.setPointerCapture?.(e.pointerId); } catch { /* capture optionnelle */ }
    clearTimeout(this.messagePressTimer);
    this.messagePressTimer = setTimeout(() => this.fireMessagePress(), 2000);
  }
  private fireMessagePress(): void {
    const message = this.messagePressMessage;
    if (!message || message.moderationStatus !== 'approved') return;
    this.messagePressFired = true;
    this.armMenuReleaseGuard(this.messagePressPointerId ?? undefined);
    clearTimeout(this.messagePressTimer);
    this.cancelMenuClose(); this.markMenuOpened();
    this.menuMessage = message; this.syncMenuOverlay();
    try { navigator.vibrate?.(10); } catch { /* vibration optionnelle */ }
  }
  moveMessagePress(event: Event): void { const e = event as PointerEvent; if (this.messagePressStart && Math.hypot((e.clientX||0)-this.messagePressStart.x,(e.clientY||0)-this.messagePressStart.y) > 24) this.cancelMessagePress(); }
  /* Relâchement normal : on arrête seulement le minuteur, le menu déjà
     ouvert reste ouvert. */
  endMessagePress(): void {
    clearTimeout(this.messagePressTimer); this.messagePressStart = null;
    if (!this.messagePressFired) { this.messagePressMessage = null; this.messagePressPointerId = null; this.messagePressPointerType = ''; }
  }
  cancelMessagePress(event?: Event): void {
    const held = Date.now() - this.messagePressStartedAt;
    if (event?.type === 'pointercancel' && !this.messagePressFired
      && this.messagePressMessage && held >= 2000) { this.fireMessagePress(); return; }
    clearTimeout(this.messagePressTimer); this.messagePressStart = null;
    if (!this.messagePressFired) { this.messagePressMessage = null; this.messagePressPointerId = null; this.messagePressPointerType = ''; }
  }
  openMessageMenu(message: any, event: Event): void {
    if ((event.target as HTMLElement)?.closest('a')) return; event.preventDefault(); event.stopPropagation();
    /* Click du relâchement après appui long : avalé, menu stable.
       Menu natif (contextmenu) déjà ouvert par l'appui long : on ne
       réinitialise pas l'horodatage d'ouverture. */
    if (event.type === 'click' && this.messagePressFired) return;
    /* Tap tactile court : aucun menu, seuls les 2 s ouvrent.
       Click clavier (detail 0) gardé pour l'accessibilité. */
    if (event.type === 'click' && ((event as PointerEvent).pointerType === 'touch'
      || this.messagePressPointerType === 'touch') && (event as MouseEvent).detail !== 0) return;
    /* Menu natif tactile avant 2 s : supprimé, il ne doit ni ouvrir
       en avance ni voler le geste. Clic droit souris : ouverture. */
    if (event.type === 'contextmenu' && this.messagePressPointerType === 'touch'
      && Date.now() - this.messagePressStartedAt < 2000) return;
    if (event.type === 'contextmenu' && this.menuMessage?.id === message?.id) return;
    if (event.type === 'contextmenu') this.armMenuReleaseGuard();
    /* Click du relâchement après ouverture souris : avalé, menu stable. */
    if (event.type === 'click' && Date.now() - this.menuOpenedByMouseAt < 1000) { this.menuOpenedByMouseAt = 0; return; }
    if (message?.moderationStatus === 'approved') { this.cancelMenuClose(); clearTimeout(this.messagePressTimer); this.markMenuOpened(); this.menuMessage = message; this.syncMenuOverlay(); }
  }
  openMessageOptions(message: any, event: Event): void {
    event.preventDefault(); event.stopPropagation();
    if (message?.moderationStatus !== 'approved') return;
    clearTimeout(this.menuCloseTimer); clearTimeout(this.messagePressTimer); clearTimeout(this.menuGuardTimer);
    this.menuClosing = false; this.menuReleaseGuard = false; this.forwardMessageTarget = null;
    this.menuMessage = message; this.syncMenuOverlay();
  }
  closeMessageMenu(): void {
    clearTimeout(this.menuCloseTimer); this.menuClosing = false; this.menuReleaseGuard = false;
    this.menuMessage = null; this.forwardMessageTarget = null; this.syncMenuOverlay();
  }
  onMessageMenuBackdropClick(event: Event): void {
    if (event.target !== event.currentTarget) return;
    event.preventDefault(); event.stopPropagation(); this.closeMessageMenu();
  }
  /** Descente douce 280ms puis retrait ; reduced-motion = retrait immédiat. */
  private animateMenuClose(done: () => void): void {
    if (this.menuClosing) return;
    const reduced = (() => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } })();
    if (reduced) { done(); this.syncMenuOverlay(); return; }
    this.menuClosing = true;
    clearTimeout(this.menuCloseTimer);
    this.menuCloseTimer = setTimeout(() => { this.menuClosing = false; done(); this.syncMenuOverlay(); }, 280);
  }
  private cancelMenuClose(): void { clearTimeout(this.menuCloseTimer); this.menuClosing = false; }
  private markMenuOpened(): void {
    this.menuOpenedAt = Date.now();
    this.menuOpenedAtPerf = typeof performance !== 'undefined' ? performance.now() : this.menuOpenedAt;
  }
  /** Anti clic fantôme tactile (cause du clignotement, vidéo Arturo) :
      l'appui long ouvre le menu sous le doigt ; au relâchement, le
      navigateur envoie un « click » sur le fond inséré dessous. Avec
      l'ancien garde de 500 ms, un doigt gardé plus d'une demi-seconde
      refermait le menu dès le relâchement (~1 s visible).
      Règle simple : on ferme sur le pointerdown d'un NOUVEL appui
      (son horodatage est après l'ouverture), jamais sur le click du
      relâchement de l'appui qui a ouvert. */
  private armMenuReleaseGuard(pointerId?: number): void {
    clearTimeout(this.menuGuardTimer);
    this.menuReleaseGuard = true;
    this.menuGuardPointerId = typeof pointerId === 'number' ? pointerId : null;
  }
  /** Relâchement du geste qui a ouvert : on garde le fond inerte
      encore 400 ms pour avaler click/contextmenu parasites, puis
      seuls X, nouvel appui extérieur, Échap ou choix ferment. */
  @HostListener('window:pointerup', ['$event'])
  @HostListener('window:pointercancel', ['$event'])
  onMenuGuardRelease(event: PointerEvent): void {
    if (!this.menuReleaseGuard) return;
    if (this.menuGuardPointerId !== null && event.pointerId !== this.menuGuardPointerId) return;
    clearTimeout(this.menuGuardTimer);
    this.menuGuardTimer = setTimeout(() => {
      this.menuReleaseGuard = false;
      this.menuGuardPointerId = null;
      this.messagePressFired = false;
      this.messagePressMessage = null;
      this.messagePressPointerId = null;
      this.messagePressPointerType = '';
      this.menuOpenedByMouseAt = 0;
    }, 400);
  }
  onMenuBackdropPointerDown(event: PointerEvent, close: () => void): void {
    if (this.menuReleaseGuard) return;
    if (event.target !== event.currentTarget) return;
    if (event.timeStamp <= this.menuOpenedAtPerf) return;
    event.preventDefault(); event.stopPropagation();
    close();
  }
  /** Le click du relâchement est avalé, il ne ferme jamais le menu. */
  onMenuBackdropClick(event: Event): void {
    event.preventDefault(); event.stopPropagation();
  }
  trackConversation(_: number, c: any): string { return String(c?.id || ''); }
  convDisplayName(c: any): string { if (c?.otherDeleted || c?.otherName === 'Chef not found') return this.language.t('Chef not found'); return this.convIsBrand(c) ? 'Chefs’ Compass' : normalizeBrandName(c?.otherName); }
  trackMessage(_: number, m: any): string { return String(m?.id || ''); }
  /** Polling sans clignotement : si le serveur renvoie la même chose,
      on garde l'ancien tableau (même référence) au lieu de re-rendre
      la liste / le fil toutes les 12 s. */
  private sameData(a: any, b: any): boolean {
    try { return JSON.stringify(a) === JSON.stringify(b); } catch { return false; }
  }
  /** Swipe bas sur la poignée du menu = fermeture douce. */
  onMenuGrabDown(event: PointerEvent): void { this.menuDragStartY = event.clientY; (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId); }
  onMenuGrabMove(event: PointerEvent): void {
    if (this.menuDragStartY === null) return;
    if (event.clientY - this.menuDragStartY >= 44) { this.menuDragStartY = null; if (this.menuMessage) this.closeMessageMenu(); else if (this.confirmDeleteConversation) this.closeConfirmDelete(); else this.closeConversationMenu(); }
  }
  onMenuGrabUp(): void { this.menuDragStartY = null; }
  messageMenuDate(message: any): string {
    const d = new Date(message?.createdAt); if (isNaN(d.getTime())) return '';
    try { return new Intl.DateTimeFormat(this.language.lang, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(d); }
    catch { return this.language.formatDate(message?.createdAt); }
  }
  reactionSummary(message: any): { emoji: string; count: number; mine: boolean }[] {
    const map = new Map<string, { emoji: string; count: number; mine: boolean }>();
    for (const r of (Array.isArray(message?.reactions) ? message.reactions : [])) {
      const cur = map.get(r.emoji) || { emoji: r.emoji, count: 0, mine: false };
      cur.count++; if (String(r.userId) === String(this.myId)) cur.mine = true;
      map.set(r.emoji, cur);
    }
    return [...map.values()];
  }
  async reactToMessage(message: any, emoji: string): Promise<void> {
    this.closeMessageMenu();
    try {
      const r: any = await this.api.reactMessage(String(message.id), emoji);
      const updated = r?.message; if (updated) this.messages = this.messages.map((m) => String(m.id) === String(updated.id) ? updated : m);
    } catch { this.messageError = 'The reaction was not saved. Please try again.'; }
  }
  replyToMessage(message: any): void { this.replyingTo = message; this.closeMessageMenu(); }
  cancelReply(): void { this.replyingTo = null; }
  replyQuoteText(message: any): string {
    return String(message?.replyTo?.text || message?.replyTo?.recipeName || '');
  }
  async copyMessage(message: any): Promise<void> {
    const text = String(message?.text || message?.recipeName || '');
    this.closeMessageMenu();
    try { await navigator.clipboard.writeText(text); this.messageError = 'Copied.'; }
    catch { this.messageError = 'Copy failed. Please try again.'; }
  }
  get forwardChoices(): any[] {
    const currentOther = String(this.withConversation?.otherId || '');
    const seen = new Set<string>();
    return this.conversationsList.filter((c) => {
      const id = String(c.otherId || '');
      if (!id || id === currentOther || c.status !== 'approved' || seen.has(id)) return false;
      seen.add(id); return true;
    });
  }
  startForward(message: any): void { this.forwardMessageTarget = message; this.forwardSelected = new Set(); }
  toggleForward(id: string): void {
    const key = String(id);
    if (this.forwardSelected.has(key)) this.forwardSelected.delete(key); else this.forwardSelected.add(key);
  }
  async sendForward(): Promise<void> {
    if (!this.forwardMessageTarget || !this.forwardSelected.size || this.messageBusy) return;
    this.messageBusy = true;
    try {
      const r: any = await this.api.forwardMessage(String(this.forwardMessageTarget.id), [...this.forwardSelected]);
      this.messageError = r?.ok ? 'Forwarded.' : 'Forwarded to some members only.';
      this.closeMessageMenu(); await this.loadConversations();
    } catch { this.messageError = 'The message was not forwarded. Please try again.'; }
    finally { this.messageBusy = false; }
  }
  async translateMessage(message: any): Promise<void> {
    this.closeMessageMenu();
    try {
      const r: any = await this.api.translateMessage(String(message.id), this.language.lang);
      if (r?.translatedText) this.translatedMessages[String(message.id)] = r.translatedText;
    } catch (e: any) {
      this.messageError = e?.status === 501 || e?.body?.configured === false
        ? 'Translation is not available yet. The original message stays as it is.'
        : 'Translation failed. The original message stays as it is.';
    }
  }
  async togglePinMessage(message: any): Promise<void> {
    const pin = String(this.pinnedMessage?.id || '') !== String(message.id);
    this.closeMessageMenu();
    try {
      const r: any = await this.api.pinMessage(String(message.id), pin);
      this.pinnedMessage = r?.pinnedMessage || null;
    } catch { this.messageError = 'The pin was not saved. Please try again.'; }
  }
  async hideMessageForMe(message: any): Promise<void> {
    this.closeMessageMenu();
    try {
      await this.api.hideMessage(String(message.id));
      this.messages = this.messages.filter((m) => String(m.id) !== String(message.id));
      if (String(this.pinnedMessage?.id || '') === String(message.id)) this.pinnedMessage = null;
    } catch { this.messageError = 'The message was not hidden. Please try again.'; }
  }
  async reportMessage(message: any): Promise<void> {
    this.closeMessageMenu();
    if (!message?.id || this.reportedMessages.has(String(message.id))) return;
    try {
      await this.api.reportMessage(String(message.id));
      this.reportedMessages.add(String(message.id));
    } catch { this.messageError = 'The report was not sent. Please try again.'; }
  }
  async deleteMessage(message: any): Promise<void> {
    this.closeMessageMenu();
    if (!message?.id || !this.isOwnMessage(message)) return;
    // Admin, propre message : confirmation simple directe, pas d'e-mail niveau 2.
    if (true) {
      let confirmed = false;
      try { confirmed = window.confirm(this.language.t('Delete this message for everyone?')); } catch { confirmed = false; }
      if (!confirmed) return;
      try {
        await this.api.deleteMessage(String(message.id));
        this.messages = this.messages.filter((m: any) => String(m.id) !== String(message.id));
        if (String(this.pinnedMessage?.id || '') === String(message.id)) this.pinnedMessage = null;
        this.messageError = 'Message deleted.';
      } catch { this.messageError = 'The message was not deleted. Please try again.'; }
      return;
    }
    try {
      await this.api.deleteMessage(String(message.id));
      this.messageError = 'Deletion requested: check the admin email to confirm. Nothing is deleted yet.';
    } catch { this.messageError = 'The message was not deleted. Please try again.'; }
  }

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
  get recipientChoices() { const q = this.recipientFilter.trim().toLowerCase(); return this.profiles.filter((p) => !p.isOwn && (!this.isAdmin || p.requestStatus === 'approved') && (!q || p.name.toLowerCase().includes(q))).slice(0, 20); }

  chooseRecipient(name: string): void { this.recipientName = name; this.shareSent = false;     }
  backToRecipientChoice(): void { this.recipientName = ''; this.shareSent = false;     }

  /**
   * Envoie la demande de connexion AVEC la recette jointe :
   * profil approuvé réel -> API ; profil démo -> simulation locale
   * étiquetée. En cas d'échec API, aucun faux envoi.
   */
  async sendRequestWithRecipe(): Promise<void> {
    if (!this.recipientName || !this.pendingRecipe || this.contactBusy) return;
    if (this.isAdmin && this.recipientProfile?.requestStatus !== 'approved') { this.contactError = 'Admins do not send or receive invitations. Nothing was sent.'; return; }
    this.contactError = '';
    const recipient = this.recipientProfile;
    if (recipient?.id && !recipient.isDemo) {
      if (!this.api.hasToken) { this.openLogin(); return; }
      this.contactBusy = true;
      try {
        await this.api.shareRecipe(recipient.id, this.recipesService.apiIdFor(this.pendingRecipe.id), 'look', this.language.lang);
        await this.loadConversations();
        this.shareSent = true;
      } catch (e) {
        const err = e as ApiError;
        this.contactError = err?.status === 403
          ? 'Your profile is awaiting approval: discussion requests are blocked until an administrator approves it. Nothing was sent.'
          : 'Nothing has been sent. Please try again.';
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
        this.contactError = 'The request was not cancelled. Please try again.';
      } finally { this.contactBusy = false; }
      return;
    }
    const all = this.readRequests(); delete all[name]; this.writeRequests(all);
    if (name === this.recipientName) this.shareSent = false;
  }

  /** Identité stable des cartes personnes : le getter profiles recrée les
   *  objets à chaque cycle (présence 12 s), sans trackBy Angular détruisait
   *  et recréait les liens — le clic tombait sur un nœud remplacé. */
  trackPerson(_index: number, person: { id?: string; name: string }): string {
    return person.id ? 'id:' + person.id : 'name:' + person.name.toLowerCase();
  }
  /** Navigation explicite au clic (démo, réel, admin, soi-même).
   *  Clic modifié (Ctrl/Cmd/milieu) : laisser le navigateur ouvrir l'onglet. */
  openProfile(person: { name: string; isOwn?: boolean }, event: MouseEvent): void {
    if (this.touchClickSuppressed(event)) return;
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    void this.router.navigate(person.isOwn ? ['/mon-profil'] : ['/profile', person.name]);
  }

  openConversation(name: string): void { this.withConversationId = ''; this.withId = ''; this.withName = name; this.chatWindowState = 'expanded'; this.resetChatScroll(); this.tab = 'chat'; this.view = 'conversations'; this.messages = []; void this.loadMessages(true); }
  /** Marche arrière du fil : retour à la liste Mes discussions. */
  get withOtherId(): string { return String(this.withConversation?.otherId || this.withPerson?.id || ''); }
  get withMuted(): boolean { return !!this.withConversation?.muted; }
  async openUserSheet(): Promise<void> {
    if (this.withOtherDeleted) return; // profil supprimé : aucun accès
    this.userSheetOpen = true; this.sheetOptionsOpen = false; this.sheetPrivacyOpen = false;
    this.sheetConfirmBlock = false; this.sheetNotice = ''; this.sheetTab = 'media';
    if (this.withOtherId && !this.withIsBrand && this.api.hasToken) {
      try { const list: any[] = await this.api.blockedUsers(); this.withBlocked = (list || []).some((u: any) => String(u.id) === this.withOtherId); } catch { /* état inconnu */ }
    }
  }
  closeUserSheet(): void { this.userSheetOpen = false; }
  async toggleSheetMute(): Promise<void> {
    const c = this.withConversation; if (!c || this.sheetBusy) return;
    this.sheetBusy = true;
    try { await this.api.conversationPreferences(String(c.id), { muted: !c.muted }); await this.loadConversations(); }
    catch { this.sheetNotice = 'Nothing was changed. Please try again.'; }
    finally { this.sheetBusy = false; }
  }
  async toggleSheetBlock(): Promise<void> {
    if (!this.withOtherId || this.sheetBusy) return;
    this.sheetBusy = true;
    try {
      if (this.withBlocked) { await this.api.unblockUser(this.withOtherId); this.withBlocked = false; this.sheetNotice = 'Member unblocked.'; }
      else { await this.api.blockUser(this.withOtherId); this.withBlocked = true; this.sheetNotice = 'Member blocked. They can no longer contact you.'; await this.loadConversations(); }
      this.sheetConfirmBlock = false;
    } catch { this.sheetNotice = 'Nothing was changed. Please try again.'; }
    finally { this.sheetBusy = false; }
  }
  /** Signaler = signaler le dernier message reçu de cette personne (endpoint existant). */
  get lastOtherMessage(): any | null {
    const others = this.messages.filter((m) => !this.isOwnMessage(m) && m.moderationStatus !== 'deleted');
    return others.length ? others[others.length - 1] : null;
  }
  async reportFromSheet(): Promise<void> {
    const m = this.lastOtherMessage; if (!m || this.sheetBusy) return;
    this.sheetBusy = true;
    try { await this.api.reportMessage(String(m.id)); this.reportedMessages.add(String(m.id)); this.sheetNotice = 'Reported. Thank you.'; }
    catch { this.sheetNotice = 'The report was not sent. Please try again.'; }
    finally { this.sheetBusy = false; }
  }
  get sharedRecipes(): any[] { return this.messages.filter((m) => m.recipeId && m.moderationStatus === 'approved'); }
  get sharedLinks(): Array<{ url: string; message: any }> {
    const out: Array<{ url: string; message: any }> = [];
    const re = /https?:\/\/[^\s<>"')\]]+/gi;
    for (const m of this.messages) { const found = String(m.text || '').match(re) || []; for (const url of found) out.push({ url, message: m }); }
    return out;
  }
  openChatSearch(): void { this.userSheetOpen = false; this.chatSearchOpen = true; this.chatSearchIndex = 0; }
  closeChatSearch(): void { this.chatSearchOpen = false; this.chatSearchQuery = ''; this.chatSearchIndex = 0; }
  get chatSearchResults(): any[] {
    const q = this.chatSearchQuery.trim().toLowerCase(); if (!q) return [];
    return this.messages.filter((m) => String(m.text || '').toLowerCase().includes(q) || String(m.recipeName || '').toLowerCase().includes(q));
  }
  isSearchHit(message: any): boolean { return !!this.chatSearchQuery.trim() && this.chatSearchResults.some((m) => String(m.id) === String(message.id)); }
  isSearchCurrent(message: any): boolean { const r = this.chatSearchResults; return !!r.length && String(r[Math.min(this.chatSearchIndex, r.length - 1)].id) === String(message.id); }
  onChatSearchChange(): void { this.chatSearchIndex = 0; if (this.chatSearchResults.length) this.jumpToSearchResult(0); }
  /* Autocomplétion de toutes les barres Communauté/Discussions :
     dès les premières lettres, Entrée complète et lance. */
  get peopleSuggestions(): string[] { return uniqueSuggestions(this.profiles.map((p) => p.name)); }
  get recipientSuggestions(): string[] { return uniqueSuggestions(this.recipientChoices.map((p) => p.name)); }
  get chatSuggestions(): string[] {
    const words = this.messages.flatMap((m) => String(m.text || '').split(/\s+/))
      .filter((word) => word.length > 2);
    return uniqueSuggestions([...words, ...this.messages.map((m) => String(m.recipeName || ''))]).slice(0, 200);
  }
  showPeopleSuggestions = false;
  get visiblePeopleSuggestions(): string[] {
    return this.showPeopleSuggestions ? matchingSuggestions(this.peopleSearch, this.peopleSuggestions) : [];
  }
  pickPeopleSuggestion(word: string): void { this.peopleSearch = word; this.showPeopleSuggestions = false; this.onPeopleSearch(); }
  completePeopleSearch(): void { this.showPeopleSuggestions = false; this.peopleSearch = firstCompletion(this.peopleSearch, this.peopleSuggestions); this.onPeopleSearch(); }
  completeRecipientSearch(): void { this.recipientFilter = firstCompletion(this.recipientFilter, this.recipientSuggestions); }
  completeChatSearch(): void { this.chatSearchQuery = firstCompletion(this.chatSearchQuery, this.chatSuggestions); this.onChatSearchChange(); }
  stepChatSearch(direction: 1 | -1): void {
    const n = this.chatSearchResults.length; if (!n) return;
    this.chatSearchIndex = (this.chatSearchIndex + direction + n) % n;
    this.jumpToSearchResult(this.chatSearchIndex);
  }
  private jumpToSearchResult(index: number): void {
    const target = this.chatSearchResults[index]; if (!target) return;
    const run = () => {
      const thread = this.chatThread?.nativeElement; if (!thread) return;
      const el = thread.querySelector(`[data-msg-id="${String(target.id)}"]`) as HTMLElement | null;
      if (el) { this.chatStickToBottom = false; el.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
    };
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(run); else setTimeout(run, 0);
  }
  backToConversations(): void {
    this.withName = ''; this.withConversationId = ''; this.withId = ''; this.messages = []; this.messageError = ''; this.userSheetOpen = false; this.chatSearchOpen = false; this.chatSearchQuery = '';
    this.resetChatScroll(); this.syncChatBodyClass();
    this.tab = 'chat'; this.view = 'conversations';
    void this.loadConversations();
    void this.router.navigate([], { relativeTo: this.route, queryParams: { with: null, conversation: null, withId: null }, queryParamsHandling: 'merge' });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }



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
  get withOnline(): boolean { if (this.withIsBrand) return false; const c = this.conversationsList.find((x: any) => x.otherName === this.withName || String(x.id) === this.withConversationId); if (c) return c.otherOnline === true; const p = this.apiProfiles.find((x: any) => [x.firstName, x.lastName].filter(Boolean).join(' ') === this.withName); if (p) return p.online === true; return this.withIsOwn && !this.api.hasToken; }
  get withSpecialty(): string { const sp = this.withPerson?.specialty || demoProfile(this.withName)?.specialty || ''; return sp === 'Member profile' ? '' : sp; }

  /**
   * Communauté = espace humain, pas un second catalogue.
   * On montre seulement les dernières créations des membres ;
   * le catalogue complet et les filtres culinaires vivent dans
   * « Toutes les recettes ». Même recette, même id, mêmes
   * favoris/commentaires : seul le point d'affichage change.
   */
  private get memberCreationsPool(): Recipe[] {
    const seen = new Set<string>();
    return this.recipes.filter((r) => {
      const key = String(r.apiId || r.id);
      if (seen.has(key)) return false;
      seen.add(key);
      return this.isMemberCreation(r) && this.recipeInScope(r);
    }).sort((a, b) => this.creationTime(b) - this.creationTime(a));
  }
  get creationCategoryOptions() { return this.creationCategoryKeys.map((key) => ({ key, count: this.memberCreationsPool.filter((r) => r.category?.categoryName === key).length })); }
  get creationCountryOptions() {
    const counts = new Map<string, number>();
    for (const r of this.memberCreationsPool) { const c = r.country?.countryName; if (c) counts.set(c, (counts.get(c) || 0) + 1); }
    return [...counts.entries()].map(([key, count]) => ({ key, count })).sort((a, b) => a.key.localeCompare(b.key));
  }
  get activeCreationFilterCount(): number { return this.appliedCategories.size + this.appliedCountries.size; }
  get draftCreationResultCount(): number { return this.filterCreations(this.draftCategories, this.draftCountries).length; }
  private filterCreations(cats: Set<string>, countries: Set<string>): Recipe[] {
    return this.memberCreationsPool.filter((r) =>
      (!cats.size || cats.has(r.category?.categoryName || '')) &&
      (!countries.size || countries.has(r.country?.countryName || '')));
  }
  get latestMemberCreations(): Recipe[] {
    const list = this.filterCreations(this.appliedCategories, this.appliedCountries);
    // Filtre actif : liste complète, même nombre que le compteur Appliquer.
    return this.activeCreationFilterCount ? list : list.slice(0, 8);
  }
  trackCreation(_index: number, recipe: Recipe): string { return String(recipe.apiId || recipe.id); }
  trackFilterOption(_index: number, option: { key: string }): string { return option.key; }
  onTouchGestureStart(event: PointerEvent): void {
    if (event.pointerType === 'mouse') return;
    this.suppressTouchClickUntil = 0; // nouveau geste : un tap franc après un scroll doit sélectionner
    this.touchGesture = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
  }
  onTouchGestureMove(event: PointerEvent): void {
    const g = this.touchGesture;
    if (!g || g.id !== event.pointerId || g.moved) return;
    if (Math.hypot(event.clientX - g.x, event.clientY - g.y) > 10) {
      g.moved = true;
      this.suppressTouchClickUntil = Date.now() + 700;
    }
  }
  onTouchGestureEnd(event: PointerEvent, cancelled = false): void {
    const g = this.touchGesture;
    if (!g || g.id !== event.pointerId) return;
    if (g.moved || cancelled) this.suppressTouchClickUntil = Date.now() + 700;
    this.touchGesture = null;
  }
  /** true = clic à ignorer (scroll ou clic synthétique après scroll). */
  private touchClickSuppressed(event?: Event): boolean {
    if (Date.now() < this.suppressTouchClickUntil) {
      event?.preventDefault(); event?.stopPropagation();
      return true;
    }
    return false;
  }
  guardCardClick(event: Event): boolean { return this.touchClickSuppressed(event); }
  openCreationRecipe(recipe: Recipe, event: MouseEvent): void {
    if (this.touchClickSuppressed(event)) return;
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    void this.router.navigate(['/recipes', recipe.recipeSlug]);
  }
  openCreationAuthor(recipe: Recipe, event: MouseEvent): void {
    if (this.touchClickSuppressed(event)) return;
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    void this.router.navigate(['/profile', this.authorOf(recipe)]);
  }
  openCreationFilters(event?: Event): void {
    this.draftCategories = new Set(this.appliedCategories);
    this.draftCountries = new Set(this.appliedCountries);
    if (!this.creationFiltersOverlay) {
      const opener = event?.currentTarget instanceof HTMLElement ? event.currentTarget : null;
      this.creationFiltersOverlay = this.overlayScroll.acquire({ lockPage: true, opener });
    }
    if (!this.creationFiltersHistoryEntry) {
      window.history.pushState({ ...(window.history.state || {}), ccCommunityFilters: true }, '', window.location.href);
      this.creationFiltersHistoryEntry = true;
    }
    this.creationFiltersOpen = true;
  }
  closeCreationFilters(event?: Event): void {
    if (event && this.touchClickSuppressed(event)) return;
    if (!this.creationFiltersOpen) return;
    const consumeHistory = this.creationFiltersHistoryEntry && !!(window.history.state as any)?.ccCommunityFilters;
    this.creationFiltersHistoryEntry = false;
    this.finishCloseCreationFilters();
    if (consumeHistory) {
      this.ignoreNextCreationFiltersPop = true;
      window.history.back();
    }
  }
  private finishCloseCreationFilters(): void {
    this.creationFiltersOpen = false;
    this.creationFiltersOverlay?.release(true);
    this.creationFiltersOverlay = null;
  }
  toggleDraftCategory(key: string, event?: Event): void { if (this.touchClickSuppressed(event)) return; const next = new Set(this.draftCategories); next.has(key) ? next.delete(key) : next.add(key); this.draftCategories = next; }
  toggleDraftCountry(key: string, event?: Event): void { if (this.touchClickSuppressed(event)) return; const next = new Set(this.draftCountries); next.has(key) ? next.delete(key) : next.add(key); this.draftCountries = next; }
  applyCreationFilters(event?: Event): void {
    if (this.touchClickSuppressed(event)) return;
    this.appliedCategories = new Set(this.draftCategories);
    this.appliedCountries = new Set(this.draftCountries);
    this.closeCreationFilters();
  }
  resetCreationFilters(event?: Event): void {
    if (this.touchClickSuppressed(event)) return;
    this.draftCategories = new Set<string>(); this.draftCountries = new Set<string>();
    this.appliedCategories = new Set<string>(); this.appliedCountries = new Set<string>();
  }
  removeCreationFilter(kind: 'category' | 'country', key: string): void {
    if (kind === 'category') { const next = new Set(this.appliedCategories); next.delete(key); this.appliedCategories = next; }
    else { const next = new Set(this.appliedCountries); next.delete(key); this.appliedCountries = next; }
  }
  @HostListener('document:keydown.escape') onEscapeFilters(): void { this.closeCreationFilters(); }

  private isMemberCreation(recipe: Recipe): boolean {
    if (recipe.moderationStatus && recipe.moderationStatus !== 'approved') return false;
    if (recipe.ownerProfilePaused) return false;
    if (recipe.ownerId) return true;
    if (this.isLocal(recipe)) return true;
    const author = this.authorOf(recipe).trim().toLowerCase();
    return !!author && !isBrandName(author) && author !== 'approved member';
  }

  private creationTime(recipe: Recipe): number {
    const date = Date.parse(recipe.createdAt || recipe.updatedAt || '');
    if (!Number.isNaN(date)) return date;
    return recipe.id > 1_000_000_000_000 ? recipe.id : 0;
  }

  /** Retour haut seulement après un long scroll (pas collé en permanence). */
  @HostListener('window:scroll')
  onWindowScroll(): void {
    this.showBackToTop = window.scrollY > Math.max(1200, window.innerHeight * 1.5);
  }
  backToTop(): void { window.scrollTo({ top: 0, behavior: 'smooth' }); }

  get realMemberCount(): number { return this.apiProfiles.filter((p) => p.role !== 'admin' && p.isTestProfile !== true).length; }
  get exampleProfileCount(): number { return this.profiles.filter((p) => p.isDemo).length; }
  get memberCreationCount(): number {
    const seen = new Set<string>();
    return this.recipes.filter((r) => {
      const key = String(r.apiId || r.id);
      if (seen.has(key)) return false;
      seen.add(key);
      return this.isMemberCreation(r) && r.isTestRecipe !== true && !this.isDemoAuthor(r);
    }).length;
  }
  get localCount(): number {
    return this.recipes.filter((r) => this.isLocal(r)).length;
  }

  get countryCount(): number {
    return new Set(this.recipes.filter((r) => this.isMemberCreation(r) && r.isTestRecipe !== true && !this.isDemoAuthor(r)).map((r) => r.country?.countryName).filter(Boolean)).size;
  }

  get commentCount(): number {
    return this.userService.localCommentCount();
  }

  commentsOf(recipe: Recipe): DemoComment[] {
    if (recipe.apiId) {
      return [...(this.serverComments[recipe.id] || [])].slice(-5);
    }
    return this.userService.getLatestCommentsByRecipeId(recipe.id, 5);
  }
  commentCountOf(recipe: Recipe): number {
    return recipe.apiId
      ? (this.serverComments[recipe.id]?.length || 0)
      : this.userService.getCommentsByRecipeId(recipe.id).length;
  }
  async loadServerComments(recipe: Recipe): Promise<void> {
    if (!recipe.apiId) return;
    try {
      const list = await this.api.comments(String(recipe.apiId));
      this.serverComments[recipe.id] = (Array.isArray(list) ? list : []).map((c: any) => ({
        id: c.id, recipeId: recipe.id, content: c.content || c.comment || '',
        score: Number(c.score ?? c.rating) || 0, date: c.date || c.createdAt || '',
        author: c.authorName || 'Approved member', authorPhoto: c.authorPhoto || null,
        userId: c.userId, server: true,
      }));
    } catch {
      this.commentErrors[recipe.id] = 'Comments could not be loaded. Please try again.';
    }
  }
  isOwnServerComment(comment: DemoComment): boolean {
    return !!comment.server && !!comment.userId && String(comment.userId) === this.myId;
  }
  async reportComment(comment: DemoComment): Promise<void> {
    if (!comment.id || this.reportedComments.has(String(comment.id))) return;
    try {
      await this.api.reportComment(String(comment.id));
      this.reportedComments.add(String(comment.id));
    } catch { /* le bouton reste disponible pour réessayer */ }
  }
  async deleteServerComment(recipe: Recipe, comment: DemoComment): Promise<void> {
    if (!comment.id || !this.isOwnServerComment(comment)) return;
    try {
      await this.api.deleteComment(String(comment.id));
      this.commentErrors[recipe.id] = 'Deletion requested: check the admin email to confirm. Nothing is deleted yet.';
    } catch {
      this.commentErrors[recipe.id] = 'The comment was not deleted. Please try again.';
    }
  }

  toggleComments(recipe: Recipe): void {
    if (this.openComments[recipe.id]) {
      this.closeComments(recipe.id, true);
    } else {
      // Desktop : un seul panneau overlay à la fois. Mobile inchangé.
      if (window.innerWidth >= 901) {
        Object.keys(this.openComments).forEach((id) => {
          if (this.openComments[Number(id)]) this.closeComments(Number(id), false);
        });
      }
      this.commentOverlays[recipe.id] = this.overlayScroll.acquire();
      this.openComments[recipe.id] = true;
      void this.loadServerComments(recipe);
    }
  }

  private closeComments(id: number, restore: boolean): void {
    this.openComments[id] = false;
    this.commentOverlays[id]?.release(restore);
    delete this.commentOverlays[id];
  }

  /** Desktop : clic extérieur ou Échap ferme le panneau commentaires. */
  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (window.innerWidth < 901) return;
    if (!Object.values(this.openComments).some(Boolean)) return;
    if ((event.target as HTMLElement)?.closest?.('.community_comments')) return;
    Object.keys(this.openComments).forEach((id) => {
      if (this.openComments[Number(id)]) this.closeComments(Number(id), false);
    });
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.menuMessage) { this.closeMessageMenu(); return; }
    if (this.confirmDeleteConversation) { this.closeConfirmDelete(); return; }
    if (this.menuConversation) { this.closeConversationMenu(); return; }
    if (window.innerWidth < 901) return;
    Object.keys(this.openComments).forEach((id) => {
      if (this.openComments[Number(id)]) this.closeComments(Number(id), true);
    });
  }

  setCommentRating(recipe: Recipe, rating: number): void {
    this.commentRatings[recipe.id] = this.commentRatings[recipe.id] === rating ? 0 : rating;
  }

  async addComment(recipe: Recipe): Promise<void> {
    const text = (this.commentDrafts[recipe.id] || '').trim();
    if (text.length < 5) {
      this.commentErrors[recipe.id] = 'Comment must be at least 5 characters.';
      return;
    }
    if (recipe.apiId) {
      if (!this.api.hasToken) { this.openLogin(); return; }
      if (this.commentBusy[recipe.id]) return;
      this.commentBusy[recipe.id] = true;
      try {
        const created = await this.api.addComment(String(recipe.apiId), { content: text, rating: this.commentRatings[recipe.id] || undefined });
        this.serverComments[recipe.id] = [...(this.serverComments[recipe.id] || []), {
          id: created.id, recipeId: recipe.id, content: created.content || created.comment || text,
          score: Number(created.score ?? created.rating) || 0, date: created.date || created.createdAt || '',
          author: created.authorName || 'Approved member', userId: created.userId, server: true,
        }];
      } catch (e) {
        const err = e as ApiError;
        this.commentErrors[recipe.id] = err?.code === 'comment-invalid-content'
          ? 'Your comment was not published: it looks like spam or off-topic text. Please write a real comment about this recipe.'
          : err?.code === 'comment-language-blocked'
          ? (err.body?.sanction === 'banned' ? 'Your comment was not published: rude language. Your account is suspended for 7 days.'
            : err.body?.sanction === 'muted' ? 'Your comment was not published: rude language. Your comments are now blocked for 24 hours.'
            : 'Your comment was not published: rude language. This is a warning: next time, comments will be blocked for 24 hours.')
          : err?.code === 'comment-muted' ? 'Your comments are blocked for 24 hours after rude language. Nothing was published.'
          : err?.status === 403
          ? 'Your profile is awaiting approval: comments unlock after approval. Nothing was published.'
          : 'Your comment was not published. Please try again.';
        return;
      } finally { this.commentBusy[recipe.id] = false; }
    } else {
      this.userService.addComment(recipe.id, text, this.commentRatings[recipe.id] || 0);
    }
    this.commentDrafts[recipe.id] = '';
    this.commentRatings[recipe.id] = 0;
    this.commentErrors[recipe.id] = '';
    this.openComments[recipe.id] = true;
  }
  openLogin(): void { this.loginModal.open(); }  get isGuest(): boolean { return !(this.api.hasToken && !!this.api.currentUser?.id); }
  get sentRequests() { return this.profiles.filter((p) => p.requested && !p.isOwn); }}
