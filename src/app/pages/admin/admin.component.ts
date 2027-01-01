import { Component, OnDestroy, OnInit } from '@angular/core';
import { ApiError, ApiService } from 'src/app/services/api/api.service';
import { LanguageService } from 'src/app/services/language/language.service';
import { SiteContentService } from 'src/app/services/site-content/site-content.service';
import { normalizeBrandName } from 'src/app/services/brand-name';
import { matchingSuggestions } from 'src/app/services/autocomplete';
import { RecipesService } from 'src/app/services/recipes/recipes.service';

/**
 * Modération API : file (profils en attente pour l'admin, images pour
 * admin/modérateur) et rôles (admin seulement).
 * Accès : session admin/modérateur approuvée seulement.
 * Aucun code d'accès : connexion au compte admin obligatoire.
 * Toute action ne se dit réussie qu'après réponse API + rechargement.
 */
@Component({
  selector: 'app-admin',
  templateUrl: './admin.component.html',
  styleUrls: ['./admin.component.scss'],
})
export class AdminComponent implements OnInit, OnDestroy {
  queue: any = null;
  audience: any = null;
  audienceResetConfirmation = '';
  users: any[] = [];
  /* Suppression de profil : motif obligatoire avant le niveau 2,
     historique permanent des motifs (Admin > Membres). */
  deleteFormId = '';
  deleteReason = '';
  deletionHistory: any[] = []; deletionTotal = 0; deletionOffset = 0; deletionStatus = ''; deletionQuery = ''; deleteContentToo = false;
  allRecipes: any[] = [];
  selectedRecipeIds = new Set<string>();
  reviewedDuplicateKeys = new Set<string>(this.readReviewedDuplicates());
  showReviewedDuplicates = false;
  bulkEnabled: Record<string, boolean> = {};
  bulkValues: Record<string, string> = { recipe_type: '', country_of_origin: '', difficulty: '', prep_time: '', cook_time: '', price: '', moderationStatus: 'approved', allergens: '', diet: '', tags: '' };
  bulkPreview: any = null;
  bulkPatch: any = null;
  importPayload: any = null;
  importPreview: any = null;
  bulkJournal: any = null;
  /* Repérage rapide des recettes : filtres sur les champs réels
     (type, pays, prix, temps, allergènes, régime, statut, étiquettes).
     Sucré/salé et difficulté sont estimés comme dans Recettes, car
     aucun champ dédié n'existe pour toutes les recettes. */
  recipeFilters: { search: string; taste: string; category: string; countries: string[]; difficulty: string; budget: string; diet: string; allergen: string; time: string; status: string; tag: string; owner: string } =
    { search: '', taste: '', category: '', countries: [], difficulty: '', budget: '', diet: '', allergen: '', time: '', status: '', tag: '', owner: '' };
  /* Simplification UX : filtres et modification en lot replies par
     defaut, detail recette seulement a la demande. */
  recipeFiltersOpen = false;
  bulkEditOpen = false;
  recipeDetailId = '';
  recipeSort = 'title';
  editingRecipeId = '';
  editValues: Record<string, string> = {};
  editPreview: any = null;
  editPayload: any = null;
  /* Cache léger : options, compteurs et liste filtrée ne sont
     recalculés que si les recettes ou les filtres changent. */
  private recipeOptionsCache: { source: any[]; values: Record<string, string[]> } | null = null;
  private recipeCountCache: { source: any[]; values: Map<string, number> } | null = null;
  private filteredCache: { source: any[]; key: string; values: any[] } | null = null;
  error = '';
  message = '';
  loading = false;
  busyId = '';
  /* Profil test simple : peu de champs, pas l'interface client. */
  testFirstName = '';
  testProfileEmail = '';
  testPassword = '';
  testSpecialty = '';
  testApprove = true;
  testProfileFeedback = '';
  /* Mot de passe temporaire TEST : affiché une seule fois, jamais stocké côté front. */
  resetTestPassword: { userId: string; email: string; password: string } | null = null;
  resetTestPasswordCopied = false;
  directUserId = '';
  directText = '';
  /* Envoi admin : destinataire (une personne / tous) × mode
     (chat répondable / notification seule non répondable),
     e-mail en option séparée (site / site+e-mail / e-mail seul). */
  sendTarget: 'one' | 'all' = 'one';
  sendMode: 'chat' | 'notification' = 'chat';
  /* Mode modérateur : exception explicite, discussion répondable.
     Défaut false = membre ne peut pas répondre au fil Chefs’ Compass. */
  sendReplyable = false;
  sendChannel = 'site';
  emailTemplates: any = null;
  siteContent: any = null;
  contentLang = 'fr';
  emailKind = 'verify';
  blankChannel: 'both' | 'email' = 'both';
  emailLang = 'fr';
  emailKinds = [
    { id: 'verify', label: 'Welcome / email confirmation' },
    { id: 'welcome', label: 'Welcome after confirmation' },
    { id: 'profileApproved', label: 'Profile approved' },
    { id: 'profileRejected', label: 'Profile refused' },
    { id: 'profilePhotoRejected', label: 'Profile photo refused' },
    { id: 'reset', label: 'Forgot password' },
    { id: 'announcement', label: 'Announcement to everyone (email)' },
    { id: 'blank', label: 'Blank email (free title and text)' },
    { id: 'commentWarning', label: 'Comment warning (rude language)' },
    { id: 'commentMuted', label: 'Comments blocked 24 hours (rude language)' },
    { id: 'banned', label: 'Account suspended (ban)' },
    { id: 'unbanned', label: 'Ban lifted' },
    { id: 'profileDeleted', label: 'Profile deleted by admin (with reason)' },
  ];

  /* Onglets Admin par page du site : chaque fonction existante vit dans
     un seul onglet, aucun doublon. */
  adminTabs = [
    { id: 'home', label: 'Home', keywords: 'accueil inicio home banner banniere bandeau hero image imagen portada titre slogan sous-titre couleur couleurs maintenance contenu site texte textes forme formes' },
    { id: 'community', label: 'Community', keywords: 'communaute comunidad community banner banniere bandeau hero image imagen portada profils attente approuver refuser signalements commentaires messages moderation membres photo photos profil membre avatar' },
    { id: 'recipes', label: 'Recipes and favorites', keywords: 'recettes recette recetas doublons doublon duplicates duplicate duplicados fusion merge favoritos favoris favorites banner banniere bandeau hero image imagen portada photos recette images cartes moderation' },
    { id: 'add', label: 'Add a recipe', keywords: 'ajouter ajouter recette anadir receta formulaire validation publication images photos' },
    { id: 'profile', label: 'User profile', keywords: 'profil perfil profile utilisateur photo photos membre avatar confidentialite compte pause moderation' },
    { id: 'notifications', label: 'Notifications', keywords: 'notifications notification annonce message messages chat envoyer avisos cloche son vibration' },
    { id: 'navigation', label: 'Navigation and interface', keywords: 'navigation navi interface boutons bouton buttons botones menu menus barre nav barre-nav header entete en-tete encabezado barra navegacion top menu menu-haut menu haut footer haut bas pied onglet onglets appareil mobile desktop ordinateur tablette responsive ecran' },
    { id: 'emails', label: 'Emails', keywords: 'emails email e-mails e-mail correos correo modeles templates bienvenue mot de passe annonce signature logo' },
    { id: 'audience', label: 'Audience', keywords: 'audience mesure compteurs statistiques partenaires qr promo inscriptions recettes favoris partages discussions' },
    { id: 'shops', label: 'Shops', keywords: 'boutiques boutique magasin magasins epicerie commerces partenaires partenaire ou trouver tiendas tienda socios adresse gps' },
    { id: 'members', label: 'Members', keywords: 'membres membre miembros utilisateurs utilisateur roles role ban bannir debannir supprimer selection pause photo creer profil test mot de passe oublie reinitialiser depannage debogage prueba crear perfil contrasena restablecer' },
  ];
  /* Suggestions de recherche : un toucher remplit la recherche et ouvre la section. */
  adminSearchSuggestions = ['Header', 'Navigation bar', 'Top menu', 'Buttons', 'Banner', 'Banner image', 'Home banner', 'Community banner', 'Favorites banner', 'Home', 'Community', 'Recipes and favorites', 'Possible duplicates', 'User profile', 'Notifications', 'Members', 'Emails'];
  activeTab = 'community';
  adminSearch = '';
  /* Appareil détecté : viewport + pointer/hover, dynamique au redimensionnement.
     Petit écran d'ordinateur (pointer fin + hover) = desktop, pas smartphone. */
  deviceKind: 'desktop' | 'tablet' | 'phone' = 'desktop';
  private deviceListener = (): void => this.updateDevice();
  private loginListener = (): void => { void this.load(); };
  private mediaQueries: MediaQueryList[] = [];

  get readOnlyAdmin(): boolean {
    return this.deviceKind === 'phone' || (this.deviceKind === 'tablet' && window.innerWidth < 900);
  }
  /* Recherche insensible aux accents et au pluriel : « Boutons »,
     « communauté », « e-mails » trouvent leur section. */
  private normalizeSearch(value: string): string {
    return value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  }
  /* Mots de recherche : accents enlevés et pluriel simple ramené au
     singulier (« membres » -> « membre », « boutons » -> « bouton »). */
  private searchWords(value: string): string[] {
    return this.normalizeSearch(value).split(' ').filter(Boolean)
      .map((word) => word.length > 3 && (word.endsWith('s') || word.endsWith('x')) ? word.slice(0, -1) : word);
  }
  get visibleTabs(): any[] {
    const tokens = this.searchWords(this.adminSearch);
    return this.adminTabs.filter((t) => {
      if (this.queue && !this.isAdmin && !['community', 'recipes', 'add', 'navigation'].includes(t.id)) return false;
      if (!tokens.length) return true;
      const haystack = this.normalizeSearch(t.label + ' ' + this.language.t(t.label) + ' ' + t.keywords);
      return tokens.every((token) => haystack.includes(token));
    });
  }
  /* Pertinence pour Entrée : le libellé exact gagne toujours sur un
     simple mot-clé. Ex. « membres » ouvre Membres, pas Communauté
     (qui contient seulement « membre » dans ses mots-clés). */
  private tabSearchScore(tab: any, tokens: string[]): number {
    const labels = [tab.label, this.language.t(tab.label)].map((label) => this.searchWords(label));
    if (labels.some((words) => words.join(' ') === tokens.join(' '))) return 100;
    if (labels.some((words) => tokens.every((token) => words.includes(token)))) return 80;
    /* Préfixe du libellé (« mem » -> Membres) gagne sur un simple
       mot-clé de Communauté/Profil, sinon Entrée ouvre Communauté. */
    if (labels.some((words) => tokens.every((token) =>
      words.some((word) => word.startsWith(token))))) return 60;
    const keywords = this.searchWords(tab.keywords);
    return tokens.reduce((score, token) => score
      + (keywords.includes(token) ? 10
        : keywords.some((word) => word.startsWith(token)) ? 5 : 1), 0);
  }
  applySearchSuggestion(label: string): void {
    this.adminSearch = this.language.t(label);
    this.searchFirstTab();
  }
  showAdminSuggestions = false;
  get visibleAdminSuggestions(): string[] {
    return this.showAdminSuggestions
      ? matchingSuggestions(this.adminSearch, this.autocompleteWords) : [];
  }
  pickAdminSuggestion(word: string): void {
    this.adminSearch = word;
    this.showAdminSuggestions = false;
    this.searchFirstTab();
  }
  get autocompleteWords(): string[] {
    const words = [...this.adminSearchSuggestions, ...this.adminTabs.map((t) => t.label)]
      .map((label) => this.language.t(label));
    return [...new Set(words)];
  }
  selectTab(id: string): void {
    this.activeTab = id;
    setTimeout(() => document.querySelector('.admin_tab--active')
      ?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' }), 0);
  }
  /* Entrée (ou suggestion) : ouvrir directement la section la plus
     pertinente et l'afficher, pas seulement filtrer les onglets. */
  searchFirstTab(): void {
    this.showAdminSuggestions = false;
    const tokens = this.searchWords(this.adminSearch);
    const tabs = this.visibleTabs;
    if (!tabs.length) return;
    const best = tabs.reduce((winner, tab) =>
      this.tabSearchScore(tab, tokens) > this.tabSearchScore(winner, tokens) ? tab : winner, tabs[0]);
    this.selectTab(best.id);
    /* Recherche vidée : tous les onglets et toutes les options de la
       fonction restent affichés, l'onglet lié passe en orange. */
    this.adminSearch = '';
    setTimeout(() => document.querySelector('.admin_section')
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0);
  }
  /* Swipe horizontal sur TOUTE la zone sous les onglets, carte et
     champ entiers compris : gauche = catégorie suivante, droite =
     précédente (boucle). C'est une couche transparente de geste, pas
     un voile qui bloque : un toucher simple garde son bouton/champ,
     un geste vertical garde le scroll natif (touch-action: pan-y),
     seul un glissement nettement horizontal suit le doigt (effet
     slider), ferme le clavier et supprime le clic de relâchement. */
  private swipeStart: { x: number; y: number; axis: '' | 'x' | 'y' } | null = null;
  private suppressClickUntil = 0;
  onAdminTouchStart(event: TouchEvent): void {
    const target = event.target as HTMLElement;
    /* Seul un vrai curseur horizontal garde son geste natif. */
    if (target.closest('button, a, input, select, textarea, [data-no-admin-swipe]')) { this.swipeStart = null; return; }
    const t = event.changedTouches[0];
    this.swipeStart = t ? { x: t.clientX, y: t.clientY, axis: '' } : null;
  }
  onAdminTouchMove(event: TouchEvent): void {
    if (!this.swipeStart) return;
    const t = event.changedTouches[0];
    if (!t) return;
    const dx = t.clientX - this.swipeStart.x;
    const dy = t.clientY - this.swipeStart.y;
    if (!this.swipeStart.axis) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 10) return;
      this.swipeStart.axis = Math.abs(dx) > Math.abs(dy) * 1.2 ? 'x' : 'y';
      if (this.swipeStart.axis === 'x') {
        /* Glissement confirmé depuis un champ : on sort du champ pour
           ne pas ouvrir/fermer le clavier pendant le changement. */
        const active = document.activeElement as HTMLElement | null;
        if (active && active !== document.body) active.blur();
      }
    }
    if (this.swipeStart.axis !== 'x') return;
    if (event.cancelable) event.preventDefault();
    const surface = event.currentTarget as HTMLElement | null;
    if (surface?.style) {
      const follow = Math.max(-36, Math.min(36, dx * 0.35));
      surface.classList.add('admin_fieldset--swiping');
      surface.style.transform = `translateX(${follow}px)`;
    }
  }
  private resetAdminSwipe(event: TouchEvent): void {
    const surface = event.currentTarget as HTMLElement | null;
    if (surface?.style) {
      surface.classList.remove('admin_fieldset--swiping');
      surface.style.transform = '';
    }
  }
  onAdminTouchCancel(event: TouchEvent): void {
    this.swipeStart = null;
    this.resetAdminSwipe(event);
  }
  onAdminTouchEnd(event: TouchEvent): void {
    if (!this.swipeStart) return;
    const t = event.changedTouches[0];
    const dx = t.clientX - this.swipeStart.x;
    const dy = t.clientY - this.swipeStart.y;
    const horizontal = this.swipeStart.axis === 'x';
    this.swipeStart = null;
    this.resetAdminSwipe(event);
    if (!horizontal || Math.abs(dx) < 56 || Math.abs(dx) < Math.abs(dy) * 1.35) return;
    const tabs = this.visibleTabs;
    if (tabs.length < 2) return;
    const index = Math.max(0, tabs.findIndex((tab) => tab.id === this.activeTab));
    const next = (index + (dx < 0 ? 1 : -1) + tabs.length) % tabs.length;
    this.suppressClickUntil = Date.now() + 400;
    this.selectTab(tabs[next].id);
  }
  onAdminClickCapture(event: Event): void {
    if (Date.now() < this.suppressClickUntil) { event.preventDefault(); event.stopPropagation(); }
  }
  updateDevice(): void {
    const w = window.innerWidth;
    const coarse = window.matchMedia('(pointer: coarse)').matches;
    const noHover = window.matchMedia('(hover: none)').matches;
    const touch = coarse || noHover;
    this.deviceKind = touch && w < 768 ? 'phone' : touch && w < 1280 ? 'tablet' : 'desktop';
  }
  get deviceLabel(): string {
    return this.deviceKind === 'phone' ? 'Smartphone' : this.deviceKind === 'tablet' ? 'Tablet' : 'Computer';
  }
  get approvedCount(): number { return this.memberUsers.filter((u) => u.moderationStatus === 'approved').length; }
  get pausedCount(): number { return this.memberUsers.filter((u) => u.profilePaused).length; }
  get bannedCount(): number { return this.memberUsers.filter((u) => u.moderationStatus === 'banned').length; }


  constructor(private api: ApiService, private language: LanguageService, private siteContentService: SiteContentService, private recipesService: RecipesService) {
    // Ancien code d'accès supprimé : effacer toute trace locale.
    try { sessionStorage.removeItem('chefcompass-admin-token'); } catch { /* stockage indisponible */ }
  }

  ngOnInit(): void {
    this.contentLang = this.language.lang;
    this.emailLang = this.language.lang;
    this.updateDevice();
    window.addEventListener('resize', this.deviceListener);
    window.addEventListener('orientationchange', this.deviceListener);
    for (const q of ['(pointer: coarse)', '(hover: none)']) {
      const mq = window.matchMedia(q);
      mq.addEventListener?.('change', this.deviceListener);
      this.mediaQueries.push(mq);
    }
    window.addEventListener('chefcompass-admin-login', this.loginListener);
    if (this.api.hasToken) void this.load();
  }
  ngOnDestroy(): void {
    window.removeEventListener('chefcompass-admin-login', this.loginListener);
    window.removeEventListener('resize', this.deviceListener);
    window.removeEventListener('orientationchange', this.deviceListener);
    for (const mq of this.mediaQueries) mq.removeEventListener?.('change', this.deviceListener);
  }

  get role(): string { return this.queue?.role || ''; }
  get isAdmin(): boolean { return this.role === 'admin'; }
  get profiles(): any[] { return this.queue?.profiles || []; }
  get images(): any[] { return this.queue?.images || []; }
  get profilePhotos(): any[] { return this.queue?.profilePhotos || this.images.filter((i) => i.kind === 'profile-photo'); }
  get recipePhotos(): any[] { return this.queue?.recipePhotos || this.images.filter((i) => i.kind !== 'profile-photo'); }
  get reports(): any[] { return this.queue?.reports || []; }

  async load(): Promise<void> {
    this.loading = true;
    this.error = '';
    try {
      this.queue = await this.api.adminQueue();
      this.users = this.isAdmin ? await this.api.adminUsers() : [];
      if (this.isAdmin) { const d = await this.api.adminDeletionHistory({ limit: 20, offset: this.deletionOffset, ...(this.deletionStatus ? { status: this.deletionStatus } : {}), ...(this.deletionQuery ? { q: this.deletionQuery } : {}) }).catch(() => ({ history: [], total: 0 })); this.deletionHistory = d.history || []; this.deletionTotal = d.total ?? this.deletionHistory.length; }
      this.allRecipes = this.isAdmin ? await this.api.recipes() : [];
      this.audience = this.isAdmin ? await this.api.adminAudience().catch(() => null) : null;
      this.selectedRecipeIds = new Set([...this.selectedRecipeIds].filter((id) => this.allRecipes.some((r) => String(r.id) === id)));
      if (this.signedInAdmin) { try { const r = await this.api.adminEmailTemplates(); this.emailTemplates = r.templates; } catch { this.emailTemplates = null; } try { const c = await this.api.adminSiteContent(); this.siteContent = c.content; } catch { this.siteContent = null; } }
    } catch (e) {
      const err = e as ApiError;
      this.queue = null;
      this.users = [];
      this.allRecipes = [];
      this.error = err?.unreachable
        ? 'Connection problem: nothing was changed. Please try again.'
        : 'Access refused: sign in with an approved admin or moderator account.';
    } finally {
      this.loading = false;
    }
  }

  private async run(id: string, action: () => Promise<any>, successKey: string): Promise<void> {
    // Mobile : profils, signalements, photos, envoi et membres ; gros contenus/couleurs/formes desktop.
    if (this.readOnlyAdmin && !/^(profile|report|image|member|role)-/.test(id) && id !== 'direct-message' && id !== 'announcement' && id !== 'bulk-delete') { this.error = 'On smartphone, you can approve or refuse profiles, hide or keep reported content, approve or refuse photos, send messages or notifications, and manage members. Use a computer for everything else.'; return; }
    if (this.busyId) return;
    this.busyId = id;
    this.error = '';
    this.message = '';
    try {
      const y = window.scrollY;
      await action();
      this.message = successKey;
      await this.load();
      requestAnimationFrame(() => window.scrollTo(0, y));
    } catch (e) {
      const err = e as ApiError;
      this.error = err?.unreachable
        ? 'Connection problem: nothing was changed. Please try again.'
        : 'This action was refused. Nothing was changed.';
    } finally {
      this.busyId = '';
    }
  }

  fillTestProfileExample(): void {
    const stamp = Date.now().toString(36);
    this.testFirstName = this.testFirstName || 'Test';
    this.testProfileEmail = 'test-' + stamp + '@example.com';
    this.testPassword = 'Test-' + stamp + '-chef';
    this.testSpecialty = this.testSpecialty || 'Cuisine de test';
  }
  createTestProfile(): Promise<void> | void {
    this.testProfileFeedback = '';
    if (!this.testFirstName.trim()) { this.testProfileFeedback = 'First name required.'; return; }
    const email = this.testProfileEmail.trim().toLowerCase();
    const domain = email.split('@')[1] || '';
    const testDomain = ['example.com', 'example.org', 'example.net'].includes(domain) || /\.(test|invalid|example)$/.test(domain);
    // Jamais d'e-mail inventé depuis le nom : l'admin saisit lui-même
    // l'adresse de test, c'est elle qui servira à se connecter.
    if (!testDomain) { this.testProfileFeedback = 'Test profile: first name, a test email (example.com, .test…) and a password of 8 characters minimum.'; return; }
    if (this.testPassword.length < 8) this.testPassword = 'Test-' + Date.now().toString(36) + '-chef';
    const data = { firstName: this.testFirstName.trim(), email, password: this.testPassword, specialty: this.testSpecialty.trim(), approve: this.testApprove };
    return this.run('member-test-profile', async () => {
      const r = await this.api.adminCreateTestProfile(data);
      this.testPassword = '';
      this.testProfileFeedback = 'Test profile created and visible in the community: ' + data.firstName + ' (' + data.email + ').';
      return r;
    }, 'Test profile created. It is marked TEST in the member list.');
  }
  async reloadDeletions(): Promise<void> { this.deletionOffset = 0; await this.load(); }
  async deletionPage(delta: number): Promise<void> { this.deletionOffset = Math.max(0, this.deletionOffset + delta * 20); await this.load(); }
  cancelDeletion(h: any): Promise<void> { return this.run('member-deletion-cancel', () => this.api.adminCancelDeletion(h.requestId), 'Deletion request cancelled.'); }
  anonymizeDeletion(h: any): Promise<void> | void {
    if (!this.confirmAction('Anonymize this history entry now? Name, email, photo, bio and direct identifiers will be removed immediately. This cannot be undone.')) return;
    return this.run('member-deletion-anonymize', () => this.api.adminAnonymizeDeletion(h.id), 'Deletion history anonymized.');
  }
  approveProfile(id: string): Promise<void> {
    return this.run('profile-' + id, () => this.api.adminProfileAction(id, 'approve'), 'Profile approved.');
  }
  rejectProfile(id: string): Promise<void> {
    return this.run('profile-' + id, () => this.api.adminProfileAction(id, 'reject'), 'Profile rejected.');
  }
  approveImage(id: string): Promise<void> {
    return this.run('image-' + id, async () => {
      const r = await this.api.adminImageAction(id, 'approve');
      // Catalogue immédiatement à jour, sans attendre un rechargement.
      if (r?.recipe) this.recipesService.upsertApiRecipe(r.recipe);
      void this.recipesService.refreshAll();
      return r;
    }, 'Image approved.');
  }
  rejectImage(id: string): Promise<void> {
    return this.run('image-' + id, async () => {
      const r = await this.api.adminImageAction(id, 'reject');
      if (r?.recipe) this.recipesService.upsertApiRecipe(r.recipe);
      void this.recipesService.refreshAll();
      return r;
    }, 'Image rejected.');
  }
  async rejectProfilePhoto(id: string): Promise<void> {
    const reason = String(this.photoRejectReasons[id] || '').trim();
    if (reason.length < 3) { this.error = 'Write the reason for refusing this profile photo: it will be sent to the member by email and notification.'; return; }
    if (this.readOnlyAdmin === false || true) { /* action mobile autorisée comme les autres photos */ }
    if (this.busyId) return;
    this.busyId = 'image-' + id; this.error = ''; this.message = '';
    try {
      const result = await this.api.adminImageAction(id, 'reject', reason);
      delete this.photoRejectReasons[id];
      await this.load();
      if (result?.emailSent === false) this.error = 'Profile photo refused and member notified on the site, but the email could not be sent. Check the email service.';
      else this.message = 'Profile photo refused. The member received the reason by email and notification.';
    } catch (e) {
      const err = e as ApiError;
      this.error = err?.unreachable ? 'Connection problem: nothing was changed. Please try again.' : 'This action was refused. Nothing was changed.';
    } finally { this.busyId = ''; }
  }
  hideReported(id: string): Promise<void> {
    return this.run('report-' + id, () => this.api.adminContentAction(id, 'approve'), 'Content hidden.');
  }
  keepReported(id: string): Promise<void> {
    return this.run('report-' + id, () => this.api.adminContentAction(id, 'reject'), 'Content kept.');
  }
  private confirmAction(question: string): boolean {
    try { return window.confirm(this.language.t(question)); } catch { return false; }
  }
  selectedUserIds = new Set<string>();
  /** Liste entière des inscrits, jamais soi-même. Les autres admins restent visibles pour pouvoir retirer leur rôle.
      Aucun filtre d'approbation, d'e-mail vérifié, de profil complet,
      de pause ou de bannissement : le statut est affiché à côté. */
  get memberUsers(): any[] {
    return this.users
      .filter((u) => String(u.id) !== String(this.api.currentUser?.id || ''))
      .sort((a, b) => `${a.firstName || ''} ${a.lastName || ''} ${a.email || ''}`.localeCompare(`${b.firstName || ''} ${b.lastName || ''} ${b.email || ''}`));
  }
  get selectableUsers(): any[] { return this.memberUsers; }
  isSelectableUser(u: any): boolean {
    return u.role !== 'admin' && String(u.id) !== String(this.api.currentUser?.id || '');
  }
  toggleSelectedUser(id: string, checked: boolean): void { checked ? this.selectedUserIds.add(id) : this.selectedUserIds.delete(id); }
  selectAllUsers(): void {
    const ids = this.selectableUsers.map((u) => u.id);
    this.selectedUserIds = new Set(ids.slice(0, 50));
    if (ids.length > 50) this.error = 'Maximum 50 members at a time.';
  }
  clearSelectedUsers(): void { this.selectedUserIds.clear(); }
  clearSelectedRecipes(): void { this.selectedRecipeIds.clear(); }
  deleteSelectedUsers(): Promise<void> | void {
    const ids = [...this.selectedUserIds]; if (!ids.length) return;
    if (this.deleteReason.trim().length < 3) { this.error = 'Write the deletion reason: it will be emailed to the person and kept in the history.'; return; }
    if (!this.confirmAction('Request deletion of the selected profiles? Nothing will be deleted yet. An email will be sent to the admin: deletion only happens after opening that email, entering the admin password and typing exactly SUPPRIMER.')) return;
    const reason = this.deleteReason.trim();
    return this.run('bulk-delete', async () => { const r = await this.api.requestDeletions(ids.map((id) => ({ type: 'user', id, contentChoice: this.deleteContentToo ? 'delete' : 'anonymize' })), reason); this.selectedUserIds.clear(); this.deleteReason = ''; return r; }, 'Deletion requested: check the admin email to confirm. Nothing is deleted yet.');
  }
  recipeTitle(r: any): string { return String(r?.name || r?.title || r?.recipe_name || r?.id || ''); }
  toggleSelectedRecipe(id: string, checked: boolean): void {
    if (checked && this.selectedRecipeIds.size >= 50 && !this.selectedRecipeIds.has(id)) { this.error = 'Maximum 50 recipes at a time.'; return; }
    checked ? this.selectedRecipeIds.add(id) : this.selectedRecipeIds.delete(id);
  }
  selectAllRecipes(): void { this.selectFilteredRecipes(); }
  deleteSelectedRecipes(): Promise<void> | void {
    const ids = [...this.selectedRecipeIds]; if (!ids.length) return;
    if (!this.confirmAction('Request deletion of the selected recipes? Nothing will be deleted yet. An email will be sent to the admin: deletion only happens after opening that email, entering the admin password and typing exactly SUPPRIMER.')) return;
    return this.run('bulk-delete', async () => { const r = await this.api.requestDeletions(ids.map((id) => ({ type: 'recipe', id }))); this.selectedRecipeIds.clear(); return r; }, 'Deletion requested: check the admin email to confirm. Nothing is deleted yet.');
  }
  private listValue(value: string): string[] { return value.split(',').map((x) => x.trim()).filter(Boolean); }
  private buildBulkPatch(): any {
    const patch: any = {};
    for (const field of Object.keys(this.bulkValues)) {
      if (!this.bulkEnabled[field]) continue;
      const value = this.bulkValues[field];
      patch[field] = ['allergens', 'diet', 'tags'].includes(field) ? this.listValue(value)
        : ['prep_time', 'cook_time', 'price'].includes(field) ? Number(value) : value.trim();
    }
    return patch;
  }
  get hasPreparedBulkChanges(): boolean {
    if (this.bulkPreview || this.importPreview) return true;
    return Object.keys(this.bulkValues).some((field) => this.bulkEnabled[field]
      || (field === 'moderationStatus' ? this.bulkValues[field] !== 'approved' : !!this.bulkValues[field].trim()));
  }
  cancelBulkChanges(): void {
    if (!this.hasPreparedBulkChanges || this.busyId === 'bulk-recipes') return;
    if (!this.confirmAction('Cancel these prepared changes? Nothing will be applied and your selection will be kept.')) return;
    this.bulkEnabled = {};
    this.bulkValues = { recipe_type: '', country_of_origin: '', difficulty: '', prep_time: '', cook_time: '', price: '', moderationStatus: 'approved', allergens: '', diet: '', tags: '' };
    this.bulkPreview = null; this.bulkPatch = null;
    this.importPreview = null; this.importPayload = null;
    this.error = ''; this.message = 'Changes cancelled. Nothing was applied; your selection is kept.';
  }
  async previewBulkRecipes(): Promise<void> {
    const ids = [...this.selectedRecipeIds]; const patch = this.buildBulkPatch();
    if (!ids.length || !Object.keys(patch).length) { this.error = 'Select recipes and at least one field to change.'; return; }
    this.busyId = 'bulk-recipes'; this.error = ''; this.message = ''; this.bulkPreview = null; this.bulkJournal = null;
    try { this.bulkPreview = await this.api.adminRecipesBulkPreview(ids, patch); this.bulkPatch = patch; }
    catch (e) { this.error = (e as ApiError)?.unreachable ? 'Connection problem: nothing was changed. Please try again.' : 'This action was refused. Nothing was changed.'; }
    finally { this.busyId = ''; }
  }
  async applyBulkRecipes(): Promise<void> {
    if (!this.bulkPreview || !this.bulkPatch) return;
    if (!this.confirmAction('Apply these changes to the selected recipes?')) return;
    const ids = [...this.selectedRecipeIds]; const patch = this.bulkPatch;
    this.busyId = 'bulk-recipes'; this.error = ''; this.message = '';
    try {
      this.bulkJournal = await this.api.adminRecipesBulkApply(ids, patch);
      this.bulkPreview = null; this.bulkPatch = null; this.message = 'Bulk changes applied.';
      await this.load();
    } catch (e) { this.error = (e as ApiError)?.unreachable ? 'Connection problem: nothing was changed. Please try again.' : 'This action was refused. Nothing was changed.'; }
    finally { this.busyId = ''; }
  }
  async exportSelectedRecipes(): Promise<void> {
    const ids = [...this.selectedRecipeIds]; if (!ids.length) return;
    this.busyId = 'bulk-recipes'; this.error = ''; this.message = '';
    try {
      const data = await this.api.adminRecipesExport(ids);
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob); const a = document.createElement('a');
      a.href = url; a.download = 'chefcompass-recipes.json'; a.click(); URL.revokeObjectURL(url);
      this.message = 'JSON export ready.';
    } catch (e) { this.error = (e as ApiError)?.unreachable ? 'Connection problem: nothing was changed. Please try again.' : 'This action was refused. Nothing was changed.'; }
    finally { this.busyId = ''; }
  }
  async onImportRecipesFile(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement; const file = input.files?.[0]; input.value = '';
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) { this.error = 'JSON file refused: 2 MB maximum.'; return; }
    this.busyId = 'bulk-recipes'; this.error = ''; this.message = ''; this.importPreview = null; this.importPayload = null; this.bulkJournal = null;
    try {
      const payload = JSON.parse(await file.text());
      this.importPreview = await this.api.adminRecipesImportPreview(payload);
      this.importPayload = payload;
    } catch (e) {
      this.error = e instanceof SyntaxError ? 'Invalid JSON file. Nothing was changed.'
        : (e as ApiError)?.unreachable ? 'Connection problem: nothing was changed. Please try again.' : 'Import refused. Nothing was changed.';
    } finally { this.busyId = ''; }
  }
  async applyImportRecipes(): Promise<void> {
    if (!this.importPreview || !this.importPayload) return;
    if (!this.confirmAction('Apply this JSON import? No recipe will be created or deleted.')) return;
    const payload = this.importPayload;
    this.busyId = 'bulk-recipes'; this.error = ''; this.message = '';
    try {
      this.bulkJournal = await this.api.adminRecipesImportApply(payload);
      this.importPreview = null; this.importPayload = null; this.message = 'JSON import applied.';
      await this.load();
    } catch (e) { this.error = (e as ApiError)?.unreachable ? 'Connection problem: nothing was changed. Please try again.' : 'Import refused. Nothing was changed.'; }
    finally { this.busyId = ''; }
  }

  private recipeText(r: any, ...keys: string[]): string {
    for (const key of keys) {
      const value = r?.[key];
      if (typeof value === 'string' && value.trim()) return value.trim();
      if (value && typeof value === 'object' && String(value.categoryName || value.countryName || value.name || '').trim()) {
        return String(value.categoryName || value.countryName || value.name).trim();
      }
    }
    return '';
  }
  private recipeList(r: any, ...keys: string[]): string[] {
    for (const key of keys) {
      if (Array.isArray(r?.[key])) return r[key].map((x: any) =>
        String(typeof x === 'string' ? x : x?.allergenName || x?.dietName || x?.name || '').trim()).filter(Boolean);
    }
    return [];
  }
  private readReviewedDuplicates(): string[] {
    try { return JSON.parse(localStorage.getItem('chefcompass-reviewed-duplicates') || '[]'); }
    catch { return []; }
  }
  private duplicateTokens(value: any): Set<string> {
    return new Set(this.normalizeSearch(String(value || '')).split(' ').filter((w) => w.length > 2));
  }
  private tokenSimilarity(a: Set<string>, b: Set<string>): number {
    if (!a.size || !b.size) return 0;
    const common = [...a].filter((w) => b.has(w)).length;
    return common / Math.max(a.size, b.size);
  }
  private duplicateIngredients(r: any): Set<string> {
    const raw = Array.isArray(r?.ingredients) ? r.ingredients : Array.isArray(r?.ingredientRecipes) ? r.ingredientRecipes : [];
    return new Set(raw.map((x: any) => this.normalizeSearch(String(typeof x === 'string' ? x : x?.name || x?.ingredientName || x?.ingredient?.name || ''))).filter(Boolean));
  }
  /**
   * Détection seulement : aucun merge, aucune suppression automatique.
   * L'admin compare, sélectionne manuellement, puis décide.
   */
  get possibleDuplicateGroups(): { key: string; reasons: string[]; recipes: any[] }[] {
    const groups = new Map<string, { key: string; reasons: Set<string>; recipes: Map<string, any> }>();
    const add = (a: any, b: any, reason: string) => {
      const ids = [String(a.id), String(b.id)].sort();
      const key = ids.join('|');
      if (!groups.has(key)) groups.set(key, { key, reasons: new Set(), recipes: new Map() });
      const group = groups.get(key)!;
      group.reasons.add(reason);
      group.recipes.set(String(a.id), a);
      group.recipes.set(String(b.id), b);
    };
    for (let i = 0; i < this.allRecipes.length; i++) {
      for (let j = i + 1; j < this.allRecipes.length; j++) {
        const a = this.allRecipes[i], b = this.allRecipes[j];
        if (String(a.id) === String(b.id)) continue;
        const titleA = this.normalizeSearch(this.recipeTitle(a));
        const titleB = this.normalizeSearch(this.recipeTitle(b));
        const sameOwner = !!a.ownerId && String(a.ownerId) === String(b.ownerId);
        const titleSimilarity = this.tokenSimilarity(this.duplicateTokens(titleA), this.duplicateTokens(titleB));
        const ingredientSimilarity = this.tokenSimilarity(this.duplicateIngredients(a), this.duplicateIngredients(b));
        if (titleA && titleA === titleB && sameOwner) add(a, b, 'Same title and same author');
        else if (titleA && titleA === titleB) add(a, b, 'Same title, different authors');
        if (sameOwner && titleSimilarity >= 0.8) add(a, b, 'Very similar titles, same author');
        if (ingredientSimilarity >= 0.8 && titleSimilarity >= 0.5) add(a, b, 'Very similar ingredients and title');
        if (a.dishKey && b.dishKey && String(a.dishKey) === String(b.dishKey) && sameOwner) add(a, b, 'Same dish key and same author');
      }
    }
    return [...groups.values()]
      .map((g) => ({ key: g.key, reasons: [...g.reasons], recipes: [...g.recipes.values()] }))
      .filter((g) => this.showReviewedDuplicates || !this.reviewedDuplicateKeys.has(g.key))
      .sort((a, b) => b.recipes.length - a.recipes.length || this.recipeTitle(a.recipes[0]).localeCompare(this.recipeTitle(b.recipes[0])));
  }
  get reviewedDuplicateCount(): number { return this.reviewedDuplicateKeys.size; }
  selectDuplicateGroup(group: { recipes: any[] }): void {
    this.selectedRecipeIds = new Set(group.recipes.map((r) => String(r.id)).slice(0, 50));
    this.message = 'Duplicate group selected. Nothing was merged: compare them, then decide manually.';
  }
  markDuplicateReviewed(group: { key: string }): void {
    this.reviewedDuplicateKeys.add(group.key);
    try { localStorage.setItem('chefcompass-reviewed-duplicates', JSON.stringify([...this.reviewedDuplicateKeys])); } catch { /* stockage indisponible */ }
    this.message = 'Marked as reviewed: these recipes stay separate. No merge was made.';
  }
  unmarkDuplicateReviewed(group: { key: string }): void {
    this.reviewedDuplicateKeys.delete(group.key);
    try { localStorage.setItem('chefcompass-reviewed-duplicates', JSON.stringify([...this.reviewedDuplicateKeys])); } catch { /* stockage indisponible */ }
  }
  isDuplicateReviewed(group: { key: string }): boolean { return this.reviewedDuplicateKeys.has(group.key); }

  recipeCategory(r: any): string {
    const raw = this.recipeText(r, 'recipe_type', 'category');
    const key = raw.toLowerCase().replace(/[^a-z]/g, '');
    return ({ maindish: 'MainDish', sidedish: 'SideDish', dessert: 'Dessert', desserts: 'Dessert',
      appetizer: 'Appetizer', appetizers: 'Appetizer', breakfast: 'Breakfast', breakfasts: 'Breakfast' } as Record<string, string>)[key] || raw;
  }
  recipeCountry(r: any): string { return this.recipeText(r, 'country_of_origin', 'country'); }
  recipeAllergens(r: any): string[] { return this.recipeList(r, 'allergens'); }
  recipeDiets(r: any): string[] { return this.recipeList(r, 'diet', 'diets'); }
  recipeTags(r: any): string[] { return this.recipeList(r, 'tags'); }
  recipeOwnerLabel(r: any): string {
    if (!r?.ownerId) return 'Reference recipe';
    const owner = this.users.find((u) => String(u.id) === String(r.ownerId));
    return owner ? (this.profileName(owner) || owner.email || 'Member recipe') : 'Member recipe';
  }
  private recipeMinutes(value: any): number | null {
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    const match = String(value || '').trim().toLowerCase().match(/^(\d+)\s*(minutes?|mins?|h|hours?|heures?)?/);
    if (!match) return null;
    return Number(match[1]) * (/^(h|hours?|heures?)$/.test(match[2] || '') ? 60 : 1);
  }
  recipeTotalMinutes(r: any): number | null {
    const prep = this.recipeMinutes(r?.prep_time ?? r?.prepTime);
    const cook = this.recipeMinutes(r?.cook_time ?? r?.cookTime);
    return prep === null && cook === null ? null : (prep || 0) + (cook || 0);
  }
  recipePrice(r: any): number | null {
    const value = Number(String(r?.price ?? r?.budget ?? '').replace(',', '.'));
    return Number.isFinite(value) && String(r?.price ?? r?.budget ?? '') !== '' ? value : null;
  }
  /* Même estimation honnête que la page Recettes. */
  recipeTaste(r: any): string {
    const text = this.normalizeSearch(this.recipeTitle(r) + ' ' + String(r?.description || ''));
    const category = this.normalizeSearch(this.recipeCategory(r));
    if (/spicy|piment|chili|harissa|curry|jalapeno/.test(text)) return 'spicy';
    if (category.includes('dessert') || /tiramisu|chocolate|chocolat|cake|gateau|sweet|miel|honey|caramel|vanille|vanilla|fraise|strawberry/.test(text)) return 'sweet';
    if (/salad|salade|lemon|citron|mint|menthe|cucumber|concombre|fresh|frais|guacamole|ceviche/.test(text) || category.includes('appetizer')) return 'fresh';
    return 'savoury';
  }
  recipeDifficultyValue(r: any): string {
    if (['easy', 'medium', 'hard'].includes(r?.difficulty)) return r.difficulty;
    const steps = Array.isArray(r?.steps) ? r.steps.length : 0;
    const ingredients = Array.isArray(r?.ingredients) ? r.ingredients.length
      : Array.isArray(r?.ingredientRecipes) ? r.ingredientRecipes.length : 0;
    const score = steps + ingredients / 2 + (this.recipeTotalMinutes(r) || 0) / 45;
    return score <= 11 ? 'easy' : score <= 17 ? 'medium' : 'hard';
  }
  private uniqueRecipeValues(values: string[]): string[] {
    return [...new Set(values.map((x) => x.trim()).filter(Boolean))]
      .sort((a, b) => a.localeCompare(b));
  }
  private recipeOptions(kind: string): string[] {
    if (!this.recipeOptionsCache || this.recipeOptionsCache.source !== this.allRecipes) {
      this.recipeOptionsCache = { source: this.allRecipes, values: {
        category: this.uniqueRecipeValues(this.allRecipes.map((r) => this.recipeCategory(r))),
        country: this.uniqueRecipeValues(this.allRecipes.map((r) => this.recipeCountry(r))),
        diet: this.uniqueRecipeValues(this.allRecipes.flatMap((r) => this.recipeDiets(r))),
        allergen: this.uniqueRecipeValues(this.allRecipes.flatMap((r) => this.recipeAllergens(r))),
        tag: this.uniqueRecipeValues(this.allRecipes.flatMap((r) => this.recipeTags(r))),
        owner: this.uniqueRecipeValues(this.allRecipes.map((r) => this.recipeOwnerLabel(r))),
        status: this.uniqueRecipeValues(this.allRecipes.map((r) => String(r.moderationStatus || ''))),
      } };
    }
    return this.recipeOptionsCache.values[kind];
  }
  get recipeCategoryOptions(): string[] { return this.recipeOptions('category'); }
  get recipeCountryOptions(): string[] { return this.recipeOptions('country'); }
  get recipeDietOptions(): string[] { return this.recipeOptions('diet'); }
  get recipeAllergenOptions(): string[] { return this.recipeOptions('allergen'); }
  get recipeTagOptions(): string[] { return this.recipeOptions('tag'); }
  get recipeOwnerOptions(): string[] { return this.recipeOptions('owner'); }
  get recipeStatusOptions(): string[] { return this.recipeOptions('status'); }
  recipeGroupCount(kind: string, value: string): number {
    if (!this.recipeCountCache || this.recipeCountCache.source !== this.allRecipes) {
      const values = new Map<string, number>();
      for (const r of this.allRecipes) {
        for (const key of ['taste:' + this.recipeTaste(r), 'category:' + this.recipeCategory(r),
          'status:' + String(r.moderationStatus || '')]) values.set(key, (values.get(key) || 0) + 1);
      }
      this.recipeCountCache = { source: this.allRecipes, values };
    }
    return this.recipeCountCache.values.get(kind + ':' + value) || 0;
  }
  setRecipeGroupFilter(kind: string, value: string): void {
    if (kind === 'taste') this.recipeFilters.taste = this.recipeFilters.taste === value ? '' : value;
    if (kind === 'category') this.recipeFilters.category = this.recipeFilters.category === value ? '' : value;
    if (kind === 'status') this.recipeFilters.status = this.recipeFilters.status === value ? '' : value;
  }
  clearRecipeFilters(): void {
    this.recipeFilters = { search: '', taste: '', category: '', countries: [], difficulty: '', budget: '', diet: '', allergen: '', time: '', status: '', tag: '', owner: '' };
  }
  toggleRecipeCountry(country: string, checked: boolean): void {
    this.recipeFilters.countries = checked
      ? [...new Set([...this.recipeFilters.countries, country])]
      : this.recipeFilters.countries.filter((c) => c !== country);
  }
  get activeRecipeFilterCount(): number {
    const f = this.recipeFilters;
    return [f.taste, f.category, f.difficulty, f.budget, f.diet, f.allergen, f.time, f.status, f.tag, f.owner]
      .filter(Boolean).length + (f.countries.length ? 1 : 0);
  }
  toggleRecipeDetail(r: any): void {
    this.recipeDetailId = this.recipeDetailId === String(r.id) ? '' : String(r.id);
  }
  get filteredRecipes(): any[] {
    const cacheKey = JSON.stringify(this.recipeFilters) + '|' + this.recipeSort;
    if (this.filteredCache?.source === this.allRecipes && this.filteredCache.key === cacheKey) return this.filteredCache.values;
    const f = this.recipeFilters;
    const tokens = this.searchWords(f.search);
    const list = this.allRecipes.filter((r) => {
      const price = this.recipePrice(r);
      const total = this.recipeTotalMinutes(r);
      const haystack = this.normalizeSearch([this.recipeTitle(r), r.description, this.recipeCategory(r),
        this.recipeCountry(r), this.recipeOwnerLabel(r), ...this.recipeTags(r)].join(' '));
      return (!tokens.length || tokens.every((token) => haystack.includes(token)))
        && (!f.taste || this.recipeTaste(r) === f.taste)
        && (!f.category || this.recipeCategory(r) === f.category)
        && (!f.countries.length || f.countries.includes(this.recipeCountry(r)))
        && (!f.difficulty || this.recipeDifficultyValue(r) === f.difficulty)
        && (!f.budget || (f.budget === 'unknown' ? price === null
          : price !== null && (f.budget === 'low' ? price <= 10 : f.budget === 'mid' ? price > 10 && price <= 20 : price > 20)))
        && (!f.diet || this.recipeDiets(r).includes(f.diet))
        && (!f.allergen || this.recipeAllergens(r).includes(f.allergen))
        && (!f.time || (f.time === 'unknown' ? total === null
          : total !== null && (f.time === 'fast' ? total <= 30 : f.time === 'mid' ? total > 30 && total <= 60 : total > 60)))
        && (!f.status || String(r.moderationStatus || '') === f.status)
        && (!f.tag || this.recipeTags(r).includes(f.tag))
        && (!f.owner || this.recipeOwnerLabel(r) === f.owner);
    });
    const byTitle = (a: any, b: any) => this.recipeTitle(a).localeCompare(this.recipeTitle(b));
    const sorted = list.sort((a, b) => this.recipeSort === 'price-asc' ? (this.recipePrice(a) ?? 99999) - (this.recipePrice(b) ?? 99999) || byTitle(a, b)
      : this.recipeSort === 'price-desc' ? (this.recipePrice(b) ?? -1) - (this.recipePrice(a) ?? -1) || byTitle(a, b)
      : this.recipeSort === 'time-asc' ? (this.recipeTotalMinutes(a) ?? 99999) - (this.recipeTotalMinutes(b) ?? 99999) || byTitle(a, b)
      : this.recipeSort === 'time-desc' ? (this.recipeTotalMinutes(b) ?? -1) - (this.recipeTotalMinutes(a) ?? -1) || byTitle(a, b)
      : this.recipeSort === 'category' ? this.recipeCategory(a).localeCompare(this.recipeCategory(b)) || byTitle(a, b)
      : this.recipeSort === 'country' ? this.recipeCountry(a).localeCompare(this.recipeCountry(b)) || byTitle(a, b)
      : this.recipeSort === 'status' ? String(a.moderationStatus || '').localeCompare(String(b.moderationStatus || '')) || byTitle(a, b)
      : byTitle(a, b));
    this.filteredCache = { source: this.allRecipes, key: cacheKey, values: sorted };
    return sorted;
  }
  selectFilteredRecipes(): void {
    const ids = this.filteredRecipes.map((r) => String(r.id));
    this.selectedRecipeIds = new Set(ids.slice(0, 50));
    if (ids.length > 50) this.error = 'Maximum 50 recipes at a time.';
  }
  deleteOneRecipe(r: any): Promise<void> | void {
    if (!this.confirmAction('Request deletion of the selected recipes? Nothing will be deleted yet. An email will be sent to the admin: deletion only happens after opening that email, entering the admin password and typing exactly SUPPRIMER.')) return;
    return this.run('bulk-delete', () => this.api.requestDeletions([{ type: 'recipe', id: String(r.id) }]),
      'Deletion requested: check the admin email to confirm. Nothing is deleted yet.');
  }
  /* Modification individuelle d'une recette de membre : même aperçu
     avant/après et même validation serveur que l'import JSON. */
  startEditRecipe(r: any): void {
    this.editingRecipeId = String(r.id);
    this.editPreview = null; this.editPayload = null;
    const lines = (value: any) => (Array.isArray(value) ? value : [])
      .map((x: any) => String(typeof x === 'string' ? x : x?.stepDescription || x?.description || '')).join('\n');
    this.editValues = {
      recipe_name: this.recipeTitle(r), description: String(r.description || ''),
      recipe_type: this.recipeCategory(r), country_of_origin: this.recipeCountry(r),
      difficulty: String(r.difficulty || ''),
      prep_time: String(this.recipeMinutes(r.prep_time ?? r.prepTime) ?? ''),
      cook_time: String(this.recipeMinutes(r.cook_time ?? r.cookTime) ?? ''),
      price: String(this.recipePrice(r) ?? ''), servings: String(r.servings ?? ''),
      moderationStatus: String(r.moderationStatus || 'approved'),
      allergens: this.recipeAllergens(r).join(', '), diet: this.recipeDiets(r).join(', '),
      tags: this.recipeTags(r).join(', '),
      ingredients: lines(r.ingredients), steps: lines(r.steps),
    };
  }
  cancelEditRecipe(): void { this.editingRecipeId = ''; this.editPreview = null; this.editPayload = null; }
  async previewEditRecipe(): Promise<void> {
    if (!this.editingRecipeId) return;
    const v = this.editValues;
    const recipe: any = { id: this.editingRecipeId, recipe_name: v['recipe_name'].trim(),
      description: v['description'].trim(), recipe_type: v['recipe_type'].trim(),
      country_of_origin: v['country_of_origin'].trim(), difficulty: v['difficulty'],
      moderationStatus: v['moderationStatus'], allergens: this.listValue(v['allergens']),
      diet: this.listValue(v['diet']), tags: this.listValue(v['tags']),
      ingredients: v['ingredients'].split('\n').map((x) => x.trim()).filter(Boolean),
      steps: v['steps'].split('\n').map((x) => x.trim()).filter(Boolean) };
    if (v['prep_time'] !== '') recipe.prep_time = Number(v['prep_time']);
    if (v['cook_time'] !== '') recipe.cook_time = Number(v['cook_time']);
    if (v['price'] !== '') recipe.price = Number(v['price']);
    if (v['servings'] !== '') recipe.servings = Number(v['servings']);
    const payload = { schema: 'chefcompass-recipes-v1', recipes: [recipe] };
    this.busyId = 'bulk-recipes'; this.error = ''; this.message = ''; this.editPreview = null; this.editPayload = null;
    try { this.editPreview = await this.api.adminRecipesImportPreview(payload); this.editPayload = payload; }
    catch (e) { this.error = (e as ApiError)?.unreachable ? 'Connection problem: nothing was changed. Please try again.' : 'This action was refused. Nothing was changed.'; }
    finally { this.busyId = ''; }
  }
  async applyEditRecipe(): Promise<void> {
    if (!this.editPreview || !this.editPayload) return;
    if (!this.confirmAction('Apply these changes to this recipe?')) return;
    const payload = this.editPayload;
    this.busyId = 'bulk-recipes'; this.error = ''; this.message = '';
    try {
      this.bulkJournal = await this.api.adminRecipesImportApply(payload);
      this.message = 'Recipe updated.'; this.cancelEditRecipe();
      await this.load();
    } catch (e) { this.error = (e as ApiError)?.unreachable ? 'Connection problem: nothing was changed. Please try again.' : 'This action was refused. Nothing was changed.'; }
    finally { this.busyId = ''; }
  }
  previewValue(value: any): string { return Array.isArray(value) ? value.join(', ') : String(value ?? ''); }
  photoRejectReasons: Record<string, string> = {};
  banFormId = ''; banReason = ''; banDuration = '7';
  banUser(u: any): Promise<void> | void {
    if (this.banReason.trim().length < 3) { this.error = 'Write the ban reason: it will be sent to the member by email.'; return; }
    if (!this.confirmAction('Ban this member? They will be signed out immediately and receive an email with the reason and end date.')) return;
    const reason = this.banReason.trim();
    const days = this.banDuration === 'permanent' ? null : Number(this.banDuration);
    return this.run('member-' + u.id, async () => { const r = await this.api.adminBanUser(u.id, reason, days); this.banFormId = ''; this.banReason = ''; return r; }, 'Member banned.');
  }
  unbanUser(u: any): Promise<void> | void {
    if (!this.confirmAction('Lift the ban for this member?')) return;
    return this.run('member-' + u.id, () => this.api.adminUnbanUser(u.id), 'Ban lifted.');
  }
  removePhoto(u: any): Promise<void> | void {
    if (!this.confirmAction('Remove this member’s profile photo?')) return;
    const photo = u.photo; u.photo = null; return this.run('member-' + u.id, async () => { try { return await this.api.adminRemovePhoto(u.id); } catch (e) { u.photo = photo; throw e; } }, 'Photo hidden immediately. Deletion requested: check the admin email to confirm.');
  }
  toggleTestProfile(u: any): Promise<void> | void {
    if (!u || u.role === 'admin') return;
    const next = u.isTestProfile !== true;
    const question = next
      ? 'Mark this account as TEST? Its past and future actions will be excluded from audience figures, and its recipes will stay out of the real public catalogue.'
      : 'Mark this account as real? Future actions will count again; past TEST actions and TEST recipes will stay excluded.';
    if (!this.confirmAction(question)) return;
    return this.run('member-' + u.id, () => this.api.adminSetTestProfile(u.id, next),
      next ? 'Account marked as TEST. Its past and future actions are excluded from audience figures.'
        : 'Account marked as real. Future actions count again; past TEST actions stay excluded.');
  }
  resetAudience(): Promise<void> | void {
    if (this.audienceResetConfirmation !== 'RESET AUDIENCE') { this.error = 'Type RESET AUDIENCE exactly. Nothing was changed.'; return; }
    if (!this.confirmAction('Reset all Audience counters to zero? Current audience events will be deleted. Future actions will count again from zero.')) return;
    return this.run('member-audience-reset', async () => {
      const out = await this.api.adminResetAudience(this.audienceResetConfirmation);
      this.audience = out.audience || this.audience;
      this.audienceResetConfirmation = '';
      return out;
    }, 'Audience counters reset to zero.');
  }
  deleteTestRecipe(r: any): Promise<void> | void {
    if (!r?.isTestRecipe) return;
    if (!this.confirmAction('Delete this TEST recipe directly?')) return;
    return this.run('bulk-delete', async () => {
      const out = await this.api.adminDeleteTestRecipe(String(r.id));
      this.allRecipes = this.allRecipes.filter((x) => String(x.id) !== String(r.id));
      this.selectedRecipeIds.delete(String(r.id));
      return out;
    }, 'TEST recipe deleted.');
  }
  resetTestProfilePassword(u: any): Promise<void> | void {
    if (!u?.isTestProfile) return;
    if (!this.confirmAction('Reset this test profile password? A new temporary password will be shown once and all its sessions will be signed out.')) return;
    this.resetTestPassword = null;
    this.resetTestPasswordCopied = false;
    return this.run('member-' + u.id, async () => {
      const r = await this.api.adminResetTestProfilePassword(u.id);
      this.resetTestPassword = { userId: String(u.id), email: r.email || u.email, password: r.temporaryPassword };
      return r;
    }, 'Test profile password reset. Copy the temporary password now.');
  }
  async copyResetTestPassword(): Promise<void> {
    if (!this.resetTestPassword) return;
    try {
      await navigator.clipboard.writeText(this.resetTestPassword.password);
      this.resetTestPasswordCopied = true;
    } catch {
      this.error = 'Copy failed. Select the password and copy it manually.';
    }
  }
  hideResetTestPassword(): void {
    this.resetTestPassword = null;
    this.resetTestPasswordCopied = false;
  }
  deleteTestProfile(u: any): Promise<void> | void {
    if (!this.confirmAction('Delete this test profile directly?')) return;
    return this.run('member-' + u.id, async () => { const r = await this.api.adminDeleteTestProfile(u.id); this.users = this.users.filter((x) => String(x.id) !== String(u.id)); if (this.queue?.profiles) this.queue.profiles = this.queue.profiles.filter((x: any) => String(x.id) !== String(u.id)); this.selectedUserIds.delete(String(u.id)); return r; }, 'Test profile deleted.');
  }
  deleteUser(u: any): Promise<void> | void {
    if (this.deleteReason.trim().length < 3) { this.error = 'Write the deletion reason: it will be emailed to the person and kept in the history.'; return; }
    if (!this.confirmAction('Request deletion of this profile, with its recipes and comments? Nothing will be deleted yet. An email will be sent to the admin: deletion only happens after opening that email, entering the admin password and typing exactly SUPPRIMER.')) return;
    const reason = this.deleteReason.trim();
    return this.run('member-' + u.id, async () => { const r = await this.api.adminDeleteUser(u.id, reason); this.deleteFormId = ''; this.deleteReason = ''; return r; }, 'Deletion requested: check the admin email to confirm. Nothing is deleted yet.');
  }
  resumeUser(u: any): Promise<void> {
    return this.run('member-' + u.id, () => this.api.adminResumeUser(u.id), 'Profile reactivated.');
  }
  pauseUser(u: any): Promise<void> | void {
    if (!this.confirmAction('Pause this profile? It will disappear from the community and the member will be signed out everywhere. You can reactivate it later.')) return;
    return this.run('member-' + u.id, () => this.api.adminPauseUser(u.id), 'Profile paused.');
  }
  profileName(u: any): string { return u?.role === 'admin' ? 'Chefs’ Compass' : normalizeBrandName([u?.firstName, u?.lastName].filter(Boolean).join(' ').trim()); }
  missingFields(u: any): string[] {
    const missing: string[] = [];
    if (u?.verified === false) missing.push('a verified email');
    if (String(u?.bio || '').trim().length < 30) missing.push('a bio of at least 30 characters');
    if (!Array.isArray(u?.specialties) || !u.specialties.some((x: any) => String(x || '').trim())) missing.push('at least one specialty');
    return missing;
  }
  /** L'admin peut valider même incomplet/non vérifié : le profil reste
   *  invisible en communauté jusqu'à bio + spécialité + e-mail vérifié. */
  canApprove(_u: any): boolean { return true; }
  communityReasons(u: any): string[] {
    if (Array.isArray(u?.communityHiddenReasons)) return u.communityHiddenReasons;
    if (u?.role === 'admin') return ['admin-private'];
    const reasons: string[] = [];
    if (u?.moderationStatus === 'banned') reasons.push('banned');
    else if (u?.moderationStatus !== 'approved') reasons.push('not-approved');
    if (u?.verified === false) reasons.push('email-unverified');
    if (u?.profilePaused) reasons.push('profile-paused');
    if (String(u?.bio || '').trim().length < 30) reasons.push('bio-too-short');
    if (!Array.isArray(u?.specialties) || !u.specialties.some((x: any) => String(x || '').trim())) reasons.push('specialty-missing');
    return reasons;
  }
  communityVisible(u: any): boolean {
    return typeof u?.communityVisible === 'boolean' ? u.communityVisible : this.communityReasons(u).length === 0;
  }
  communityReasonLabel(reason: string): string {
    return ({
      'admin-private': 'admin account is private',
      banned: 'account is banned',
      'not-approved': 'profile not approved yet',
      'profile-rejected': 'profile refused',
      'email-unverified': 'email not verified',
      'profile-paused': 'profile paused',
      'bio-too-short': 'bio too short',
      'specialty-missing': 'specialty missing',
    } as Record<string, string>)[reason] || reason;
  }
  bioLength(u: any): number { return Number(u?.bioLength ?? String(u?.bio || '').trim().length); }
  hasSpecialty(u: any): boolean {
    return typeof u?.hasSpecialty === 'boolean' ? u.hasSpecialty
      : Array.isArray(u?.specialties) && u.specialties.some((x: any) => String(x || '').trim());
  }
  hasPhoto(u: any): boolean { return typeof u?.hasPhoto === 'boolean' ? u.hasPhoto : Boolean(u?.photo); }
  statusLabel(u: any): string {
    return u.profilePaused ? 'Paused'
      : u.moderationStatus === 'banned' ? 'Banned'
      : u.moderationStatus === 'approved' ? 'Admitted'
      : u.moderationStatus === 'rejected' ? 'Refused' : 'Awaiting approval';
  }
  emailStatusLabel(u: any): string { return u?.verified === true ? 'Email verified' : 'Email not verified'; }
  profileStatusLabel(u: any): string { return this.missingFields(u).length ? 'Profile incomplete' : 'Profile complete'; }
  get canMessage(): boolean { return this.api.currentUser?.role === 'admin'; }
  /** Admin connecté : aucun code d'accès, session seulement. */
  get signedInAdmin(): boolean { return this.api.currentUser?.role === 'admin' && this.api.currentUser?.moderationStatus === 'approved'; }
  get signedInStaff(): boolean {
    const u = this.api.currentUser;
    return !!u && u.moderationStatus === 'approved' && (u.role === 'admin' || u.role === 'moderator');
  }
  initials(u: any): string {
    return [u?.firstName, u?.lastName].filter(Boolean).map((x: string) => x.trim()[0]).join('').slice(0, 2).toUpperCase() || 'CC';
  }
  statusClass(u: any): string {
    return u.profilePaused ? 'badge--paused'
      : u.moderationStatus === 'banned' ? 'badge--banned'
      : u.moderationStatus === 'approved' ? 'badge--approved'
      : u.moderationStatus === 'rejected' ? 'badge--refused' : 'badge--pending';
  }
  /* Tous les inscrits, même non amis, non approuvés, e-mail non
     vérifié, profil incomplet, en pause ou bannis. Seuls exclus :
     soi-même et les admins. Le statut reste visible dans la liste. */
  get messageRecipients(): any[] { return this.memberUsers.filter((u) => u.role !== 'admin'); }
  get canSendAdmin(): boolean {
    return !!this.directText.trim() && (this.sendTarget === 'all' || !!this.directUserId);
  }
  sendAdminMessage(): Promise<void> | void {
    if (!this.canSendAdmin) return;
    const question = this.sendTarget === 'all'
      ? (this.sendMode === 'chat' && this.sendReplyable ? 'Send this message in chat to all members? They can reply.' : this.sendMode === 'chat' ? 'Send this message to all members? Replies will be disabled.' : 'Send this notification to all members? They cannot reply.')
      : (this.sendMode === 'chat' && this.sendReplyable ? 'Send this message in chat to this member? They can reply.' : this.sendMode === 'chat' ? 'Send this message to this member? Replies will be disabled.' : 'Send this notification to this member? They cannot reply.');
    if (!this.confirmAction(question)) return;
    const text = this.directText.trim(); const mode = this.sendMode; const channel = this.sendChannel; const replyable = mode === 'chat' && this.sendReplyable;
    const success = mode === 'chat' ? 'Message sent.' : 'Notification sent.';
    if (this.sendTarget === 'all') {
      return this.run('announcement', async () => { const r = await this.api.adminAnnouncement(text, channel, mode, replyable); this.directText = ''; return r; }, success);
    }
    const target = this.users.find((u) => u.id === this.directUserId);
    if (!target) return;
    return this.run('direct-message', async () => { const r = await this.api.adminMessageUser(target.id, text, mode, channel, replyable); this.directText = ''; return r; }, success);
  }
  get currentTemplate(): any { return this.emailTemplates?.[this.emailKind]?.[this.emailLang] || { subject: '', body: '' }; }
  private fillEmailPreview(text: string): string {
    return String(text || '').replace(/ChefCompass/g, 'Chefs’ Compass').replace(/Chef[’']s Compass/g, 'Chefs’ Compass')
      .split('{{prenom}}').join(this.api.currentUser?.firstName || 'Arturo')
      .split('{{lien}}').join('https://chef-compass.fr/')
      .split('{{annonce}}').join('Ceci est une annonce de test Chefs’ Compass.')
      .split('{{motif}}').join('Commentaires contraires aux règles de politesse')
      .split('{{duree}}').join('pour 7 jours')
      .split('{{date_fin}}').join('31 décembre 2026');
  }
  get emailPreview(): string { return this.fillEmailPreview(this.currentTemplate.subject + '\n\n' + this.currentTemplate.body); }
  get emailPreviewSubject(): string { return this.fillEmailPreview(this.currentTemplate.subject); }
  get emailPreviewBody(): string {
    return this.fillEmailPreview(this.currentTemplate.body)
      .split('\n').filter((line) => !line.includes('https://chef-compass.fr/')).join('\n').replace(/\n{3,}/g, '\n\n').trim();
  }
  get emailPreviewButton(): string {
    const labels: any = {
      fr: { verify: 'Confirmer mon e-mail', welcome: 'Compléter mon profil', profileApproved: 'Voir la communauté', profileRejected: 'Compléter mon profil', profilePhotoRejected: 'Changer ma photo', reset: 'Réinitialiser mon mot de passe', announcement: 'Ouvrir Chefs’ Compass', blank: 'Ouvrir Chefs’ Compass', commentWarning: 'Ouvrir Chefs’ Compass', commentMuted: 'Ouvrir Chefs’ Compass', banned: 'Ouvrir Chefs’ Compass', unbanned: 'Se connecter' },
      en: { verify: 'Confirm my email', welcome: 'Complete my profile', profileApproved: 'See the community', profileRejected: 'Complete my profile', profilePhotoRejected: 'Change my photo', reset: 'Reset my password', announcement: 'Open Chefs’ Compass', blank: 'Open Chefs’ Compass', commentWarning: 'Open Chefs’ Compass', commentMuted: 'Open Chefs’ Compass', banned: 'Open Chefs’ Compass', unbanned: 'Sign in' },
      es: { verify: 'Confirmar mi correo', welcome: 'Completar mi perfil', profileApproved: 'Ver la comunidad', profileRejected: 'Completar mi perfil', profilePhotoRejected: 'Cambiar mi foto', reset: 'Restablecer mi contraseña', announcement: 'Abrir Chefs’ Compass', blank: 'Abrir Chefs’ Compass', commentWarning: 'Abrir Chefs’ Compass', commentMuted: 'Abrir Chefs’ Compass', banned: 'Abrir Chefs’ Compass', unbanned: 'Iniciar sesión' },
    };
    return labels[this.emailLang]?.[this.emailKind] || 'Chefs’ Compass';
  }
  private emailPreviewCopy(): any {
    const all: any = {
      fr: { fallback: 'Le bouton ne fonctionne pas ? Copie ce lien dans ton navigateur :', footer: 'Chefs’ Compass — recettes, communauté et saveurs du monde.',
        verify: ['Bienvenue dans la communauté', 'Ton voyage culinaire commence ici', 'Lien valable 24 heures', 'Pour ta sécurité, ce lien est personnel et ne peut être utilisé qu’une seule fois.', ['Confirme ton adresse e-mail', 'Complète ton profil et ta description', 'Découvre les recettes et partage les tiennes']],
        welcome: ['Compte confirmé', 'Bienvenue chez Chefs’ Compass', 'Prochaine étape', 'Ajoute une photo et une courte description à ton profil pour apparaître dans la communauté après validation.', ['Complète ton profil', 'Choisis tes recettes favorites', 'Partage ton premier plat']],
        profileApproved: ['Profil validé', 'Bienvenue dans la communauté', 'Ton profil est visible', 'Les membres peuvent maintenant découvrir ton profil et tes recettes.', []],
        profileRejected: ['Profil à compléter', 'Encore un petit effort', 'Ce qu’il faut vérifier', 'Relis ta description et tes spécialités, puis renvoie ton profil en validation.', []],
        profilePhotoRejected: ['Photo à changer', 'Choisis une autre photo', 'Photo de profil', 'Envoie une photo claire de toi depuis ton profil pour une nouvelle vérification.', []],
        reset: ['Sécurité du compte', 'Un nouveau mot de passe ?', 'Lien valable 1 heure', 'Ce lien est personnel et à usage unique. Tes sessions ouvertes seront fermées après le changement.', []],
        blank: ['Message de Chefs’ Compass', 'Un message pour toi', 'À très vite dans la communauté', 'Retrouve les recettes, les membres et les nouveautés sur Chefs’ Compass.', []],
        announcement: ['Annonce à la communauté', 'Un message de Chefs’ Compass', 'À très vite dans la communauté', 'Retrouve les recettes, les membres et les nouveautés sur Chefs’ Compass.', []],
        commentWarning: ['Avertissement', 'Attention au langage', 'Respect de la communauté', 'Un prochain commentaire grossier bloquera tes commentaires pendant 24 heures.', []],
        commentMuted: ['Commentaires bloqués 24 h', 'Pause commentaires', 'Respect de la communauté', 'Tu pourras commenter à nouveau à la fin des 24 heures, en respectant les règles de politesse.', []],
        banned: ['Compte suspendu', 'Ton compte est suspendu', 'Respect de la communauté', 'Tu pourras revenir à la fin de la suspension en respectant les règles de politesse et de bon usage.', []],
        unbanned: ['Compte réactivé', 'Bon retour parmi nous', 'Ton compte est actif', 'Tu peux te reconnecter et retrouver la communauté dès maintenant.', []] },
      en: { fallback: 'Button not working? Copy this link into your browser:', footer: 'Chefs’ Compass — recipes, community and flavours of the world.',
        verify: ['Welcome to the community', 'Your culinary journey starts here', 'Link valid for 24 hours', 'For your security, this link is personal and can only be used once.', ['Confirm your email address', 'Complete your profile and description', 'Discover recipes and share your own']],
        welcome: ['Account confirmed', 'Welcome to Chefs’ Compass', 'Next step', 'Add a photo and a short description to your profile to appear in the community after approval.', ['Complete your profile', 'Choose your favourite recipes', 'Share your first dish']],
        profileApproved: ['Profile approved', 'Welcome to the community', 'Your profile is visible', 'Members can now discover your profile and your recipes.', []],
        profileRejected: ['Profile to complete', 'One more small step', 'What to check', 'Review your description and specialties, then send your profile for approval again.', []],
        profilePhotoRejected: ['Photo to change', 'Choose another photo', 'Profile photo', 'Send a clear photo of yourself from your profile for a new check.', []],
        reset: ['Account security', 'Need a new password?', 'Link valid for 1 hour', 'This link is personal and single-use. Your open sessions will be closed after the change.', []],
        blank: ['Message from Chefs’ Compass', 'A message for you', 'See you soon in the community', 'Find recipes, members and what is new on Chefs’ Compass.', []],
        announcement: ['Community announcement', 'A message from Chefs’ Compass', 'See you soon in the community', 'Find recipes, members and what is new on Chefs’ Compass.', []],
        commentWarning: ['Warning', 'Mind your language', 'Community respect', 'Another rude comment will block your comments for 24 hours.', []],
        commentMuted: ['Comments blocked 24 h', 'Comment pause', 'Community respect', 'You can comment again after 24 hours, respecting the community rules.', []],
        banned: ['Account suspended', 'Your account is suspended', 'Community respect', 'You can return when the suspension ends, respecting the community rules.', []],
        unbanned: ['Account active again', 'Welcome back', 'Your account is active', 'You can sign in and return to the community now.', []] },
      es: { fallback: '¿El botón no funciona? Copia este enlace en tu navegador:', footer: 'Chefs’ Compass — recetas, comunidad y sabores del mundo.',
        verify: ['Bienvenido a la comunidad', 'Tu viaje culinario empieza aquí', 'Enlace válido durante 24 horas', 'Por tu seguridad, este enlace es personal y solo puede utilizarse una vez.', ['Confirma tu correo', 'Completa tu perfil y tu descripción', 'Descubre recetas y comparte las tuyas']],
        welcome: ['Cuenta confirmada', 'Bienvenido a Chefs’ Compass', 'Siguiente paso', 'Añade una foto y una descripción breve a tu perfil para aparecer en la comunidad tras la validación.', ['Completa tu perfil', 'Elige tus recetas favoritas', 'Comparte tu primer plato']],
        profileApproved: ['Perfil validado', 'Bienvenido a la comunidad', 'Tu perfil es visible', 'Los miembros ya pueden descubrir tu perfil y tus recetas.', []],
        profileRejected: ['Perfil por completar', 'Un último esfuerzo', 'Qué revisar', 'Revisa tu descripción y tus especialidades, y vuelve a enviar tu perfil a validación.', []],
        profilePhotoRejected: ['Foto por cambiar', 'Elige otra foto', 'Foto de perfil', 'Envía una foto clara de ti desde tu perfil para una nueva revisión.', []],
        reset: ['Seguridad de la cuenta', '¿Una contraseña nueva?', 'Enlace válido durante 1 hora', 'Este enlace es personal y de un solo uso. Tus sesiones abiertas se cerrarán después del cambio.', []],
        blank: ['Mensaje de Chefs’ Compass', 'Un mensaje para ti', 'Hasta pronto en la comunidad', 'Encuentra recetas, miembros y novedades en Chefs’ Compass.', []],
        announcement: ['Anuncio a la comunidad', 'Un mensaje de Chefs’ Compass', 'Hasta pronto en la comunidad', 'Encuentra recetas, miembros y novedades en Chefs’ Compass.', []],
        commentWarning: ['Aviso', 'Cuidado con el lenguaje', 'Respeto a la comunidad', 'Otro comentario grosero bloqueará tus comentarios durante 24 horas.', []],
        commentMuted: ['Comentarios bloqueados 24 h', 'Pausa de comentarios', 'Respeto a la comunidad', 'Podrás comentar de nuevo tras 24 horas, respetando las normas de la comunidad.', []],
        banned: ['Cuenta suspendida', 'Tu cuenta está suspendida', 'Respeto a la comunidad', 'Podrás volver al final de la suspensión respetando las normas de la comunidad.', []],
        unbanned: ['Cuenta reactivada', 'Bienvenido de nuevo', 'Tu cuenta está activa', 'Ya puedes iniciar sesión y volver a la comunidad.', []] },
    };
    const lang = all[this.emailLang] || all.fr;
    return { fallback: lang.fallback, footer: lang.footer, item: lang[this.emailKind] || lang.announcement };
  }
  get emailPreviewEyebrow(): string {
    return this.emailKind === 'blank' && this.currentTemplate.eyebrow
      ? this.fillEmailPreview(this.currentTemplate.eyebrow) : this.emailPreviewCopy().item[0];
  }
  get emailPreviewTitle(): string {
    return this.emailKind === 'blank' && this.currentTemplate.title
      ? this.fillEmailPreview(this.currentTemplate.title) : this.emailPreviewCopy().item[1];
  }
  get canSendBlankEmail(): boolean {
    const t = this.currentTemplate;
    return this.emailKind === 'blank' && !!String(t.subject || '').trim()
      && !!String(t.title || '').trim() && String(t.body || '').trim().length >= 10;
  }
  sendBlankEmail(): Promise<void> | void {
    if (!this.canSendBlankEmail) return;
    const question = this.blankChannel === 'both'
      ? 'Send this email and site message to all registered members?'
      : 'Send this email only to all registered members?';
    if (!this.confirmAction(question)) return;
    const t = this.currentTemplate;
    return this.run('blank-email', () => this.api.adminBlankEmail({
      subject: String(t.subject).trim(), title: String(t.title).trim(),
      eyebrow: String(t.eyebrow || '').trim(), body: String(t.body).trim(),
      channel: this.blankChannel,
    }), 'Blank email sent to all registered members.');
  }
  get emailPreviewNoteTitle(): string { return this.emailPreviewCopy().item[2]; }
  get emailPreviewNote(): string { return this.emailPreviewCopy().item[3]; }
  get emailPreviewSteps(): string[] { return this.emailPreviewCopy().item[4]; }
  get emailPreviewFallback(): string { return this.emailPreviewCopy().fallback; }
  get emailPreviewFooter(): string { return this.emailPreviewCopy().footer; }
  get emailPreviewTagline(): string {
    const labels: any = { fr: 'Les saveurs du monde, guidées comme un chef.', en: 'Flavours of the world, guided like a chef.', es: 'Los sabores del mundo, guiados como un chef.' };
    return labels[this.emailLang] || labels.fr;
  }
  get emailPreviewSignature(): string {
    const labels: any = { fr: 'L’équipe Chefs’ Compass', en: 'The Chefs’ Compass team', es: 'El equipo de Chefs’ Compass' };
    return labels[this.emailLang] || labels.fr;
  }
  get emailPreviewContact(): string {
    const labels: any = { fr: 'Une question ? Écris-nous :', en: 'Questions? Write to us:', es: '¿Preguntas? Escríbenos:' };
    return labels[this.emailLang] || labels.fr;
  }
  saveEmailTemplates(): Promise<void> | void {
    if (!this.confirmAction('Are you sure you want to save these changes?')) return;
    return this.run('email-templates', () => this.api.adminSaveEmailTemplates(this.emailTemplates), 'Email templates saved.');
  }
  resetEmailTemplates(): Promise<void> | void {
    if (!this.confirmAction('Reset all email templates to the original texts?')) return;
    return this.run('email-templates', async () => { const r = await this.api.adminResetEmailTemplates(); this.emailTemplates = r.templates; return r; }, 'Email templates reset.');
  }
  testEmail(): Promise<void> {
    return this.run('email-test', () => this.api.adminTestEmail(this.emailKind, this.emailLang, this.emailTemplates), 'Test email sent to your admin address.');
  }
  get currentHome(): any { return this.siteContent?.home?.[this.contentLang] || { title: '', slogan: '', subtitle: '' }; }
  saveSiteContent(): Promise<void> | void {
    if (!this.confirmAction('Are you sure you want to save these changes?')) return;
    return this.run('site-content', async () => { const r = await this.api.adminSaveSiteContent(this.siteContent); this.siteContent = r.content; this.siteContentService.apply(r.content); return r; }, 'Site content saved.');
  }
  resetSiteContent(): Promise<void> | void {
    if (!this.confirmAction('Reset site content to the original texts, colour and banner?')) return;
    return this.run('site-content', async () => { const r = await this.api.adminResetSiteContent(); this.siteContent = r.content; this.siteContentService.apply(r.content); return r; }, 'Site content reset.');
  }
  /** Bannière accueil : image compressée côté navigateur (max 1600px, JPEG). */
  /* Bannière actuelle : aperçu + nom avant de choisir un remplacement.
     Une image téléversée est stockée compressée sans son nom d'origine :
     on affiche alors le format et le poids, sans inventer de nom. */
  get bannerImageName(): string {
    const value = String(this.siteContent?.bannerImage || '');
    if (!value) return '';
    if (value.startsWith('data:image/')) {
      const format = (value.slice(11).split(';')[0] || 'image').toUpperCase();
      const kb = Math.max(1, Math.round(value.length * 0.75 / 1024));
      return `Image téléversée (${format}, environ ${kb} Ko)`;
    }
    try {
      const name = decodeURIComponent(new URL(value).pathname.split('/').filter(Boolean).pop() || '');
      return name || value;
    } catch { return value; }
  }
  get bannerDownloadName(): string {
    const value = String(this.siteContent?.bannerImage || '');
    if (value.startsWith('data:image/')) {
      const ext = (value.slice(11).split(';')[0] || 'jpeg').replace('jpeg', 'jpg');
      return `banniere-accueil.${ext}`;
    }
    return this.bannerImageName || 'banniere-accueil';
  }
  onBannerFile(event: Event): void {
    if (this.readOnlyAdmin) { this.error = 'On smartphone, you can approve or refuse profiles, hide or keep reported content, approve or refuse photos, send messages or notifications, and manage members. Use a computer for everything else.'; return; }
    const input = event.target as HTMLInputElement;
    const file = input.files && input.files[0];
    if (!file || !this.siteContent) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 8 * 1024 * 1024) {
      this.error = 'Banner refused: JPG, PNG or WebP, 8 MB maximum.'; input.value = ''; return;
    }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const scale = Math.min(1, 1600 / Math.max(img.width, 1));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale); canvas.height = Math.round(img.height * scale);
        canvas.getContext('2d')?.drawImage(img, 0, 0, canvas.width, canvas.height);
        this.siteContent.bannerImage = canvas.toDataURL('image/jpeg', 0.82);
      } catch { this.error = 'Banner refused: JPG, PNG or WebP, 8 MB maximum.'; }
      URL.revokeObjectURL(url); input.value = '';
    };
    img.onerror = () => { URL.revokeObjectURL(url); input.value = ''; this.error = 'Banner refused: JPG, PNG or WebP, 8 MB maximum.'; };
    img.src = url;
  }
  setRole(id: string, role: string): Promise<void> | void {
    if (!this.confirmAction('Are you sure you want to save these changes?')) return;
    return this.run('role-' + id, () => this.api.adminSetRole(id, role), 'Role updated.');
  }
}
