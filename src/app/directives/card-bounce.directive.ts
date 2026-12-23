import { Directive, ElementRef, HostListener, Input } from '@angular/core';
import anime from 'animejs/lib/anime.es.js';

/* Arturo 2026-12-23 vidéo clignotement : aucune animation d'entrée
   au scroll (opacity 0 = cartes noires/fantômes en défilement rapide).
   Seul retour tactile subtil, carte toujours visible et stable. */
@Directive({ selector: '[appCardBounce]' })
export class CardBounceDirective {
  @Input() appCardBounce = 0; // compatibilité templates, aucun stagger
  private reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  constructor(private el: ElementRef<HTMLElement>) {}
  @HostListener('pointerdown', ['$event'])
  onTap(event: PointerEvent): void {
    if (this.reduced || event.pointerType === 'mouse') return;
    anime({ targets: this.el.nativeElement, scale: [1, 1.015, 1], translateY: [0, -2, 0], duration: 260, easing: 'easeOutQuad' });
  }
}
