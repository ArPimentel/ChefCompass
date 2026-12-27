import { EventEmitter, Injectable } from '@angular/core';
import { Observable, from } from 'rxjs';
import { ApiService, SessionUser } from '../api/api.service';
import { TokenService } from '../token/token.service';

/**
 * Compte réel via l'API Chefs’ Compass (POST /auth/login).
 * La réponse backend est { token, user: { id, email, role,
 * moderationStatus } } ; un profil `pending` reçoit quand même un
 * jeton, mais reste invisible dans la communauté jusqu'à validation
 * admin — les écrans affichent cet état, jamais un faux « validé ».
 */
@Injectable({ providedIn: 'root' })
export class AuthUserService {
  loginSuccessEvent: EventEmitter<string> = new EventEmitter<string>();
  sessionEndedEvent: EventEmitter<void> = new EventEmitter<void>();
  private userFirstName = '';
  /** Source de vérité UI : checking tant que le serveur n'a pas tranché. */
  sessionState: 'checking' | 'guest' | 'valid' = 'guest';

  constructor(private api: ApiService, private tokenService: TokenService) {
    const user = this.api.currentUser;
    this.userFirstName = user?.firstName || '';
    this.sessionState = this.api.hasToken ? 'checking' : 'guest';
  }

  getUserFirstName(): string {
    return this.userFirstName || this.api.currentUser?.firstName || '';
  }
  setLoggedInUserFirstName(firstname: string): void { this.userFirstName = firstname || ''; }
  get currentUser(): SessionUser | null { return this.api.currentUser; }
  get moderationStatus(): string { return this.api.currentUser?.moderationStatus || ''; }
  get isPending(): boolean { return this.isLoggedIn() && this.moderationStatus === 'pending'; }
  get isApproved(): boolean { return this.isLoggedIn() && this.moderationStatus === 'approved'; }
  /** Droits membre (commenter, noter, discuter) : compte approuvé,
   *  non pausé, jamais l'admin invisible. Favoris : libres pour tous. */
  get canUseMemberRights(): boolean {
    const u = this.api.currentUser;
    return this.isApproved && u?.role !== 'admin' && u?.profilePaused !== true;
  }

  /** Connexion API. Émet la réponse brute { token, user }. */
  login(email: string, password: string): Observable<any> {
    return from(this.api.login({ email: email.trim(), password }));
  }

  /**
   * Enregistre la session après login/Google, puis complète le profil
   * (prénom/nom/statut) via GET /profile quand l'API répond.
   * Retourne l'utilisateur de session (pending compris).
   */
  async onLoginSuccess(response: any): Promise<SessionUser | null> {
    const token = response?.token || response?.authToken;
    if (!token) return null;
    const user: SessionUser = response?.user || {
      id: response?.id || '', email: response?.email,
      firstName: response?.firstName || response?.firstname,
      lastName: response?.lastName, role: response?.role,
      moderationStatus: response?.moderationStatus,
    };
    this.tokenService.setToken(token);
    this.api.saveSession(token, user);
    this.sessionState = 'valid';
    try { localStorage.removeItem('chefcompass-local-profile'); } catch {}
    this.setLoggedInUserFirstName(user.firstName || '');
    try {
      const profile = await this.api.profile();
      const merged = this.api.updateSessionUser({
        id: profile.id || user.id, email: profile.email || user.email,
        firstName: profile.firstName || user.firstName,
        lastName: profile.lastName || user.lastName,
        role: profile.role || user.role,
        moderationStatus: profile.moderationStatus || user.moderationStatus, profilePaused: profile.profilePaused === true,
        photo: profile.photo ?? null, bio: profile.bio || '',
        specialties: profile.specialties || [],
      });
      this.setLoggedInUserFirstName(merged?.firstName || '');
      this.loginSuccessEvent.emit(this.getUserFirstName());
      return merged;
    } catch {
      // Profil injoignable : la session login reste valable, statut connu.
      this.loginSuccessEvent.emit(this.getUserFirstName());
      return this.api.currentUser;
    }
  }

  /** Au chargement : le serveur tranche. 401 = compte fantôme local nettoyé. */
  async validateSessionOnLoad(): Promise<'guest'|'valid'|'ended'> {
    if (!this.api.hasToken) { this.sessionState = 'guest'; return 'guest'; }
    this.sessionState = 'checking';
    try { const r = await this.api.session(); if (r?.user) this.api.updateSessionUser(r.user); this.sessionState = 'valid'; return 'valid'; }
    catch (e:any) {
      if (e?.status !== 401) { this.sessionState = 'valid'; return 'valid'; } // réseau/veille : ne pas détruire une vraie session
      this.tokenService.clearToken(); this.api.clearSession(); this.userFirstName = ''; this.sessionState = 'guest';
      try { ['chefcompass-local-profile','chefcompass-connect-requests','chefcompass-chat-name','userEmail','userFirstName','userPassword'].forEach(k=>localStorage.removeItem(k)); } catch {}
      this.loginSuccessEvent.emit(''); this.sessionEndedEvent.emit();
      return 'ended';
    }
  }
  /**
   * Session révoquée depuis un autre appareil (détectée par le
   * heartbeat présence) : nettoyage local complet + événement pour
   * que l'interface repasse en invité immédiatement, sans recharger.
   */
  onSessionRevoked(): boolean {
    if (!this.api.hasToken && this.sessionState === 'guest') return false;
    this.tokenService.clearToken();
    this.api.clearSession();
    this.userFirstName = '';
    this.sessionState = 'guest';
    try { ['chefcompass-local-profile','chefcompass-connect-requests','chefcompass-chat-name','userEmail','userFirstName','userPassword'].forEach(k=>localStorage.removeItem(k)); } catch {}
    this.loginSuccessEvent.emit('');
    this.sessionEndedEvent.emit();
    return true;
  }
  logout(): void {
    // Révocation serveur best-effort, nettoyage local immédiat.
    this.api.logout().catch(() => undefined);
    this.tokenService.clearToken();
    this.api.clearSession();
    this.userFirstName = '';
    this.sessionState = 'guest';
    try {
      localStorage.removeItem('userEmail');
      localStorage.removeItem('userFirstName');
      localStorage.removeItem('userPassword');
    } catch { /* stockage indisponible */ }
  }

  /** Compte supprimé côté serveur : on efface toute trace locale de session. */
  onAccountDeleted(): void {
    this.tokenService.clearToken();
    this.api.clearSession();
    this.userFirstName = '';
    this.sessionState = 'guest';
    try { ['userEmail','userFirstName','userPassword','chefcompass-connect-requests'].forEach((k) => localStorage.removeItem(k)); } catch {}
    this.loginSuccessEvent.emit('');
    this.sessionEndedEvent.emit();
  }

  isLoggedIn(): boolean { return this.sessionState === 'valid' && !!this.tokenService.getToken() && !!this.api.currentUser?.id; }
  get isCheckingSession(): boolean { return this.sessionState === 'checking'; }

  saveUserCredentials(_email: string, _password: string, userFirstName: string): void {
    // Ni e-mail ni mot de passe en localStorage : seul le gestionnaire
    // du navigateur (autocomplete) peut proposer de les mémoriser.
    this.userFirstName = userFirstName || this.userFirstName;
    try { ['userEmail','userPassword','chefcompass-account-email'].forEach(k=>localStorage.removeItem(k)); } catch {}
  }

  getUserCredentials(): { email: string; password: string; userFirstName: string } {
    const user = this.api.currentUser;
    return {
      email: user?.email || '',
      password: '',
      userFirstName: user?.firstName || this.userFirstName || '',
    };
  }

  clearUserCredentials(): void { this.logout(); }
}
