import { Component, HostBinding, Input } from '@angular/core';
import { Location } from '@angular/common';
import { Router } from '@angular/router';
import { NavigationHistoryService } from '../../services/navigation-history/navigation-history.service';

/**
 * Sortie claire et visible (mobile + desktop) pour les pages détail,
 * profil, Ajouter, Communauté et Mon profil : jamais besoin du bouton
 * retour du téléphone.
 * - « Retour » seul suit l'historique réel du navigateur ;
 * - sans page précédente (lien direct), repli sur l'Accueil ;
 * - pas de bouton Accueil ici : il reste dans la navigation.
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

  constructor(private location: Location, private router: Router, private history: NavigationHistoryService) {}

  goBack(): void {
    if (this.history.canGoBack) this.location.back();
    else void this.router.navigate(['/']);
  }
}
