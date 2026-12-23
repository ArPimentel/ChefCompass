import { Component, HostListener } from '@angular/core';
import { Lang, LanguageService } from '../../services/language/language.service';

/* Arturo 2026-12-23 : petite boule langue active en haut à droite,
   fond verre transparent. Tap = déplie FR/EN/ES horizontalement
   dans le header, choix = replie automatiquement. Texte toujours
   foncé sur clair, jamais blanc sur crème. */
@Component({
  selector: 'app-language-switcher',
  template: `
    <div class="lang-switch notranslate" [class.open]="open" translate="no" role="group"
         [attr.aria-label]="language.lang === 'fr' ? 'Langue' : language.lang === 'es' ? 'Idioma' : 'Language'">
      <button type="button" *ngFor="let l of langs"
              [class.active]="language.lang === l"
              [attr.aria-pressed]="language.lang === l"
              [attr.aria-expanded]="open"
              (click)="tap(l)">{{ l.toUpperCase() }}</button>
    </div>
  `,
  styles: [`
    :host { display: inline-flex; flex: 0 0 auto; }
    .lang-switch {
      display: inline-flex; align-items: center; gap: 2px; height: 40px; padding: 2px;
      box-sizing: border-box; border-radius: 999px;
      background: rgba(255,248,238,.55); border: 1.5px solid rgba(249,107,17,.55);
      backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px);
      transition: background .25s ease;
    }
    .lang-switch.open { background: rgba(255,248,238,.92); }
    .lang-switch button {
      height: 34px; min-height: 34px; border: none; border-radius: 999px; cursor: pointer;
      font-weight: 800; font-size: 13px; line-height: 1; padding: 0;
      display: inline-flex; align-items: center; justify-content: center;
      background: transparent; color: #7a3b00;
      width: 0; min-width: 0; opacity: 0; overflow: hidden; pointer-events: none;
      transition: width .28s cubic-bezier(.2,.9,.25,1.2), opacity .2s ease;
    }
    .lang-switch button.active {
      width: 44px; min-width: 44px; opacity: 1; pointer-events: auto;
      background: linear-gradient(135deg,#f59e4c,#f96b11); color: #fff;
      box-shadow: 0 4px 14px rgba(249,107,17,.35);
    }
    .lang-switch.open button { width: 44px; min-width: 44px; opacity: 1; pointer-events: auto; }
    .lang-switch.open button:not(.active) { color: #7a3b00; background: transparent; }
    @media (prefers-reduced-motion: reduce) { .lang-switch button { transition: none; } }
    :host-context(body.dark-mode) .lang-switch { background: rgba(43,32,24,.55); border-color: rgba(245,158,76,.55); }
    :host-context(body.dark-mode) .lang-switch.open { background: rgba(43,32,24,.94); }
    :host-context(body.dark-mode) .lang-switch.open button:not(.active) { color: #f3d9b8; }
  `],
})
export class LanguageSwitcherComponent {
  open = false;
  langs: Lang[] = ['fr', 'en', 'es'];
  constructor(public language: LanguageService) {}
  tap(lang: Lang): void {
    if (!this.open) { this.open = true; return; }
    this.language.set(lang);
    this.open = false;
  }
  @HostListener('document:click', ['$event'])
  onDocumentClick(event: Event): void {
    if (this.open && !(event.target as HTMLElement).closest('app-language-switcher')) this.open = false;
  }
}
