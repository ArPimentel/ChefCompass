import { EventEmitter, Injectable } from '@angular/core';
import { Observable, from } from 'rxjs';
import { ApiService, SessionUser } from '../api/api.service';
import { TokenService } from '../token/token.service';

/**
 * Compte réel via l'API ChefCompass (POST /auth/login).
 * La réponse backend est { token, user: { id, email, role,
 * moderationStatus } } ; un profil `pending` reçoit quand même un
 * jeton, mais reste invisible dans la communauté jusqu'à validation
 * admin — les écrans affichent cet état, jamais un faux « validé ».
 */
@Injectable({ providedIn: 'root' })
export class AuthUserService {
  loginSuccessEvent: EventEmitter<string> = new EventEmitter<string>();
  private userFirstName = '';

  constructor(private api: ApiService, private tokenService: TokenService) {
    const user = this.api.currentUser;
    this.userFirstName = user?.firstName || '';
  }

  getUserFirstName(): string {
    return this.userFirstName || this.api.currentUser?.firstName || '';
  }
  setLoggedInUserFirstName(firstname: string): void { this.userFirstName = firstname || ''; }
  get currentUser(): SessionUser | null { return this.api.currentUser; }
  get moderationStatus(): string { return this.api.currentUser?.moderationStatus || ''; }
  get isPending(): boolean { return this.isLoggedIn() && this.moderationStatus === 'pending'; }
  get isApproved(): boolean { return this.isLoggedIn() && this.moderationStatus === 'approved'; }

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
    try { localStorage.removeItem('chefcompass-local-profile'); } catch {}
    this.setLoggedInUserFirstName(user.firstName || '');
    try {
      const profile = await this.api.profile();
      const merged = this.api.updateSessionUser({
        id: profile.id || user.id, email: profile.email || user.email,
        firstName: profile.firstName || user.firstName,
        lastName: profile.lastName || user.lastName,
        role: profile.role || user.role,
        moderationStatus: profile.moderationStatus || user.moderationStatus,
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

  logout(): void {
    // Révocation serveur best-effort, nettoyage local immédiat.
    this.api.logout().catch(() => undefined);
    this.tokenService.clearToken();
    this.api.clearSession();
    this.userFirstName = '';
    try {
      localStorage.removeItem('userEmail');
      localStorage.removeItem('userFirstName');
      localStorage.removeItem('userPassword');
    } catch { /* stockage indisponible */ }
  }

  isLoggedIn(): boolean { return !!this.tokenService.getToken() && !!this.api.currentUser?.id; }

  saveUserCredentials(email: string, _password: string, userFirstName: string): void {
    try {
      localStorage.setItem('userEmail', email);
      /* mot de passe jamais stocké */
      localStorage.setItem('userFirstName', userFirstName);
    } catch { /* stockage indisponible */ }
  }

  getUserCredentials(): { email: string; password: string; userFirstName: string } {
    const user = this.api.currentUser;
    return {
      email: user?.email || localStorage.getItem('userEmail') || '',
      password: '',
      userFirstName: user?.firstName || localStorage.getItem('userFirstName') || '',
    };
  }

  clearUserCredentials(): void { this.logout(); }
}
