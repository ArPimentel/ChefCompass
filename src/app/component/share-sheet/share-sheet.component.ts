import { Component, HostListener, OnDestroy, OnInit } from '@angular/core';
import { Subscription } from 'rxjs';
import { Recipe } from 'src/app/models/modelRecipe/recipe.model';
import { DEMO_PROFILES, authorColor, authorInitials, optimizedRecipeImage, recipeAuthor, recipeImageFallback, storedAuthorName } from 'src/app/services/recipies/recipes.service';
import { ConverterRecipesService } from 'src/app/services/converter/converter-recipes.service';
import { ShareService } from 'src/app/services/share/share.service';

interface Person { name: string; specialty: string; color: string; online: boolean; isFriend: boolean; initials: string; }

@Component({
  selector: 'app-share-sheet',
  templateUrl: './share-sheet.component.html',
  styleUrls: ['./share-sheet.component.scss'],
})
export class ShareSheetComponent implements OnInit, OnDestroy {
  recipe: Recipe | null = null;
  query = '';
  chosen: Person | null = null;
  sent = false;
  private sub?: Subscription;

  constructor(private share: ShareService, public converter: ConverterRecipesService) {}

  ngOnInit(): void {
    this.sub = this.share.recipe$.subscribe(r => {
      this.recipe = r; this.chosen = null; this.sent = false; this.query = '';
      document.body.style.overflow = r ? 'hidden' : '';
    });
  }
  ngOnDestroy(): void { this.sub?.unsubscribe(); document.body.style.overflow = ''; }
  @HostListener('document:keydown.escape') onEsc(): void { this.close(); }
  close(): void { this.share.close(); }
  back(): void { this.chosen = null; this.sent = false; }
  imageSrc(r: Recipe): string { return optimizedRecipeImage(r?.imageUrl, 400); }
  onImageError(e: Event): void { recipeImageFallback(e); }
  get author(): string { return this.recipe ? recipeAuthor(this.recipe) : ''; }

  private requests(): Record<string, unknown> {
    try { return JSON.parse(localStorage.getItem('chefcompass-connect-requests') || '{}'); } catch { return {}; }
  }
  /** Amis d'abord : demandes déjà envoyées, puis profils démo étiquetés. */
  get people(): Person[] {
    const req = this.requests(); const mine = (storedAuthorName() || '').toLowerCase();
    return DEMO_PROFILES
      .filter(p => p.name.toLowerCase() !== mine)
      .map(p => ({ name: p.name, specialty: p.specialty, color: p.color || authorColor(p.name), online: !!p.online, isFriend: !!req[p.name], initials: authorInitials(p.name) }))
      .filter(p => !this.query || p.name.toLowerCase().includes(this.query.toLowerCase()))
      .sort((a, b) => Number(b.isFriend) - Number(a.isFriend) || Number(b.online) - Number(a.online) || a.name.localeCompare(b.name));
  }
  get friends(): Person[] { return this.people.filter(p => p.isFriend); }
  get others(): Person[] { return this.people.filter(p => !p.isFriend); }
  choose(p: Person): void { this.chosen = p; this.sent = false; }
  send(): void {
    if (!this.chosen || !this.recipe) return;
    const all = this.requests() as Record<string, unknown>;
    all[this.chosen.name] = { status: 'pending', date: new Date().toISOString(), recipeSlug: this.recipe.recipeSlug, recipeName: this.converter.getFormattedRecipeName(this.recipe.recipeName) };
    try { localStorage.setItem('chefcompass-connect-requests', JSON.stringify(all)); } catch { /* mémoire seulement */ }
    this.sent = true;
  }
}
