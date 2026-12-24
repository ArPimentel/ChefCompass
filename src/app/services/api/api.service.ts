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
}

export interface AuthConfig {
  googleClientId: string;
  recaptchaSiteKey: string;
  /** true si la config vient de l'API, false si environment seulement. */
  fromApi: boolean;
}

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

  private post(path: string, body: any, headers?: Record<string, string>) {
    return this.request(path, { method: 'POST', body: JSON.stringify(body ?? {}), headers });
  }

  // ---- Session -------------------------------------------------------
  get token(): string {
    try { return localStorage.getItem(TOKEN_KEY) || localStorage.getItem('authToken') || ''; } catch { return ''; }
  }
  get hasToken(): boolean { return !!this.token; }
  get currentUser(): SessionUser | null {
    try {
      const raw = localStorage.getItem(USER_KEY);
      return raw ? (JSON.parse(raw) as SessionUser) : null;
    } catch { return null; }
  }
  saveSession(token: string, user: SessionUser): void {
    try {
      localStorage.setItem(TOKEN_KEY, token);
      localStorage.removeItem('authToken');
      if (user) {
        localStorage.setItem(USER_KEY, JSON.stringify(user));
        if (user.email) localStorage.setItem('chefcompass-account-email', user.email.trim().toLowerCase());
        const name = [user.firstName, user.lastName].filter(Boolean).join(' ').trim();
        if (name) localStorage.setItem('chefcompass-chat-name', name);
      }
    } catch { /* stockage indisponible : session en mémoire seulement */ }
  }
  updateSessionUser(patch: Partial<SessionUser>): SessionUser | null {
    const user = { ...(this.currentUser || ({} as SessionUser)), ...patch } as SessionUser;
    try {
      localStorage.setItem(USER_KEY, JSON.stringify(user));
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
  requestDeletions(items: {type:string;id:string}[], reason?: string) { return this.post('/deletions/request', { items, reason }); }
  adminDeletionHistory(adminToken?: string) { return this.request('/admin/deletion-history', { headers: this.adminHeaders(adminToken) }); }
  adminRecipesExport(ids: string[], token?: string) { return this.post('/admin/recipes/export', { ids }, token ? { 'X-Admin-Token': token } : undefined); }
  adminRecipesBulkPreview(ids: string[], patch: any, token?: string) { return this.post('/admin/recipes/bulk-preview', { ids, patch }, token ? { 'X-Admin-Token': token } : undefined); }
  adminRecipesBulkApply(ids: string[], patch: any, token?: string) { return this.post('/admin/recipes/bulk-apply', { ids, patch }, token ? { 'X-Admin-Token': token } : undefined); }
  adminRecipesImportPreview(payload: any, token?: string) { return this.post('/admin/recipes/import-preview', { payload }, token ? { 'X-Admin-Token': token } : undefined); }
  adminRecipesImportApply(payload: any, token?: string) { return this.post('/admin/recipes/import-apply', { payload }, token ? { 'X-Admin-Token': token } : undefined); }
  deletionConfirmInfo(token: string) { return this.request('/deletions/confirm?token=' + encodeURIComponent(token)); }
  deletionConfirm(token: string, password: string, confirmation: string) { return this.post('/deletions/confirm', { token, password, confirmation }); }
  deleteRecipe(id: string) { return this.request('/recipes/' + encodeURIComponent(id), { method: 'DELETE' }); }
  reviews(recipeId: string) { return this.request('/recipes/' + encodeURIComponent(recipeId) + '/reviews'); }
  comments(recipeId: string) { return this.request('/recipes/' + encodeURIComponent(recipeId) + '/comments'); }
  addReview(recipeId: string, body: any) { return this.post('/recipes/' + encodeURIComponent(recipeId) + '/reviews', body); }
  addComment(recipeId: string, body: any) { return this.post('/recipes/' + encodeURIComponent(recipeId) + '/comments', body); }
  deleteReview(id: string) { return this.request('/reviews/' + encodeURIComponent(id), { method: 'DELETE' }); }
  deleteComment(id: string) { return this.request('/comments/' + encodeURIComponent(id), { method: 'DELETE' }); }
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
  markAllNotificationsRead() { return this.post('/notifications/read-all', {}); }
  saveNotificationPreferences(prefs: { mutedCategories?: string[]; soundEnabled?: boolean; soundVolume?: number; vibrationEnabled?: boolean }) { return this.post('/notifications/preferences', prefs); }
  /** Retire aussi toute demande/conversation avec cette personne. */
  deleteFriend(userId: string) { return this.request('/friends/' + encodeURIComponent(userId), { method: 'DELETE' }); }

  // ---- Admin / modération --------------------------------------------
  private adminHeaders(adminToken?: string): Record<string, string> | undefined {
    return adminToken ? { 'X-Admin-Token': adminToken } : undefined;
  }
  adminQueue(adminToken?: string) { return this.request('/admin/moderation/queue', { headers: this.adminHeaders(adminToken) }); }
  adminUsers(adminToken?: string) { return this.request('/admin/users', { headers: this.adminHeaders(adminToken) }); }
  adminCreateTestProfile(data: any, adminToken?: string) { return this.post('/admin/test-profile', data, this.adminHeaders(adminToken)); }
  adminProfileAction(id: string, action: 'approve' | 'reject', adminToken?: string) {
    return this.post('/admin/moderation/profiles/' + encodeURIComponent(id) + '/' + action, {}, this.adminHeaders(adminToken));
  }
  adminImageAction(id: string, action: 'approve' | 'reject', adminToken?: string, reason = '') {
    return this.post('/admin/moderation/images/' + encodeURIComponent(id) + '/' + action, { reason }, this.adminHeaders(adminToken));
  }
  adminContentAction(id: string, action: 'approve' | 'reject', adminToken?: string) {
    return this.post('/admin/moderation/content/' + encodeURIComponent(id) + '/' + action, {}, this.adminHeaders(adminToken));
  }
  adminMessageUser(id: string, text: string, mode: string = 'chat', channel: string = 'site', replyable: boolean = false) { return this.post('/admin/users/' + encodeURIComponent(id) + '/message', { text, mode, channel, replyable }); }
  adminBlankEmail(payload: { subject: string; title: string; eyebrow: string; body: string; channel: string }) { return this.post('/admin/blank-email', payload); }
  adminAnnouncement(text: string, channel: string = 'site', mode: string = 'chat', replyable: boolean = false) { return this.post('/admin/announcement', { text, channel, mode, replyable }); }
  setConversationReplyable(id: string, replyable: boolean) { return this.request('/conversations/' + encodeURIComponent(id) + '/replyable', { method: 'PATCH', body: JSON.stringify({ replyable }) }); }
  siteContent() { return this.request('/site-content', {}, 8000); }
  adminSiteContent() { return this.request('/admin/site-content'); }
  adminSaveSiteContent(content: any) { return this.request('/admin/site-content', { method: 'PUT', body: JSON.stringify({ content }) }); }
  adminResetSiteContent() { return this.request('/admin/site-content', { method: 'DELETE' }); }
  adminEmailTemplates() { return this.request('/admin/email-templates'); }
  adminSaveEmailTemplates(templates: any) { return this.request('/admin/email-templates', { method: 'PUT', body: JSON.stringify({ templates }) }); }
  adminResetEmailTemplates() { return this.request('/admin/email-templates', { method: 'DELETE' }); }
  adminTestEmail(kind: string, lang: string, templates: any) { return this.post('/admin/email-templates/test', { kind, lang, templates }); }
  adminBanUser(id: string, reason: string, durationDays: number | null, adminToken?: string) { return this.post('/admin/users/' + encodeURIComponent(id) + '/ban', { reason, durationDays }, this.adminHeaders(adminToken)); }
  adminUnbanUser(id: string, adminToken?: string) { return this.post('/admin/users/' + encodeURIComponent(id) + '/unban', {}, this.adminHeaders(adminToken)); }
  adminResumeUser(id: string, adminToken?: string) { return this.post('/admin/users/' + encodeURIComponent(id) + '/resume', {}, this.adminHeaders(adminToken)); }
  adminPauseUser(id: string, adminToken?: string) { return this.post('/admin/users/' + encodeURIComponent(id) + '/pause', {}, this.adminHeaders(adminToken)); }
  adminRemovePhoto(id: string, adminToken?: string) {
    return this.request('/admin/users/' + encodeURIComponent(id) + '/photo', { method: 'DELETE', headers: this.adminHeaders(adminToken) });
  }
  /* Motif obligatoire : envoyé à la personne et gardé dans l'historique. */
  adminDeleteUser(id: string, reason: string, adminToken?: string) {
    return this.request('/admin/users/' + encodeURIComponent(id) + '?force=1', { method: 'DELETE', body: JSON.stringify({ reason }), headers: this.adminHeaders(adminToken) });
  }
  adminUpdateReview(id: string, body: { rating?: number; content?: string }) {
    return this.request('/admin/reviews/' + encodeURIComponent(id), { method: 'PATCH', body: JSON.stringify(body) });
  }
  get isAdmin(): boolean { return this.currentUser?.role === 'admin' && this.currentUser?.moderationStatus === 'approved'; }
  adminSetRole(id: string, role: string, adminToken?: string) {
    return this.request('/admin/users/' + encodeURIComponent(id) + '/role', {
      method: 'PATCH', body: JSON.stringify({ role }), headers: this.adminHeaders(adminToken),
    });
  }
}
