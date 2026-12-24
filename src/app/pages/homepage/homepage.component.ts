import { Component } from '@angular/core';
import { SiteContentService } from 'src/app/services/site-content/site-content.service';
import { LanguageService } from 'src/app/services/language/language.service';

@Component({
  selector: 'app-homepage',
  templateUrl: './homepage.component.html',
  styleUrls: ['./homepage.component.scss'],
})
export class HomepageComponent {
  animationComplete = false;

  constructor(private siteContent: SiteContentService, private language: LanguageService) {}
  get home() { return this.siteContent.content.home[this.language.lang]; }
  get bannerImage(): string { return this.siteContent.content.bannerImage; }

  /**
   * Le Bienvenue est désormais le titre overlay : on retire son doublon
   * en tête du sous-titre (ancien contenu API/Admin compris), pour ne
   * garder que la phrase d'exploration sous le slogan.
   */
  get subtitle(): string {
    const raw = (this.home?.subtitle || '').trim();
    const withoutWelcome = raw.replace(
      /^(bienvenue sur chefs?[’'] compass|welcome to chefs?[’'] compass|bienvenido a chefs?[’'] compass)\s*[.!]?\s*/i,
      '',
    );
    return withoutWelcome
      ? withoutWelcome.charAt(0).toUpperCase() + withoutWelcome.slice(1)
      : raw;
  }

  onAnimationComplete() {
    // Hiérarchie accueil (suite3) : l'animation ne redirige plus d'office,
    // l'utilisateur choisit recettes, communauté ou favoris.
    this.animationComplete = true;
  }
}
