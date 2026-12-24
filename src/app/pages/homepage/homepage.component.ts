import { Component } from '@angular/core';
import { Router } from '@angular/router';
import { SiteContentService } from 'src/app/services/site-content/site-content.service';
import { LanguageService } from 'src/app/services/language/language.service';

@Component({
  selector: 'app-homepage',
  templateUrl: './homepage.component.html',
  styleUrls: ['./homepage.component.scss'],
})
export class HomepageComponent {
  animationComplete = false;

  constructor(private router: Router, private siteContent: SiteContentService, private language: LanguageService) {}
  get home() { return this.siteContent.content.home[this.language.lang]; }
  get bannerImage(): string { return this.siteContent.content.bannerImage; }

  onAnimationComplete() {
    this.animationComplete = true;
    this.navigateToRecipes();
  }

  private navigateToRecipes() {
    if (this.animationComplete) {
      this.router.navigate(['/recipes']);
    }
  }
}
