import { Component, OnInit } from '@angular/core';
import { ApiService } from '../../../../src/app/services/api/api.service';

/**
 * Coquille de l'app admin séparée (chefcompass.fr).
 * La session du site public ne traverse pas les domaines (localStorage
 * par origine) : on se connecte ici avec le compte admin, puis on
 * affiche le panneau existant, inchangé, branché sur la même API.
 */
@Component({
  selector: 'app-admin-root',
  templateUrl: './admin-app.component.html',
  styleUrls: ['./admin-app.component.scss'],
})
export class AdminAppComponent implements OnInit {
  state: 'checking' | 'login' | 'panel' | 'refused' = 'checking';
  email = '';
  password = '';
  busy = false;
  error = '';
  userEmail = '';

  constructor(private api: ApiService) {}

  async ngOnInit(): Promise<void> {
    if (!this.api.hasToken) { this.state = 'login'; return; }
    try {
      const r = await this.api.session();
      if (r?.user) this.api.updateSessionUser(r.user);
      this.showPanelOrRefuse();
    } catch (e: any) {
      // Réseau / API en veille : on ne détruit pas une vraie session.
      if (e?.status === 401) { this.api.clearSession(); this.state = 'login'; }
      else this.showPanelOrRefuse();
    }
  }

  private showPanelOrRefuse(): void {
    const user = this.api.currentUser;
    this.userEmail = user?.email || '';
    const staff = user?.role === 'admin' || user?.role === 'moderator';
    this.state = staff && user?.moderationStatus === 'approved' ? 'panel' : 'refused';
  }

  async login(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    this.error = '';
    try {
      const response = await this.api.login({ email: this.email.trim(), password: this.password });
      const token = response?.token || response?.authToken;
      if (!token || !response?.user) throw new Error('invalid-login');
      this.api.saveSession(token, response.user);
      this.password = '';
      this.showPanelOrRefuse();
      // Le panneau (déjà monté, masqué) recharge ses données avec
      // la nouvelle session, sans rechargement de page.
      if (this.state === 'panel') window.dispatchEvent(new CustomEvent('chefcompass-admin-login'));
      if (this.state === 'refused') this.error = 'Ce compte n\'est ni admin ni modérateur.';
    } catch (e: any) {
      this.error = e?.status === 0
        ? 'API injoignable, réessaie dans un instant.'
        : 'Connexion refusée : vérifie l\'e-mail et le mot de passe.';
    } finally {
      this.busy = false;
    }
  }

  logout(): void {
    this.api.logout().catch(() => undefined);
    this.api.clearSession();
    this.userEmail = '';
    this.state = 'login';
  }
}
