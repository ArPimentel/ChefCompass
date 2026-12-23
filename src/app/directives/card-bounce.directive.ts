import { Directive, ElementRef, HostListener, Input } from '@angular/core';

/* Retour tactile subtil sans librairie d'animation (bundle allégé) :
   API Web Animations native, carte toujours visible et stable,
   rien si l'utilisateur préfère les animations réduites. */
@Directive({ selector: '[appCardBounce]' })
export class CardBounceDirective {
  @Input() appCardBounce = 0; // compatibilité templates, aucun stagger
  private reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  constructor(private el: ElementRef<HTMLElement>) {}
  @HostListener('pointerdown', ['$event'])
  onTap(event: PointerEvent): void {
    if (this.reduced || event.pointerType === 'mouse') return;
    this.el.nativeElement.animate(
      [
        { transform: 'scale(1) translateY(0)' },
        { transform: 'scale(1.015) translateY(-2px)', offset: 0.5 },
        { transform: 'scale(1) translateY(0)' },
      ],
      { duration: 260, easing: 'ease-out' },
    );
  }
}
