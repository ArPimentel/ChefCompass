import { Injectable } from '@angular/core';
import { ApiService } from '../api/api.service';
import { environment } from '../../../environments/environment';

/**
 * Présence temps réel : heartbeat backend toutes les 25 s tant qu'un
 * onglet connecté est ouvert (téléphone, ordinateur, tablette : chaque
 * appareil bat séparément, le backend garde ONLINE si au moins une
 * session bat < 60 s). Fermeture d'onglet : signal offline immédiat
 * (fetch keepalive), les autres appareils restent en ligne.
 */
@Injectable({ providedIn: 'root' })
export class PresenceService {
  private timer: any = null;
  private started = false;
  private readonly tabId = Math.random().toString(36).slice(2) + Date.now().toString(36);

  constructor(private api: ApiService) {}

  start(): void {
    if (this.started || !this.api.enabled) return;
    this.started = true;
    void this.beat();
    this.timer = setInterval(() => void this.beat(), 25000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) void this.beat(); });
    window.addEventListener('online', () => void this.beat());
    window.addEventListener('pagehide', () => this.sendOffline());
  }

  private async beat(): Promise<void> {
    if (!this.api.hasToken) return;
    try { await this.api.presenceHeartbeat(this.tabId); } catch { /* prochain battement réessaie */ }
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
