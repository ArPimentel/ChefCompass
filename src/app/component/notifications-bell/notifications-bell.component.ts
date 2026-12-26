import { Component, ElementRef, HostListener, OnDestroy, OnInit } from '@angular/core';
import { Router, NavigationStart } from '@angular/router';
import { filter } from 'rxjs/operators';
import { Subscription } from 'rxjs';
import { ApiService } from '../../services/api/api.service';
import { AuthUserService } from '../../services/auth-user/auth-user.service';
import { LanguageService } from '../../services/language/language.service';
import { LoginModalService } from '../../services/login-modal/login-modal.service';
import { ConverterRecipesService } from '../../services/converter/converter-recipes.service';
import { isBrandName, normalizeBrandName } from '../../services/brand-name';

/**
 * Cloche de notifications du header : badge des non-lues, page plein écran
 * (demandes reçues/approuvées/refusées/annulées, recette approuvée/
 * refusée, profil, compte vérifié), lu/non-lu, tout marquer lu.
 * Données réelles via GET /notifications (Neon), rafraîchi à
 * l'ouverture, à la connexion, toutes les 3 s page visible (30 s
 * onglet masqué, pour ménager Render gratuit) et immédiatement au
 * retour sur l'onglet. Invité : la cloche
 * reste visible et invite à se connecter, rien n'est simulé.
 */
@Component({
  selector: 'app-notifications-bell',
  templateUrl: './notifications-bell.component.html',
  styleUrls: ['./notifications-bell.component.scss'],
})
export class NotificationsBellComponent implements OnInit, OnDestroy {
  open = false;
  closing = false;
  private closeTimer: any = null;
  private touchStartX: number | null = null;
  private touchStartY: number | null = null;
  loading = false;
  error = '';
  notifications: any[] = [];
  unreadCount = 0;
  private readonly allCategories = [
    { id: 'messages', label: 'Messages', icon: 'message-circle' },
    { id: 'invitations', label: 'Invitations', icon: 'user-plus' },
    { id: 'recipes', label: 'Recipes', icon: 'chef-hat' },
    { id: 'comments', label: 'Comments', icon: 'message-square' },
    { id: 'account', label: 'Account', icon: 'user' },
  ];
  get isAdmin(): boolean { return this.api.currentUser?.role === 'admin'; }
  get isTouchDevice(): boolean { return typeof navigator !== 'undefined' && 'vibrate' in navigator && typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches; }
  get categories() { return this.isAdmin ? this.allCategories.filter((c) => c.id !== 'invitations') : this.allCategories; }
  activeFilter = 'all';
  swipeId: string | null = null;
  swipeX = 0;
  menuId: string | null = null;
  undoNotification: any = null;
  private undoTimer: any = null;
  private itemTouch: { id: string; x: number; y: number } | null = null;
  filterOpen = false;
  mutedCategories: string[] = [];
  soundEnabled = true;
  vibrationEnabled = true;
  soundVolume = 0.7;
  browserPermission: string = typeof Notification !== 'undefined' ? Notification.permission : 'unsupported';
  private knownIds: Set<string> | null = null;
  soundBlocked = false;
  /** Son de notification choisi par Arturo (fichier du site). */
  private readonly soundUrl = 'assets/notification-sound.mp3';
  private soundAudio: HTMLAudioElement | null = null;
  private audioUnlocked = false;
  private timer: any = null;
  private refreshing = false;
  private readonly onVisibility = () => { if (!document.hidden) void this.refresh(); this.schedule(); };
  private readonly onFocusOnline = () => { void this.refresh(); this.schedule(); };
  private unlockListeners: (() => void) | null = null;
  private subs = new Subscription();

  constructor(
    private api: ApiService,
    public auth: AuthUserService,
    private language: LanguageService,
    private loginModal: LoginModalService,
    private router: Router,
    private host: ElementRef<HTMLElement>,
    private converter: ConverterRecipesService,
  ) {}

  ngOnInit(): void {
    // Déblocage audio dès la première interaction n'importe où sur la page
    // (règle navigateur), pas seulement au clic sur la cloche.
    const unlock = () => this.unlockAudio();
    document.addEventListener('pointerdown', unlock);
    document.addEventListener('touchend', unlock);
    document.addEventListener('click', unlock);
    document.addEventListener('keydown', unlock);
    this.unlockListeners = unlock;
    document.addEventListener('visibilitychange', this.onVisibility);
    window.addEventListener('focus', this.onFocusOnline);
    window.addEventListener('online', this.onFocusOnline);
    void this.refresh();
    this.schedule();
    this.subs.add(this.router.events.pipe(filter((e) => e instanceof NavigationStart)).subscribe(() => this.forceClose()));
    this.subs.add(this.auth.loginSuccessEvent.subscribe(() => { this.knownIds = null; void this.refresh(); }));
    this.subs.add(this.auth.sessionEndedEvent.subscribe(() => {
      this.notifications = []; this.unreadCount = 0; this.forceClose(); this.knownIds = null;
    }));
  }
  ngOnDestroy(): void {
    if (this.timer) clearTimeout(this.timer);
    if (this.open) { document.body.style.overflow = ''; document.body.classList.remove('cc-notifications-open'); }
    document.removeEventListener('visibilitychange', this.onVisibility);
    window.removeEventListener('focus', this.onFocusOnline);
    window.removeEventListener('online', this.onFocusOnline);
    if (this.unlockListeners) {
      document.removeEventListener('pointerdown', this.unlockListeners);
      document.removeEventListener('touchend', this.unlockListeners);
      document.removeEventListener('click', this.unlockListeners);
      document.removeEventListener('keydown', this.unlockListeners);
    }
    this.subs.unsubscribe();
  }

  get loggedIn(): boolean { return this.auth.isLoggedIn(); }
  get badge(): string { return this.unreadCount > 9 ? '9+' : String(this.unreadCount); }

  /** Page visible : 3 s (son quasi immédiat). Onglet masqué : 30 s. */
  private schedule(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => { void this.refresh(); this.schedule(); }, document.hidden ? 30000 : 3000);
  }

  async refresh(): Promise<void> {
    if (this.refreshing) return; // jamais deux requêtes en parallèle
    if (!this.loggedIn) { this.notifications = []; this.unreadCount = 0; this.knownIds = null; return; }
    this.refreshing = true;
    try {
      const data = await this.api.notifications();
      // Défense en profondeur si un ancien backend répond encore :
      // jamais de notification orpheline ni « Chef not found » affichée.
      this.notifications = (Array.isArray(data?.notifications) ? data.notifications : [])
        .filter((n: any) => n?.targetValid !== false && String(n?.actorName || '').trim() !== 'Chef not found');
      this.unreadCount = Number(data?.unreadCount ?? this.notifications.filter((n) => !n.read).length);
      if (Array.isArray(data?.preferences?.mutedCategories)) this.mutedCategories = data.preferences.mutedCategories;
      if (typeof data?.preferences?.soundEnabled === 'boolean') this.soundEnabled = data.preferences.soundEnabled;
      if (typeof data?.preferences?.soundVolume === 'number') this.soundVolume = data.preferences.soundVolume;
      if (typeof data?.preferences?.vibrationEnabled === 'boolean') this.vibrationEnabled = data.preferences.vibrationEnabled;
      this.detectNew(this.notifications);
      this.error = '';
    } catch { /* veille réseau : on garde l'état connu, pas de faux zéro */ }
    finally { this.refreshing = false; }
  }


  async toggle(): Promise<void> {
    this.unlockAudio();
    if (this.open) { this.close(); return; }
    this.open = true;
    this.closing = false;
    document.body.style.overflow = 'hidden';
    document.body.classList.add('cc-notifications-open');
    if (this.loggedIn) {
      this.loading = true;
      await this.refresh();
      this.loading = false;
      if (!this.notifications.length && !this.error) this.error = '';
    }
  }
  /** Fermeture en bascule latérale douce (glissement vers la droite). */
  close(): void {
    // iPhone Safari : fermeture immédiate. L'animation de sortie pouvait
    // rester figée (pause overlay) et le panneau couvrait l'écran,
    // donnant l'impression que retour et notifications ne répondaient pas.
    this.forceClose();
  }
  private forceClose(): void {
    if (this.closeTimer) clearTimeout(this.closeTimer);
    this.open = false;
    this.closing = false;
    document.body.style.overflow = '';
    document.body.classList.remove('cc-notifications-open');
  }
  /** Balayage vers la droite sur la page = retour, comme Instagram. */
  onTouchStart(event: TouchEvent): void {
    const t = event.changedTouches[0];
    this.touchStartX = t.clientX; this.touchStartY = t.clientY;
  }
  onTouchEnd(event: TouchEvent): void {
    if (this.touchStartX === null || this.touchStartY === null) return;
    const t = event.changedTouches[0];
    const dx = t.clientX - this.touchStartX;
    const dy = Math.abs(t.clientY - this.touchStartY);
    this.touchStartX = null; this.touchStartY = null;
    if (dx > 90 && dx > dy * 1.6) this.close();
  }
  openLogin(): void { this.forceClose(); this.loginModal.open(); }

  /** Texte simple, traduit FR/EN/ES, avec le nom de la personne/recette. */
  text(n: any): string {
    // Anciennes notifications : « Chefs’ Compass (admin) » / « … admin » → « Chefs’ Compass » seul.
    const rawActor = String(n.actorName || '').trim();
    const actor = /\(admin\)\s*$/i.test(rawActor) || /\sadmin\s*$/i.test(rawActor) || isBrandName(rawActor) ? 'Chefs’ Compass' : (rawActor === 'Chef not found' ? this.language.t('A member') : (normalizeBrandName(rawActor) || this.language.t('A member')));
    // Anciennes notifications : recipeName peut être le slug (Grilled-Shrimp-Skewers).
    // On le reformate en titre propre avant traduction dans la langue du destinataire.
    const rawName = String(n.recipeName || '').trim();
    const title = rawName && !rawName.includes(' ') && rawName.includes('-')
      ? this.converter.getFormattedRecipeName(rawName) : rawName;
    const recipe = title ? '« ' + this.language.t(title) + ' »' : '';
    switch (n.type) {
      case 'request-received': return actor + ' ' + this.language.t('sent you a connection request.') + (recipe ? ' ' + recipe : '');
      case 'request-approved': return actor + ' ' + this.language.t('accepted your connection request.');
      case 'request-rejected': return actor + ' ' + this.language.t('declined your connection request.');
      case 'request-cancelled': return actor + ' ' + this.language.t('cancelled the connection request.');
      case 'recipe-approved': return this.language.t('Your recipe was approved and is now visible.') + (recipe ? ' ' + recipe : '');
      case 'recipe-rejected': return this.language.t('Your recipe was refused after checking.') + (recipe ? ' ' + recipe : '');
      case 'profile-approved': return this.language.t('Your profile was approved: you are visible in the community.');
      case 'profile-rejected': return this.language.t('Your profile was refused and is hidden from the community. Complete or correct it in My profile, then request a new review.');
      case 'account-verified': return this.language.t('Your email is confirmed. Welcome to Chefs’ Compass!');
      case 'admin-announcement': return this.language.t('Announcement from Chefs’ Compass:') + ' ' + (n.text || '');
      case 'admin-notification': return 'Chefs’ Compass: ' + (n.text || '');
      case 'message-received': return actor + ' ' + this.language.t('sent you a private message.');
      case 'comment-created': return actor + ' ' + this.language.t('commented on your recipe.') + (recipe ? ' ' + recipe : '');
      case 'comment-hidden': return this.language.t('Your comment was hidden after moderation.');
      case 'comment-warning': return this.language.t('Warning: your comment was not published because of rude language.');
      case 'comment-muted': return this.language.t('Your comments are blocked for 24 hours after rude language.');
      case 'message-hidden': return this.language.t('Your message was hidden after moderation.');
      case 'profile-banned': return this.language.t('Your account was suspended.');
      case 'profile-unbanned': return this.language.t('Your account is active again.');
      case 'profile-resumed': return this.language.t('Your profile is active again.');
      case 'profile-photo-rejected': return this.language.t('Your profile photo was refused.') + (n.reason ? ' ' + this.language.t('Reason:') + ' ' + n.reason : '');
      case 'profile-photo-removed': return this.language.t('Your profile photo was removed by the administrator.');
      default: return this.language.t('New notification');
    }
  }
  date(n: any): string { return this.language.formatDate(n.createdAt); }

  categoryOf(n: any): string {
    if (n.category) return n.category;
    const t = String(n.type || '');
    if (t === 'message-received' || t === 'admin-announcement' || t === 'admin-notification') return 'messages';
    if (t.startsWith('request-')) return 'invitations';
    if (t.startsWith('recipe-')) return 'recipes';
    if (t.startsWith('comment-')) return 'comments';
    return 'account';
  }
  iconOf(n: any): string { return this.categories.find((c) => c.id === this.categoryOf(n))?.icon || 'bell'; }
  isChefCompass(n: any): boolean {
    return n?.actorRole === 'admin' || n?.type === 'admin-announcement' || n?.type === 'admin-notification'
      || isBrandName(n?.actorName) || /\(admin\)\s*$/i.test(String(n?.actorName || ''));
  }
  initials(n: any): string {
    return String(n.actorName || '').trim().split(/\s+/).slice(0, 2).map((w) => w.charAt(0).toUpperCase()).join('');
  }
  isMuted(n: any): boolean { return this.mutedCategories.includes(this.categoryOf(n)); }
  get visible(): any[] {
    const list = this.isAdmin ? this.notifications.filter((n) => this.categoryOf(n) !== 'invitations') : this.notifications;
    return this.activeFilter === 'all' || (this.isAdmin && this.activeFilter === 'invitations') ? list : list.filter((n) => this.categoryOf(n) === this.activeFilter);
  }
  /** Groupes style Instagram : Aujourd'hui / 7 jours / 30 jours / Plus ancien. */
  get groups(): { label: string; items: any[] }[] {
    const now = new Date(); const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const buckets = { today: [] as any[], week: [] as any[], month: [] as any[], older: [] as any[] };
    for (const n of this.visible) {
      const t = new Date(n.createdAt).getTime();
      if (t >= startToday) buckets.today.push(n);
      else if (t >= startToday - 6 * 86400000) buckets.week.push(n);
      else if (t >= startToday - 29 * 86400000) buckets.month.push(n);
      else buckets.older.push(n);
    }
    return [
      { label: 'Today', items: buckets.today },
      { label: 'Last 7 days', items: buckets.week },
      { label: 'Last 30 days', items: buckets.month },
      { label: 'Older', items: buckets.older },
    ].filter((g) => g.items.length);
  }
  /** Temps relatif court FR/EN/ES, style Instagram (3 h, 2 j…). */
  relative(n: any): string {
    const diff = Math.max(0, Date.now() - new Date(n.createdAt).getTime());
    const lang = this.language.lang;
    const min = Math.floor(diff / 60000), h = Math.floor(diff / 3600000), d = Math.floor(diff / 86400000);
    if (min < 1) return lang === 'fr' ? "à l’instant" : lang === 'es' ? 'ahora' : 'now';
    if (min < 60) return lang === 'en' ? min + 'm' : min + ' min';
    if (h < 24) return h + ' h';
    if (d < 7) return lang === 'fr' ? d + ' j' : lang === 'es' ? d + ' d' : d + 'd';
    if (d < 30) { const w = Math.floor(d / 7); return lang === 'en' ? w + 'w' : w + ' sem'; }
    return this.date(n);
  }
  private readonly allSettingGroups = [
    { id: 'messages', label: 'Messages', icon: 'message-circle', cats: ['messages'] },
    { id: 'invitations', label: 'Invitations', icon: 'user-plus', cats: ['invitations'] },
    { id: 'recipes-comments', label: 'Recipes and comments', icon: 'chef-hat', cats: ['recipes', 'comments'] },
    { id: 'account', label: 'Account', icon: 'user', cats: ['account'] },
  ];
  get settingGroups() { return this.isAdmin ? this.allSettingGroups.filter((g) => g.id !== 'invitations') : this.allSettingGroups; }
  get allEnabled(): boolean { return this.categories.some((c) => !this.mutedCategories.includes(c.id)); }
  groupEnabled(cats: string[]): boolean { return cats.some((c) => !this.mutedCategories.includes(c)); }
  async toggleAll(): Promise<void> {
    const before = this.mutedCategories;
    this.mutedCategories = this.allEnabled ? this.categories.map((c) => c.id) : [];
    try {
      const data = await this.api.saveNotificationPreferences({ mutedCategories: this.mutedCategories });
      if (typeof data?.unreadCount === 'number') this.unreadCount = data.unreadCount;
    } catch { this.mutedCategories = before; }
  }
  async toggleGroup(cats: string[]): Promise<void> {
    const before = this.mutedCategories;
    const enable = !this.groupEnabled(cats);
    this.mutedCategories = enable
      ? before.filter((c) => !cats.includes(c))
      : [...new Set([...before, ...cats])];
    try {
      const data = await this.api.saveNotificationPreferences({ mutedCategories: this.mutedCategories });
      if (typeof data?.unreadCount === 'number') this.unreadCount = data.unreadCount;
    } catch { this.mutedCategories = before; }
  }
  async toggleVibration(): Promise<void> {
    this.vibrationEnabled = !this.vibrationEnabled;
    if (this.vibrationEnabled && 'vibrate' in navigator) { try { navigator.vibrate(120); } catch { /* non supporté */ } }
    try { await this.api.saveNotificationPreferences({ vibrationEnabled: this.vibrationEnabled }); } catch { /* gardé localement */ }
  }
  async toggleMute(category: string): Promise<void> {
    const before = this.mutedCategories;
    this.mutedCategories = before.includes(category) ? before.filter((c) => c !== category) : [...before, category];
    try {
      const data = await this.api.saveNotificationPreferences({ mutedCategories: this.mutedCategories });
      if (Array.isArray(data?.preferences?.mutedCategories)) this.mutedCategories = data.preferences.mutedCategories;
      if (typeof data?.unreadCount === 'number') this.unreadCount = data.unreadCount;
    } catch { this.mutedCategories = before; }
  }

  // trackBy : le polling 3 s remplace le tableau ; sans identité stable
  // Angular recrée les boutons et le tap iPhone perd son click.
  trackGroup = (_: number, g: any): string => String(g?.label || _);
  trackNotification = (_: number, n: any): string => String(n?.id || _);


  onItemTouchStart(n: any, event: TouchEvent): void {
    const t = event.changedTouches[0];
    this.itemTouch = { id: String(n.id), x: t.clientX, y: t.clientY };
    if (this.swipeId !== String(n.id)) { this.swipeId = null; this.swipeX = 0; }
  }
  onItemTouchMove(n: any, event: TouchEvent): void {
    if (!this.itemTouch || this.itemTouch.id !== String(n.id)) return;
    const t = event.changedTouches[0];
    const dx = t.clientX - this.itemTouch.x;
    const dy = Math.abs(t.clientY - this.itemTouch.y);
    if (dx < -8 && Math.abs(dx) > dy) {
      this.swipeId = String(n.id);
      this.swipeX = Math.min(160, -dx);
      event.stopPropagation();
    }
  }
  onItemTouchEnd(n: any, event: TouchEvent): void {
    if (this.swipeId === String(n.id) && this.swipeX > 8) {
      event.stopPropagation();
      if (this.swipeX >= 140) { this.deleteWithUndo(n); }
      else if (this.swipeX < 40) { this.swipeId = null; this.swipeX = 0; }
      else { this.swipeX = 76; }
    }
    this.itemTouch = null;
  }
  itemTransform(n: any): string {
    return this.swipeId === String(n.id) && this.swipeX ? 'translateX(-' + this.swipeX + 'px)' : '';
  }
  toggleMenu(n: any, event: Event): void {
    event.stopPropagation();
    this.menuId = this.menuId === String(n.id) ? null : String(n.id);
  }
  /** Suppression réelle côté serveur après 5 s, annulable avant. */
  deleteWithUndo(n: any): void {
    this.menuId = null; this.swipeId = null; this.swipeX = 0;
    this.flushUndo();
    this.notifications = this.notifications.filter((x) => String(x.id) !== String(n.id));
    if (!n.read && !this.isMuted(n)) this.unreadCount = Math.max(0, this.unreadCount - 1);
    this.undoNotification = n;
    this.undoTimer = setTimeout(() => this.flushUndo(), 5000);
  }
  undoDelete(): void {
    if (!this.undoNotification) return;
    if (this.undoTimer) clearTimeout(this.undoTimer);
    this.undoTimer = null;
    const n = this.undoNotification;
    this.undoNotification = null;
    this.notifications = [n, ...this.notifications];
    if (!n.read && !this.isMuted(n)) this.unreadCount += 1;
    void this.refresh();
  }
  private flushUndo(): void {
    if (this.undoTimer) clearTimeout(this.undoTimer);
    this.undoTimer = null;
    const n = this.undoNotification;
    this.undoNotification = null;
    if (n) void this.api.deleteNotification(String(n.id)).catch(() => this.refresh());
  }

  async openNotification(n: any): Promise<void> {
    if (this.swipeId === String(n.id) && this.swipeX > 8) { this.swipeId = null; this.swipeX = 0; return; }
    const type = String(n.type || '');
    const conversationTypes = ['message-received', 'admin-announcement', 'request-approved', 'message-hidden'];
    // Clic verrouillé : une notification message n'ouvre que la
    // conversation exacte encore présente et autorisée côté serveur.
    // Cible supprimée/inaccessible (ou ancien payload sans id) =
    // liste Discussions, jamais un fil verrouillé ni une boucle.
    let validConversationId = '';
    if (conversationTypes.includes(type)) {
      if (n.conversationId && String(n.actorName || '').trim() !== 'Chef not found' && n.targetValid !== false) {
        try {
          const list = await this.api.conversations();
          const found = (Array.isArray(list) ? list : []).find((c: any) =>
            String(c.id) === String(n.conversationId) && c.status === 'approved' &&
            c.otherDeleted !== true && String(c.otherName || '').trim() !== 'Chef not found');
          if (found) validConversationId = String(found.id);
        } catch { validConversationId = ''; }
      }
      if (!validConversationId) {
        this.notifications = this.notifications.filter((x) => String(x.id) !== String(n.id));
        if (!n.read && !this.isMuted(n)) this.unreadCount = Math.max(0, this.unreadCount - 1);
        void this.api.deleteNotification(String(n.id)).catch(() => undefined);
        this.forceClose();
        await this.router.navigate(['/conversations']);
        void this.refresh();
        return;
      }
    }
    // Lu d'abord, panneau fermé, puis destination d'origine exacte.
    if (!n.read) {
      n.read = true;
      if (!this.isMuted(n)) this.unreadCount = Math.max(0, this.unreadCount - 1);
      void this.api.markNotificationRead(n.id).catch(() => this.refresh());
    }
    this.forceClose();
    if (conversationTypes.includes(type)) {
      await this.router.navigate(['/conversations'], { queryParams: { conversation: validConversationId } });
      return;
    }
    if (type === 'admin-notification') {
      // Notification cloche seule : aucun fil fabriqué, retour liste.
      await this.router.navigate(['/conversations']);
      return;
    }
    if (!this.isAdmin && (type === 'request-received' || type === 'request-rejected' || type === 'request-cancelled')) {
      await this.router.navigate(['/conversations'], { queryParams: { view: 'invitations' } });
      return;
    }
    if ((type.startsWith('recipe-') || type.startsWith('comment-')) && n.recipeSlug) {
      await this.router.navigate(['/recipes', n.recipeSlug], n.recipeId ? { queryParams: { recipeId: String(n.recipeId) } } : {});
      return;
    }
    if (type === 'recipe-approved' || type === 'recipe-rejected') {
      await this.router.navigate(['/mon-profil'], { fragment: 'mes-recettes' });
      setTimeout(() => document.getElementById('mes-recettes')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 120);
      return;
    }
    if (type === 'profile-approved') {
      await this.router.navigate(['/community']);
      return;
    }
    if (!this.isAdmin && type.startsWith('request-')) {
      await this.router.navigate(['/conversations'], { queryParams: { view: 'invitations' } });
      return;
    }
    await this.router.navigate(['/mon-profil']);
  }

  /** Nouvelle notification (site ouvert) : son court si activé et catégorie non en sourdine. */
  private detectNew(list: any[]): void {
    const ids = new Set(list.map((n) => String(n.id)));
    // Premier chargement réussi : anciennes notifications silencieuses,
    // mais une notification toute récente (arrivée pendant le chargement
    // ou le réveil Render) doit quand même sonner/vibrer.
    const fresh = this.knownIds === null
      ? list.filter((n) => !n.read && !this.isMuted(n) && Date.now() - new Date(n.createdAt).getTime() < 120000)
      : list.filter((n) => !this.knownIds!.has(String(n.id)) && !n.read && !this.isMuted(n));
    this.knownIds = ids;
    if (!fresh.length) return;
    if (this.soundEnabled) this.playSound();
    if (this.vibrationEnabled && 'vibrate' in navigator) { try { navigator.vibrate([120, 60, 120]); } catch { /* non supporté */ } }
    if (document.hidden && this.browserPermission === 'granted') {
      try { new Notification('Chefs’ Compass', { body: this.text(fresh[0]), icon: 'assets/chefcompass-logo.svg' }); } catch { /* navigateur sans support */ }
    }
  }
  private audio(): HTMLAudioElement {
    if (!this.soundAudio) {
      this.soundAudio = new Audio(this.soundUrl);
      this.soundAudio.preload = 'auto';
    }
    return this.soundAudio;
  }
  /** Déblocage dans un geste : lecture muette brève de l'élément qui
   *  servira ensuite aux notifications (règle autoplay mobile/desktop). */
  private unlockAudio(): void {
    if (this.audioUnlocked) return;
    try {
      const audio = this.audio();
      audio.muted = true;
      void audio.play().then(() => {
        // Ne pas couper un vrai son lancé entre-temps (bouton Tester).
        if (audio.muted) { audio.pause(); audio.currentTime = 0; audio.muted = false; }
        this.audioUnlocked = true;
      }).catch(() => { audio.muted = false; });
    } catch { /* audio non disponible */ }
  }
  /** Son Chefs’ Compass choisi par Arturo : fichier MP3 du site,
   *  volume réglé respecté exactement (0 = silencieux). */
  playSound(): void {
    void this.playFile();
  }
  private async playFile(): Promise<boolean> {
    try {
      const audio = this.audio();
      audio.pause();
      audio.currentTime = 0;
      audio.muted = false;
      audio.volume = Math.min(1, Math.max(0, this.soundVolume));
      await audio.play();
      this.audioUnlocked = true;
      this.soundBlocked = false;
      return true;
    } catch { return false; }
  }
  /** Bouton Tester : même fichier, même volume, lecture dans le geste. */
  async testSound(): Promise<void> {
    this.soundBlocked = !(await this.playFile());
  }
  async toggleSound(): Promise<void> {
    this.soundEnabled = !this.soundEnabled;
    if (this.soundEnabled) this.playSound();
    await this.saveSoundPrefs(false);
  }
  setVolume(event: Event): void {
    this.soundVolume = Math.min(1, Math.max(0, Number((event.target as HTMLInputElement).value) / 100));
  }
  async saveSoundPrefs(preview: boolean): Promise<void> {
    if (preview && this.soundEnabled) this.playSound();
    try { await this.api.saveNotificationPreferences({ soundEnabled: this.soundEnabled, soundVolume: this.soundVolume }); } catch { /* réglage gardé localement */ }
  }
  async askBrowserPermission(): Promise<void> {
    if (typeof Notification === 'undefined') { this.browserPermission = 'unsupported'; return; }
    try { this.browserPermission = await Notification.requestPermission(); } catch { this.browserPermission = Notification.permission; }
  }

  async markAllRead(): Promise<void> {
    this.notifications.forEach((n) => (n.read = true));
    this.unreadCount = 0;
    try { await this.api.markAllNotificationsRead(); } catch { this.refresh(); }
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: Event): void {
    if (this.open && !this.closing && !this.host.nativeElement.contains(event.target as Node)) this.close();
  }
  @HostListener('document:keydown.escape')
  onEscape(): void { this.close(); }
}
