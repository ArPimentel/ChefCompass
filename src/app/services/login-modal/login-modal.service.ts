import { Injectable } from '@angular/core';
import { BsModalRef, BsModalService } from 'ngx-bootstrap/modal';
import { take } from 'rxjs/operators';
import { LoginModalComponent } from '../../component/login-modal/login-modal.component';
import { OverlayScrollService } from '../overlay-scroll/overlay-scroll.service';
import { Router, NavigationStart } from '@angular/router';
import { filter } from 'rxjs/operators';

type LoginInitialState = Partial<LoginModalComponent>;

export interface LoginModalOptions {
  /**
   * Entrée d'historique de la modale, pour que le retour Android/geste
   * ferme la connexion au lieu de naviguer sous elle. `replace` reprend
   * l'entrée d'une modale précédente (partage invité) : une seule entrée
   * modale au total, un seul retour pour revenir à la page.
   */
  history?: 'push' | 'replace';
  /** Appelé une fois, après fermeture, si une vraie session s'est ouverte. */
  onAuthenticated?: () => void;
}

interface ActiveLogin {
  ref: BsModalRef<LoginModalComponent>;
  historyId: string | null;
  onAuthenticated?: () => void;
  closedBy: 'pop' | 'navigation' | null;
}

/**
 * Ouvre login/inscription/mot de passe oublié sans perdre la place.
 * La restauration scroll/focus est déléguée à OverlayScrollService,
 * partagé par toutes les modales, sheets, drawers et menus du site.
 */
@Injectable({ providedIn: 'root' })
export class LoginModalService {
  private currentRef: BsModalRef<LoginModalComponent> | null = null;
  private active: ActiveLogin | null = null;
  private historyCounter = 0;
  private ignoreNextPop = false;
  private afterHistory: (() => void) | null = null;

  constructor(
    private modalService: BsModalService,
    private overlayScroll: OverlayScrollService,
    router: Router,
  ) {
    // Changement de section = modale fermée, jamais de chevauchement
    // résiduel sur la nouvelle page (bug vidéo 2026-12-25).
    router.events.pipe(filter((e) => e instanceof NavigationStart)).subscribe(() => this.closeForNavigation());
    window.addEventListener('popstate', (event) => {
      if (this.ignoreNextPop) {
        // Notre propre history.back() de fermeture (croix/Échap/fond) :
        // l'entrée modale est consommée, on peut enchaîner l'intention
        // éventuelle (rouvrir le partage après connexion).
        this.ignoreNextPop = false;
        const after = this.afterHistory;
        this.afterHistory = null;
        // Après la fin du dispatch popstate : sinon ShareService, qui
        // écoute le même événement, prendrait la réouverture du partage
        // pour un retour Android et le refermerait aussitôt.
        if (after) setTimeout(after, 0);
        return;
      }
      const stateId = (event.state as any)?.ccLoginModal as string | undefined;
      if (this.active?.historyId && stateId !== this.active.historyId) {
        // Retour Android/geste depuis la connexion : fermer la modale,
        // rester sur la page (Recettes), ne rien rouvrir.
        this.active.closedBy = 'pop';
        const ref = this.currentRef;
        this.currentRef = null;
        ref?.hide();
      } else if (!this.active && stateId) {
        // Entrée connexion périmée (fermée par navigation, puis retour) :
        // la sauter, aucun piège d'historique.
        window.history.back();
      }
    });
  }

  open(initialState: LoginInitialState = {}, opener?: HTMLElement | null, options: LoginModalOptions = {}): BsModalRef<LoginModalComponent> {
    const handle = this.overlayScroll.acquire({ lockPage: true, opener });
    // Connexion mobile : la nav basse reste visible et touchable
    // au-dessus de la modale (une seule barre, jamais de doublon) ;
    // toucher une section ferme la connexion puis navigue.
    document.body.classList.add('login-modal-open');

    let ref: BsModalRef<LoginModalComponent>;
    try {
      ref = this.modalService.show(LoginModalComponent, {
        initialState,
        backdrop: true,
        keyboard: true,
        ignoreBackdropClick: false,
        // Fermeture immédiate au tap (Arturo 2026-12-23) : sans animation
        // fade ngx-bootstrap, hide() retire la modale tout de suite au lieu
        // d'attendre la fin de transition (galère sur Android + reCAPTCHA).
        animated: false,
        // Évite que ngx-bootstrap focalise son conteneur en fin de document,
        // ce qui envoyait l'utilisateur près du footer à la fermeture.
        focus: false,
      });
    } catch (error) {
      document.body.classList.remove('login-modal-open');
      handle.release(false);
      throw error;
    }

    let historyId: string | null = null;
    if (options.history) {
      historyId = `login-${++this.historyCounter}`;
      const { ccShareSheet, ccLoginModal, ...rest } = (window.history.state || {}) as Record<string, unknown>;
      const state = { ...rest, ccLoginModal: historyId };
      if (options.history === 'replace') window.history.replaceState(state, '', window.location.href);
      else window.history.pushState(state, '', window.location.href);
    }

    const active: ActiveLogin = { ref, historyId, onAuthenticated: options.onAuthenticated, closedBy: null };
    this.active = active;
    this.currentRef = ref;
    let released = false;
    const release = () => {
      if (released) return;
      released = true;
      if (this.currentRef === ref) this.currentRef = null;
      if (this.active === active) this.active = null;
      document.body.classList.remove('login-modal-open');
      handle.release(true);

      const authenticated = !!(ref.content as LoginModalComponent | undefined)?.authenticated;
      const resume = authenticated && active.closedBy !== 'navigation' ? active.onAuthenticated : undefined;
      if (active.closedBy === 'pop') {
        // Déjà revenu sur la page par le retour Android : rien à consommer.
        if (resume) setTimeout(resume, 0);
        return;
      }
      if (active.closedBy === 'navigation') return;
      if (active.historyId && (window.history.state as any)?.ccLoginModal === active.historyId) {
        // Croix/Échap/fond/fermeture après connexion : consommer notre
        // entrée pour que le retour suivant ne retombe pas sur la modale.
        this.ignoreNextPop = true;
        this.afterHistory = resume || null;
        window.history.back();
        // Filet : si le popstate ne vient pas, ne pas bloquer l'intention.
        setTimeout(() => {
          if (this.ignoreNextPop) {
            this.ignoreNextPop = false;
            const after = this.afterHistory;
            this.afterHistory = null;
            after?.();
          }
        }, 400);
      } else if (resume) {
        setTimeout(resume, 0);
      }
    };
    // Restauration scroll/focus dès le début de la fermeture (onHide),
    // pas après une éventuelle animation : release est idempotent.
    if (ref.onHide) ref.onHide.pipe(take(1)).subscribe(release);
    if (ref.onHidden) ref.onHidden.pipe(take(1)).subscribe(release);
    return ref;
  }

  get isOpen(): boolean { return !!this.currentRef; }

  /** Ferme la connexion (retoucher « Se connecter » = croix/retour). */
  close(): void {
    const ref = this.currentRef;
    this.currentRef = null;
    if (ref) ref.hide();
  }

  /**
   * Ferme parce qu'on navigue vers une section : la nouvelle route
   * pousse sa propre entrée, on ne consomme pas l'entrée modale ici
   * (le popstate la sautera si un retour retombe dessus).
   */
  closeForNavigation(): void {
    if (this.active && !this.active.closedBy) this.active.closedBy = 'navigation';
    const ref = this.currentRef;
    this.currentRef = null;
    if (ref) ref.hide();
  }
}
