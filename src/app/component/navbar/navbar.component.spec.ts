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

describe('NavbarComponent filtres gabarit notifications', () => {
  function make(): NavbarComponent {
    const auth: any = {
      isLoggedIn: () => false, currentUser: null,
      loginSuccessEvent: { subscribe: () => ({ unsubscribe: () => {} }) },
      sessionEndedEvent: { subscribe: () => ({ unsubscribe: () => {} }) },
      getUserFirstName: () => '',
    };
    return new NavbarComponent(
      { setSearchQuery: () => {}, loadRecipes: () => {} } as any, {} as any,
      { url: '/recipes', events: { pipe: () => ({ subscribe: () => {} }) }, navigate: () => {} } as any,
      {} as any, { acquire: () => ({ release: () => {} }) } as any,
      { nativeElement: document.createElement('div') } as any, auth,
    );
  }

  it('fermeture latérale douce 300ms puis panneau retiré', () => {
    jasmine.clock().install();
    try {
      const c = make();
      c.showNav = true;
      c.closeFilters(true);
      expect(c.filtersClosing).toBeTrue();
      expect(c.showNav).toBeTrue();
      jasmine.clock().tick(300);
      expect(c.showNav).toBeFalse();
      expect(c.filtersClosing).toBeFalse();
    } finally { jasmine.clock().uninstall(); }
  });

  it('balayage droite franc ferme, geste vertical non', () => {
    const c = make();
    c.showNav = true;
    c.onFiltersTouchStart({ changedTouches: [{ clientX: 40, clientY: 100 }] } as any);
    c.onFiltersTouchEnd({ changedTouches: [{ clientX: 60, clientY: 260 }] } as any);
    expect(c.filtersClosing).toBeFalse();
    c.onFiltersTouchStart({ changedTouches: [{ clientX: 40, clientY: 100 }] } as any);
    c.onFiltersTouchEnd({ changedTouches: [{ clientX: 180, clientY: 115 }] } as any);
    expect(c.filtersClosing).toBeTrue();
    c.closeFilters(false, false);
  });

  it('appliquer ferme immédiatement et navigue', () => {
    const c = make();
    c.showNav = true;
    c.applyFilters();
    expect(c.showNav).toBeFalse();
    expect(c.filtersClosing).toBeFalse();
  });
});
