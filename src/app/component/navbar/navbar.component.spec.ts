import { NavbarComponent } from './navbar.component';

describe('NavbarComponent Mon profil', () => {
  function make(path: string): NavbarComponent {
    const auth: any = {
      isLoggedIn: () => true,
      currentUser: { firstName: 'Arturo', lastName: 'Pimentel' },
      loginSuccessEvent: { subscribe: () => ({ unsubscribe: () => {} }) },
      sessionEndedEvent: { subscribe: () => ({ unsubscribe: () => {} }) },
      getUserFirstName: () => 'Arturo',
    };
    const component = new NavbarComponent(
      {} as any, {} as any, { url: path, events: { pipe: () => ({ subscribe: () => {} }) } } as any,
      {} as any, {} as any, { nativeElement: document.createElement('div') } as any, auth,
    );
    component.currentPath = path;
    return component;
  }

  it('profil autre membre : Communauté active, Mon profil inactif et clic non bloqué', () => {
    const c = make('/profile/Camille%20R.');
    expect(c.isOwnProfilePath).toBeFalse();
    expect(c.isActiveTab('community')).toBeTrue();
    const event = jasmine.createSpyObj('event', ['preventDefault']);
    c.onNavClick(event, 'profile');
    expect(event.preventDefault).not.toHaveBeenCalled();
  });

  it('son profil : Mon profil actif, Communauté inactive', () => {
    for (const path of ['/mon-profil', '/profile/Arturo%20Pimentel']) {
      const c = make(path);
      expect(c.isOwnProfilePath).toBeTrue();
      expect(c.isActiveTab('community')).toBeFalse();
    }
  });

  it('recherche absente Accueil, Mon profil, profil, Admin ; présente Recettes, Communauté, Favoris', () => {
    for (const path of ['/', '/mon-profil', '/profile/Camille%20R.', '/admin', '/add-recipe', '/about', '/conversations']) {
      expect(make(path).showRecipeSearch).withContext(path).toBeFalse();
    }
    for (const path of ['/recipes', '/recipes/Brochettes', '/community', '/favourites', '/favourites/Brochettes']) {
      expect(make(path).showRecipeSearch).withContext(path).toBeTrue();
    }
  });
});
