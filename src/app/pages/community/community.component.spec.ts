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

describe('CommunityComponent — avatar conversation admin/membre', () => {
  function make(role: string) {
    return new CommunityComponent(
      {} as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any,
      { hasToken: true, currentUser: { id: role + '-1', role } } as any, {} as any,
    );
  }
  it('admin parlant à Arturo : liste et fil = initiales Arturo, pas le logo', () => {
    const c = make('admin');
    const conv = { id: '9', adminDirect: true, otherName: 'Arturo Pimentel', otherRole: 'user', otherPhoto: null };
    expect(c.convIsBrand(conv)).toBeFalse();
    expect(c.convInitials(conv)).toBe('AP');
    c.conversationsList = [conv]; c.withConversationId = '9'; c.withName = 'Arturo Pimentel';
    expect(c.withIsBrand).toBeFalse();
    // Mes messages admin = logo, ceux d'Arturo = initiales
    expect(c.messageIsBrand({ senderRole: 'admin', senderName: 'ChefCompass' })).toBeTrue();
    expect(c.messageIsBrand({ senderRole: 'user', senderName: 'Arturo Pimentel' })).toBeFalse();
    expect(c.messageAvatarInitials({ senderRole: 'user', senderName: 'Arturo Pimentel' })).toBe('AP');
  });
  it('membre parlant à ChefCompass : logo dans la liste et le fil', () => {
    const c = make('user');
    const conv = { id: '9', adminDirect: true, otherName: 'ChefCompass', otherRole: 'admin', otherPhoto: null };
    expect(c.convIsBrand(conv)).toBeTrue();
    c.conversationsList = [conv]; c.withConversationId = '9'; c.withName = 'ChefCompass';
    expect(c.withIsBrand).toBeTrue();
  });
});

describe('CommunityComponent — séparateur heure chat regroupé', () => {
  function make() {
    const language = { lang: 'fr', t: (s: string) => ({ Today: 'Aujourd’hui', Yesterday: 'Hier' } as any)[s] || s,
      formatDate: (v: string) => new Date(v).toLocaleDateString('fr') };
    return new CommunityComponent(
      {} as any, {} as any, {} as any, {} as any, {} as any, language as any, {} as any,
      { hasToken: false } as any, {} as any,
    );
  }
  it('début oui, <1h non, >=1h oui, changement de jour oui', () => {
    const c = make();
    c.messages = [
      { createdAt: '2026-12-24T10:00:00' },
      { createdAt: '2026-12-24T10:20:00' },
      { createdAt: '2026-12-24T11:20:00' },
      { createdAt: '2026-12-24T23:50:00' },
      { createdAt: '2026-12-25T00:10:00' },
    ];
    expect([0,1,2,3,4].map(i => c.showTimeSeparator(i))).toEqual([true, false, true, true, true]);
  });
  it('libellé jour + heure', () => {
    const c = make();
    const now = new Date(); now.setHours(14, 32, 0, 0);
    expect(c.timeSeparatorLabel({ createdAt: now.toISOString() })).toContain('Aujourd’hui');
    expect(c.timeSeparatorLabel({ createdAt: now.toISOString() })).toMatch(/14[:h]32/);
  });
});

describe('CommunityComponent — réactions message', () => {
  it('regroupe les réactions et marque la mienne', () => {
    const c = new CommunityComponent({} as any, {} as any, {} as any, {} as any, {} as any,
      { lang: 'fr', t: (x: string) => x, formatDate: (x: string) => x } as any, {} as any,
      { hasToken: false, currentUser: { id: 'me' } } as any, {} as any);
    const summary = c.reactionSummary({ reactions: [
      { userId: 'me', emoji: '❤️' }, { userId: 'other', emoji: '❤️' }, { userId: 'other', emoji: '😂' },
    ] });
    expect(summary).toEqual([
      { emoji: '❤️', count: 2, mine: true },
      { emoji: '😂', count: 1, mine: false },
    ]);
  });
});

describe('CommunityComponent — fenêtre chat flottante swipe', () => {
  function make() {
    return new CommunityComponent({} as any, {} as any, {} as any, {} as any, {} as any,
      {} as any, {} as any, { hasToken: false } as any, {} as any);
  }
  const ev = (clientY: number) => ({ clientY, pointerId: 1, currentTarget: { setPointerCapture: () => {} } } as any);
  it('swipe bas réduit puis masque, swipe haut rouvre puis agrandit', () => {
    const c = make();
    expect(c.chatWindowState).toBe('expanded');
    c.onChatHandlePointerDown(ev(100)); c.onChatHandlePointerMove(ev(170));
    expect(c.chatDragDelta).toBeGreaterThan(0);
    c.onChatHandlePointerUp(ev(170));
    expect(c.chatWindowState).toBe('compact');
    expect(c.chatDragDelta).toBe(0);
    c.onChatHandlePointerDown(ev(100)); c.onChatHandlePointerUp(ev(180));
    expect(c.chatWindowState).toBe('hidden');
    c.stepChatWindow(1); expect(c.chatWindowState).toBe('hidden');
    c.onChatHandlePointerDown(ev(200)); c.onChatHandlePointerUp(ev(120));
    expect(c.chatWindowState).toBe('compact');
    c.onChatHandlePointerDown(ev(200)); c.onChatHandlePointerUp(ev(120));
    expect(c.chatWindowState).toBe('expanded');
  });
  it('petit geste sans déplacement = bascule, annulation remet à zéro', () => {
    const c = make();
    c.onChatHandlePointerDown(ev(100)); c.onChatHandlePointerUp(ev(102));
    expect(c.chatWindowState).toBe('compact');
    c.onChatHandlePointerDown(ev(100)); c.onChatHandlePointerMove(ev(150));
    c.onChatHandlePointerCancel();
    expect(c.chatDragDelta).toBe(0);
    expect(c.chatWindowState).toBe('compact');
  });
});
