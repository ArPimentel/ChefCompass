import { Directive, ElementRef, OnDestroy, OnInit } from '@angular/core';

/* Arturo 2026-12-23 : swipe sur TOUTES les cartes du site.
   Recettes + Favoris (carrousels) : swipe toute la carte déjà
   géré par RecipesdisplayComponent (une carte du rail).
   Cette directive couvre les cartes hors carrousel :
   Communauté (recettes + personnes), Profil (favoris liste,
   recettes partagées). Glisser vers la gauche = carte
   suivante amenée à l'écran, vers la droite = précédente,
   la carte suit le doigt. Tap sans déplacement = ouverture
   normale. Scroll vertical libre : touch-action pan-y, le
   navigateur prend la main en vertical (pointercancel).
   Boutons, champs, commentaires et actions exclus. */
@Directive({ selector: '[appCardSwipe]' })
export class CardSwipeDirective implements OnInit, OnDestroy {
  private start: { id: number; x: number; y: number; t: number } | null = null;
  private dragging = false;
  private suppressClickUntil = 0;

  constructor(private el: ElementRef<HTMLElement>) {}

  ngOnInit(): void {
    const el = this.el.nativeElement;
    el.style.touchAction = 'pan-y';
    el.addEventListener('pointerdown', this.onDown, true);
    el.addEventListener('pointermove', this.onMove, { passive: false });
    el.addEventListener('pointerup', this.onUp, true);
    el.addEventListener('pointercancel', this.onCancel, true);
    el.addEventListener('click', this.onClick, true);
  }
  ngOnDestroy(): void {
    const el = this.el.nativeElement;
    el.removeEventListener('pointerdown', this.onDown, true);
    el.removeEventListener('pointermove', this.onMove);
    el.removeEventListener('pointerup', this.onUp, true);
    el.removeEventListener('pointercancel', this.onCancel, true);
    el.removeEventListener('click', this.onClick, true);
  }

  private excluded(e: PointerEvent): boolean {
    const t = e.target as HTMLElement;
    return !!t.closest?.(
      'button, input, select, textarea, label, .community_comments, .profile_own-actions, .profile_confirm, .profile_fav',
    );
  }

  private readonly onDown = (e: PointerEvent): void => {
    if (e.pointerType === 'mouse' || window.innerWidth > 900 || this.excluded(e)) return;
    this.start = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now() };
    this.dragging = false;
  };

  private readonly onMove = (e: PointerEvent): void => {
    if (!this.start || e.pointerId !== this.start.id) return;
    const dx = e.clientX - this.start.x;
    const dy = e.clientY - this.start.y;
    if (!this.dragging) {
      if (Math.abs(dy) > 10 && Math.abs(dy) >= Math.abs(dx)) { this.start = null; return; }
      // Seuil 16 px : une dérive naturelle du doigt sur un tap ne doit
      // jamais transformer le clic (profil, recette) en swipe supprimé.
      if (Math.abs(dx) <= 16 || Math.abs(dx) <= Math.abs(dy)) return;
      this.dragging = true;
      const el = this.el.nativeElement;
      el.style.transition = 'none';
      el.style.willChange = 'transform';
      try { el.setPointerCapture(e.pointerId); } catch { /* optionnel */ }
    }
    e.preventDefault();
    const follow = Math.max(-72, Math.min(72, dx * 0.35));
    this.el.nativeElement.style.transform = `translateX(${follow}px)`;
  };

  private end(e: PointerEvent, cancelled: boolean): void {
    if (!this.start || e.pointerId !== this.start.id) return;
    const dx = e.clientX - this.start.x;
    const dt = Math.max(1, performance.now() - this.start.t);
    const velocity = dx / dt;
    const wasDragging = this.dragging;
    this.start = null;
    this.dragging = false;
    if (!wasDragging) return; // tap simple : clic normal
    const el = this.el.nativeElement;
    el.style.transition = 'transform 260ms ease';
    el.style.transform = '';
    window.setTimeout(() => { el.style.transition = ''; el.style.willChange = ''; }, 280);
    // Supprimer le clic seulement après un vrai swipe, pas un micro-déplacement.
    if (Math.abs(dx) >= 24) this.suppressClickUntil = Date.now() + 600;
    e.preventDefault();
    if (cancelled) return;
    let direction = 0;
    if (dx <= -40 || (dx <= -18 && velocity <= -0.35)) direction = 1;
    else if (dx >= 40 || (dx >= 18 && velocity >= 0.35)) direction = -1;
    if (!direction) return;
    const parent = el.parentElement;
    if (!parent) return;
    const siblings = Array.from(parent.children).filter(
      (c) => c instanceof HTMLElement && c.offsetParent !== null,
    ) as HTMLElement[];
    const target = siblings[siblings.indexOf(el) + direction];
    if (!target) return; // extrémité : retour en place seulement
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.setTimeout(() => {
      target.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center', inline: 'center' });
    }, 60);
  }

  private readonly onUp = (e: PointerEvent): void => this.end(e, false);
  private readonly onCancel = (e: PointerEvent): void => this.end(e, true);
  private readonly onClick = (e: MouseEvent): void => {
    if (Date.now() < this.suppressClickUntil) {
      e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
    }
  };
}
