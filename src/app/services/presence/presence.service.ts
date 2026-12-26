import { Injectable } from '@angular/core';
import { ApiService } from '../api/api.service';
import { AuthUserService } from '../auth-user/auth-user.service';
import { environment } from '../../../environments/environment';

/**
 * Présence temps réel : heartbeat backend toutes les 12 s tant qu'un
 * onglet connecté est visible (suspendu onglet masqué, reprise
 * immédiate au retour sur l'onglet via visibilitychange).
 * Téléphone, ordinateur, tablette : chaque appareil bat séparément, le backend garde ONLINE si au moins une
 * session bat < 60 s). Le même battement vérifie la session : si elle
 * a été révoquée depuis un autre appareil (401), l'interface se
 * déconnecte aussitôt. Fermeture d'onglet : signal offline immédiat
 * (fetch keepalive), les autres appareils restent en ligne.
 */
@Injectable({ providedIn: 'root' })
export class PresenceService {
  private started = false;
  private deviceHintsPromise: Promise<any> | null = null;
  private readonly tabId = Math.random().toString(36).slice(2) + Date.now().toString(36);

  constructor(private api: ApiService, private authUser: AuthUserService) {}

  start(): void {
    if (this.started || !this.api.enabled) return;
    this.started = true;
    void this.beat();
    setInterval(() => void this.beat(), 12000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) void this.beat(); });
    window.addEventListener('online', () => void this.beat());
    window.addEventListener('pagehide', () => this.sendOffline());
  }

  private async beat(): Promise<void> {
    if (document.hidden) return; // onglet masqué : aucun battement
    const token = this.api.token;
    if (!token) return;
    try {
      await this.api.presenceHeartbeat(this.tabId, await this.deviceHints());
    } catch (e: any) {
      // 401 = session révoquée/expirée côté serveur (ex. déconnexion du
      // téléphone depuis l'ordinateur) : déconnecter l'interface, sauf
      // si une nouvelle connexion a remplacé le jeton entre-temps.
      // Réseau/veille Render (status 0/5xx) : on garde la session.
      if (e?.status === 401 && this.api.token === token) this.authUser.onSessionRevoked();
    }
  }

  // Modèle/plateforme via Client Hints haute entropie (Chrome Android
  // notamment, où le user-agent est réduit) : permet au backend de
  // reconnaître un Xiaomi/Redmi prouvé, sans jamais deviner une marque.
  private deviceHints(): Promise<any> {
    if (!this.deviceHintsPromise) {
      this.deviceHintsPromise = (async () => {
        try {
          const uaData = (navigator as any).userAgentData;
          if (!uaData?.getHighEntropyValues) return undefined;
          const hints = await uaData.getHighEntropyValues(['model', 'platform', 'mobile', 'formFactors']);
          return {
            model: hints?.model || '',
            platform: hints?.platform || uaData.platform || '',
            mobile: typeof hints?.mobile === 'boolean' ? hints.mobile : uaData.mobile,
            formFactors: hints?.formFactors || [],
          };
        } catch { return undefined; }
      })();
    }
    return this.deviceHintsPromise;
  }

  private sendOffline(): void {
    const token = this.api.token;
    if (!token) return;
    try {
      fetch(environment.apiBaseUrl.replace(/\/$/, '') + '/presence/offline', {
        method: 'POST', keepalive: true,
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
        body: JSON.stringify({ tabId: this.tabId }),
      }).catch(() => {});
    } catch { /* expiration 60 s côté backend en secours */ }
  }
}
