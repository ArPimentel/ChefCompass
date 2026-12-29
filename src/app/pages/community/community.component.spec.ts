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
    component.withName = 'Camille Dev';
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
      queryParams: { with: null, conversation: null, withId: null },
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
    expect(c.trackPerson(0, { id: 'u1', name: 'Camille Martin' })).toBe('id:u1');
  });
  it('openProfile navigue démo/réel, soi-même vers /mon-profil, admin inclus', () => {
    const navigate = jasmine.createSpy('navigate').and.resolveTo(true);
    const c = make({ navigate }, { hasToken: true, currentUser: { id: 'admin-1', role: 'admin' } });
    const ev = () => ({ button: 0, preventDefault: jasmine.createSpy('preventDefault') } as any);
    c.openProfile({ name: 'Léa D.' }, ev());
    c.openProfile({ name: 'Camille Martin' }, ev());
    c.openProfile({ name: 'Camille Martin', isOwn: true }, ev());
    expect(navigate.calls.allArgs()).toEqual([
      [['/profile', 'Léa D.']], [['/profile', 'Camille Martin']], [['/mon-profil']],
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
  it('admin parlant à un membre : liste et fil = initiales du membre, pas le logo', () => {
    const c = make('admin');
    const conv = { id: '9', adminDirect: true, otherName: 'Camille Martin', otherRole: 'user', otherPhoto: null };
    expect(c.convIsBrand(conv)).toBeFalse();
    expect(c.convInitials(conv)).toBe('CM');
    c.conversationsList = [conv]; c.withConversationId = '9'; c.withName = 'Camille Martin';
    expect(c.withIsBrand).toBeFalse();
    // Mes messages admin = logo, ceux du membre = initiales
    expect(c.messageIsBrand({ senderRole: 'admin', senderName: 'ChefCompass' })).toBeTrue();
    expect(c.messageIsBrand({ senderRole: 'user', senderName: 'Camille Martin' })).toBeFalse();
    expect(c.messageAvatarInitials({ senderRole: 'user', senderName: 'Camille Martin' })).toBe('CM');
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

describe('CommunityComponent — navigation fil mobile plein écran', () => {
  function make() {
    return new CommunityComponent({} as any, {} as any, {} as any, {} as any,
      { navigate: jasmine.createSpy('navigate').and.resolveTo(true) } as any,
      {} as any, {} as any, { hasToken: false } as any, {} as any);
  }
  it('bouton descendre seulement si remonté, clic revient en bas', () => {
    const c: any = make();
    const el = { scrollHeight: 2000, scrollTop: 2000, clientHeight: 600, scrollTo: jasmine.createSpy('scrollTo') };
    c.chatThread = { nativeElement: el };
    c.onChatThreadScroll();
    expect(c.showChatScrollDown).toBeFalse();
    el.scrollTop = 500; c.onChatThreadScroll();
    expect(c.showChatScrollDown).toBeTrue();
    spyOn(window, 'requestAnimationFrame').and.callFake((cb: any) => { cb(0); return 1; });
    c.scrollChatToBottom(true);
    expect(c.showChatScrollDown).toBeFalse();
    expect(el.scrollTo).toHaveBeenCalledWith(jasmine.objectContaining({ top: 2000 }));
  });
  it('swipe bas poignée en mobile ferme le fil, desktop réduit', () => {
    const c: any = make();
    const ev = (clientY: number) => ({ clientY, pointerId: 1, currentTarget: { setPointerCapture: () => {} } } as any);
    spyOn(c, 'isMobileChat').and.returnValue(true);
    spyOn(c, 'backToConversations');
    c.onChatHandlePointerDown(ev(100)); c.onChatHandlePointerUp(ev(180));
    expect(c.backToConversations).toHaveBeenCalled();
    expect(c.chatWindowState).toBe('expanded');
  });
});

describe('CommunityComponent — fiche utilisateur discussion', () => {
  function make(api: any) {
    return new CommunityComponent({} as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any, api, {} as any);
  }
  it('recherche : résultats, liens et recettes partagées extraits des messages', () => {
    const c = make({ hasToken: true, currentUser: { id: 'me' } });
    c.messages = [
      { id: '1', senderId: 'other', text: 'Hola chef https://example.com/receta' },
      { id: '2', senderId: 'me', text: 'hola otra vez', recipeId: 'r1', recipeName: 'Arepa', moderationStatus: 'approved' },
      { id: '3', senderId: 'other', text: 'Gracias' },
    ];
    c.chatSearchQuery = 'HOLA';
    expect(c.chatSearchResults.map((m: any) => m.id)).toEqual(['1', '2']);
    expect(c.isSearchHit(c.messages[0])).toBeTrue();
    expect(c.isSearchCurrent(c.messages[0])).toBeTrue();
    expect(c.sharedLinks.map((l) => l.url)).toEqual(['https://example.com/receta']);
    expect(c.sharedRecipes.length).toBe(1);
    expect(c.lastOtherMessage.id).toBe('3');
  });
  it('sourdine depuis la fiche appelle les préférences de la discussion', async () => {
    const prefs = jasmine.createSpy('prefs').and.resolveTo({});
    const c = make({ hasToken: true, currentUser: { id: 'me' }, conversationPreferences: prefs, conversations: async () => [] });
    c.conversationsList = [{ id: '9', otherId: 'other', otherName: 'Camille Dev', status: 'approved', muted: false }];
    c.withConversationId = '9'; c.withName = 'Camille Dev';
    await c.toggleSheetMute();
    expect(prefs).toHaveBeenCalledWith('9', { muted: true });
  });
});

describe('CommunityComponent — trois points, un seul click', () => {
  it('liste des discussions et message : ouverture immédiate, fermeture X ou extérieur', () => {
    const c = new CommunityComponent({} as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any,
      { hasToken: true, currentUser: { id: 'me' } } as any, { acquire: () => ({ release: () => {} }) } as any);
    const ev = () => ({ preventDefault: () => {}, stopPropagation: () => {} }) as any;
    c.openConversationMenu({ id: '9' }, ev());
    expect(c.menuConversation?.id).toBe('9');
    expect(c.menuClosing).toBeFalse(); expect(c.menuReleaseGuard).toBeFalse();
    c.closeConversationMenu();
    expect(c.menuConversation).toBeNull();
    c.openConversationMenu({ id: '9' }, ev());
    const backdrop = document.createElement('div');
    c.onConversationMenuBackdropClick({ target: backdrop, currentTarget: backdrop, preventDefault: () => {}, stopPropagation: () => {} } as any);
    expect(c.menuConversation).toBeNull();
    c.openMessageOptions({ id: 'm1', moderationStatus: 'approved' }, ev());
    expect(c.menuMessage?.id).toBe('m1');
    expect(c.menuClosing).toBeFalse(); expect(c.menuReleaseGuard).toBeFalse();
    c.onMessageMenuBackdropClick({ target: backdrop, currentTarget: backdrop, preventDefault: () => {}, stopPropagation: () => {} } as any);
    expect(c.menuMessage).toBeNull();
  });
});

describe('CommunityComponent — fil ChefCompass non répondable par défaut', () => {
  function make(role: string, apiExtra: any = {}) {
    const c = new CommunityComponent({} as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any,
      { hasToken: true, currentUser: { id: role + '-1', role }, ...apiExtra } as any, {} as any);
    c.conversationsList = [{ id: '9', adminDirect: true, replyable: false, status: 'approved', otherName: role === 'admin' ? 'Camille Martin' : 'ChefCompass', otherRole: role === 'admin' ? 'user' : 'admin' }];
    c.withConversationId = '9'; c.withName = c.conversationsList[0].otherName;
    return c;
  }
  it('membre : composer masqué (canReply false) tant que replyable absent/false', () => {
    const c = make('user');
    expect(c.canChat).toBeTrue(); expect(c.repliesDisabled).toBeTrue(); expect(c.canReply).toBeFalse();
    c.conversationsList[0].replyable = true;
    expect(c.repliesDisabled).toBeFalse(); expect(c.canReply).toBeTrue();
  });
  it('admin : peut toujours écrire et basculer le mode modérateur', async () => {
    const setConversationReplyable = jasmine.createSpy('setConversationReplyable').and.resolveTo({ replyable: true });
    const c = make('admin', { setConversationReplyable });
    expect(c.repliesDisabled).toBeFalse(); expect(c.canReply).toBeTrue();
    await c.toggleReplyable();
    expect(setConversationReplyable).toHaveBeenCalledWith('9', true);
    expect(c.withConversation.replyable).toBeTrue();
  });
});

describe('CommunityComponent — polling sans clignotement', () => {
  it('mêmes données = même référence ; erreur = liste gardée', async () => {
    let fail = false;
    const api: any = { hasToken: true, currentUser: { id: 'me' },
      conversations: async () => { if (fail) throw new Error('réseau'); return [{ id: '9', otherName: 'A' }]; } };
    const c = new CommunityComponent({} as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any, api, {} as any);
    await c.loadConversations();
    const first = c.conversationsList;
    await c.loadConversations();
    expect(c.conversationsList).toBe(first);
    fail = true;
    await c.loadConversations();
    expect(c.conversationsList).toBe(first);
  });
});

describe('CommunityComponent — dernières créations des membres', () => {
  it('garde seulement les créations membres approuvées, récentes d’abord, sans doublon', () => {
    const c = new CommunityComponent({} as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any);
    c.recipes = [
      { id: 1, apiId: 'ref', recipeName: 'catalogue', author: 'Chefs’ Compass', ownerId: null },
      { id: 2, apiId: 'm1', recipeName: 'ancienne', author: 'Awa', ownerId: 'u1', moderationStatus: 'approved', createdAt: '2026-12-20T10:00:00Z' },
      { id: 3, apiId: 'm2', recipeName: 'récente', author: 'Diego', ownerId: 'u2', moderationStatus: 'approved', createdAt: '2026-12-25T10:00:00Z' },
      { id: 4, apiId: 'm2', recipeName: 'doublon', author: 'Diego', ownerId: 'u2', moderationStatus: 'approved', createdAt: '2026-12-25T11:00:00Z' },
      { id: 5, apiId: 'm3', recipeName: 'en attente', author: 'Emma', ownerId: 'u3', moderationStatus: 'pending', createdAt: '2026-12-25T12:00:00Z' },
    ] as any;
    expect(c.latestMemberCreations.map((r) => r.apiId)).toEqual(['m2', 'm1']);
  });
});

describe('CommunityComponent — replyable synchronisé en direct', () => {
  it('polling messages applique replyable sans recharger', async () => {
    const conv:any={id:'admin-1',status:'approved',adminDirect:true,replyable:false,otherName:'Chefs’ Compass',otherRole:'admin'};
    const api:any={hasToken:true,currentUser:{id:'member-1',role:'user'},messages:async()=>({messages:[],replyable:true,adminDirect:true,otherName:'Chefs’ Compass'}),markConversationRead:async()=>({})};
    const c=new CommunityComponent({} as any,{} as any,{} as any,{} as any,{} as any,{} as any,{} as any,api,{} as any);
    c.conversationsList=[conv]; c.withConversationId='admin-1'; c.withName='Chefs’ Compass';
    expect(c.canReply).toBeFalse();
    await c.loadMessages(false);
    expect(conv.replyable).toBeTrue();
    expect(c.canReply).toBeTrue();
  });
});
