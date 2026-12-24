import { LoginModalComponent } from './login-modal.component';

describe('LoginModalComponent reconnexion', () => {
  function make(originPath: string) {
    const hide = jasmine.createSpy('hide');
    const navigateByUrl = jasmine.createSpy('navigateByUrl').and.resolveTo(true);
    const user = { id: 'u2', email: 'autre@exemple.fr', firstName: 'Autre', moderationStatus: 'approved' };
    const component = new LoginModalComponent(
      { hide } as any,
      { isLoggedIn: () => true, onLoginSuccess: async () => user } as any,
      { lang: 'fr', t: (x: string) => x } as any,
      { mergeGuestFavoritesIntoAccount: () => {}, syncFavoritesFromApi: async () => {} } as any,
      { authConfig: async () => ({}) } as any,
      { url: originPath, navigateByUrl } as any,
    );
    component.email = user.email;
    component.password = 'MotDePasse1!';
    component.ngOnInit();
    return { component, hide, navigateByUrl };
  }

  it('depuis Mon profil invité : modale fermée, compte ouvert sur place', async () => {
    jasmine.clock().install();
    try {
      const { component, hide, navigateByUrl } = make('/mon-profil');
      await (component as any).afterLogin({ token: 'x', user: {} });
      jasmine.clock().tick(600);
      expect(hide).toHaveBeenCalled();
      expect(navigateByUrl).not.toHaveBeenCalled();
    } finally { jasmine.clock().uninstall(); }
  });

  it('depuis Accueil : modale fermée puis redirection Mon profil', async () => {
    jasmine.clock().install();
    try {
      const { component, hide, navigateByUrl } = make('/');
      await (component as any).afterLogin({ token: 'x', user: {} });
      jasmine.clock().tick(600);
      expect(hide).toHaveBeenCalled();
      expect(navigateByUrl).toHaveBeenCalledWith('/mon-profil');
    } finally { jasmine.clock().uninstall(); }
  });
  it('titre en-tête selon le mode', () => {
    const { component } = make('/');
    component.mode = 'login'; expect(component.authTitle).toBe('Login');
    component.mode = 'signup'; expect(component.authTitle).toBe('Create account');
    component.mode = 'forgot'; expect(component.authTitle).toBe('Mot de passe oublié');
    component.mode = 'reset'; expect(component.authTitle).toBe('Nouveau mot de passe');
  });
});
