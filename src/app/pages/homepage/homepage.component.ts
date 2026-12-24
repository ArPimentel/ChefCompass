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

  onAnimationComplete() {
    // Hiérarchie accueil (suite3) : l'animation ne redirige plus d'office,
    // l'utilisateur choisit recettes, communauté ou favoris.
    this.animationComplete = true;
  }
}
