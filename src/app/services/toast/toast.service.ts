import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';

export interface Toast { id: number; text: string; kind: 'success' | 'error' | 'info'; }

/**
 * Toasts discrets bas d'écran (refonte B suite2) : retour d'action immédiat
 * (favori ajouté/retiré…), file limitée à 3, disparition auto, fermeture
 * manuelle. Le texte est une clé anglaise traduite par le pipe tr à l'affichage.
 */
@Injectable({ providedIn: 'root' })
export class ToastService {
  readonly toasts$ = new BehaviorSubject<Toast[]>([]);
  private seq = 0;
  private timers = new Map<number, ReturnType<typeof setTimeout>>();

  show(text: string, kind: Toast['kind'] = 'success', ms = 3200): void {
    const toast: Toast = { id: ++this.seq, text, kind };
    const next = [...this.toasts$.value, toast].slice(-3);
    this.toasts$.next(next);
    this.timers.set(toast.id, setTimeout(() => this.dismiss(toast.id), ms));
  }
  dismiss(id: number): void {
    const t = this.timers.get(id);
    if (t) clearTimeout(t);
    this.timers.delete(id);
    this.toasts$.next(this.toasts$.value.filter((x) => x.id !== id));
  }
}
