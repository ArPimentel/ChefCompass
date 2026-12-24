import { AfterViewInit, Directive, DoCheck, ElementRef, OnDestroy } from '@angular/core';
import { LanguageService } from '../services/language/language.service';

/**
 * Bouton × d'effacement dans chaque champ saisissable du site
 * (texte, e-mail, mot de passe, recherche, nombre, URL, textarea).
 * Appliquée automatiquement par sélecteur : aucun template à modifier.
 * Opt-out ponctuel : data-no-clear (ex. recherche navbar qui a déjà son ×).
 */
@Directive({
  selector:
    'input[type="text"]:not([data-no-clear]), input[type="email"]:not([data-no-clear]), ' +
    'input[type="password"]:not([data-no-clear]), input[type="search"]:not([data-no-clear]), ' +
    'input[type="url"]:not([data-no-clear]), input[type="tel"]:not([data-no-clear]), ' +
    'input[type="number"]:not([data-no-clear]), input:not([type]):not([data-no-clear]), ' +
    'textarea:not([data-no-clear])',
})
export class ClearFieldDirective implements AfterViewInit, DoCheck, OnDestroy {
  private button: HTMLButtonElement | null = null;
  private originalPaddingRight = '';
  private lastState = '';
  private resizeObserver: ResizeObserver | null = null;
  private readonly onInput = (): void => this.sync(true);
  private readonly onResize = (): void => this.sync(true);

  constructor(
    private host: ElementRef<HTMLInputElement | HTMLTextAreaElement>,
    private language: LanguageService,
  ) {}

  ngAfterViewInit(): void {
    const field = this.host.nativeElement;
    const parent = field.parentElement;
    if (!parent) return;
    if (getComputedStyle(parent).position === 'static') parent.style.position = 'relative';
    this.originalPaddingRight = field.style.paddingRight;

    const button = document.createElement('button');
    button.type = 'button'; // jamais de soumission de formulaire
    button.className = 'cc-clear-field';
    button.textContent = '×';
    button.tabIndex = -1;
    button.setAttribute('aria-hidden', 'false');
    button.addEventListener('mousedown', (event) => event.preventDefault()); // garde le focus
    button.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      this.clear();
    });
    parent.insertBefore(button, field.nextSibling);
    this.button = button;

    field.addEventListener('input', this.onInput);
    window.addEventListener('resize', this.onResize);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.sync(true));
      this.resizeObserver.observe(field);
    }
    this.sync(true);
  }

  ngDoCheck(): void {
    // Valeur posée par ngModel/formControl sans événement input.
    this.sync(false);
  }

  ngOnDestroy(): void {
    const field = this.host.nativeElement;
    field.removeEventListener('input', this.onInput);
    window.removeEventListener('resize', this.onResize);
    this.resizeObserver?.disconnect();
    this.button?.remove();
    this.button = null;
  }

  private clear(): void {
    const field = this.host.nativeElement;
    if (!field.value || field.disabled || (field as HTMLInputElement).readOnly) return;
    field.value = '';
    field.dispatchEvent(new Event('input', { bubbles: true }));
    field.dispatchEvent(new Event('change', { bubbles: true }));
    field.focus();
    this.sync(true);
  }

  private sync(force: boolean): void {
    const field = this.host.nativeElement;
    const button = this.button;
    if (!button || !field.isConnected) return;
    const visible = !!field.value && !field.disabled && !(field as HTMLInputElement).readOnly;
    // L'œil mot de passe occupe déjà la droite : le × se place à sa gauche.
    const eye = field.parentElement?.querySelector(':scope > .password-eye');
    const extraRight = eye ? 48 : 0;
    const state = [
      visible, field.offsetLeft, field.offsetTop, field.offsetWidth, field.offsetHeight,
      extraRight, this.language.lang,
    ].join('|');
    if (!force && state === this.lastState) return;
    this.lastState = state;

    button.style.display = visible ? 'flex' : 'none';
    field.style.paddingRight = visible
      ? `${48 + extraRight}px`
      : this.originalPaddingRight;
    if (!visible) return;

    const label = this.language.t('Clear field');
    button.setAttribute('aria-label', label);
    button.title = label;
    const isTextarea = field.tagName === 'TEXTAREA';
    button.style.left = `${field.offsetLeft + field.offsetWidth - 44 - extraRight}px`;
    button.style.top = `${field.offsetTop + (isTextarea ? 2 : Math.max(0, (field.offsetHeight - 44) / 2))}px`;
  }
}
