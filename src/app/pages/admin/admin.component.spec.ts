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

  it('opens Members for the singular and for accents/plural elsewhere', () => {
    const admin = makeAdmin();
    admin.adminSearch = 'membre';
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
