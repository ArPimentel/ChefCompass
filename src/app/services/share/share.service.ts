import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { Recipe } from 'src/app/models/modelRecipe/recipe.model';
import { OverlayScrollHandle, OverlayScrollService } from '../overlay-scroll/overlay-scroll.service';

/** Partage immédiat en bottom sheet, sans navigation ni saut de scroll. */
@Injectable({ providedIn: 'root' })
export class ShareService {
  readonly recipe$ = new BehaviorSubject<Recipe | null>(null);
  private overlayHandle: OverlayScrollHandle | null = null;

  constructor(private overlayScroll: OverlayScrollService) {}

  open(recipe: Recipe): void {
    if (!this.overlayHandle) {
      this.overlayHandle = this.overlayScroll.acquire({ lockPage: true });
    }
    this.recipe$.next(recipe);
  }

  close(): void {
    this.recipe$.next(null);
    this.overlayHandle?.release(true);
    this.overlayHandle = null;
  }
}
