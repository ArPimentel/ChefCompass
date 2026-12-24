import { HomepageComponent } from './homepage.component';

describe('HomepageComponent', () => {
  it('reste sur l’accueil après l’animation (choix utilisateur)', () => {
    const siteContent: any = { content: { home: { fr: {} }, bannerImage: '' } };
    const language: any = { lang: 'fr' };
    const component = new HomepageComponent(siteContent, language);
    component.onAnimationComplete();
    expect(component.animationComplete).toBeTrue();
  });
});
