import { Component, OnDestroy, OnInit } from '@angular/core';
import { Subscription } from 'rxjs';
import { ApiService } from '../../services/api/api.service';
import { LoginModalService } from '../../services/login-modal/login-modal.service';
import { AuthUserService } from '../../services/auth-user/auth-user.service';

/** Écran dédié liens e-mail sécurité : sans nav/favoris/notifications/footer. */
@Component({ selector: 'app-security', templateUrl: './security.component.html', styleUrls: ['./security.component.scss'] })
export class SecurityComponent implements OnInit, OnDestroy {
  needsLogin = false; loading = true; sessions: any[] = []; error = ''; message = '';
  email = ''; sending = false; revokingId = ''; revokingOthers = false; confirmOthers = false;
  private sub = new Subscription();
  constructor(private api: ApiService, private loginModal: LoginModalService, private auth: AuthUserService) {}
  ngOnInit(): void {
    this.sub.add(this.auth.loginSuccessEvent.subscribe(() => { if (this.auth.isLoggedIn()) void this.load(); }));
    void this.load();
  }
  ngOnDestroy(): void { this.sub.unsubscribe(); }
  async load(): Promise<void> {
    this.loading = true; this.error = '';
    if (!this.api.hasToken) { this.needsLogin = true; this.loading = false; return; }
    this.needsLogin = false; this.email = this.api.currentUser?.email || '';
    try { const r = await this.api.sessions(); this.sessions = Array.isArray(r?.sessions) ? r.sessions : []; }
    catch (e: any) { if (e?.status === 401) { this.needsLogin = true; this.api.clearSession(); } else this.error = 'Tes appareils n’ont pas pu être chargés. Réessaie.'; }
    finally { this.loading = false; }
  }
  openLogin(): void { this.loginModal.open(); }
  get others(): number { return this.sessions.filter((s) => !s.current).length; }
  label(s: any): string { return [s.brand, s.model, s.os, s.browser].filter(Boolean).join(' · ') || 'Appareil'; }
  async revoke(s: any): Promise<void> {
    if (s.current || this.revokingId) return; this.revokingId = String(s.id); this.error = ''; this.message = '';
    try { const r = await this.api.revokeSession(String(s.id)); this.sessions = Array.isArray(r?.sessions) ? r.sessions : this.sessions.filter((x) => x.id !== s.id); this.message = 'Appareil déconnecté.'; }
    catch { this.error = 'Rien n’a changé. Réessaie.'; } finally { this.revokingId = ''; }
  }
  async revokeOthers(): Promise<void> {
    this.revokingOthers = true; this.error = ''; this.message = '';
    try { const r = await this.api.revokeOtherSessions(); this.sessions = Array.isArray(r?.sessions) ? r.sessions : this.sessions.filter((x) => x.current); this.confirmOthers = false; this.message = 'Autres appareils déconnectés. Celui-ci reste connecté.'; }
    catch { this.error = 'Rien n’a changé. Réessaie.'; } finally { this.revokingOthers = false; }
  }
  async sendPasswordLink(): Promise<void> {
    if (!this.email.trim() || this.sending) return; this.sending = true; this.error = ''; this.message = '';
    try { await this.api.forgotPassword(this.email.trim()); this.message = 'Lien envoyé par e-mail. Il est valable 1 heure et ouvre l’écran de changement de mot de passe.'; }
    catch { this.error = 'Le lien n’a pas pu être envoyé. Réessaie dans un instant.'; } finally { this.sending = false; }
  }
}
