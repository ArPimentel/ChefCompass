import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { Recipe } from 'src/app/models/modelRecipe/recipe.model';

/** Arturo 2026-12-23 : partage immédiat en bottom sheet sur la page
    actuelle, sans navigation Communauté ni scroll. */
@Injectable({ providedIn: 'root' })
export class ShareService {
  readonly recipe$ = new BehaviorSubject<Recipe | null>(null);
  open(recipe: Recipe): void { this.recipe$.next(recipe); }
  close(): void { this.recipe$.next(null); }
}
