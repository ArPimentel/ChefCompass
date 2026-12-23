import { Component } from '@angular/core';
import { Lang, LanguageService } from '../../services/language/language.service';

@Component({
  selector: 'app-language-switcher',
  template: `
    <div class="lang-switch notranslate" [class.open]="open" translate="no" role="group" [attr.aria-label]="language.lang === 'fr' ? 'Langue' : language.lang === 'es' ? 'Idioma' : 'Language'">
      <button type="button" [class.active]="language.lang === 'fr'" [attr.aria-pressed]="language.lang === 'fr'" (click)="choose('fr')">FR</button>
      <button type="button" [class.active]="language.lang === 'en'" [attr.aria-pressed]="language.lang === 'en'" (click)="choose('en')">EN</button>
      <button type="button" [class.active]="language.lang === 'es'" [attr.aria-pressed]="language.lang === 'es'" (click)="choose('es')">ES</button>
    </div>
  `,
  styles: [`
    :host { display: inline-flex; flex: 0 0 auto; }
    .lang-switch {
      position: relative; display: inline-flex; align-items: center; gap: 2px;
      background: rgba(255,248,238,.92); border: 1.5px solid #F96B11; border-radius: 999px;
      padding: 2px; box-sizing: border-box;
    }
    .lang-switch button {
      width: 44px; height: 32px; min-width: 44px; min-height: 32px;
      border: none; background: transparent; border-radius: 999px;
      font-weight: 800; font-size: 13px; line-height: 1;
      color: #7a3b00; cursor: pointer; padding: 0;
      display: inline-flex; align-items: center; justify-content: center;
    }
    .lang-switch button.active { background: #F96B11; color: #fff; }

    /* Mobile Arturo 2026-12-23 : une seule petite pilule 54x34 avec la
       langue active centrée, jamais un gros rond orange coupé.
       Un tap déplie les deux autres langues en dessous, un tap sur
       une langue la choisit et referme. Pas de hover sur téléphone. */
    @media (max-width: 768px) {
      :host { width: 54px; height: 34px; }
      .lang-switch { width: 54px; height: 34px; padding: 0; border: none; background: transparent; }
      .lang-switch button {
        position: absolute; right: 0; top: 0;
        width: 54px; height: 34px; min-width: 54px; min-height: 34px;
        background: rgba(255,248,238,.96); border: 1.5px solid #F96B11;
        box-shadow: 0 4px 14px rgba(60,30,5,.16);
        opacity: 0; pointer-events: none;
        transition: transform .22s ease, opacity .22s ease;
      }
      .lang-switch button.active { opacity: 1; pointer-events: auto; z-index: 3; }
      .lang-switch.open { flex-direction: column; height: auto; gap: 4px; z-index: 50; }
      .lang-switch.open button { position: static; opacity: 1; pointer-events: auto; transform: none; }
      .lang-switch.open button.active { order: -1; }
    }
    @media (prefers-reduced-motion: reduce) { .lang-switch button { transition: none; } }
  `],
})
export class LanguageSwitcherComponent {
  open = false;
  constructor(public language: LanguageService) {}
  choose(lang: Lang): void {
    if (window.innerWidth <= 768 && lang === this.language.lang && !this.open) {
      this.open = true;
      return;
    }
    this.language.set(lang);
    this.open = false;
  }
}
