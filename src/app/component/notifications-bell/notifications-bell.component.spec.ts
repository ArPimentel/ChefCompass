import { ElementRef } from '@angular/core';
import { fakeAsync, tick } from '@angular/core/testing';
import { Router } from '@angular/router';
import { ApiService } from '../../services/api/api.service';
import { AuthUserService } from '../../services/auth-user/auth-user.service';
import { ConverterRecipesService } from '../../services/converter/converter-recipes.service';
import { LanguageService } from '../../services/language/language.service';
import { LoginModalService } from '../../services/login-modal/login-modal.service';
import { NotificationsBellComponent } from './notifications-bell.component';

describe('NotificationsBellComponent — page plein écran', () => {
  function make(): NotificationsBellComponent {
    return new NotificationsBellComponent(
      { currentUser: null } as unknown as ApiService,
      { isLoggedIn: () => true } as unknown as AuthUserService,
      { lang: 'fr', t: (s: string) => s } as unknown as LanguageService,
      { open: () => undefined } as unknown as LoginModalService,
      { navigate: () => Promise.resolve(true) } as unknown as Router,
      { nativeElement: document.createElement('div') } as ElementRef<HTMLElement>,
      { getFormattedRecipeName: (s: string) => s } as unknown as ConverterRecipesService,
    );
  }
  const touch = (x: number, y: number): TouchEvent =>
    ({ changedTouches: [{ clientX: x, clientY: y }] } as unknown as TouchEvent);

  it('ferme en bascule latérale : closing puis disparition après 300 ms', fakeAsync(() => {
    const cmp = make();
    cmp.open = true;
    cmp.close();
    expect(cmp.closing).toBeTrue();
    expect(cmp.open).toBeTrue();
    tick(300);
    expect(cmp.open).toBeFalse();
    expect(cmp.closing).toBeFalse();
  }));

  it('balayage franc vers la droite = retour', fakeAsync(() => {
    const cmp = make();
    cmp.open = true;
    cmp.onTouchStart(touch(40, 300));
    cmp.onTouchEnd(touch(220, 320));
    expect(cmp.closing).toBeTrue();
    tick(300);
    expect(cmp.open).toBeFalse();
  }));

  it('scroll vertical ou petit geste ne ferme pas la page', () => {
    const cmp = make();
    cmp.open = true;
    cmp.onTouchStart(touch(200, 200));
    cmp.onTouchEnd(touch(230, 520));
    expect(cmp.closing).toBeFalse();
    cmp.onTouchStart(touch(200, 200));
    cmp.onTouchEnd(touch(250, 205));
    expect(cmp.closing).toBeFalse();
    expect(cmp.open).toBeTrue();
  });
});
