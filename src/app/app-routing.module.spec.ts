import { routes } from './app-routing.module';

/** Refonte B suite4 : communauté, conversations, profil membre et
 *  mon profil sont des routes lazy (hors bundle initial), sans perdre
 *  la data conversationsPage ni le paramètre :name du profil. */
describe('routes lazy ChefCompass', () => {
  const byPath = (path: string) => routes.find((r) => r.path === path);

  it('communauté et conversations chargent le module communauté en lazy', () => {
    expect(typeof byPath('community')?.loadChildren).toBe('function');
    expect(typeof byPath('conversations')?.loadChildren).toBe('function');
    expect(byPath('community')?.component).toBeUndefined();
    expect(byPath('conversations')?.data?.['conversationsPage']).toBeTrue();
  });

  it('profil membre lazy avec paramètre :name', () => {
    expect(typeof byPath('profile/:name')?.loadChildren).toBe('function');
    expect(byPath('profile/:name')?.component).toBeUndefined();
  });

  it('mon profil et admin lazy', () => {
    expect(typeof byPath('mon-profil')?.loadChildren).toBe('function');
    expect(typeof byPath('admin')?.loadChildren).toBe('function');
  });

  it('accueil et recettes restent dans le bundle initial', () => {
    expect(byPath('')?.component).toBeDefined();
    expect(byPath('recipes')?.component).toBeDefined();
    expect(byPath('favourites')?.component).toBeDefined();
  });
});
