import { Component, ElementRef, HostListener, OnDestroy, OnInit } from '@angular/core';
import { Lang, LanguageService } from '../../services/language/language.service';
import { OverlayScrollHandle, OverlayScrollService } from '../../services/overlay-scroll/overlay-scroll.service';

/* Arturo 2026-12-27 : écrou paramètres identique toutes sections
   (Android, iPhone Capacitor, ordinateur) : langues + clair/sombre.
   Menu déroulant indépendant en overlay.
   Bouton taille fixe, panneau position absolute : ouverture/fermeture
   ne déplace jamais la navigation ni aucun autre élément.
   Une seule langue active, contraste parfait clair et sombre. */
@Component({
  selector: 'app-language-switcher',
  template: `
    <div class="lang-switch notranslate" translate="no">
      <button type="button" class="lang-trigger settings-trigger" (click)="toggle($event)"
              [attr.aria-expanded]="open" aria-haspopup="menu"
              [attr.aria-label]="settingsLabel" [attr.title]="settingsLabel">
        <lucide-icon name="settings" aria-hidden="true"></lucide-icon>
      </button>
      <div class="lang-menu settings-menu" *ngIf="open" role="menu" [attr.aria-label]="settingsLabel">
        <p class="settings-title">{{ settingsLabel }}</p>
        <p class="settings-section">{{ languageLabel }}</p>
        <button type="button" *ngFor="let l of langs" role="menuitemradio"
                [class.active]="language.lang === l"
                [attr.aria-checked]="language.lang === l"
                (click)="choose(l, $event)">
          <span>{{ langName(l) }}</span>
          <span class="lang-check" *ngIf="language.lang === l" aria-hidden="true">✓</span>
        </button>
        <div class="settings-divider" aria-hidden="true"></div>
        <button type="button" class="settings-theme" role="menuitemcheckbox"
                [attr.aria-checked]="dark" (click)="toggleDark($event)">
          <lucide-icon [name]="dark ? 'sun' : 'moon'" aria-hidden="true"></lucide-icon>
          <span>{{ dark ? lightLabel : darkLabel }}</span>
          <span class="settings-switch" [class.on]="dark" aria-hidden="true"><span></span></span>
        </button>
      </div>
    </div>
  `,
  styles: [`
    :host { display: inline-flex; flex: 0 0 auto; position: relative; z-index: 10004; pointer-events: auto; overflow: visible; }
    .lang-switch { position: relative; width: 44px; height: 44px; flex: 0 0 44px; margin-left: auto; overflow: visible; }
    .lang-trigger {
      width: 44px; height: 44px; min-width: 44px; min-height: 44px; padding: 0; box-sizing: border-box;
      display: inline-flex; align-items: center; justify-content: center; gap: 4px;
      border-radius: 50%; border: 1.5px solid rgba(249,107,17,.65);
      background: rgba(255,248,238,.88); color: #5b3416;
      font-weight: 800; font-size: 13px; line-height: 1; cursor: pointer;
      backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px); pointer-events: auto; touch-action: manipulation; -webkit-tap-highlight-color: transparent;
    }
    .lang-caret { font-size: 10px; color: #b3540a; }
    .lang-menu {
      position: absolute; top: calc(100% + 8px); right: 0; z-index: 10005; pointer-events: auto;
      width: 224px; max-width: calc(100vw - 24px); padding: 6px; box-sizing: border-box;
      display: flex; flex-direction: column; gap: 4px;
      border-radius: 16px; border: 1px solid rgba(249,107,17,.35);
      background: #fff8ee; box-shadow: 0 18px 40px rgba(60,30,5,.28);
    }
    .lang-menu button {
      height: 44px; min-height: 44px; box-sizing: border-box;
      display: flex; align-items: center; justify-content: space-between; gap: 10px; text-align: left;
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
    .settings-trigger lucide-icon, .settings-trigger svg { width: 23px; height: 23px; display: block; }
    .settings-title { margin: 4px 14px 2px; font-size: 15px; font-weight: 900; color: #5b3416; }
    .settings-section { margin: 8px 14px 2px; font-size: 11px; font-weight: 900; letter-spacing: .08em; text-transform: uppercase; color: #b3540a; }
    .settings-divider { height: 1px; margin: 6px 8px; background: rgba(249,107,17,.3); }
    .settings-theme lucide-icon, .settings-theme svg { width: 20px; height: 20px; flex: 0 0 20px; }
    .settings-theme > span:nth-child(2) { flex: 1 1 auto; }
    .settings-switch { width: 42px; height: 24px; flex: 0 0 42px; border-radius: 999px; background: #e8d5bf; position: relative; }
    .settings-switch span { position: absolute; top: 3px; left: 3px; width: 18px; height: 18px; border-radius: 50%; background: #fff; box-shadow: 0 1px 4px rgba(60,30,5,.35); transition: left .18s ease; }
    .settings-switch.on { background: #f96b11; }
    .settings-switch.on span { left: 21px; }
    :host-context(body.dark-mode) .settings-title { color: #f3d9b8; }
    :host-context(body.dark-mode) .settings-section { color: #f59e4c; }
    :host-context(body.dark-mode) .settings-switch { background: #543d28; }

  `],
})
export class LanguageSwitcherComponent implements OnInit, OnDestroy {
  dark = false;
  private themeListener = (event: Event) => { this.dark = !!(event as CustomEvent).detail; };
  open = false;
  private overlayHandle: OverlayScrollHandle | null = null;
  private historyEntry = false;
  private consumingHistory = false;
  langs: Lang[] = ['fr', 'en', 'es'];
  constructor(public language: LanguageService, private host: ElementRef<HTMLElement>, private overlayScroll: OverlayScrollService) {}
  ngOnInit(): void {
    const saved = localStorage.getItem('chefcompass-dark');
    this.dark = saved === null ? document.body.classList.contains('dark-mode') : saved === '1';
    window.addEventListener('chefcompass-theme', this.themeListener);
  }
  get settingsLabel(): string { return this.language.lang === 'fr' ? 'Réglages' : this.language.lang === 'es' ? 'Ajustes' : 'Settings'; }
  get languageLabel(): string { return this.language.lang === 'fr' ? 'Langue' : this.language.lang === 'es' ? 'Idioma' : 'Language'; }
  get darkLabel(): string { return this.language.lang === 'fr' ? 'Mode sombre' : this.language.lang === 'es' ? 'Modo oscuro' : 'Dark mode'; }
  get lightLabel(): string { return this.language.lang === 'fr' ? 'Mode clair' : this.language.lang === 'es' ? 'Modo claro' : 'Light mode'; }
  langName(lang: Lang): string { return lang === 'fr' ? 'Français (FR)' : lang === 'es' ? 'Español (ES)' : 'English (EN)'; }
  toggleDark(event?: Event): void {
    event?.stopPropagation();
    this.dark = !this.dark;
    localStorage.setItem('chefcompass-dark', this.dark ? '1' : '0');
    document.body.classList.toggle('dark-mode', this.dark);
    window.dispatchEvent(new CustomEvent('chefcompass-theme', { detail: this.dark }));
  }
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
    window.removeEventListener('chefcompass-theme', this.themeListener);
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
