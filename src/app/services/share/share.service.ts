import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { Recipe } from 'src/app/models/recipe/recipe.model';
import { OverlayScrollHandle, OverlayScrollService } from '../overlay-scroll/overlay-scroll.service';

/** Partage immédiat en bottom sheet, sans navigation ni saut de scroll. */
@Injectable({ providedIn: 'root' })
export class ShareService {
  readonly recipe$ = new BehaviorSubject<Recipe | null>(null);
  private overlayHandle: OverlayScrollHandle | null = null;
  private historyEntry = false;
  private ignoreNextPop = false;

  constructor(private overlayScroll: OverlayScrollService) {
    window.addEventListener('popstate', (event) => {
      if (this.ignoreNextPop) { this.ignoreNextPop = false; return; }
      if (this.recipe$.value) {
        // Retour Android/geste : fermer la modale, rester sur la recette.
        this.historyEntry = false;
        this.finishClose();
      } else if ((event.state as any)?.ccShareSheet) {
        // Entrée modale périmée (navigation pendant l'ouverture) : la sauter.
        window.history.back();
      }
    });
  }

  open(recipe: Recipe): void {
    if (!this.overlayHandle) {
      this.overlayHandle = this.overlayScroll.acquire({ lockPage: true });
    }
    if (!this.historyEntry) {
      window.history.pushState({ ...(window.history.state || {}), ccShareSheet: true }, '', window.location.href);
      this.historyEntry = true;
    }
    this.recipe$.next(recipe);
  }

  close(): void {
    const consumeHistory = this.historyEntry && !!(window.history.state as any)?.ccShareSheet;
    this.historyEntry = false;
    this.finishClose();
    if (consumeHistory) {
      // Croix/Échap/fond : consommer notre entrée, aucun piège au retour suivant.
      this.ignoreNextPop = true;
      window.history.back();
    }
  }

  private finishClose(): void {
    this.recipe$.next(null);
    this.overlayHandle?.release(true);
    this.overlayHandle = null;
  }
}
