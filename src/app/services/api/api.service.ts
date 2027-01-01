import { Injectable } from '@angular/core';
import { environment } from '../../../environments/environment';

/** Erreur API typée : statut HTTP (0 = réseau/timeout) + corps renvoyé. */
export class ApiError extends Error {
  constructor(public status: number, public body: any, message?: string) {
    super(message || 'api-' + status);
    this.name = 'ApiError';
  }
  get code(): string { return (this.body && this.body.error) || ''; }
  /** API injoignable (réseau, timeout, backend désactivé) : fallback démo. */
  get unreachable(): boolean { return this.status === 0; }
}

export interface SessionUser {
  id: string;
  email?: string;
  firstName?: string;
  lastName?: string;
  role?: string;
  moderationStatus?: string;
  profilePaused?: boolean;
  photo?: string | null;
  bio?: string;
  specialties?: string[];
  isTestProfile?: boolean;
}

export interface AuthConfig {
  googleClientId: string;
  recaptchaSiteKey: string;
  /** true si la config vient de l'API, false si environment seulement. */
  fromApi: boolean;
}

/** L'API gratuite Render s'endort sans visite : son réveil peut dépasser 20 s. */
const WAKE_TIMEOUT_MS = 90000;

const TOKEN_KEY = 'chefcompass-token';
const USER_KEY = 'chefcompass-user';

/**
 * Client API Chefs’ Compass (backend/server.js, lecture seule côté front).
 * useBackend=false ou API injoignable => ApiError status 0, et chaque
 * écran bascule sur son fallback démo étiqueté, jamais un faux succès.
 */
@Injectable({ providedIn: 'root' })
export class ApiService {
  readonly enabled = !!(environment as any).useBackend && !!environment.apiBaseUrl;
  private configPromise: Promise<AuthConfig> | null = null;
  private memoryUser: SessionUser | null = null; // e-mail en mémoire seulement, jamais localStorage

  private async request(path: string, options: RequestInit = {}, timeoutMs = 20000): Promise<any> {
    if (!this.enabled) throw new ApiError(0, { error: 'backend-disabled' });
    const token = this.token;
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
    let res: Response;
    try {
      res = await fetch(environment.apiBaseUrl.replace(/\/$/, '') + path, {
        ...options,
        signal: ctrl ? ctrl.signal : undefined,
        cache: 'no-store',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: 'Bearer ' + token } : {}),
          ...(options.headers || {}),
        },
      });
    } catch {
      throw new ApiError(0, { error: 'network-unreachable' });
    } finally {
      if (timer) clearTimeout(timer);
    }
    const body = res.status === 204 ? null : await res.json().catch(() => null);
    if (!res.ok) throw new ApiError(res.status, body || { error: 'api-' + res.status });
    return body;
  }

  private post(path: string, body: any, headers?: Record<string, string>, timeoutMs?: number) {
    return this.request(path, { method: 'POST', body: JSON.stringify(body ?? {}), headers }, timeoutMs);
  }

  // ---- Session -------------------------------------------------------
  get token(): string {
    try { return localStorage.getItem(TOKEN_KEY) || localStorage.getItem('authToken') || ''; } catch { return ''; }
  }
  get hasToken(): boolean { return !!this.token; }
  get currentUser(): SessionUser | null {
    if (this.memoryUser) return this.memoryUser;
    try {
      const raw = localStorage.getItem(USER_KEY);
      if (!raw) return null;
      const user = JSON.parse(raw) as SessionUser;
      if (user.email) { delete user.email; localStorage.setItem(USER_KEY, JSON.stringify(user)); }
      localStorage.removeItem('chefcompass-account-email');
      localStorage.removeItem('userEmail'); localStorage.removeItem('userPassword');
      return user;
    } catch { return null; }
  }
  private storeUser(user: SessionUser): void {
    this.memoryUser = user;
    const { email, ...sansEmail } = user as SessionUser & { email?: string };
    localStorage.setItem(USER_KEY, JSON.stringify(sansEmail));
    localStorage.removeItem('chefcompass-account-email');
    localStorage.removeItem('userEmail'); localStorage.removeItem('userPassword');
  }
  saveSession(token: string, user: SessionUser): void {
    try {
      localStorage.setItem(TOKEN_KEY, token);
      localStorage.removeItem('authToken');
      if (user) {
        this.storeUser(user);
        const name = [user.firstName, user.lastName].filter(Boolean).join(' ').trim();
        if (name) localStorage.setItem('chefcompass-chat-name', name);
      }
    } catch { /* stockage indisponible : session en mémoire seulement */ }
  }
  updateSessionUser(patch: Partial<SessionUser>): SessionUser | null {
    const user = { ...(this.currentUser || ({} as SessionUser)), ...patch } as SessionUser;
    try {
      this.storeUser(user);
      const name = [user.firstName, user.lastName].filter(Boolean).join(' ').trim();
      if (name) localStorage.setItem('chefcompass-chat-name', name);
    } catch { /* idem */ }
    return user;
  }
  session() { return this.request('/auth/session'); }
  /** Appareils connectés (sessions) du membre : appareil + dernière activité, sans localisation. */
  sessions() { return this.request('/auth/sessions'); }
  revokeSession(id: string) { return this.request('/auth/sessions/' + encodeURIComponent(id), { method: 'DELETE' }); }
  revokeOtherSessions() { return this.post('/auth/sessions/revoke-others', {}); }
  logout() { return this.post('/auth/logout', {}); }
  clearSession(): void {
    this.memoryUser = null;
    try {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem('authToken');
      localStorage.removeItem(USER_KEY);
      localStorage.removeItem('chefcompass-account-email');
      localStorage.removeItem('chefcompass-local-profile');
      localStorage.removeItem('chefcompass-chat-name');
    } catch { /* stockage indisponible */ }
  }

  // ---- Config publique (Google / reCAPTCHA) --------------------------
  /**
   * GET /auth/config si le backend l'expose un jour, sinon environment.
   * Le backend actuel ne l'expose pas : l'appel échoue et on retombe
   * honnêtement sur les clés publiques de environment (vides = rien
   * n'est affiché). Résultat mis en cache pour la session.
   */
  authConfig(): Promise<AuthConfig> {
    if (!this.configPromise) {
      const fromEnv: AuthConfig = {
        googleClientId: (environment as any).googleClientId || '',
        recaptchaSiteKey: (environment as any).recaptchaSiteKey || '',
        fromApi: false,
      };
      this.configPromise = this.request('/auth/config', {}, 25000)
        .then((cfg: any) => ({
          googleClientId: cfg?.googleClientId || cfg?.google_client_id || fromEnv.googleClientId,
          recaptchaSiteKey: cfg?.recaptchaSiteKey || cfg?.recaptcha_site_key || cfg?.recaptchaKey || fromEnv.recaptchaSiteKey,
          fromApi: true,
        }))
        .catch(() => fromEnv);
    }
    return this.configPromise;
  }

  // ---- Compte ---------------------------------------------------------
  register(body: any) { return this.post('/auth/register', body); }
  login(body: any) { return this.post('/auth/login', body); }
  google(idToken: string, lang?: string) { return this.post('/auth/google', { idToken, lang }); }
  resendVerification(email: string, lang?: string) { return this.post('/auth/resend-verification', { email, lang }); }
  verifyEmail(token: string) { return this.post('/auth/verify-email', { token }); }
  forgotPassword(email: string, lang?: string) { return this.post('/auth/forgot-password', { email, lang }); }
  resetPassword(token: string, password: string, lang?: string) { return this.post('/auth/reset-password', { token, password, lang }); }
  health() { return this.request('/health', {}, 8000); }
  /** Attend le réveil de l'API ; true dès qu'elle répond, false après 3 essais. */
  async waitUntilAwake(tries = 3, pauseMs = 5000): Promise<boolean> {
    if (!this.enabled) return false;
    for (let i = 0; i < tries; i++) {
      if (i) await new Promise((resolve) => setTimeout(resolve, pauseMs));
      try {
        await this.request('/health', {}, WAKE_TIMEOUT_MS);
        return true;
      } catch {
        /* encore en veille ou réseau coupé */
      }
    }
    return false;
  }
  profile() { return this.request('/profile'); }
  requestPasswordChange(lang?: string) { return this.post('/auth/request-password-change', { lang }); }
  setPresence(hideOnline: boolean) { return this.post('/profile/presence', { hideOnline }); }
  presenceHeartbeat(tabId: string, deviceHints?: any) { return this.post('/presence/heartbeat', { tabId, ...(deviceHints ? { deviceHints } : {}) }); }
  presence() { return this.request('/presence', {}, 10000); }
  pauseProfile() { return this.post('/profile/pause', {}); }
  resumeProfile() { return this.post('/profile/resume', {}); }
  blockedUsers() { return this.request('/profile/blocks'); }
  blockUser(id: string) { return this.post('/users/' + encodeURIComponent(id) + '/block', {}); }
  unblockUser(id: string) { return this.post('/users/' + encodeURIComponent(id) + '/unblock', {}); }
  updateProfile(body: any) { return this.request('/profile', { method: 'PUT', body: JSON.stringify(body) }); }
  requestProfileReview() { return this.post('/profile/request-review', {}); }
  /** Suppression définitive du compte : mot de passe + confirmation + choix recettes. */
  deleteAccount(body: { password?: string; confirmation: string; recipes: 'delete' | 'anonymize'; lang: string }) {
    return this.request('/account', { method: 'DELETE', body: JSON.stringify(body) });
  }

  // ---- Recettes -------------------------------------------------------
  recipes() { return this.request('/recipes', {}, 12000); }
  myRecipes() { return this.request('/recipes/mine'); }
  createRecipe(body: any) { return this.post('/recipes', body); }
  translateRecipe(id: string, targetLang: string) { return this.post('/recipes/' + encodeURIComponent(id) + '/translate', { targetLang }); }
  reportTranslation(id: string, targetLang: string) { return this.post('/recipes/' + encodeURIComponent(id) + '/translate/report', { targetLang }); }
  updateRecipe(id: string, body: any) { return this.request('/recipes/' + encodeURIComponent(id), { method: 'PUT', body: JSON.stringify(body) }); }
  requestDeletions(items: {type:string;id:string;contentChoice?:string}[], reason?: string) { return this.post('/deletions/request', { items, reason }); }
  adminDeletionHistory(params: any = {}) { const q = new URLSearchParams(params).toString(); return this.request('/admin/deletions' + (q ? '?' + q : '')); }
  adminCancelDeletion(id: string) { return this.post('/admin/deletions/' + encodeURIComponent(id) + '/cancel', {}); }
  adminAnonymizeDeletion(id: string) { return this.post('/admin/deletions/' + encodeURIComponent(id) + '/anonymize', {}); }
  adminRecipesExport(ids: string[]) { return this.post('/admin/recipes/export', { ids }); }
  adminRecipesBulkPreview(ids: string[], patch: any) { return this.post('/admin/recipes/bulk-preview', { ids, patch }); }
  adminRecipesBulkApply(ids: string[], patch: any) { return this.post('/admin/recipes/bulk-apply', { ids, patch }); }
  adminRecipesImportPreview(payload: any) { return this.post('/admin/recipes/import-preview', { payload }); }
  adminRecipesImportApply(payload: any) { return this.post('/admin/recipes/import-apply', { payload }); }
  deletionConfirmInfo(token: string) { return this.request('/deletions/confirm?token=' + encodeURIComponent(token)); }
  deletionConfirm(token: string, password: string, confirmation: string) { return this.post('/deletions/confirm', { token, password, confirmation }); }
  deleteRecipe(id: string) { return this.request('/recipes/' + encodeURIComponent(id), { method: 'DELETE' }); }
  reviews(recipeId: string) { return this.request('/recipes/' + encodeURIComponent(recipeId) + '/reviews'); }
  comments(recipeId: string) { return this.request('/recipes/' + encodeURIComponent(recipeId) + '/comments'); }
  addReview(recipeId: string, body: any) { return this.post('/recipes/' + encodeURIComponent(recipeId) + '/reviews', body); }
  addComment(recipeId: string, body: any) { return this.post('/recipes/' + encodeURIComponent(recipeId) + '/comments', body); }
  deleteReview(id: string) { return this.request('/reviews/' + encodeURIComponent(id), { method: 'DELETE' }); }
  deleteComment(id: string) { return this.request('/comments/' + encodeURIComponent(id), { method: 'DELETE' }); }
  updateOwnComment(id: string, content: string) { return this.request('/comments/' + encodeURIComponent(id), { method: 'PATCH', body: JSON.stringify({ content }) }); }
  deleteOwnRating(id: string) { return this.request('/recipes/' + encodeURIComponent(id) + '/rating', { method: 'DELETE' }); }
  reportComment(id: string) { return this.post('/comments/' + encodeURIComponent(id) + '/report', {}); }
  moderationImage(image: string, recipeId?: string) { return this.post('/moderation/image', { image, recipeId }); }

  // ---- Favoris --------------------------------------------------------
  favorites() { return this.request('/favorites'); }
  addFavorite(id: string) { return this.post('/favorites', { recipeId: id }); }
  removeFavorite(id: string) { return this.request('/favorites/' + encodeURIComponent(id), { method: 'DELETE' }); }

  // ---- Communauté / conversations ------------------------------------
  communityProfiles(q = '', limit = 20, offset = 0) { return this.request(`/community/profiles?q=${encodeURIComponent(q)}&limit=${limit}&offset=${offset}`, {}, 12000); }
  conversations() { return this.request('/conversations'); }
  requestConversation(userId: string) { return this.post('/conversations/requests', { userId }); }
  shareRecipe(userId: string, recipeId: string, preset = 'look', lang = 'fr') { return this.post('/conversations/share-recipe', { userId, recipeId, preset, lang }); }
  shareRecipeMany(userIds: string[], recipeId: string, preset = 'look', lang = 'fr') { return this.post('/conversations/share-recipe', { userIds, recipeId, preset, lang }); }
  approveConversation(id: string) { return this.post('/conversations/' + encodeURIComponent(id) + '/approve', {}); }
  rejectConversation(id: string) { return this.post('/conversations/' + encodeURIComponent(id) + '/reject', {}); }
  friends() { return this.request('/friends'); }
  messages(conversationId: string) { return this.request('/conversations/' + encodeURIComponent(conversationId) + '/messages'); }
  sendMessage(conversationId: string, body: { text?: string; recipeId?: string; replyToId?: string }) {
    return this.post('/conversations/' + encodeURIComponent(conversationId) + '/messages', body);
  }
  conversationPreferences(id: string, prefs: { pinned?: boolean; muted?: boolean; deleted?: boolean }) { return this.post('/conversations/' + encodeURIComponent(id) + '/preferences', prefs); }
  markConversationRead(conversationId: string) { return this.post('/conversations/' + encodeURIComponent(conversationId) + '/read', {}); }
  reportMessage(id: string) { return this.post('/messages/' + encodeURIComponent(id) + '/report', {}); }
  deleteMessage(id: string) { return this.request('/messages/' + encodeURIComponent(id), { method: 'DELETE' }); }
  reactMessage(id: string, emoji: string) { return this.post('/messages/' + encodeURIComponent(id) + '/reaction', { emoji }); }
  pinMessage(id: string, pinned: boolean) { return this.post('/messages/' + encodeURIComponent(id) + '/pin', { pinned }); }
  hideMessage(id: string) { return this.post('/messages/' + encodeURIComponent(id) + '/hide', {}); }
  forwardMessage(id: string, userIds: string[]) { return this.post('/messages/' + encodeURIComponent(id) + '/forward', { userIds }); }
  translateMessage(id: string, targetLang: string) { return this.post('/messages/' + encodeURIComponent(id) + '/translate', { targetLang }); }
  cancelConversation(id: string) { return this.request('/conversations/' + encodeURIComponent(id), { method: 'DELETE' }); }
  notifications() { return this.request('/notifications', {}, 8000); }
  markNotificationRead(id: string) { return this.post('/notifications/' + encodeURIComponent(id) + '/read', {}); }
  deleteNotification(id: string) { return this.request('/notifications/' + encodeURIComponent(id), { method: 'DELETE' }); }
  markAllNotificationsRead() { return this.post('/notifications/read-all', {}); }
  saveNotificationPreferences(prefs: { mutedCategories?: string[]; soundEnabled?: boolean; soundVolume?: number; vibrationEnabled?: boolean }) { return this.post('/notifications/preferences', prefs); }
  /** Retire aussi toute demande/conversation avec cette personne. */
  deleteFriend(userId: string) { return this.request('/friends/' + encodeURIComponent(userId), { method: 'DELETE' }); }

  // ---- Admin / modération --------------------------------------------
  adminQueue() { return this.request('/admin/moderation/queue'); }
  /** Boutiques affichées seulement ; les fiches cachées restent côté admin. */
  shops() { return this.request('/shops', {}, WAKE_TIMEOUT_MS); }
  adminShops() { return this.request('/admin/shops'); }
  adminSaveShop(id: string, shop: any) { return id ? this.request('/admin/shops/' + encodeURIComponent(id), { method: 'PUT', body: JSON.stringify(shop) }) : this.post('/admin/shops', shop); }
  adminDeleteShop(id: string) { return this.request('/admin/shops/' + encodeURIComponent(id), { method: 'DELETE' }); }
  adminAudience() { return this.request('/admin/audience'); }
  adminResetAudience(confirmation: string) { return this.post('/admin/audience/reset', { confirmation }); }
 
  trackAudience(type: string, data: any = {}) {
    // Les tests navigateur et le développement local ne comptent pas
    // comme de vraies visites, même s'ils ouvrent une fiche recette.
    const host = typeof location !== 'undefined' ? location.hostname : '';
    const automated = typeof navigator !== 'undefined' && !!(navigator as any).webdriver;
    if (automated || host === 'localhost' || host === '127.0.0.1' || host === '::1') return Promise.resolve(null);
    return this.post('/audience/events', { type, ...data }).catch(() => null);
  }
  adminUsers() { return this.request('/admin/users'); }
  adminCreateTestProfile(data: any) { return this.post('/admin/test-profile', data); }
  adminResetTestProfilePassword(id: string) { return this.post('/admin/users/' + encodeURIComponent(id) + '/test-password-reset', {}); }
  adminSetTestProfile(id: string, isTestProfile: boolean) { return this.post('/admin/users/' + encodeURIComponent(id) + '/test-profile', { isTestProfile }); }
  adminDeleteTestRecipe(id: string) { return this.post('/admin/recipes/' + encodeURIComponent(id) + '/test-delete', {}); }
  rateRecipe(id: string, rating: number) { return this.request('/recipes/' + encodeURIComponent(id) + '/rating', { method: 'PUT', body: JSON.stringify({ rating }) }); }
  adminProfileAction(id: string, action: 'approve' | 'reject') {
    return this.post('/admin/moderation/profiles/' + encodeURIComponent(id) + '/' + action, {});
  }
  adminImageAction(id: string, action: 'approve' | 'reject', reason = '') {
    return this.post('/admin/moderation/images/' + encodeURIComponent(id) + '/' + action, { reason });
  }
  adminContentAction(id: string, action: 'approve' | 'reject') {
    return this.post('/admin/moderation/content/' + encodeURIComponent(id) + '/' + action, {});
  }
  adminMessageUser(id: string, text: string, mode: string = 'chat', channel: string = 'site', replyable: boolean = false) { return this.post('/admin/users/' + encodeURIComponent(id) + '/message', { text, mode, channel, replyable }); }
  adminBlankEmail(payload: { subject: string; title: string; eyebrow: string; body: string; channel: string }) { return this.post('/admin/blank-email', payload); }
  adminAnnouncement(text: string, channel: string = 'site', mode: string = 'chat', replyable: boolean = false) { return this.post('/admin/announcement', { text, channel, mode, replyable }); }
  setConversationReplyable(id: string, replyable: boolean) { return this.request('/conversations/' + encodeURIComponent(id) + '/replyable', { method: 'PATCH', body: JSON.stringify({ replyable }) }); }
  contact(body: { name: string; email: string; message: string; website?: string; lang?: string }) { return this.post('/contact', body, undefined, WAKE_TIMEOUT_MS); }
  siteContent() { return this.request('/site-content', {}, 8000); }
  adminSiteContent() { return this.request('/admin/site-content'); }
  adminSaveSiteContent(content: any) { return this.request('/admin/site-content', { method: 'PUT', body: JSON.stringify({ content }) }); }
  adminResetSiteContent() { return this.request('/admin/site-content', { method: 'DELETE' }); }
  adminEmailTemplates() { return this.request('/admin/email-templates'); }
  adminSaveEmailTemplates(templates: any) { return this.request('/admin/email-templates', { method: 'PUT', body: JSON.stringify({ templates }) }); }
  adminResetEmailTemplates() { return this.request('/admin/email-templates', { method: 'DELETE' }); }
  adminTestEmail(kind: string, lang: string, templates: any) { return this.post('/admin/email-templates/test', { kind, lang, templates }); }
  adminBanUser(id: string, reason: string, durationDays: number | null) { return this.post('/admin/users/' + encodeURIComponent(id) + '/ban', { reason, durationDays }); }
  adminUnbanUser(id: string) { return this.post('/admin/users/' + encodeURIComponent(id) + '/unban', {}); }
  adminResumeUser(id: string) { return this.post('/admin/users/' + encodeURIComponent(id) + '/resume', {}); }
  adminPauseUser(id: string) { return this.post('/admin/users/' + encodeURIComponent(id) + '/pause', {}); }
  adminRemovePhoto(id: string) {
    return this.request('/admin/users/' + encodeURIComponent(id) + '/photo', { method: 'DELETE' });
  }
  /* Motif obligatoire : envoyé à la personne et gardé dans l'historique. */
  adminDeleteTestProfile(id: string) {
    return this.request('/admin/users/' + encodeURIComponent(id), { method: 'DELETE', body: JSON.stringify({ testProfile: true }) });
  }
  adminDeleteUser(id: string, reason: string) {
    return this.request('/admin/users/' + encodeURIComponent(id) + '?force=1', { method: 'DELETE', body: JSON.stringify({ reason }) });
  }
  adminUpdateReview(id: string, body: { rating?: number; content?: string }) {
    return this.request('/admin/reviews/' + encodeURIComponent(id), { method: 'PATCH', body: JSON.stringify(body) });
  }
  get isAdmin(): boolean { return this.currentUser?.role === 'admin' && this.currentUser?.moderationStatus === 'approved'; }
  adminSetRole(id: string, role: string) {
    return this.request('/admin/users/' + encodeURIComponent(id) + '/role', {
      method: 'PATCH', body: JSON.stringify({ role }),
    });
  }
}
