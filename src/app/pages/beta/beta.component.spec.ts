import { BetaComponent } from './beta.component';

describe('BetaComponent', () => {
  it('n’envoie rien tant que les réponses obligatoires manquent', async () => {
    const api = { contact: jasmine.createSpy().and.resolveTo({ ok: true }) };
    const component = new BetaComponent(api as any, { lang: 'fr' } as any);
    await component.submit();
    expect(api.contact).not.toHaveBeenCalled();
    expect(component.error).toBeTruthy();
  });

  it('envoie les 3 réponses par la route contact', async () => {
    const api = { contact: jasmine.createSpy().and.resolveTo({ ok: true }) };
    const component = new BetaComponent(api as any, { lang: 'fr' } as any);
    Object.assign(component, {
      found: 'No',
      comeBack: 'Maybe',
      blocked: 'Trop lent',
      name: 'Test',
      email: 'test@example.com',
    });
    await component.submit();
    expect(api.contact.calls.mostRecent().args[0].message).toContain('Trop lent');
    expect(component.sent).toBeTrue();
  });
});
