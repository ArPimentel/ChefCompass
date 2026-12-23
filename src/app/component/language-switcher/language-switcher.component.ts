import { Component } from '@angular/core';
import { Lang, LanguageService } from '../../services/language/language.service';

@Component({
  selector: 'app-language-switcher',
  template: `
    <div class="lang-switch notranslate" translate="no" role="group" [attr.aria-label]="language.lang === 'fr' ? 'Langue' : language.lang === 'es' ? 'Idioma' : 'Language'">
      <button type="button" [class.active]="language.lang === 'fr'" [attr.aria-pressed]="language.lang === 'fr'" (click)="choose('fr')">FR</button>
      <button type="button" [class.active]="language.lang === 'en'" [attr.aria-pressed]="language.lang === 'en'" (click)="choose('en')">EN</button>
      <button type="button" [class.active]="language.lang === 'es'" [attr.aria-pressed]="language.lang === 'es'" (click)="choose('es')">ES</button>
    </div>
  `,
  styles: [`
    :host { display: inline-flex; flex: 0 0 auto; }
    .lang-switch {
      display: inline-flex; align-items: center; gap: 2px;
      width: 138px; height: 36px; padding: 2px; box-sizing: border-box;
      background: rgba(255,248,238,.96); border: 1.5px solid #F96B11; border-radius: 999px;
    }
    .lang-switch button {
      flex: 1 1 0; min-width: 0; height: 30px; min-height: 30px;
      border: none; background: transparent; border-radius: 999px;
      font-weight: 800; font-size: 13px; line-height: 1;
      color: #7a3b00; cursor: pointer; padding: 0;
      display: inline-flex; align-items: center; justify-content: center;
    }
    .lang-switch button.active { background: linear-gradient(135deg,#f59e4c,#f96b11); color: #fff; }
  `],
})
export class LanguageSwitcherComponent {
  constructor(public language: LanguageService) {}
  choose(lang: Lang): void { this.language.set(lang); }
}
