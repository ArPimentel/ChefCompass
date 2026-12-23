import { AfterViewInit, Directive, ElementRef, HostListener, Input, OnDestroy } from '@angular/core';
import anime from 'animejs/lib/anime.es.js';

/* Arturo 2026-12-23 : rebond Anime.js subtil des cartes.
   Entrée vers l'avant (translateY + scale, stagger léger),
   tap réactif, respect prefers-reduced-motion, une seule fois. */
@Directive({ selector: '[appCardBounce]' })
export class CardBounceDirective implements AfterViewInit, OnDestroy {
  @Input() appCardBounce = 0;
  private observer?: IntersectionObserver;
  private played = false;
  private reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor(private el: ElementRef<HTMLElement>) {}

  ngAfterViewInit(): void {
    if (this.reduced) return;
    const node = this.el.nativeElement;
    node.style.willChange = 'transform, opacity';
    this.observer = new IntersectionObserver(entries => {
      if (entries.some(e => e.isIntersecting) && !this.played) {
        this.played = true;
        anime({
          targets: node,
          translateY: [26, 0],
          scale: [0.96, 1],
          opacity: [0, 1],
          duration: 620,
          delay: Math.min(Number(this.appCardBounce) || 0, 6) * 70,
          easing: 'easeOutElastic(1, .72)',
          complete: () => { node.style.willChange = 'auto'; },
        });
        this.observer?.disconnect();
      }
    }, { threshold: 0.12 });
    this.observer.observe(node);
  }

  @HostListener('pointerdown', ['$event'])
  onTap(event: PointerEvent): void {
    // Desktop : aucun rebond à la souris, sinon la carte tremble sous le curseur.
    if (this.reduced || event.pointerType === 'mouse') return;
    anime({ targets: this.el.nativeElement, scale: [1, 0.975, 1.012, 1], duration: 340, easing: 'easeOutQuad' });
  }

  ngOnDestroy(): void { this.observer?.disconnect(); }
}
