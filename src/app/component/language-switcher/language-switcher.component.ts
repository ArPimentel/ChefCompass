import { Component } from '@angular/core';
import { Lang, LanguageService } from '../../services/language/language.service';

@Component({
  selector: 'app-language-switcher',
  template: `
    <div class="lang-switch" role="group" [attr.aria-label]="language.lang === 'fr' ? 'Langue' : language.lang === 'es' ? 'Idioma' : 'Language'">
      <button type="button" [class.active]="language.lang === 'fr'" [attr.aria-pressed]="language.lang === 'fr'" (click)="set('fr')">FR</button>
      <span aria-hidden="true">|</span>
      <button type="button" [class.active]="language.lang === 'en'" [attr.aria-pressed]="language.lang === 'en'" (click)="set('en')">EN</button>
      <span aria-hidden="true">|</span>
      <button type="button" [class.active]="language.lang === 'es'" [attr.aria-pressed]="language.lang === 'es'" (click)="set('es')">ES</button>
    </div>
  `,
  styles: [`
    .lang-switch { display: inline-flex; align-items: center; gap: 2px; background: #fff; border: 2px solid #F96B11; border-radius: 999px; padding: 2px 6px; flex: none; }
    .lang-switch button { min-width: 48px; min-height: 48px; border: none; background: transparent; border-radius: 999px; font-weight: 700; font-size: 15px; color: #7a3b00; cursor: pointer; padding: 0 10px; }
    .lang-switch button.active { background: #F96B11; color: #fff; }
    .lang-switch span { color: #F96B11; font-weight: 700; }
  `],
})
export class LanguageSwitcherComponent {
  constructor(public language: LanguageService) {}
  set(lang: Lang): void { this.language.set(lang); }
}
