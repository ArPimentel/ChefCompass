import { Directive } from '@angular/core';

/* Swipe de carte désactivé : le suivi du doigt transformait les
   cartes et créait des superpositions au scroll mobile. Directive
   gardée pour compatibilité avec les templates existants. */
@Directive({ selector: '[appCardSwipe]' })
export class CardSwipeDirective {}
