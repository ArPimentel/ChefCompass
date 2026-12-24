import { EventEmitter } from '@angular/core';
import { MyProfileComponent } from './my-profile.component';

describe('MyProfileComponent reconnexion', () => {
  it('page invitée puis connexion autre compte : profil chargé sans refresh', async () => {
    const loginSuccessEvent = new EventEmitter<string>();
    const sessionEndedEvent = new EventEmitter<void>();
    let loggedIn = false;
    const profile = {
      id: 'u2', email: 'autre@exemple.fr', firstName: 'Autre', lastName: 'Chef',
      role: 'user', moderationStatus: 'approved', bio: 'Une description suffisamment longue pour le profil.',
      specialties: ['Cuisine maison'], photo: null, hasPassword: true,
    };
    const api: any = {
      hasToken: false,
      currentUser: null,
      session: async () => ({ user: profile }),
      profile: async () => profile,
      blockedUsers: async () => [],
      sessions: async () => ({ sessions: [] }),
      myRecipes: async () => [],
      updateSessionUser: () => profile,
    };
    const auth: any = {
      loginSuccessEvent, sessionEndedEvent,
      isLoggedIn: () => loggedIn,
    };
    const component = new MyProfileComponent(
      api, { open: () => {} } as any, auth,
      { navigate: async () => true } as any, { lang: 'fr' } as any, {} as any
    );

    await component.ngOnInit();
    expect(component.needsLogin).toBeTrue();

    // Déconnexion/révocation puis connexion avec un autre compte.
    api.hasToken = true;
    api.currentUser = profile;
    loggedIn = true;
    loginSuccessEvent.emit('Autre');
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(component.needsLogin).toBeFalse();
    expect(component.email).toBe('autre@exemple.fr');
    expect(component.firstName).toBe('Autre');
    component.ngOnDestroy();
  });
});

describe('MyProfileComponent lieu appareils', () => {
  it('lieu texte ville/pays seulement, aucune carte', () => {
    const component = new MyProfileComponent(
      {} as any, {} as any, {} as any, {} as any, { lang: 'fr' } as any, {} as any,
    );
    expect(component.sessionPlace({ city: 'Lille', country: 'FR' })).toContain('Lille');
    expect((component as any).deviceMapUrl).toBeUndefined();
  });
});
