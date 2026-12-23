import { AfterViewInit, Component, ElementRef, HostListener, Input, OnDestroy, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Recipes } from 'src/app/models/modelRecipe/recipes.model';
type CategoryKey = 'desserts' | 'mainDishes' | 'appetizers' | 'breakfasts' | 'sideDishes';
@Component({ selector: 'app-recipesdisplay', templateUrl: './recipes-display.component.html', styleUrls: ['./recipes-display.component.scss'] })
export class RecipesdisplayComponent implements OnInit, AfterViewInit, OnDestroy {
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
  constructor(private route: ActivatedRoute, private host: ElementRef<HTMLElement>) {}
  ngOnInit(): void { setTimeout(() => (this.isPageLoaded = true), 1500); }
  @HostListener('window:resize') onResize(): void { this.screenWidth = window.innerWidth; }
  move(category: CategoryKey, direction: number, event?: Event): void {
    // Défilement réel du conteneur (mobile + desktop) : le bouton
    // « suivant » avance, « précédent » recule, d'environ une carte.
    const btn = event?.currentTarget as HTMLElement | undefined;
    const scroller = btn?.closest('.allrecipes_container')?.querySelector('.infinite-scroll') as HTMLElement | null;
    if (scroller) {
      const card = scroller.querySelector('app-card-recipes') as HTMLElement | null;
      const step = card ? card.getBoundingClientRect().width + 16 : scroller.clientWidth;
      const from = scroller.scrollLeft;
      const max = Math.max(0, scroller.scrollWidth - scroller.clientWidth);
      const to = Math.max(0, Math.min(max, Math.round((from + step * direction) / step) * step));
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { scroller.scrollLeft = to; return; }
      cancelAnimationFrame((scroller as any)._ccRaf || 0);
      const start = performance.now(); const duration = 260;
      const tick = (now: number) => {
        const t = Math.min(1, (now - start) / duration);
        scroller.scrollLeft = from + (to - from) * (1 - Math.pow(1 - t, 3));
        if (t < 1) (scroller as any)._ccRaf = requestAnimationFrame(tick);
      };
      (scroller as any)._ccRaf = requestAnimationFrame(tick);
      return;
    }
    const step = -375 * direction;
    if (category === 'desserts') this.translateValueDesserts = Math.min(0, this.translateValueDesserts + step);
    else if (category === 'mainDishes') this.translateValueMainDishes = Math.min(0, this.translateValueMainDishes + step);
    else if (category === 'appetizers') this.translateValueAppetizers = Math.min(0, this.translateValueAppetizers + step);
    else if (category === 'breakfasts') this.translateValueBreakfasts = Math.min(0, this.translateValueBreakfasts + step);
    else this.translateValueSideDishes = Math.min(0, this.translateValueSideDishes + step);
  }

  /* Arturo 2026-12-23 : roulement automatique doux du carrousel,
     +25% (0,36 -> 0,45 px/image, ~27 px/s), pause toucher/survol,
     respect prefers-reduced-motion, boucle en fin de rail. */
  private raf = 0; private pausedUntil = 0; private hovering = false;
  ngAfterViewInit(): void {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (window.innerWidth <= 760) return; // mobile : snap manuel, pas de dérive horizontale
    if (this.host.nativeElement.closest('.favourites-layout')) return;
    const rails = Array.from(this.host.nativeElement.querySelectorAll<HTMLElement>('.allrecipes_container > .infinite-scroll'));
    if (!rails.length) return;
    const pause = () => { this.pausedUntil = performance.now() + 2500; };
    rails.forEach(r => {
      r.addEventListener('pointerdown', pause, { passive: true });
      r.addEventListener('touchstart', pause, { passive: true });
      r.addEventListener('wheel', pause, { passive: true });
      r.addEventListener('pointermove', pause, { passive: true });
      r.addEventListener('mouseenter', () => (this.hovering = true));
      r.addEventListener('mouseleave', () => (this.hovering = false));
    });
    const tick = () => {
      if (!this.hovering && performance.now() > this.pausedUntil && !document.hidden) {
        rails.forEach(r => {
          if (r.scrollWidth <= r.clientWidth + 4) return;
          const rect = r.getBoundingClientRect();
          if (rect.bottom < 0 || rect.top > window.innerHeight) return;
          r.scrollLeft += 0.45;
          if (r.scrollLeft + r.clientWidth >= r.scrollWidth - 2) r.scrollLeft = 0;
        });
      }
      this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  }
  ngOnDestroy(): void { cancelAnimationFrame(this.raf); }
}
