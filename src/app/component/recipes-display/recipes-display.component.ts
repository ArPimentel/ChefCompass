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
  /** Point de pagination actif par carrousel (mobile). */
  activeIndex: Record<CategoryKey, number> = { appetizers: 0, breakfasts: 0, mainDishes: 0, sideDishes: 0, desserts: 0 };
  screenWidth = typeof window !== 'undefined' ? window.innerWidth : 1200;
  currentRoute = this.route.snapshot.routeConfig?.path;
  translateValueDesserts = 0; translateValueDessertsReverse = 0;
  translateValueMainDishes = 0; translateValueMainDishesReverse = 0;
  translateValueAppetizers = 0; translateValueAppetizersReverse = 0;
  translateValueBreakfasts = 0; translateValueBreakfastsReverse = 0;
  translateValueSideDishes = 0; translateValueSideDishesReverse = 0;
  constructor(private route: ActivatedRoute, private host: ElementRef<HTMLElement>) {}
  trackRecipe(_i: number, recipe: any): string { return String(recipe?.recipeSlug || recipe?.id || recipe?.recipeName || _i); }
  ngOnInit(): void { setTimeout(() => (this.isPageLoaded = true), 1500); }
  @HostListener('window:resize') onResize(): void { this.screenWidth = window.innerWidth; }
  move(category: CategoryKey, direction: number, event?: Event): void {
    // Défilement réel du conteneur (mobile + desktop) : le bouton
    // « suivant » avance, « précédent » recule, d'environ une carte.
    const btn = event?.currentTarget as HTMLElement | undefined;
    const container = btn?.closest('.allrecipes_container') as HTMLElement | null;
    if (container && this.scrollCarousel(container, direction)) return;
    const step = -375 * direction;
    if (category === 'desserts') this.translateValueDesserts = Math.min(0, this.translateValueDesserts + step);
    else if (category === 'mainDishes') this.translateValueMainDishes = Math.min(0, this.translateValueMainDishes + step);
    else if (category === 'appetizers') this.translateValueAppetizers = Math.min(0, this.translateValueAppetizers + step);
    else if (category === 'breakfasts') this.translateValueBreakfasts = Math.min(0, this.translateValueBreakfasts + step);
    else this.translateValueSideDishes = Math.min(0, this.translateValueSideDishes + step);
  }

  /** Swipe/flèches/points : le point actif suit la carte visible. */
  onCarouselScroll(category: CategoryKey, event: Event): void {
    const scroller = event.currentTarget as HTMLElement;
    const card = scroller.querySelector('app-card-recipes') as HTMLElement | null;
    if (!card) return;
    const step = card.getBoundingClientRect().width + 16;
    const count = this.recipes?.[category]?.length || 1;
    const index = Math.max(0, Math.min(count - 1, Math.round(scroller.scrollLeft / step)));
    if (this.activeIndex[category] !== index) this.activeIndex[category] = index;
  }
  goTo(category: CategoryKey, index: number, event: Event): void {
    const container = (event.currentTarget as HTMLElement).closest('.allrecipes_container') as HTMLElement | null;
    if (container) { this.activeIndex[category] = index; this.scrollCarousel(container, 0, index); }
  }

  /** Fait défiler un carrousel d'une carte. Retourne faux si le
   *  rail est introuvable (repli translate historique de move()). */
  private scrollCarousel(container: HTMLElement, direction: number, targetIndex?: number): boolean {
    const scroller = container.querySelector(':scope > .infinite-scroll') as HTMLElement | null;
    if (!scroller) return false;
    const card = scroller.querySelector('app-card-recipes') as HTMLElement | null;
    const step = card ? card.getBoundingClientRect().width + 16 : scroller.clientWidth;
    const from = scroller.scrollLeft;
    const max = Math.max(0, scroller.scrollWidth - scroller.clientWidth);
    const to = Math.max(0, Math.min(max, (targetIndex ?? (Math.round(from / step) + direction)) * step));
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { scroller.scrollLeft = to; return true; }
    cancelAnimationFrame((scroller as any)._ccRaf || 0);
    const previousSnap = scroller.style.scrollSnapType;
    scroller.style.scrollSnapType = 'none';
    const start = performance.now(); const duration = 260;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      scroller.scrollLeft = from + (to - from) * (1 - Math.pow(1 - t, 3));
      if (t < 1) (scroller as any)._ccRaf = requestAnimationFrame(tick);
      else { scroller.scrollLeft = to; scroller.style.scrollSnapType = previousSnap; }
    };
    (scroller as any)._ccRaf = requestAnimationFrame(tick);
    return true;
  }

  /* Desktop souris uniquement (demande Arturo 2026-12-23) :
     clic partie gauche de l'image = précédent, partie droite =
     suivant, centre (et titre/description) = ouvrir la recette.
     Mobile/tablette tactile inchangés : hover + pointeur fin
     exigés, largeur > 900px. Interception en phase capture,
     avant le routerLink de la carte, pour ne jamais déclencher
     navigation ET ouverture en même temps. */
  private pointerDownAt: { x: number; y: number } | null = null;
  private readonly onPointerDown = (e: PointerEvent): void => {
    this.pointerDownAt = { x: e.clientX, y: e.clientY };
  };
  private desktopMouse(): boolean {
    return window.innerWidth > 900
      && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  }
  /** Zone de l'image sous le curseur : -1 gauche, 1 droite, 0 centre/hors. */
  private imageZone(e: MouseEvent): { direction: number; container: HTMLElement; img: HTMLElement } | null {
    const target = e.target as HTMLElement;
    if (target.closest('button')) return null; // étoile, partage, flèches
    const img = target.closest('.card--carousel-nav .card_img') as HTMLElement | null;
    if (!img) return null;
    const container = img.closest('.allrecipes_container') as HTMLElement | null;
    if (!container) return null;
    const rect = img.getBoundingClientRect();
    if (!rect.width) return null;
    const ratio = (e.clientX - rect.left) / rect.width;
    const direction = ratio < 0.3 ? -1 : ratio > 0.7 ? 1 : 0;
    return { direction, container, img };
  }
  private readonly onImageClick = (e: MouseEvent): void => {
    if (!this.desktopMouse() || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    // Glisser-déplacer : pas un clic de navigation ni d'ouverture.
    if (this.pointerDownAt && Math.hypot(e.clientX - this.pointerDownAt.x, e.clientY - this.pointerDownAt.y) > 6) {
      if ((e.target as HTMLElement).closest('.card_img')) { e.preventDefault(); e.stopPropagation(); }
      return;
    }
    const zone = this.imageZone(e);
    if (!zone || zone.direction === 0) return; // centre : recette, normal
    e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
    this.scrollCarousel(zone.container, zone.direction);
  };
  private readonly onImageMove = (e: MouseEvent): void => {
    if (!this.desktopMouse()) return;
    const zone = this.imageZone(e);
    const host = this.host.nativeElement;
    host.querySelectorAll('.card_img[data-cc-zone]').forEach((el) => {
      if (el !== zone?.img) el.removeAttribute('data-cc-zone');
    });
    if (zone) zone.img.dataset['ccZone'] = zone.direction < 0 ? 'prev' : zone.direction > 0 ? 'next' : 'center';
  };
  private readonly onImageLeave = (): void => {
    this.host.nativeElement.querySelectorAll('.card_img[data-cc-zone]')
      .forEach((el) => el.removeAttribute('data-cc-zone'));
  };

  /* Pas de dérive automatique : elle déplaçait la carte entre
     pointerdown et click, rendant le clic recette impossible. */
  ngAfterViewInit(): void {
    const el = this.host.nativeElement;
    el.addEventListener('click', this.onImageClick, true);
    el.addEventListener('pointerdown', this.onPointerDown, true);
    el.addEventListener('mousemove', this.onImageMove);
    el.addEventListener('mouseleave', this.onImageLeave);
  }
  ngOnDestroy(): void {
    const el = this.host.nativeElement;
    el.removeEventListener('click', this.onImageClick, true);
    el.removeEventListener('pointerdown', this.onPointerDown, true);
    el.removeEventListener('mousemove', this.onImageMove);
    el.removeEventListener('mouseleave', this.onImageLeave);
  }
}
