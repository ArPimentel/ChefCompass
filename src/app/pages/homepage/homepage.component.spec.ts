import { HomepageComponent } from './homepage.component';

describe('HomepageComponent', () => {
  it('reste sur l’accueil après l’animation (choix utilisateur)', () => {
    const siteContent: any = { content: { home: { fr: {} }, bannerImage: '' } };
    const language: any = { lang: 'fr' };
    const component = new HomepageComponent(siteContent, language);
    component.onAnimationComplete();
    expect(component.animationComplete).toBeTrue();
  });

  it('retire le Bienvenue doublon en tête du sous-titre (FR/EN/ES)', () => {
    const cases: Array<[string, string, string]> = [
      ['fr', 'Bienvenue sur Chef’s Compass. Explore les saveurs', 'Explore les saveurs'],
      ['en', "Welcome to Chef's Compass. Explore flavors", 'Explore flavors'],
      ['es', 'Bienvenido a Chef’s Compass. Explora sabores', 'Explora sabores'],
    ];
    for (const [lang, subtitle, expected] of cases) {
      const siteContent: any = {
        content: { home: { [lang]: { title: '', slogan: '', subtitle } }, bannerImage: '' },
      };
      const component = new HomepageComponent(siteContent, { lang } as any);
      expect(component.subtitle).withContext(lang).toBe(expected);
    }
  });

  it('garde un sous-titre sans Bienvenue tel quel', () => {
    const siteContent: any = {
      content: { home: { fr: { title: '', slogan: '', subtitle: 'Explore les saveurs' } }, bannerImage: '' },
    };
    const component = new HomepageComponent(siteContent, { lang: 'fr' } as any);
    expect(component.subtitle).toBe('Explore les saveurs');
  });
});
