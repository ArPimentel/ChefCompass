import { Component, HostBinding, Input } from '@angular/core';
import { Location } from '@angular/common';
import { Router } from '@angular/router';

/**
 * Sortie claire et visible (mobile + desktop) pour les pages détail,
 * profil, Ajouter, Communauté et Mon profil : jamais besoin du bouton
 * retour du téléphone.
 * - « Retour » suit l'historique réel du navigateur ;
 * - sans page précédente (lien direct), repli sur l'Accueil ;
 * - « Accueil / Inicio » mène toujours directement à l'accueil.
 */
@Component({
  selector: 'app-back-button',
  templateUrl: './back-button.component.html',
  styleUrls: ['./back-button.component.scss'],
})
export class BackButtonComponent {
  /** Variante étroite alignée sur la carte Mon profil (560 px). */
  @Input() narrow = false;
  @HostBinding('class.back-button--narrow') get narrowClass(): boolean { return this.narrow; }

  constructor(private location: Location, private router: Router) {}

  goBack(): void {
    if (window.history.length > 1) this.location.back();
    else void this.router.navigate(['/']);
  }
}
