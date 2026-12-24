import { Component, OnDestroy, OnInit } from '@angular/core';
import { ApiError, ApiService } from 'src/app/services/api/api.service';
import { LanguageService } from 'src/app/services/language/language.service';
import { SiteContentService } from 'src/app/services/site-content/site-content.service';
import { normalizeBrandName } from 'src/app/services/brand-name';

/**
 * Modération API : file (profils en attente pour l'admin, images pour
 * admin/modérateur) et rôles (admin seulement).
 * Accès : session admin/modérateur approuvée, ou token admin saisi ici
 * (gardé en sessionStorage seulement, jamais affiché ni journalisé).
 * Toute action ne se dit réussie qu'après réponse API + rechargement.
 */
@Component({
  selector: 'app-admin',
  templateUrl: './admin.component.html',
  styleUrls: ['./admin.component.scss'],
})
export class AdminComponent implements OnInit, OnDestroy {
  token = '';
  queue: any = null;
  users: any[] = [];
  allRecipes: any[] = [];
  selectedRecipeIds = new Set<string>();
  bulkEnabled: Record<string, boolean> = {};
  bulkValues: Record<string, string> = { recipe_type: '', country_of_origin: '', difficulty: '', prep_time: '', cook_time: '', price: '', moderationStatus: 'approved', allergens: '', diet: '', tags: '' };
  bulkPreview: any = null;
  bulkPatch: any = null;
  importPayload: any = null;
  importPreview: any = null;
  bulkJournal: any = null;
  error = '';
  message = '';
  loading = false;
  busyId = '';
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
  emailLang = 'fr';
  emailKinds = [
    { id: 'verify', label: 'Welcome / email confirmation' },
    { id: 'welcome', label: 'Welcome after confirmation' },
    { id: 'profileApproved', label: 'Profile approved' },
    { id: 'profileRejected', label: 'Profile refused' },
    { id: 'profilePhotoRejected', label: 'Profile photo refused' },
    { id: 'reset', label: 'Forgot password' },
    { id: 'announcement', label: 'Announcement to everyone (email)' },
    { id: 'banned', label: 'Account suspended (ban)' },
    { id: 'unbanned', label: 'Ban lifted' },
  ];

  /* Onglets Admin par page du site : chaque fonction existante vit dans
     un seul onglet, aucun doublon. */
  adminTabs = [
    { id: 'home', label: 'Home', keywords: 'accueil inicio home banner banniere titre slogan sous-titre couleur couleurs maintenance contenu site texte textes forme formes' },
    { id: 'community', label: 'Community', keywords: 'communaute comunidad community profils attente approuver refuser signalements commentaires messages moderation membres photo photos profil membre avatar' },
    { id: 'recipes', label: 'Recipes and favorites', keywords: 'recettes recette recetas favoritos favoris photos recette images cartes moderation' },
    { id: 'add', label: 'Add a recipe', keywords: 'ajouter ajouter recette anadir receta formulaire validation publication images photos' },
    { id: 'profile', label: 'User profile', keywords: 'profil perfil profile utilisateur photo photos membre avatar confidentialite compte pause moderation' },
    { id: 'notifications', label: 'Notifications', keywords: 'notifications notification annonce message messages chat envoyer avisos cloche son vibration' },
    { id: 'navigation', label: 'Navigation and interface', keywords: 'navigation navi interface boutons bouton buttons botones menu menus barre header footer haut bas pied en-tete onglet onglets appareil mobile desktop ordinateur tablette responsive ecran' },
    { id: 'emails', label: 'Emails', keywords: 'emails email e-mails e-mail correos correo modeles templates bienvenue mot de passe annonce signature logo' },
    { id: 'members', label: 'Members', keywords: 'membres membre miembros utilisateurs utilisateur roles role ban bannir debannir supprimer selection pause photo' },
  ];
  /* Suggestions de recherche : un toucher remplit la recherche et ouvre la section. */
  adminSearchSuggestions = ['Buttons', 'Home', 'Community', 'Recipes and favorites', 'User profile', 'Notifications', 'Members', 'Emails'];
  activeTab = 'community';
  adminSearch = '';
  /* Appareil détecté : viewport + pointer/hover, dynamique au redimensionnement.
     Petit écran d'ordinateur (pointer fin + hover) = desktop, pas smartphone. */
  deviceKind: 'desktop' | 'tablet' | 'phone' = 'desktop';
  private deviceListener = (): void => this.updateDevice();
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
    const keywords = this.searchWords(tab.keywords);
    return tokens.reduce((score, token) => score + (keywords.includes(token) ? 10 : 1), 0);
  }
  applySearchSuggestion(label: string): void {
    this.adminSearch = this.language.t(label);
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
  /* Swipe horizontal sur la zone sous les onglets : gauche = catégorie
     suivante, droite = précédente (boucle). Scroll vertical natif
     (touch-action: pan-y), champs ignorés, clic après swipe supprimé. */
  private swipeStart: { x: number; y: number } | null = null;
  private suppressClickUntil = 0;
  onAdminTouchStart(event: TouchEvent): void {
    const target = event.target as HTMLElement;
    if (target.closest('input, textarea, select, [contenteditable="true"]')) { this.swipeStart = null; return; }
    const t = event.changedTouches[0];
    this.swipeStart = t ? { x: t.clientX, y: t.clientY } : null;
  }
  onAdminTouchEnd(event: TouchEvent): void {
    if (!this.swipeStart) return;
    const t = event.changedTouches[0];
    const dx = t.clientX - this.swipeStart.x;
    const dy = t.clientY - this.swipeStart.y;
    this.swipeStart = null;
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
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
  get approvedCount(): number { return this.users.filter((u) => u.moderationStatus === 'approved').length; }
  get pausedCount(): number { return this.users.filter((u) => u.profilePaused).length; }
  get bannedCount(): number { return this.users.filter((u) => u.moderationStatus === 'banned').length; }


  constructor(private api: ApiService, private language: LanguageService, private siteContentService: SiteContentService) {
    try { this.token = sessionStorage.getItem('chefcompass-admin-token') || ''; } catch { this.token = ''; }
  }

  ngOnInit(): void {
    this.updateDevice();
    window.addEventListener('resize', this.deviceListener);
    window.addEventListener('orientationchange', this.deviceListener);
    for (const q of ['(pointer: coarse)', '(hover: none)']) {
      const mq = window.matchMedia(q);
      mq.addEventListener?.('change', this.deviceListener);
      this.mediaQueries.push(mq);
    }
    if (this.api.hasToken || this.token) void this.load();
  }
  ngOnDestroy(): void {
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
      try {
        if (this.token) sessionStorage.setItem('chefcompass-admin-token', this.token);
        else sessionStorage.removeItem('chefcompass-admin-token');
      } catch { /* stockage indisponible */ }
      this.queue = await this.api.adminQueue(this.token || undefined);
      this.users = this.isAdmin ? await this.api.adminUsers(this.token || undefined) : [];
      this.allRecipes = this.isAdmin ? await this.api.recipes() : [];
      this.selectedRecipeIds = new Set([...this.selectedRecipeIds].filter((id) => this.allRecipes.some((r) => String(r.id) === id)));
      if (this.signedInAdmin) { try { const r = await this.api.adminEmailTemplates(); this.emailTemplates = r.templates; } catch { this.emailTemplates = null; } try { const c = await this.api.adminSiteContent(); this.siteContent = c.content; } catch { this.siteContent = null; } }
    } catch (e) {
      const err = e as ApiError;
      this.queue = null;
      this.users = [];
      this.allRecipes = [];
      this.error = err?.unreachable
        ? 'Connection problem: nothing was changed. Please try again.'
        : 'Access refused: sign in as admin or moderator, or enter the admin access code.';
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

  approveProfile(id: string): Promise<void> {
    return this.run('profile-' + id, () => this.api.adminProfileAction(id, 'approve', this.token || undefined), 'Profile approved.');
  }
  rejectProfile(id: string): Promise<void> {
    return this.run('profile-' + id, () => this.api.adminProfileAction(id, 'reject', this.token || undefined), 'Profile rejected.');
  }
  approveImage(id: string): Promise<void> {
    return this.run('image-' + id, () => this.api.adminImageAction(id, 'approve', this.token || undefined), 'Image approved.');
  }
  rejectImage(id: string): Promise<void> {
    return this.run('image-' + id, () => this.api.adminImageAction(id, 'reject', this.token || undefined), 'Image rejected.');
  }
  async rejectProfilePhoto(id: string): Promise<void> {
    const reason = String(this.photoRejectReasons[id] || '').trim();
    if (reason.length < 3) { this.error = 'Write the reason for refusing this profile photo: it will be sent to the member by email and notification.'; return; }
    if (this.readOnlyAdmin === false || true) { /* action mobile autorisée comme les autres photos */ }
    if (this.busyId) return;
    this.busyId = 'image-' + id; this.error = ''; this.message = '';
    try {
      const result = await this.api.adminImageAction(id, 'reject', this.token || undefined, reason);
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
    return this.run('report-' + id, () => this.api.adminContentAction(id, 'approve', this.token || undefined), 'Content hidden.');
  }
  keepReported(id: string): Promise<void> {
    return this.run('report-' + id, () => this.api.adminContentAction(id, 'reject', this.token || undefined), 'Content kept.');
  }
  private confirmAction(question: string): boolean {
    try { return window.confirm(this.language.t(question)); } catch { return false; }
  }
  selectedUserIds = new Set<string>();
  /** Membres sélectionnables : affichés, jamais soi-même ni un admin. */
  get selectableUsers(): any[] {
    return this.users.filter((u) => u.role !== 'admin' && String(u.id) !== String(this.api.currentUser?.id || ''));
  }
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
    if (!this.confirmAction('Request deletion of the selected profiles? Nothing will be deleted yet. An email will be sent to the admin: deletion only happens after opening that email, entering the admin password and typing exactly SUPPRIMER.')) return;
    return this.run('bulk-delete', async () => { const r = await this.api.requestDeletions(ids.map((id) => ({ type: 'user', id }))); this.selectedUserIds.clear(); return r; }, 'Deletion requested: check the admin email to confirm. Nothing is deleted yet.');
  }
  recipeTitle(r: any): string { return String(r?.name || r?.title || r?.recipe_name || r?.id || ''); }
  toggleSelectedRecipe(id: string, checked: boolean): void {
    if (checked && this.selectedRecipeIds.size >= 50 && !this.selectedRecipeIds.has(id)) { this.error = 'Maximum 50 recipes at a time.'; return; }
    checked ? this.selectedRecipeIds.add(id) : this.selectedRecipeIds.delete(id);
  }
  selectAllRecipes(): void { this.selectedRecipeIds = new Set(this.allRecipes.slice(0, 50).map((r) => String(r.id))); if (this.allRecipes.length > 50) this.error = 'Maximum 50 recipes at a time.'; }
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
  async previewBulkRecipes(): Promise<void> {
    const ids = [...this.selectedRecipeIds]; const patch = this.buildBulkPatch();
    if (!ids.length || !Object.keys(patch).length) { this.error = 'Select recipes and at least one field to change.'; return; }
    this.busyId = 'bulk-recipes'; this.error = ''; this.message = ''; this.bulkPreview = null; this.bulkJournal = null;
    try { this.bulkPreview = await this.api.adminRecipesBulkPreview(ids, patch, this.token || undefined); this.bulkPatch = patch; }
    catch (e) { this.error = (e as ApiError)?.unreachable ? 'Connection problem: nothing was changed. Please try again.' : 'This action was refused. Nothing was changed.'; }
    finally { this.busyId = ''; }
  }
  async applyBulkRecipes(): Promise<void> {
    if (!this.bulkPreview || !this.bulkPatch) return;
    if (!this.confirmAction('Apply these changes to the selected recipes?')) return;
    const ids = [...this.selectedRecipeIds]; const patch = this.bulkPatch;
    this.busyId = 'bulk-recipes'; this.error = ''; this.message = '';
    try {
      this.bulkJournal = await this.api.adminRecipesBulkApply(ids, patch, this.token || undefined);
      this.bulkPreview = null; this.bulkPatch = null; this.message = 'Bulk changes applied.';
      await this.load();
    } catch (e) { this.error = (e as ApiError)?.unreachable ? 'Connection problem: nothing was changed. Please try again.' : 'This action was refused. Nothing was changed.'; }
    finally { this.busyId = ''; }
  }
  async exportSelectedRecipes(): Promise<void> {
    const ids = [...this.selectedRecipeIds]; if (!ids.length) return;
    this.busyId = 'bulk-recipes'; this.error = ''; this.message = '';
    try {
      const data = await this.api.adminRecipesExport(ids, this.token || undefined);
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
      this.importPreview = await this.api.adminRecipesImportPreview(payload, this.token || undefined);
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
      this.bulkJournal = await this.api.adminRecipesImportApply(payload, this.token || undefined);
      this.importPreview = null; this.importPayload = null; this.message = 'JSON import applied.';
      await this.load();
    } catch (e) { this.error = (e as ApiError)?.unreachable ? 'Connection problem: nothing was changed. Please try again.' : 'Import refused. Nothing was changed.'; }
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
    return this.run('member-' + u.id, async () => { const r = await this.api.adminBanUser(u.id, reason, days, this.token || undefined); this.banFormId = ''; this.banReason = ''; return r; }, 'Member banned.');
  }
  unbanUser(u: any): Promise<void> | void {
    if (!this.confirmAction('Lift the ban for this member?')) return;
    return this.run('member-' + u.id, () => this.api.adminUnbanUser(u.id, this.token || undefined), 'Ban lifted.');
  }
  removePhoto(u: any): Promise<void> | void {
    if (!this.confirmAction('Remove this member’s profile photo?')) return;
    return this.run('member-' + u.id, () => this.api.adminRemovePhoto(u.id, this.token || undefined), 'Deletion requested: check the admin email to confirm. Nothing is deleted yet.');
  }
  deleteUser(u: any): Promise<void> | void {
    if (!this.confirmAction('Request deletion of this profile, with its recipes and comments? Nothing will be deleted yet. An email will be sent to the admin: deletion only happens after opening that email, entering the admin password and typing exactly SUPPRIMER.')) return;
    return this.run('member-' + u.id, () => this.api.adminDeleteUser(u.id, this.token || undefined), 'Deletion requested: check the admin email to confirm. Nothing is deleted yet.');
  }
  resumeUser(u: any): Promise<void> {
    return this.run('member-' + u.id, () => this.api.adminResumeUser(u.id, this.token || undefined), 'Profile reactivated.');
  }
  pauseUser(u: any): Promise<void> | void {
    if (!this.confirmAction('Pause this profile? It will disappear from the community and the member will be signed out everywhere. You can reactivate it later.')) return;
    return this.run('member-' + u.id, () => this.api.adminPauseUser(u.id, this.token || undefined), 'Profile paused.');
  }
  profileName(u: any): string { return u?.role === 'admin' ? 'Chefs’ Compass' : normalizeBrandName([u?.firstName, u?.lastName].filter(Boolean).join(' ').trim()); }
  missingFields(u: any): string[] {
    const missing: string[] = [];
    if (String(u?.bio || '').trim().length < 30) missing.push('a bio of at least 30 characters');
    if (!Array.isArray(u?.specialties) || !u.specialties.some((x: any) => String(x || '').trim())) missing.push('at least one specialty');
    return missing;
  }
  canApprove(u: any): boolean { return this.missingFields(u).length === 0; }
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
  get canMessage(): boolean { return this.api.currentUser?.role === 'admin'; }
  /** Admin connecté : pas de code d'accès à saisir. */
  get signedInAdmin(): boolean { return this.api.currentUser?.role === 'admin' && this.api.currentUser?.moderationStatus === 'approved'; }
  initials(u: any): string {
    return [u?.firstName, u?.lastName].filter(Boolean).map((x: string) => x.trim()[0]).join('').slice(0, 2).toUpperCase() || 'CC';
  }
  statusClass(u: any): string {
    return u.profilePaused ? 'badge--paused'
      : u.moderationStatus === 'banned' ? 'badge--banned'
      : u.moderationStatus === 'approved' ? 'badge--approved'
      : u.moderationStatus === 'rejected' ? 'badge--refused' : 'badge--pending';
  }
  get messageRecipients(): any[] { return this.users.filter((u) => u.id !== this.api.currentUser?.id); }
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
    return String(text || '')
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
      fr: { verify: 'Confirmer mon e-mail', welcome: 'Compléter mon profil', profileApproved: 'Voir la communauté', profileRejected: 'Compléter mon profil', profilePhotoRejected: 'Changer ma photo', reset: 'Réinitialiser mon mot de passe', announcement: 'Ouvrir Chefs’ Compass', banned: 'Ouvrir Chefs’ Compass', unbanned: 'Se connecter' },
      en: { verify: 'Confirm my email', welcome: 'Complete my profile', profileApproved: 'See the community', profileRejected: 'Complete my profile', profilePhotoRejected: 'Change my photo', reset: 'Reset my password', announcement: 'Open Chefs’ Compass', banned: 'Open Chefs’ Compass', unbanned: 'Sign in' },
      es: { verify: 'Confirmar mi correo', welcome: 'Completar mi perfil', profileApproved: 'Ver la comunidad', profileRejected: 'Completar mi perfil', profilePhotoRejected: 'Cambiar mi foto', reset: 'Restablecer mi contraseña', announcement: 'Abrir Chefs’ Compass', banned: 'Abrir Chefs’ Compass', unbanned: 'Iniciar sesión' },
    };
    return labels[this.emailLang]?.[this.emailKind] || 'Chefs’ Compass';
  }
  get emailPreviewEyebrow(): string {
    const labels: any = { fr: 'Annonce à la communauté', en: 'Community announcement', es: 'Anuncio a la comunidad' };
    return this.emailKind === 'announcement' ? labels[this.emailLang] : 'Chefs’ Compass';
  }
  get emailPreviewTitle(): string {
    const labels: any = { fr: 'Un message de Chefs’ Compass', en: 'A message from Chefs’ Compass', es: 'Un mensaje de Chefs’ Compass' };
    return this.emailKind === 'announcement' ? labels[this.emailLang] : this.emailPreviewSubject;
  }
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
    return this.run('role-' + id, () => this.api.adminSetRole(id, role, this.token || undefined), 'Role updated.');
  }
}
