import { Injectable } from '@angular/core';
import { BsModalRef, BsModalService } from 'ngx-bootstrap/modal';
import { take } from 'rxjs/operators';
import { LoginModalComponent } from '../../component/login-modal/login-modal.component';
import { OverlayScrollService } from '../overlay-scroll/overlay-scroll.service';

type LoginInitialState = Partial<LoginModalComponent>;

/**
 * Ouvre login/inscription/mot de passe oublié sans perdre la place.
 * La restauration scroll/focus est déléguée à OverlayScrollService,
 * partagé par toutes les modales, sheets, drawers et menus du site.
 */
@Injectable({ providedIn: 'root' })
export class LoginModalService {
  constructor(
    private modalService: BsModalService,
    private overlayScroll: OverlayScrollService,
  ) {}

  open(initialState: LoginInitialState = {}, opener?: HTMLElement | null): BsModalRef<LoginModalComponent> {
    const handle = this.overlayScroll.acquire({ lockPage: true, opener });
    const ref = this.modalService.show(LoginModalComponent, {
      initialState,
      backdrop: true,
      keyboard: true,
      ignoreBackdropClick: false,
      // Évite que ngx-bootstrap focalise son conteneur en fin de document,
      // ce qui envoyait l'utilisateur près du footer à la fermeture.
      focus: false,
    });

    let released = false;
    const release = () => {
      if (released) return;
      released = true;
      handle.release(true);
    };
    if (ref.onHidden) ref.onHidden.pipe(take(1)).subscribe(release);
    else if (ref.onHide) ref.onHide.pipe(take(1)).subscribe(release);
    return ref;
  }
}
