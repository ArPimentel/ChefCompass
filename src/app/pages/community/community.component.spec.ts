import { CommunityComponent } from './community.component';

describe('CommunityComponent — retour du fil vers la liste', () => {
  it('backToConversations ferme le fil et revient à Mes conversations', () => {
    const navigate = jasmine.createSpy('navigate').and.resolveTo(true);
    const component = new CommunityComponent(
      {} as any, {} as any, {} as any, {} as any,
      { navigate } as any, {} as any, {} as any,
      { hasToken: false } as any, {} as any,
    );
    spyOn(window, 'scrollTo');
    component.withName = 'Arturo Dev';
    component.withConversationId = '42';
    component.messages = [{ text: 'Hola' }];
    component.view = 'conversations';

    component.backToConversations();

    expect(component.withName).toBe('');
    expect(component.withConversationId).toBe('');
    expect(component.messages).toEqual([]);
    expect(component.view).toBe('conversations');
    expect(component.tab).toBe('chat');
    expect(navigate).toHaveBeenCalledWith([], jasmine.objectContaining({
      queryParams: { with: null, conversation: null },
      queryParamsHandling: 'merge',
    }));
  });
});

describe('CommunityComponent — admin sans invitations', () => {
  it('masque les invitations reçues et envoyées pour un admin', () => {
    const component = new CommunityComponent(
      {} as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any,
      { hasToken: true, currentUser: { id: 'admin-1', role: 'admin' } } as any, {} as any,
    );
    component.conversationsList = [
      { id: '1', from: 'member-1', to: 'admin-1', status: 'pending', otherName: 'Membre' },
      { id: '2', from: 'admin-1', to: 'member-2', status: 'pending', otherName: 'Autre membre' },
    ];
    expect(component.isAdmin).toBeTrue();
    expect(component.incomingRequests).toEqual([]);
    expect(component.sentInvitations).toEqual([]);
  });
});

describe('CommunityComponent — clic profil communauté', () => {
  function make(router: any, api: any = { hasToken: false }) {
    return new CommunityComponent(
      {} as any, {} as any, {} as any, {} as any, router, {} as any, {} as any, api, {} as any,
    );
  }
  it('trackPerson stable malgré objets recréés (démo et réel)', () => {
    const c = make({ navigate: jasmine.createSpy('navigate') });
    expect(c.trackPerson(0, { id: '', name: 'Léa D.' })).toBe(c.trackPerson(3, { id: '', name: 'léa d.' }));
    expect(c.trackPerson(0, { id: 'u1', name: 'Arturo Pimentel' })).toBe('id:u1');
  });
  it('openProfile navigue démo/réel, soi-même vers /mon-profil, admin inclus', () => {
    const navigate = jasmine.createSpy('navigate').and.resolveTo(true);
    const c = make({ navigate }, { hasToken: true, currentUser: { id: 'admin-1', role: 'admin' } });
    const ev = () => ({ button: 0, preventDefault: jasmine.createSpy('preventDefault') } as any);
    c.openProfile({ name: 'Léa D.' }, ev());
    c.openProfile({ name: 'Arturo Pimentel' }, ev());
    c.openProfile({ name: 'Arturo Pimentel', isOwn: true }, ev());
    expect(navigate.calls.allArgs()).toEqual([
      [['/profile', 'Léa D.']], [['/profile', 'Arturo Pimentel']], [['/mon-profil']],
    ]);
  });
  it('openProfile laisse le clic modifié au navigateur (nouvel onglet)', () => {
    const navigate = jasmine.createSpy('navigate');
    const c = make({ navigate });
    c.openProfile({ name: 'Léa D.' }, { button: 0, ctrlKey: true, preventDefault: () => {} } as any);
    expect(navigate).not.toHaveBeenCalled();
  });
});
