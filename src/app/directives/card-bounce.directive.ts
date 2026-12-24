import { Directive, Input } from '@angular/core';

/* Animation de carte désactivée : elle créait des textes fantômes
   et des superpositions au scroll mobile. Directive gardée pour
   compatibilité avec les templates existants. */
@Directive({ selector: '[appCardBounce]' })
export class CardBounceDirective {
  @Input() appCardBounce = 0;
}
