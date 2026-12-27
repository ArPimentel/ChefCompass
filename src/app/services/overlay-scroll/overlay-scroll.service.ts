import { Inject, Injectable } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { MatDialog, MatDialogConfig, MatDialogRef } from '@angular/material/dialog';
import { ComponentType } from '@angular/cdk/portal';
import { take } from 'rxjs/operators';

export interface OverlayScrollOptions {
  /** true pour modale/sheet/drawer ; false pour menu/filtres/langues. */
  lockPage?: boolean;
  /** Bouton à refocaliser. Par défaut : élément actif à l'ouverture. */
  opener?: HTMLElement | null;
}

export interface OverlayScrollHandle {
  /**
   * Ferme la couche. restore=false quand la fermeture déclenche une
   * navigation ou supprime le contenu (on ne lutte pas contre le routeur).
   */
  release(restore?: boolean): void;
}

interface OverlayEntry {
  id: number;
  lockPage: boolean;
  released: boolean;
}

interface CapturedPageState {
  x: number;
  y: number;
  opener: HTMLElement | null;
  bodyStyles: Record<string, string>;
  htmlOverflow: string;
  htmlScrollBehavior: string;
  locked: boolean;
}

/**
 * Restauration scroll/focus partagée par toutes les couches du site :
 * login/inscription, partage, filtres, langues, profil, admin,
 * confirmations, dialogues Material et futurs drawers/menus.
 *
 * Règle produit : ouvrir puis fermer une couche ne doit jamais envoyer
 * l'utilisateur en bas de page. On capture scrollX/scrollY + le bouton
 * déclencheur avant l'ouverture. Les couches modales figent le body à
 * cette position ; les menus légers ne figent rien mais restaurent quand
 * même la position exacte à la fermeture explicite.
 *
 * Les couches peuvent s'empiler (ex. guest-gate profil -> login) : seule
 * la première capture compte, et la restauration n'a lieu qu'après la
 * fermeture de la dernière couche.
 */
@Injectable({ providedIn: 'root' })
export class OverlayScrollService {
  private nextId = 1;
  private entries: OverlayEntry[] = [];
  private captured: CapturedPageState | null = null;

  constructor(
    @Inject(DOCUMENT) private document: Document,
    private dialog: MatDialog,
  ) {}

  acquire(options: OverlayScrollOptions = {}): OverlayScrollHandle {
    const entry: OverlayEntry = {
      id: this.nextId++,
      lockPage: !!options.lockPage,
      released: false,
    };

    if (!this.captured) this.captured = this.capture(options.opener);
    this.entries.push(entry);
    this.syncAnimationPause();
    if (entry.lockPage) this.lockPage();

    return {
      release: (restore = true) => this.release(entry, restore),
    };
  }

  /**
   * Dialogue Material (confirmation/succès/erreur) avec la même règle :
   * pas de focus automatique qui fait défiler, retour exact à la fermeture.
   */
  openDialog<T, D = unknown, R = unknown>(
    component: ComponentType<T>,
    config: MatDialogConfig<D> = {},
    options: OverlayScrollOptions = {},
  ): MatDialogRef<T, R> {
    const handle = this.acquire({ lockPage: true, ...options });
    const ref = this.dialog.open<T, D, R>(component, {
      ...config,
      autoFocus: false,
      restoreFocus: false,
    });
    ref.afterClosed().pipe(take(1)).subscribe(() => handle.release(true));
    return ref;
  }

  private release(entry: OverlayEntry, restore: boolean): void {
    if (entry.released) return;
    entry.released = true;
    this.entries = this.entries.filter((item) => item.id !== entry.id);
    this.syncAnimationPause();
    if (this.entries.length > 0) return;

    const captured = this.captured;
    this.captured = null;
    if (!captured) return;
    this.unlockPage(captured);
    if (restore) this.restoreScrollAndFocus(captured);
  }

  /**
   * Modale/fenêtre flottante ouverte : animations d'arrière-plan figées
   * sur leur frame courante (CSS via body.cc-overlay-open, anime.js via
   * l'événement), reprise fluide à la fermeture de la DERNIÈRE couche,
   * sans réinitialisation. Desktop, mobile et tablette.
   */
  private syncAnimationPause(): void {
    const open = this.entries.length > 0;
    if (this.document.body.classList.contains('cc-overlay-open') === open) return;
    this.document.body.classList.toggle('cc-overlay-open', open);
    this.document.defaultView?.dispatchEvent(
      new CustomEvent('cc-overlay-state', { detail: { open } }),
    );
  }

  private capture(opener?: HTMLElement | null): CapturedPageState {
    const win = this.document.defaultView;
    const html = this.document.documentElement;
    const body = this.document.body;
    const active = this.document.activeElement;
    return {
      x: win?.scrollX || html.scrollLeft || 0,
      y: win?.scrollY || html.scrollTop || 0,
      opener: opener !== undefined
        ? opener
        : active instanceof HTMLElement && active !== body ? active : null,
      bodyStyles: {
        position: body.style.position,
        top: body.style.top,
        left: body.style.left,
        right: body.style.right,
        width: body.style.width,
        overflow: body.style.overflow,
        paddingRight: body.style.paddingRight,
      },
      htmlOverflow: html.style.overflow,
      htmlScrollBehavior: html.style.scrollBehavior,
      locked: false,
    };
  }

  private lockPage(): void {
    const captured = this.captured;
    if (!captured || captured.locked) return;
    captured.locked = true;

    const win = this.document.defaultView;
    const html = this.document.documentElement;
    const body = this.document.body;
    const scrollbarWidth = win ? Math.max(0, win.innerWidth - html.clientWidth) : 0;

    body.style.position = 'fixed';
    body.style.top = `-${captured.y}px`;
    body.style.left = `-${captured.x}px`;
    body.style.right = '0';
    body.style.width = '100%';
    body.style.overflow = 'hidden';
    if (scrollbarWidth > 0) body.style.paddingRight = `${scrollbarWidth}px`;
    html.style.overflow = 'hidden';
    html.style.scrollBehavior = 'auto';
  }

  private unlockPage(captured: CapturedPageState): void {
    if (!captured.locked) return;
    const body = this.document.body;
    const html = this.document.documentElement;
    Object.entries(captured.bodyStyles).forEach(([property, value]) => {
      (body.style as any)[property] = value;
    });
    html.style.overflow = captured.htmlOverflow;
    html.style.scrollBehavior = captured.htmlScrollBehavior;
  }

  private restoreScrollAndFocus(captured: CapturedPageState): void {
    const win = this.document.defaultView;
    if (!win) return;
    const html = this.document.documentElement;
    html.style.scrollBehavior = 'auto';
    const restore = () => {
      // 'instant' + scroll-behavior:auto : sinon le CSS smooth du site
      // anime le retour et l'utilisateur voit la page défiler.
      win.scrollTo({ left: captured.x, top: captured.y, behavior: 'instant' as ScrollBehavior });
      if (captured.opener?.isConnected) {
        try {
          captured.opener.focus({ preventScroll: true });
        } catch {
          captured.opener.focus();
        }
        // Mobile : certains navigateurs recentrent malgré preventScroll.
        win.scrollTo({ left: captured.x, top: captured.y, behavior: 'instant' as ScrollBehavior });
      }
    };
    restore();
    win.requestAnimationFrame(restore);
    let cancelled = false;
    const cancel = () => { cancelled = true; };
    const gestures = ["wheel", "touchstart", "keydown", "pointerdown"] as const;
    gestures.forEach((g) =>
      win.addEventListener(g, cancel, { once: true, passive: true }));
    [50,150,300,600,1000,1500,2500,4000].forEach((delay) => win.setTimeout(() => {
      if (!cancelled) restore();
      html.style.scrollBehavior = captured.htmlScrollBehavior;
    }, delay));
  }
}
