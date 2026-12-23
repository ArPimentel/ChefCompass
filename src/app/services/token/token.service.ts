import { Injectable } from '@angular/core';

/**
 * Jeton de session API. Une seule clé partout : `chefcompass-token`
 * (celle lue par ApiService). L'ancienne clé `authToken` est migrée
 * une fois puis supprimée, pour ne pas perdre une session existante.
 */
@Injectable({ providedIn: 'root' })
export class TokenService {
  private tokenKey = 'chefcompass-token';
  private legacyKey = 'authToken';

  setToken(token: string): void {
    try {
      if (token) localStorage.setItem(this.tokenKey, token);
      else localStorage.removeItem(this.tokenKey);
      localStorage.removeItem(this.legacyKey);
    } catch { /* stockage indisponible */ }
  }

  getToken(): string {
    try {
      const current = localStorage.getItem(this.tokenKey) || '';
      if (current) return current;
      const legacy = localStorage.getItem(this.legacyKey) || '';
      if (legacy) {
        localStorage.setItem(this.tokenKey, legacy);
        localStorage.removeItem(this.legacyKey);
      }
      return legacy;
    } catch { return ''; }
  }

  clearToken(): void {
    try {
      localStorage.removeItem(this.tokenKey);
      localStorage.removeItem(this.legacyKey);
    } catch { /* stockage indisponible */ }
  }
}
