import { AdminComponent } from './admin.component';

describe('AdminComponent quick search', () => {
  function makeAdmin(): AdminComponent {
    const labels: Record<string, string> = {
      Home: 'Accueil',
      Community: 'Communauté',
      'Recipes and favorites': 'Recettes et favoris',
      'Add a recipe': 'Ajouter une recette',
      'User profile': 'Profil utilisateur',
      Notifications: 'Notifications',
      'Navigation and interface': 'Navigation et interface',
      Emails: 'E-mails',
      Members: 'Membres',
      Header: 'Header',
      'Navigation bar': 'Barre nav',
      'Top menu': 'Menu du haut',
      Banner: 'Bannière',
      'Banner image': 'Image bannière',
      'Home banner': 'Bannière accueil',
      'Community banner': 'Bannière communauté',
      'Favorites banner': 'Bannière favoris',
    };
    const language: any = { t: (label: string) => labels[label] || label };
    const admin = new AdminComponent({} as any, language, {} as any);
    admin.queue = { role: 'admin' };
    return admin;
  }

  it('opens Members on Enter for the plural "membres"', () => {
    const admin = makeAdmin();
    admin.adminSearch = 'membres';
    admin.searchFirstTab();
    expect(admin.activeTab).toBe('members');
    expect(admin.adminSearch).toBe('');
    expect(admin.visibleTabs.length).toBe(admin.adminTabs.length);
  });

  it('offers autocomplete words from the first letters', () => {
    const admin = makeAdmin();
    expect(admin.autocompleteWords).toContain('Membres');
    expect(admin.autocompleteWords).toContain('Recettes et favoris');
  });

  it('has no duplicate option and every option opens its section', () => {
    const admin = makeAdmin();
    const labels = admin.adminTabs.map((t) => t.label);
    expect(new Set(labels).size).toBe(labels.length);
    const cases: Record<string, string> = {
      boutons: 'navigation', accueil: 'home', 'communauté': 'community',
      'recettes et favoris': 'recipes', 'ajouter une recette': 'add',
      'profil utilisateur': 'profile', notifications: 'notifications',
      'e-mails': 'emails', membres: 'members',
    };
    for (const [word, tab] of Object.entries(cases)) {
      admin.adminSearch = word;
      admin.searchFirstTab();
      expect(admin.activeTab).toBe(tab);
    }
  });

  it('suggests header/nav settings and opens Navigation on Enter', () => {
    const admin = makeAdmin();
    expect(admin.autocompleteWords).toContain('Header');
    expect(admin.autocompleteWords).toContain('Barre nav');
    expect(admin.autocompleteWords).toContain('Menu du haut');
    const cases: Record<string, string> = {
      header: 'navigation', 'barre nav': 'navigation', navigation: 'navigation',
      'menu du haut': 'navigation', 'navigation bar': 'navigation',
      'top menu': 'navigation', 'barra de navegación': 'navigation',
      'menú superior': 'navigation',
    };
    for (const [word, tab] of Object.entries(cases)) {
      admin.adminSearch = word;
      admin.searchFirstTab();
      expect(admin.activeTab).toBe(tab);
    }
  });

  it('suggests banner settings and opens the right section on Enter', () => {
    const admin = makeAdmin();
    expect(admin.autocompleteWords).toContain('Bannière accueil');
    expect(admin.autocompleteWords).toContain('Bannière communauté');
    expect(admin.autocompleteWords).toContain('Bannière favoris');

    const cases: Record<string, string> = {
      'bannière': 'home',
      'image bannière': 'home',
      'bannière accueil': 'home',
      'bannière communauté': 'community',
      'bannière favoris': 'recipes',
      banner: 'home',
      'banner image': 'home',
      'home banner': 'home',
      'community banner': 'community',
      'favorites banner': 'recipes',
      'imagen banner': 'home',
      'banner inicio': 'home',
      'banner comunidad': 'community',
      'banner favoritos': 'recipes',
    };
    for (const [word, tab] of Object.entries(cases)) {
      admin.adminSearch = word;
      admin.searchFirstTab();
      expect(admin.activeTab).toBe(tab);
    }
  });

  it('opens Members for the singular and for accents/plural elsewhere', () => {
    const admin = makeAdmin();
    admin.adminSearch = 'membre';
    admin.searchFirstTab();
    expect(admin.activeTab).toBe('members');

    admin.adminSearch = 'mem';
    admin.searchFirstTab();
    expect(admin.activeTab).toBe('members');

    admin.adminSearch = 'communauté';
    admin.searchFirstTab();
    expect(admin.activeTab).toBe('community');

    admin.adminSearch = 'boutons';
    admin.searchFirstTab();
    expect(admin.activeTab).toBe('navigation');
  });
});

describe('AdminComponent recipe classification', () => {
  it('filters by taste, category, country, budget, time, status and tag, then sorts', () => {
    const admin = new AdminComponent({} as any, { t: (x: string) => x } as any, {} as any);
    admin.allRecipes = [
      { id: '1', recipe_name: 'Chocolate cake', recipe_type: 'Dessert', country_of_origin: 'France', price: 12, prep_time: '20 minutes', cook_time: '30 minutes', allergens: ['Egg'], diet: ['vegetarian'], tags: ['birthday'], moderationStatus: 'approved', steps: ['a'], ingredients: ['Egg: 4 piece'] },
      { id: '2', recipe_name: 'Beef stew', recipe_type: 'MainDish', country_of_origin: 'France', price: 18, prep_time: 20, cook_time: 90, allergens: [], diet: [], tags: [], moderationStatus: 'pending', steps: ['a', 'b'], ingredients: [] },
      { id: '3', recipe_name: 'Apple tart', recipe_type: 'Dessert', country_of_origin: 'France', price: 8, prep_time: 10, cook_time: 20, allergens: ['Gluten'], diet: ['vegetarian'], tags: ['birthday'], moderationStatus: 'approved', steps: ['a'], ingredients: [] },
    ];
    admin.recipeFilters = { ...admin.recipeFilters, taste: 'sweet', category: 'Dessert', countries: ['France', 'Italy'], budget: 'low', time: 'fast', status: 'approved', tag: 'birthday', diet: 'vegetarian', allergen: 'Gluten' };
    expect(admin.filteredRecipes.map((r: any) => r.id)).toEqual(['3']);
    admin.clearRecipeFilters();
    admin.recipeSort = 'price-desc';
    expect(admin.filteredRecipes.map((r: any) => r.id)).toEqual(['2', '1', '3']);
    admin.recipeFilters.taste = 'sweet';
    admin.selectFilteredRecipes();
    expect([...admin.selectedRecipeIds].sort()).toEqual(['1', '3']);
    admin.startEditRecipe(admin.allRecipes[0]);
    expect(admin.editValues.recipe_name).toBe('Chocolate cake');
    expect(admin.editValues.prep_time).toBe('20');
  });
});

describe('AdminComponent swipe on the whole card/field', () => {
  function touch(x: number, y: number, target: any, currentTarget: any = null): any {
    return {
      target, currentTarget, cancelable: true,
      changedTouches: [{ clientX: x, clientY: y }],
      preventDefault: jasmine.createSpy('preventDefault'),
    };
  }
  function makeAdmin(): AdminComponent {
    const admin = new AdminComponent({} as any, { t: (x: string) => x } as any, {} as any);
    admin.queue = { role: 'admin' };
    admin.activeTab = 'community';
    return admin;
  }

  it('changes category when the swipe starts on a field', () => {
    const admin = makeAdmin();
    const field = document.createElement('input');
    const surface = document.createElement('fieldset');
    admin.onAdminTouchStart(touch(200, 100, field, surface));
    admin.onAdminTouchMove(touch(140, 104, field, surface));
    expect(surface.classList.contains('admin_fieldset--swiping')).toBeTrue();
    admin.onAdminTouchEnd(touch(120, 105, field, surface));
    expect(admin.activeTab).toBe('recipes');
    expect(surface.style.transform).toBe('');
  });

  it('keeps vertical scrolling: no category change on a vertical gesture', () => {
    const admin = makeAdmin();
    const card = document.createElement('article');
    admin.onAdminTouchStart(touch(200, 100, card));
    admin.onAdminTouchMove(touch(206, 190, card));
    admin.onAdminTouchEnd(touch(208, 260, card));
    expect(admin.activeTab).toBe('community');
  });

  it('keeps a simple tap on a button: no swipe, click not suppressed', () => {
    const admin = makeAdmin();
    const button = document.createElement('button');
    admin.onAdminTouchStart(touch(100, 100, button));
    admin.onAdminTouchEnd(touch(102, 101, button));
    expect(admin.activeTab).toBe('community');
    const click: any = { preventDefault: jasmine.createSpy('preventDefault'), stopPropagation: jasmine.createSpy('stopPropagation') };
    admin.onAdminClickCapture(click);
    expect(click.preventDefault).not.toHaveBeenCalled();
  });
});


describe('AdminComponent member list', () => {
  it('lists every registered member except self, other admins included to revert role', () => {
    const admin = new AdminComponent({ currentUser: { id: 'admin-1' } } as any, { t: (x: string) => x } as any, {} as any);
    admin.users = [
      { id: 'admin-1', role: 'admin', firstName: 'Chefs', lastName: 'Compass' },
      { id: 'admin-2', role: 'admin', firstName: 'Other', lastName: 'Admin' },
      { id: 'pending', role: 'user', firstName: 'Pending', lastName: 'User', email: 'pending@example.com', moderationStatus: 'pending', verified: false, bio: '', specialties: [] },
      { id: 'paused', role: 'moderator', firstName: 'Paused', lastName: 'User', email: 'paused@example.com', moderationStatus: 'approved', verified: true, profilePaused: true, bio: 'Une bio suffisamment longue pour le profil.', specialties: ['Dessert'] },
      { id: 'banned', role: 'user', firstName: 'Banned', lastName: 'User', email: 'banned@example.com', moderationStatus: 'banned', verified: true, bio: '', specialties: [] },
    ];
    expect(admin.memberUsers.map((u: any) => u.id)).toEqual(['banned', 'admin-2', 'paused', 'pending']);
    expect(admin.messageRecipients.map((u: any) => u.id)).toEqual(['banned', 'paused', 'pending']);
    expect(admin.statusLabel(admin.users[2])).toBe('Awaiting approval');
    expect(admin.emailStatusLabel(admin.users[2])).toBe('Email not verified');
    expect(admin.profileStatusLabel(admin.users[2])).toBe('Profile incomplete');
  });
});

describe('AdminComponent possible duplicates', () => {
  it('detects pairs for human review and never merges automatically', () => {
    const admin = new AdminComponent({} as any, { t: (x: string) => x } as any, {} as any);
    admin.allRecipes = [
      { id: '1', recipe_name: 'Tiramisu café', ownerId: 'u1', ingredients: ['mascarpone', 'café', 'cacao'] },
      { id: '2', recipe_name: 'Tiramisu cafe', ownerId: 'u1', ingredients: ['mascarpone', 'café', 'cacao'] },
      { id: '3', recipe_name: 'Soupe de légumes', ownerId: 'u2', ingredients: ['carotte', 'poireau'] },
    ];
    const groups = admin.possibleDuplicateGroups;
    expect(groups.length).toBe(1);
    expect(groups[0].recipes.map((r: any) => r.id).sort()).toEqual(['1', '2']);
    admin.selectDuplicateGroup(groups[0]);
    expect([...admin.selectedRecipeIds].sort()).toEqual(['1', '2']);
    expect(admin.allRecipes.length).toBe(3);
    admin.markDuplicateReviewed(groups[0]);
    expect(admin.possibleDuplicateGroups.length).toBe(0);
    admin.showReviewedDuplicates = true;
    expect(admin.possibleDuplicateGroups.length).toBe(1);
  });
});
