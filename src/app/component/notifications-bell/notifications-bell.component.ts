import { Component, ElementRef, HostListener, OnDestroy, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { ApiService } from '../../services/api/api.service';
import { AuthUserService } from '../../services/auth-user/auth-user.service';
import { LanguageService } from '../../services/language/language.service';
import { LoginModalService } from '../../services/login-modal/login-modal.service';
import { ConverterRecipesService } from '../../services/converter/converter-recipes.service';

/**
 * Cloche de notifications du header : badge des non-lues, panneau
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
  filterOpen = false;
  mutedCategories: string[] = [];
  soundEnabled = true;
  vibrationEnabled = true;
  soundVolume = 0.7;
  browserPermission: string = typeof Notification !== 'undefined' ? Notification.permission : 'unsupported';
  private knownIds: Set<string> | null = null;
  private audioCtx: AudioContext | null = null;
  soundBlocked = false;
  private dingUri: string | null = null;
  panelLeft: number | null = null;
  panelTop: number | null = null;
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
    this.subs.add(this.auth.loginSuccessEvent.subscribe(() => this.refresh()));
    this.subs.add(this.auth.sessionEndedEvent.subscribe(() => {
      this.notifications = []; this.unreadCount = 0; this.open = false; this.knownIds = null;
    }));
  }
  ngOnDestroy(): void {
    if (this.timer) clearTimeout(this.timer);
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
      this.notifications = Array.isArray(data?.notifications) ? data.notifications : [];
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

  /** Desktop : overlay compact 340px ancré à la cloche, clampé dans l'écran
   *  (jamais écrasé à droite ni hors écran, quelle que soit la grille header). */
  private positionPanel(): void {
    if (window.innerWidth <= 760) { this.panelLeft = null; this.panelTop = null; return; }
    const rect = this.host.nativeElement.getBoundingClientRect();
    const width = Math.min(340, window.innerWidth - 32);
    this.panelLeft = Math.max(16, Math.min(rect.right - width, window.innerWidth - width - 16));
    this.panelTop = rect.bottom + 10;
  }
  @HostListener('window:resize')
  onResize(): void { if (this.open) this.positionPanel(); }

  async toggle(): Promise<void> {
    this.unlockAudio();
    this.open = !this.open;
    if (this.open) this.positionPanel();
    if (this.open && this.loggedIn) {
      this.loading = true;
      await this.refresh();
      this.loading = false;
      if (!this.notifications.length && !this.error) this.error = '';
    }
  }
  close(): void { this.open = false; }
  openLogin(): void { this.close(); this.loginModal.open(); }

  /** Texte simple, traduit FR/EN/ES, avec le nom de la personne/recette. */
  text(n: any): string {
    // Anciennes notifications : « ChefCompass (admin) » / « … admin » → « ChefCompass » seul.
    const rawActor = String(n.actorName || '').trim();
    const actor = /\(admin\)\s*$/i.test(rawActor) || /\sadmin\s*$/i.test(rawActor) ? 'ChefCompass' : (rawActor || this.language.t('A member'));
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
      case 'profile-rejected': return this.language.t('Your profile was refused by the administrator.');
      case 'account-verified': return this.language.t('Your email is confirmed. Welcome to ChefCompass!');
      case 'admin-announcement': return this.language.t('Announcement from ChefCompass:') + ' ' + (n.text || '');
      case 'admin-notification': return 'ChefCompass: ' + (n.text || '');
      case 'message-received': return actor + ' ' + this.language.t('sent you a private message.');
      case 'comment-created': return actor + ' ' + this.language.t('commented on your recipe.') + (recipe ? ' ' + recipe : '');
      case 'comment-hidden': return this.language.t('Your comment was hidden after moderation.');
      case 'message-hidden': return this.language.t('Your message was hidden after moderation.');
      case 'profile-banned': return this.language.t('Your account was suspended by the administrator.');
      case 'profile-unbanned': return this.language.t('Your account is active again.');
      case 'profile-resumed': return this.language.t('Your profile is active again.');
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
  isChefCompass(n: any): boolean { return String(n.actorName || '').trim() === 'ChefCompass' || /\(admin\)\s*$/i.test(String(n.actorName || '')); }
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

  async openNotification(n: any): Promise<void> {
    // Marquer lu + fermer le panneau, toujours, avant de naviguer.
    if (!n.read) {
      n.read = true;
      if (!this.isMuted(n)) this.unreadCount = Math.max(0, this.unreadCount - 1);
      this.api.markNotificationRead(n.id).catch(() => this.refresh());
    }
    this.close();
    const type = String(n.type || '');
    // Notification admin seule : lue au clic, aucune conversation à ouvrir.
    if (type === 'admin-notification') return;
    const conversation = n.conversationId ? { conversation: n.conversationId } : (n.actorName ? { with: n.actorName } : null);
    // Invitation reçue/refusée/annulée : onglet Invitations.
    if (!this.isAdmin && (type === 'request-received' || type === 'request-rejected' || type === 'request-cancelled')) {
      await this.router.navigate(['/conversations'], { queryParams: { view: 'invitations' } });
      return;
    }
    // Message / annonce / demande acceptée : la conversation concernée.
    if ((type === 'message-received' || type === 'admin-announcement' || type === 'request-approved') && conversation) {
      await this.router.navigate(['/conversations'], { queryParams: conversation });
      return;
    }
    // Recette / commentaire : la recette concernée.
    if ((type.startsWith('recipe-') || type === 'comment-created' || type === 'comment-hidden') && n.recipeSlug) {
      await this.router.navigate(['/recipes', n.recipeSlug]);
      return;
    }
    if (type === 'recipe-approved' || type === 'recipe-rejected') {
      await this.router.navigate(['/mon-profil'], { fragment: 'mes-recettes' });
      setTimeout(() => document.getElementById('mes-recettes')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 120);
      return;
    }
    // Profil approuvé : la communauté, là où il est maintenant visible.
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
    if (this.knownIds === null) { this.knownIds = ids; return; } // premier chargement : pas de son
    const fresh = list.filter((n) => !this.knownIds!.has(String(n.id)) && !n.read && !this.isMuted(n));
    this.knownIds = ids;
    if (!fresh.length) return;
    if (this.soundEnabled) this.playSound();
    if (this.vibrationEnabled && 'vibrate' in navigator) { try { navigator.vibrate([120, 60, 120]); } catch { /* non supporté */ } }
    if (document.hidden && this.browserPermission === 'granted') {
      try { new Notification('ChefCompass', { body: this.text(fresh[0]), icon: 'assets/bimi-logo.svg' }); } catch { /* navigateur sans support */ }
    }
  }
  private unlockAudio(): void {
    try {
      if (!this.audioCtx) this.audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const ctx = this.audioCtx;
      if (ctx.state !== 'running') void ctx.resume();
      // Mobile (Chrome Android / Safari) : jouer un buffer silencieux
      // DANS le geste utilisateur débloque vraiment la sortie audio,
      // sinon le contexte reste suspendu et le ding est muet (la
      // vibration, elle, fonctionne toujours).
      const buffer = ctx.createBuffer(1, 1, 22050);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      source.start(0);
    } catch { /* audio non disponible */ }
  }
  /** Son ChefCompass court généré (deux notes chaudes), aucun fichier. */
  playSound(): void {
    try {
      this.unlockAudio();
      if (!this.audioCtx) return;
      if (this.audioCtx.state !== 'running') {
        // resume() est asynchrone : jouer après reprise, pas en silence.
        void this.audioCtx.resume().then(() => { if (this.audioCtx?.state === 'running') this.playSound(); else void this.playFallback(); }).catch(() => { void this.playFallback(); });
        return;
      }
      const ctx = this.audioCtx; const t0 = ctx.currentTime;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.05, this.soundVolume * 0.9), t0 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.55);
      gain.connect(ctx.destination);
      [[880, 0], [1318.5, 0.12]].forEach(([freq, delay]) => {
        const osc = ctx.createOscillator();
        osc.type = 'triangle'; osc.frequency.setValueAtTime(freq, t0 + delay);
        osc.connect(gain); osc.start(t0 + delay); osc.stop(t0 + 0.6);
      });
    } catch { /* audio non disponible */ }
  }
  /** Ding WAV généré en mémoire : lecture HTMLAudio dans le geste, fiable sur mobile. */
  private dingDataUri(): string {
    if (this.dingUri) return this.dingUri;
    const rate = 22050, seconds = 0.65, count = Math.floor(rate * seconds);
    const bytes = new Uint8Array(44 + count * 2);
    const view = new DataView(bytes.buffer);
    const writeText = (offset: number, text: string) => { for (let i = 0; i < text.length; i++) bytes[offset + i] = text.charCodeAt(i); };
    writeText(0, 'RIFF'); view.setUint32(4, 36 + count * 2, true); writeText(8, 'WAVEfmt ');
    view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
    view.setUint32(24, rate, true); view.setUint32(28, rate * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
    writeText(36, 'data'); view.setUint32(40, count * 2, true);
    for (let i = 0; i < count; i++) {
      const t = i / rate;
      const env = Math.min(1, t / 0.015) * Math.exp(-3.2 * t);
      const second = t >= 0.12 ? Math.exp(-3.2 * (t - 0.12)) : 0;
      const sample = env * Math.sin(2 * Math.PI * 880 * t) * 0.65 + second * Math.sin(2 * Math.PI * 1318.5 * (t - 0.12)) * 0.55;
      view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, sample)) * 32767, true);
    }
    let binary = '';
    for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
    this.dingUri = 'data:audio/wav;base64,' + btoa(binary);
    return this.dingUri;
  }
  private async playFallback(minVolume = 0): Promise<boolean> {
    try {
      const audio = new Audio(this.dingDataUri());
      audio.volume = Math.min(1, Math.max(minVolume, this.soundVolume, 0.05));
      await audio.play();
      this.soundBlocked = false;
      return true;
    } catch { return false; }
  }
  /** Bouton Tester : lecture directe dans le geste, repli WebAudio, message si bloqué. */
  async testSound(): Promise<void> {
    this.soundBlocked = false;
    if (await this.playFallback(0.7)) { this.unlockAudio(); return; }
    this.unlockAudio();
    try { await this.audioCtx?.resume(); } catch { /* bloqué */ }
    if (this.audioCtx?.state === 'running') { this.playSound(); return; }
    this.soundBlocked = true;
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
    if (this.open && !this.host.nativeElement.contains(event.target as Node)) this.close();
  }
  @HostListener('document:keydown.escape')
  onEscape(): void { this.close(); }
}
