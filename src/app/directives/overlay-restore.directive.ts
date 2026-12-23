import { Directive, ElementRef, HostListener, OnDestroy } from '@angular/core';
import { OverlayScrollHandle, OverlayScrollService } from '../services/overlay-scroll/overlay-scroll.service';

/**
 * Pour les couches natives qui peuvent faire sauter la page sur mobile :
 * <select> (admin, formulaire recette) et <details> (panneau dépliable).
 *
 * Usage : <select appOverlayRestore>…</select>
 * La position est capturée au focus/ouverture et restaurée à la fermeture,
 * avec retour du focus sur le contrôle, sans verrouiller la page.
 */
@Directive({ selector: '[appOverlayRestore]' })
export class OverlayRestoreDirective implements OnDestroy {
  private handle: OverlayScrollHandle | null = null;

  constructor(private host: ElementRef<HTMLElement>, private overlayScroll: OverlayScrollService) {}

  @HostListener('focusin')
  onFocusIn(): void {
    if (!this.isDetails()) this.acquire();
  }

  @HostListener('focusout')
  onFocusOut(): void {
    if (!this.isDetails()) this.release(true);
  }

  @HostListener('click')
  onClick(): void {
    // <details> : capturer avant que le navigateur ne bascule l'état.
    if (this.isDetails() && !(this.host.nativeElement as HTMLDetailsElement).open) this.acquire();
  }

  @HostListener('toggle')
  onToggle(): void {
    if (this.isDetails() && !(this.host.nativeElement as HTMLDetailsElement).open) this.release(true);
  }

  ngOnDestroy(): void {
    this.release(false);
  }

  private isDetails(): boolean {
    return this.host.nativeElement.tagName.toLowerCase() === 'details';
  }

  private acquire(): void {
    if (!this.handle) {
      this.handle = this.overlayScroll.acquire({ opener: this.host.nativeElement });
    }
  }

  private release(restore: boolean): void {
    this.handle?.release(restore);
    this.handle = null;
  }
}
