import { Component, ElementRef, EventEmitter, HostListener, Input, OnDestroy, Output } from '@angular/core';

export interface FilterSelectOption {
  value: string;
  label: string;
}

/* Sélecteur de filtre Chefs' Compass : remplace le menu natif gris
   du téléphone par une liste beige/orange/brun, tactile et clavier.
   Le retour Android ferme d'abord cette liste, puis le panneau filtres. */
@Component({
  selector: 'app-filter-select',
  template: `
    <div class="cc-select" [class.cc-select--open]="open">
      <button type="button" class="cc-select__trigger" (click)="toggle()"
        [attr.aria-expanded]="open" aria-haspopup="listbox"
        [attr.aria-label]="(label | tr) + ' : ' + (currentLabel | tr)">
        <span class="cc-select__text">
          <small>{{ label | tr }}</small>
          <strong>{{ currentLabel | tr }}</strong>
        </span>
        <span class="cc-select__chevron" aria-hidden="true">⌄</span>
      </button>
      <div class="cc-select__list" *ngIf="open" role="listbox" [attr.aria-label]="label | tr" [attr.aria-multiselectable]="multiple">
        <button type="button" class="cc-select__option" role="option"
          [class.is-selected]="!selectedValues.length"
          [attr.aria-selected]="!selectedValues.length"
          (click)="choose('')">
          <span>{{ 'All' | tr }}</span>
          <span class="cc-select__check" *ngIf="!selectedValues.length" aria-hidden="true">✓</span>
        </button>
        <button type="button" class="cc-select__option" role="option"
          *ngFor="let option of options; let i = index; trackBy: trackOption"
          [class.is-selected]="isSelected(option.value)"
          [class.is-active]="activeIndex === i"
          [attr.aria-selected]="isSelected(option.value)"
          (mouseenter)="activeIndex = i"
          (click)="choose(option.value)">
          <span>{{ option.label | tr }}</span>
          <span class="cc-select__check" *ngIf="isSelected(option.value)" aria-hidden="true">✓</span>
        </button>
      </div>
    </div>
  `,
  styles: [`
    :host { display:block; min-width:0; }
    .cc-select { position:relative; min-width:0; }
    .cc-select__trigger {
      width:100%; min-height:56px; box-sizing:border-box;
      display:flex; align-items:center; justify-content:space-between; gap:12px;
      padding:8px 14px; text-align:left; cursor:pointer;
      border:1.5px solid #b9824f; border-radius:14px;
      background:#fffdf8; color:#3a2415;
      font:inherit; touch-action:manipulation; -webkit-tap-highlight-color:transparent;
    }
    .cc-select__trigger:focus-visible, .cc-select__option:focus-visible {
      outline:3px solid rgba(249,107,17,.45); outline-offset:2px;
    }
    .cc-select--open .cc-select__trigger { border-color:#c6530a; border-bottom-left-radius:0; border-bottom-right-radius:0; }
    .cc-select__text { min-width:0; display:flex; flex-direction:column; gap:2px; }
    .cc-select__text small { color:#8a5a34; font-size:12px; font-weight:700; line-height:1.15; }
    .cc-select__text strong { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-size:16px; line-height:1.2; }
    .cc-select__chevron { flex:0 0 auto; color:#b84a06; font-size:22px; font-weight:800; line-height:1; transition:transform .18s ease; }
    .cc-select--open .cc-select__chevron { transform:rotate(180deg); }
    .cc-select__list {
      max-height:min(264px, 42dvh); overflow-y:auto; overflow-x:hidden; overscroll-behavior:contain;
      padding:6px; box-sizing:border-box;
      border:1.5px solid #c6530a; border-top:0; border-radius:0 0 14px 14px;
      background:#fff6ea; box-shadow:0 14px 28px rgba(58,42,32,.16); touch-action:pan-y;
    }
    .cc-select__option {
      width:100%; min-height:48px; box-sizing:border-box;
      display:flex; align-items:center; justify-content:space-between; gap:12px;
      padding:10px 12px; text-align:left; cursor:pointer;
      border:0; border-radius:10px; background:transparent; color:#3a2415;
      font:inherit; font-size:16px; line-height:1.25; overflow-wrap:anywhere;
      touch-action:pan-y; -webkit-tap-highlight-color:transparent;
    }
    .cc-select__option:hover, .cc-select__option.is-active { background:#ffe8d2; }
    .cc-select__option.is-selected { background:#b84a06; color:#fff; font-weight:800; }
    .cc-select__check { flex:0 0 auto; font-weight:900; }
    :host-context(body.dark-mode) .cc-select__trigger {
      background:#2b1a12; color:#f7e8d5; border-color:#8a6547;
    }
    :host-context(body.dark-mode) .cc-select__text small { color:#d9a86f; }
    :host-context(body.dark-mode) .cc-select__chevron { color:#ffab73; }
    :host-context(body.dark-mode) .cc-select__list {
      background:#241b15; border-color:#ffab73; box-shadow:0 14px 28px rgba(0,0,0,.35);
    }
    :host-context(body.dark-mode) .cc-select__option { color:#f7e8d5; }
    :host-context(body.dark-mode) .cc-select__option:hover,
    :host-context(body.dark-mode) .cc-select__option.is-active { background:#3a2a1e; }
    :host-context(body.dark-mode) .cc-select__option.is-selected { background:#b84a06; color:#fff; }
    @media (prefers-reduced-motion: reduce) { .cc-select__chevron { transition:none; } }
  `],
})
export class FilterSelectComponent implements OnDestroy {
  @Input() label = '';
  @Input() value = '';
  @Input() selectedValues: string[] = [];
  @Input() multiple = false;
  @Input() options: FilterSelectOption[] = [];
  @Output() valueChange = new EventEmitter<string>();
  @Output() openChange = new EventEmitter<boolean>();

  open = false;
  activeIndex = -1;
  private historyEntry = false;
  private consumingHistory = false;

  constructor(private host: ElementRef<HTMLElement>) {}

  get currentLabel(): string {
    const values = this.selectedValues.length ? this.selectedValues : (this.value ? [this.value] : []);
    if (!values.length) return 'All';
    const first = this.options.find((option) => option.value === values[0])?.label || values[0];
    return values.length > 1 ? first + ' +' + (values.length - 1) : first;
  }

  isSelected(value: string): boolean {
    return this.selectedValues.length ? this.selectedValues.includes(value) : this.value === value;
  }

  toggle(): void {
    if (this.open) this.close(true);
    else this.openList();
  }

  choose(value: string): void {
    this.valueChange.emit(value);
    // Multi-choix : garder la liste ouverte pour enchaîner les taps.
    // Le retour, le déclencheur ou un tap extérieur la ferment.
    if (!this.multiple) this.close(true);
  }

  // Les options dynamiques sont recréées à chaque détection de
  // changement : sans trackBy, le bouton touché disparaît entre
  // pointerup et click, donc certains taps ne sélectionnent rien.
  trackOption(_index: number, option: FilterSelectOption): string {
    return option.value;
  }

  private openList(): void {
    this.open = true;
    this.activeIndex = this.options.findIndex((option) => this.isSelected(option.value));
    if (typeof window !== 'undefined' && !this.historyEntry) {
      window.history[(window.history.state as any)?.ccFilterSelect ? 'replaceState' : 'pushState'](
        { ...(window.history.state || {}), ccFilterSelect: this.label },
        '',
        window.location.href,
      );
      this.historyEntry = true;
    }
    this.openChange.emit(true);
    setTimeout(() => {
      const selected = this.host.nativeElement.querySelector<HTMLElement>('.cc-select__option.is-selected');
      selected?.focus({ preventScroll: true });
      selected?.scrollIntoView({ block: 'nearest' });
    });
  }

  private close(restoreFocus: boolean, consumeHistory = true): void {
    if (!this.open) return;
    this.open = false;
    this.openChange.emit(false);
    if (this.historyEntry && consumeHistory && typeof window !== 'undefined') {
      this.historyEntry = false;
      this.consumingHistory = true;
      window.history.back();
    }
    if (restoreFocus) {
      this.host.nativeElement.querySelector<HTMLElement>('.cc-select__trigger')?.focus({ preventScroll: true });
    }
  }

  ngOnDestroy(): void {
    this.open = false;
  }

  @HostListener('window:popstate')
  onPopState(): void {
    if (this.consumingHistory) {
      this.consumingHistory = false;
      return;
    }
    if (!this.open) return;
    // Retour Android/geste : seule la liste se ferme, le panneau reste.
    this.historyEntry = false;
    this.open = false;
    this.openChange.emit(false);
    this.host.nativeElement.querySelector<HTMLElement>('.cc-select__trigger')?.focus({ preventScroll: true });
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: Event): void {
    const t = event.target as HTMLElement; if (this.open && !this.host.nativeElement.contains(t)) this.close(false, !t.closest?.('app-filter-select')); if (t.closest?.('app-filter-select')) this.historyEntry = false;
  }

  @HostListener('keydown', ['$event'])
  onKeydown(event: KeyboardEvent): void {
    if (!this.open) {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        this.openList();
      }
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      this.close(true);
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const delta = event.key === 'ArrowDown' ? 1 : -1;
      const count = this.options.length + 1;
      const current = this.activeIndex + 1;
      const next = (current + delta + count) % count;
      this.activeIndex = next - 1;
      const buttons = this.host.nativeElement.querySelectorAll<HTMLElement>('.cc-select__option');
      buttons[next]?.focus({ preventScroll: true });
      buttons[next]?.scrollIntoView({ block: 'nearest' });
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      const buttons = this.host.nativeElement.querySelectorAll<HTMLElement>('.cc-select__option');
      const index = event.key === 'Home' ? 0 : buttons.length - 1;
      this.activeIndex = index - 1;
      buttons[index]?.focus({ preventScroll: true });
    }
  }
}
