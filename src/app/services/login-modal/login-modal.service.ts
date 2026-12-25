import { Injectable } from '@angular/core';
import { BsModalRef, BsModalService } from 'ngx-bootstrap/modal';
import { take } from 'rxjs/operators';
import { LoginModalComponent } from '../../component/login-modal/login-modal.component';
import { OverlayScrollService } from '../overlay-scroll/overlay-scroll.service';
import { Router, NavigationStart } from '@angular/router';
import { filter } from 'rxjs/operators';

type LoginInitialState = Partial<LoginModalComponent>;

/**
 * Ouvre login/inscription/mot de passe oublié sans perdre la place.
 * La restauration scroll/focus est déléguée à OverlayScrollService,
 * partagé par toutes les modales, sheets, drawers et menus du site.
 */
@Injectable({ providedIn: 'root' })
export class LoginModalService {
  private currentRef: BsModalRef<LoginModalComponent> | null = null;

  constructor(
    private modalService: BsModalService,
    private overlayScroll: OverlayScrollService,
    router: Router,
  ) {
    // Changement de section = modale fermée, jamais de chevauchement
    // résiduel sur la nouvelle page (bug vidéo 2026-12-25).
    router.events.pipe(filter((e) => e instanceof NavigationStart)).subscribe(() => this.close());
  }

  open(initialState: LoginInitialState = {}, opener?: HTMLElement | null): BsModalRef<LoginModalComponent> {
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

    this.currentRef = ref;
    let released = false;
    const release = () => {
      if (released) return;
      released = true;
      if (this.currentRef === ref) this.currentRef = null;
      document.body.classList.remove('login-modal-open');
      handle.release(true);
    };
    // Restauration scroll/focus dès le début de la fermeture (onHide),
    // pas après une éventuelle animation : release est idempotent.
    if (ref.onHide) ref.onHide.pipe(take(1)).subscribe(release);
    if (ref.onHidden) ref.onHidden.pipe(take(1)).subscribe(release);
    return ref;
  }

  get isOpen(): boolean { return !!this.currentRef; }

  /** Ferme la connexion si elle est ouverte (tap nav basse mobile). */
  close(): void {
    const ref = this.currentRef;
    this.currentRef = null;
    if (ref) ref.hide();
  }
}
