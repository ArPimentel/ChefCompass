import { Component, ElementRef, HostListener, OnDestroy } from '@angular/core';
import { Lang, LanguageService } from '../../services/language/language.service';
import { OverlayScrollHandle, OverlayScrollService } from '../../services/overlay-scroll/overlay-scroll.service';

/* Arturo 2026-12-23 : menu langues déroulant indépendant en overlay.
   Bouton taille fixe, panneau position absolute : ouverture/fermeture
   ne déplace jamais la navigation ni aucun autre élément.
   Une seule langue active, contraste parfait clair et sombre. */
@Component({
  selector: 'app-language-switcher',
  template: `
    <div class="lang-switch notranslate" translate="no">
      <button type="button" class="lang-trigger" (click)="toggle($event)"
              [attr.aria-expanded]="open" aria-haspopup="listbox"
              [attr.aria-label]="language.lang === 'fr' ? 'Langue' : language.lang === 'es' ? 'Idioma' : 'Language'">
        {{ language.lang.toUpperCase() }}<span class="lang-caret" aria-hidden="true">▾</span>
      </button>
      <div class="lang-menu" *ngIf="open" role="listbox">
        <button type="button" *ngFor="let l of langs" role="option"
                [class.active]="language.lang === l"
                [attr.aria-selected]="language.lang === l"
                (click)="choose(l, $event)">
          <span>{{ l.toUpperCase() }}</span>
          <span class="lang-check" *ngIf="language.lang === l" aria-hidden="true">✓</span>
        </button>
      </div>
    </div>
  `,
  styles: [`
    :host { display: inline-flex; flex: 0 0 auto; position: relative; z-index: 10004; pointer-events: auto; overflow: visible; }
    .lang-switch { position: relative; width: 64px; height: 44px; flex: 0 0 64px; overflow: visible; }
    .lang-trigger {
      width: 64px; height: 44px; min-height: 44px; box-sizing: border-box;
      display: inline-flex; align-items: center; justify-content: center; gap: 4px;
      border-radius: 999px; border: 1.5px solid rgba(249,107,17,.65);
      background: rgba(255,248,238,.88); color: #5b3416;
      font-weight: 800; font-size: 13px; line-height: 1; cursor: pointer;
      backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px); pointer-events: auto; touch-action: manipulation; -webkit-tap-highlight-color: transparent;
    }
    .lang-caret { font-size: 10px; color: #b3540a; }
    .lang-menu {
      position: absolute; top: calc(100% + 8px); right: 0; z-index: 10005; pointer-events: auto;
      width: 140px; padding: 6px; box-sizing: border-box;
      display: flex; flex-direction: column; gap: 4px;
      border-radius: 16px; border: 1px solid rgba(249,107,17,.35);
      background: #fff8ee; box-shadow: 0 18px 40px rgba(60,30,5,.28);
    }
    .lang-menu button {
      height: 44px; min-height: 44px; box-sizing: border-box;
      display: flex; align-items: center; justify-content: space-between;
      padding: 0 14px; border: none; border-radius: 11px; cursor: pointer;
      background: transparent; color: #5b3416; pointer-events: auto; touch-action: manipulation; -webkit-tap-highlight-color: transparent;
      font-weight: 800; font-size: 14px; line-height: 1;
    }
    .lang-menu button:hover { background: #ffe8d2; color: #5b3416; }
    .lang-menu button.active {
      background: linear-gradient(135deg,#f59e4c,#f96b11); color: #fff;
      box-shadow: 0 4px 14px rgba(249,107,17,.35);
    }
    :host-context(body.dark-mode) .lang-trigger { background: rgba(43,32,24,.92); color: #f3d9b8; }
    :host-context(body.dark-mode) .lang-caret { color: #f59e4c; }
    :host-context(body.dark-mode) .lang-menu { background: #2b2018; border-color: rgba(245,158,76,.4); }
    :host-context(body.dark-mode) .lang-menu button { color: #f3d9b8; }
    :host-context(body.dark-mode) .lang-menu button:hover { background: #3d2c1e; color: #f3d9b8; }
    :host-context(body.dark-mode) .lang-menu button.active { color: #fff; }
  `],
})
export class LanguageSwitcherComponent implements OnDestroy {
  open = false;
  private overlayHandle: OverlayScrollHandle | null = null;
  private historyEntry = false;
  private consumingHistory = false;
  langs: Lang[] = ['fr', 'en', 'es'];
  constructor(public language: LanguageService, private host: ElementRef<HTMLElement>, private overlayScroll: OverlayScrollService) {}
  toggle(event?: Event): void {
    event?.stopPropagation();
    if (this.open) this.close(true);
    else {
      this.overlayHandle = this.overlayScroll.acquire({
        opener: this.host.nativeElement.querySelector('.lang-trigger') as HTMLElement | null,
      });
      this.open = true;
      document.body.classList.add('cc-language-open');
      if (typeof window !== 'undefined' && !this.historyEntry) {
        window.history.pushState(
          { ...(window.history.state || {}), ccLanguageMenu: true },
          '',
          window.location.href,
        );
        this.historyEntry = true;
      }
    }
  }
  choose(lang: Lang, event?: Event): void {
    event?.stopPropagation();
    this.language.set(lang);
    this.close(true);
  }
  private close(restore: boolean, consumeHistory = true): void {
    if (!this.open) return;
    this.open = false;
    document.body.classList.remove('cc-language-open');
    this.overlayHandle?.release(restore);
    this.overlayHandle = null;
    if (consumeHistory && this.historyEntry && typeof window !== 'undefined') {
      this.historyEntry = false;
      this.consumingHistory = true;
      window.history.back();
    }
  }
  ngOnDestroy(): void {
    this.open = false;
    this.historyEntry = false;
    document.body.classList.remove('cc-language-open');
    this.overlayHandle?.release(false);
    this.overlayHandle = null;
  }
  @HostListener('window:popstate')
  onPopState(): void {
    if (this.consumingHistory) {
      this.consumingHistory = false;
      return;
    }
    if (!this.open) return;
    // Retour Android/geste : seul le menu langues se ferme.
    this.historyEntry = false;
    this.close(true, false);
  }
  @HostListener('document:click', ['$event'])
  onDocumentClick(event: Event): void {
    // Safari iOS : composedPath fiable même si la cible est un span/icône.
    const path = typeof event.composedPath === 'function' ? event.composedPath() : [];
    const inside = path.includes(this.host.nativeElement)
      || !!(event.target as HTMLElement)?.closest?.('app-language-switcher');
    if (this.open && !inside) this.close(false);
  }
  @HostListener('document:keydown.escape')
  onEscape(): void { if (this.open) this.close(true); }
}
