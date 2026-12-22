import { Component } from '@angular/core';
import { Lang, LanguageService } from '../../services/language/language.service';

@Component({
  selector: 'app-language-switcher',
  template: `
    <div class="lang-switch notranslate" translate="no" role="group" [attr.aria-label]="language.lang === 'fr' ? 'Langue' : language.lang === 'es' ? 'Idioma' : 'Language'">
      <button type="button" [class.active]="language.lang === 'fr'" [attr.aria-pressed]="language.lang === 'fr'" (click)="set('fr')">FR</button>
      <span aria-hidden="true">|</span>
      <button type="button" [class.active]="language.lang === 'en'" [attr.aria-pressed]="language.lang === 'en'" (click)="set('en')">EN</button>
      <span aria-hidden="true">|</span>
      <button type="button" [class.active]="language.lang === 'es'" [attr.aria-pressed]="language.lang === 'es'" (click)="set('es')">ES</button>
    </div>
  `,
  styles: [`
    :host { display: inline-flex; flex: 0 1 auto; min-width: 0; max-width: 100%; }
    .lang-switch {
      display: inline-flex; align-items: center; gap: 2px;
      background: #fff; border: 2px solid #F96B11; border-radius: 999px;
      padding: 2px 6px; box-sizing: border-box; max-width: 100%;
    }
    .lang-switch button {
      flex: 1 1 0; min-width: 48px; min-height: 48px;
      border: none; background: transparent; border-radius: 999px;
      font-weight: 700; font-size: 15px; line-height: 1;
      color: #7a3b00; cursor: pointer; padding: 0 10px;
      white-space: nowrap;
    }
    .lang-switch button.active { background: #F96B11; color: #fff; }
    .lang-switch span { flex: 0 0 auto; color: #F96B11; font-weight: 700; font-size: 15px; }

    /* Mobile (retour Arturo 2026-12-21 : ES coupé, on ne voyait que
       FR et S) : le sélecteur prend sa propre ligne, pleine largeur
       utile, les trois boutons se partagent l'espace à parts égales.
       À 360px : 340px utiles, environ 104px par bouton, zones
       tactiles largement au-dessus de 48px, aucun débordement. */
    @media (max-width: 768px) {
      :host { display: flex; width: 138px; max-width: 138px; margin: 0 auto; } /* compact léger Arturo 2026-12-22 */
      .lang-switch { display: flex; width: 100%; padding: 2px; border-width: 1.5px; }
      .lang-switch button { min-width: 42px; min-height: 40px; height: 40px; padding: 0 2px; font-size: 13px; } .lang-switch span { display: none; }
    }
  `],
})
export class LanguageSwitcherComponent {
  constructor(public language: LanguageService) {}
  set(lang: Lang): void { this.language.set(lang); }
}
