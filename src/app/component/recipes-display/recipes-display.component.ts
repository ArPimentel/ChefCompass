import { AfterViewInit, Component, ElementRef, HostListener, Input, OnChanges, OnDestroy, OnInit } from '@angular/core';
import { optimizedRecipeImage } from 'src/app/services/recipes/recipes.service';
import { ActivatedRoute } from '@angular/router';
import { Recipes } from 'src/app/models/recipe/recipes.model';
type CategoryKey = 'desserts' | 'mainDishes' | 'appetizers' | 'breakfasts' | 'sideDishes';
@Component({ selector: 'app-recipesdisplay', templateUrl: './recipes-display.component.html', styleUrls: ['./recipes-display.component.scss'] })
export class RecipesdisplayComponent implements OnInit, AfterViewInit, OnDestroy, OnChanges {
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
  ngOnChanges(): void { this.preloadNeighbours(); }
  private preloaded = new Set<string>();
  /** Précharge les images des cartes voisines (±2) de chaque
   *  carrousel : au swipe, la carte suivante est déjà décodée,
   *  aucun flash blanc ni attente réseau. */
  private preloadNeighbours(): void {
    if (!this.recipes || typeof Image === 'undefined') return;
    (Object.keys(this.activeIndex) as CategoryKey[]).forEach((category) => {
      const list = this.recipes[category] || [];
      const centre = this.activeIndex[category] || 0;
      for (let i = Math.max(0, centre - 2); i <= Math.min(list.length - 1, centre + 2); i++) {
        const src = optimizedRecipeImage(list[i]?.imageUrl, 800);
        if (!src || this.preloaded.has(src)) continue;
        this.preloaded.add(src);
        const img = new Image(); img.decoding = 'async'; img.src = src;
      }
    });
  }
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
    const step = this.carouselStep(scroller);
    const count = this.recipes?.[category]?.length || 1;
    const index = Math.max(0, Math.min(count - 1, Math.round(scroller.scrollLeft / step)));
    if (this.activeIndex[category] !== index) { this.activeIndex[category] = index; this.preloadNeighbours(); }
  }
  goTo(category: CategoryKey, index: number, event: Event): void {
    const container = (event.currentTarget as HTMLElement).closest('.allrecipes_container') as HTMLElement | null;
    if (container) { this.activeIndex[category] = index; this.scrollCarousel(container, 0, index); }
  }

  /** Pas réel entre deux cartes (largeur + gap mesuré). */
  private carouselStep(scroller: HTMLElement): number {
    const cards = scroller.querySelectorAll('app-card-recipes');
    if (cards.length > 1) {
      const step = (cards[1] as HTMLElement).offsetLeft - (cards[0] as HTMLElement).offsetLeft;
      if (step > 0) return step;
    }
    const card = cards[0] as HTMLElement | undefined;
    return card ? card.getBoundingClientRect().width + 16 : scroller.clientWidth;
  }

  /** Fait défiler un carrousel d'une carte. Retourne faux si le
   *  rail est introuvable (repli translate historique de move()). */
  private scrollCarousel(container: HTMLElement, direction: number, targetIndex?: number): boolean {
    const scroller = container.querySelector(':scope > .infinite-scroll') as HTMLElement | null;
    if (!scroller) return false;
    const step = this.carouselStep(scroller);
    const from = scroller.scrollLeft;
    const max = Math.max(0, scroller.scrollWidth - scroller.clientWidth);
    const to = Math.max(0, Math.min(max, (targetIndex ?? (Math.round(from / step) + direction)) * step));
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { scroller.scrollLeft = to; return true; }
    cancelAnimationFrame((scroller as any)._ccRaf || 0); cancelAnimationFrame((scroller as any)._ccDragRaf || 0); (scroller as any)._ccDragRaf = 0;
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
  /** Photo sous le point, par coordonnées : la cible réelle des
   *  événements est a.card_link (.card_link *{pointer-events:none}
   *  dans _final-fixes), jamais l'image — closest('.card_img')
   *  ne trouvait donc rien, ni clic zones desktop ni swipe mobile. */
  private photoAt(e: { target: EventTarget | null; clientX: number; clientY: number }): HTMLElement | null {
    const target = e.target as HTMLElement;
    if (!target?.closest || target.closest('button')) return null; // étoile, partage, flèches
    const card = target.closest('.card--carousel-nav') as HTMLElement | null;
    const img = card?.querySelector('.card_img') as HTMLElement | null;
    if (!img) return null;
    const r = img.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return null;
    return img;
  }
  /** Zone de l'image sous le curseur : -1 gauche, 1 droite, 0 centre/hors. */
  private imageZone(e: MouseEvent): { direction: number; container: HTMLElement; img: HTMLElement } | null {
    const img = this.photoAt(e);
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
    // Après un swipe tactile sur la carte, le clic synthétique ne
    // doit surtout pas ouvrir la recette.
    if (Date.now() < this.suppressClickUntil) {
      e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); return;
    }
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


  /* Mobile/tablette (Arturo 2026-12-23, correction) : swipe
     tactile sur TOUTE la carte (photo, titre, auteur, prix,
     description), pas seulement la photo ni le défilement natif
     du rail. Glisser vers la gauche = recette suivante, vers la
     droite = précédente, exactement une carte, la carte suit le
     doigt. Tap sans déplacement = ouverture recette normale.
     Scroll vertical libre : touch-action pan-y sur toute la
     carte/lien (voir _final-fixes.scss), le navigateur prend la
     main en vertical (pointercancel), l'horizontal nous est
     livré en Pointer Events. Étoile/partage exclus. */
  private suppressClickUntil = 0;
  private touchSwipe: {
    pointerId: number; startX: number; startY: number; startTime: number;
    container: HTMLElement; scroller: HTMLElement;
    startScroll: number; startIndex: number; step: number; count: number;
    dragging: boolean; previousSnap: string;
  } | null = null;
  private readonly onTouchPointerDown = (e: PointerEvent): void => {
    if (e.pointerType === 'mouse' || window.innerWidth > 900) return;
    const target = e.target as HTMLElement;
    if (target.closest('button')) return; // étoile, partage
    // Favoris mobile inclus (Arturo 2026-12-25) : même swipe
    // gauche/droite, une recette à la fois, que Recettes.
    // Toute la carte est la zone de swipe : on valide le point
    // dans le rectangle complet de la carte carrousel, pas
    // seulement dans .card_img. La cible réelle est a.card_link
    // (enfants pointer-events:none), qui couvre photo + infos.
    const card = target.closest('.card--carousel-nav') as HTMLElement | null;
    if (!card) return;
    const r = card.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return;
    const container = card.closest('.allrecipes_container') as HTMLElement | null;
    const scroller = container?.querySelector(':scope > .infinite-scroll') as HTMLElement | null;
    if (!container || !scroller) return;
    const step = this.carouselStep(scroller);
    this.touchSwipe = {
      pointerId: e.pointerId, startX: e.clientX, startY: e.clientY,
      startTime: performance.now(), container, scroller,
      startScroll: scroller.scrollLeft,
      startIndex: Math.round(scroller.scrollLeft / step), step,
      count: scroller.querySelectorAll('app-card-recipes').length,
      dragging: false, previousSnap: scroller.style.scrollSnapType,
    };
  };
  private readonly onTouchPointerMove = (e: PointerEvent): void => {
    const swipe = this.touchSwipe;
    if (!swipe || e.pointerId !== swipe.pointerId) return;
    const dx = e.clientX - swipe.startX;
    const dy = e.clientY - swipe.startY;
    if (!swipe.dragging) {
      // Vertical dominant : on abandonne, la page défile librement.
      if (Math.abs(dy) > 10 && Math.abs(dy) >= Math.abs(dx)) { this.touchSwipe = null; return; }
      if (Math.abs(dx) <= 8 || Math.abs(dx) <= Math.abs(dy)) return;
      swipe.dragging = true;
      swipe.scroller.style.scrollSnapType = 'none';
      try { (e.target as HTMLElement).setPointerCapture(e.pointerId); } catch { /* capture optionnelle */ }
    }
    e.preventDefault();
    // La carte suit le doigt, bornée aux extrémités du rail.
    // Écriture scrollLeft throttlée en rAF : un seul repaint par
    // frame, swipe fluide sans saccades ni flash.
    const max = Math.max(0, swipe.scroller.scrollWidth - swipe.scroller.clientWidth);
    const target = Math.max(0, Math.min(max, swipe.startScroll - dx));
    const scroller = swipe.scroller as any;
    scroller._ccDragTarget = target;
    if (!scroller._ccDragRaf) {
      scroller._ccDragRaf = requestAnimationFrame(() => {
        scroller._ccDragRaf = 0;
        scroller.scrollLeft = scroller._ccDragTarget;
      });
    }
  };
  private endTouchSwipe(e: PointerEvent, cancelled: boolean): void {
    const swipe = this.touchSwipe;
    if (!swipe || e.pointerId !== swipe.pointerId) return;
    this.touchSwipe = null;
    // Annuler l'écriture scrollLeft en attente du drag : sinon elle
    // peut s'appliquer après le début du snap et le perturber.
    cancelAnimationFrame((swipe.scroller as any)._ccDragRaf || 0);
    (swipe.scroller as any)._ccDragRaf = 0;
    if (!swipe.dragging) return; // tap simple : clic recette normal
    swipe.scroller.style.scrollSnapType = swipe.previousSnap;
    const dx = e.clientX - swipe.startX;
    const dt = Math.max(1, performance.now() - swipe.startTime);
    const velocity = dx / dt; // px/ms, négatif = vers la gauche
    let direction = 0;
    if (!cancelled && (dx <= -40 || (dx <= -18 && velocity <= -0.35))) direction = 1;
    else if (!cancelled && (dx >= 40 || (dx >= 18 && velocity >= 0.35))) direction = -1;
    // Exactement une carte, jamais plus, retour au départ sinon.
    const target = Math.max(0, Math.min(swipe.count - 1, swipe.startIndex + direction));
    this.suppressClickUntil = Date.now() + 600;
    e.preventDefault();
    this.scrollCarousel(swipe.container, 0, target);
  }
  private readonly onTouchPointerUp = (e: PointerEvent): void => this.endTouchSwipe(e, false);
  private readonly onTouchPointerCancel = (e: PointerEvent): void => this.endTouchSwipe(e, true);

  /* Pas de dérive automatique : elle déplaçait la carte entre
     pointerdown et click, rendant le clic recette impossible. */
  ngAfterViewInit(): void {
    this.preloadNeighbours();
    const el = this.host.nativeElement;
    el.addEventListener('click', this.onImageClick, true);
    el.addEventListener('pointerdown', this.onPointerDown, true);
    el.addEventListener('mousemove', this.onImageMove);
    el.addEventListener('pointerdown', this.onTouchPointerDown, true);
    el.addEventListener('pointermove', this.onTouchPointerMove, { passive: false });
    el.addEventListener('pointerup', this.onTouchPointerUp, true);
    el.addEventListener('pointercancel', this.onTouchPointerCancel, true);
    el.addEventListener('mouseleave', this.onImageLeave);
  }
  ngOnDestroy(): void {
    const el = this.host.nativeElement;
    el.removeEventListener('click', this.onImageClick, true);
    el.removeEventListener('pointerdown', this.onPointerDown, true);
    el.removeEventListener('mousemove', this.onImageMove);
    el.removeEventListener('pointerdown', this.onTouchPointerDown, true);
    el.removeEventListener('pointermove', this.onTouchPointerMove);
    el.removeEventListener('pointerup', this.onTouchPointerUp, true);
    el.removeEventListener('pointercancel', this.onTouchPointerCancel, true);
    el.removeEventListener('mouseleave', this.onImageLeave);
  }
}
