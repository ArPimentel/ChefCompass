import { Component, HostListener, Input, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Recipes } from 'src/app/models/modelRecipe/recipes.model';
type CategoryKey = 'desserts' | 'mainDishes' | 'appetizers' | 'breakfasts' | 'sideDishes';
@Component({ selector: 'app-recipesdisplay', templateUrl: './recipes-display.component.html', styleUrls: ['./recipes-display.component.scss'] })
export class RecipesdisplayComponent implements OnInit {
  @Input() recipes!: Recipes;
  isPageLoaded = false;
  /** Message vide Favoris : basé sur les recettes réellement affichées
   *  (l'input), recalculé à chaque rendu — jamais figé au ngOnInit,
   *  quand les favoris locaux ne sont pas encore chargés. */
  get haveFavorites(): boolean {
    if (!this.recipes) return false;
    return (this.recipes.appetizers?.length || 0)
      + (this.recipes.breakfasts?.length || 0)
      + (this.recipes.mainDishes?.length || 0)
      + (this.recipes.sideDishes?.length || 0)
      + (this.recipes.desserts?.length || 0) > 0;
  }
  screenWidth = typeof window !== 'undefined' ? window.innerWidth : 1200;
  currentRoute = this.route.snapshot.routeConfig?.path;
  translateValueDesserts = 0; translateValueDessertsReverse = 0;
  translateValueMainDishes = 0; translateValueMainDishesReverse = 0;
  translateValueAppetizers = 0; translateValueAppetizersReverse = 0;
  translateValueBreakfasts = 0; translateValueBreakfastsReverse = 0;
  translateValueSideDishes = 0; translateValueSideDishesReverse = 0;
  constructor(private route: ActivatedRoute) {}
  ngOnInit(): void { setTimeout(() => (this.isPageLoaded = true), 1500); }
  @HostListener('window:resize') onResize(): void { this.screenWidth = window.innerWidth; }
  move(category: CategoryKey, direction: number, event?: Event): void {
    // Défilement réel du conteneur (mobile + desktop) : le bouton
    // « suivant » avance, « précédent » recule, d'environ une carte.
    const btn = event?.currentTarget as HTMLElement | undefined;
    const scroller = btn?.closest('.allrecipes_container')?.querySelector('.infinite-scroll') as HTMLElement | null;
    if (scroller) { scroller.scrollBy({ left: 300 * direction, behavior: 'smooth' }); return; }
    const step = -300 * direction;
    if (category === 'desserts') this.translateValueDesserts = Math.min(0, this.translateValueDesserts + step);
    else if (category === 'mainDishes') this.translateValueMainDishes = Math.min(0, this.translateValueMainDishes + step);
    else if (category === 'appetizers') this.translateValueAppetizers = Math.min(0, this.translateValueAppetizers + step);
    else if (category === 'breakfasts') this.translateValueBreakfasts = Math.min(0, this.translateValueBreakfasts + step);
    else this.translateValueSideDishes = Math.min(0, this.translateValueSideDishes + step);
  }
}
