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
    c.conversationsList = [{ id: '9', otherId: 'other', otherName: 'Arturo Dev', status: 'approved', muted: false }];
    c.withConversationId = '9'; c.withName = 'Arturo Dev';
    await c.toggleSheetMute();
    expect(prefs).toHaveBeenCalledWith('9', { muted: true });
  });
});

describe('CommunityComponent — menu discussion animé', () => {
  it('fermeture douce : menu présent pendant 280ms puis retiré, swipe bas ferme', () => {
    jasmine.clock().install();
    try {
      const c = new CommunityComponent({} as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any,
        { hasToken: true, currentUser: { id: 'me' } } as any, { acquire: () => ({ release: () => {} }) } as any);
      c.menuMessage = { id: '1' };
      c.closeMessageMenu();
      expect(c.menuClosing).toBeTrue();
      expect(c.menuMessage).not.toBeNull();
      jasmine.clock().tick(280);
      expect(c.menuMessage).toBeNull();
      expect(c.menuClosing).toBeFalse();
      c.menuConversation = { id: '9' };
      c.onMenuGrabDown({ clientY: 100, pointerId: 1, currentTarget: {} } as any);
      c.onMenuGrabMove({ clientY: 160 } as any);
      expect(c.menuClosing).toBeTrue();
      jasmine.clock().tick(280);
      expect(c.menuConversation).toBeNull();
      // Appui long : le menu s'ouvre sous le doigt, le relâchement
      // envoie un click sur le fond, même après >500 ms : il ne doit
      // JAMAIS refermer (cause du clignotement vidéo Arturo).
      c.showConversationMenu({ id: '9' });
      const backdrop = document.createElement('div');
      jasmine.clock().tick(1500);
      c.onMenuBackdropClick({ target: backdrop, currentTarget: backdrop, preventDefault: () => {}, stopPropagation: () => {} } as any);
      expect(c.menuConversation).not.toBeNull();
      expect(c.menuClosing).toBeFalse();
      // Pointerdown de l'appui qui a ouvert (horodatage avant ouverture) : ignoré.
      c.onMenuBackdropPointerDown({ target: backdrop, currentTarget: backdrop, timeStamp: 0, preventDefault: () => {}, stopPropagation: () => {} } as any, () => c.closeConversationMenu());
      expect(c.menuConversation).not.toBeNull();
      // Nouvel appui sur le fond : ferme.
      c.onMenuBackdropPointerDown({ target: backdrop, currentTarget: backdrop, timeStamp: performance.now() + 1000, preventDefault: () => {}, stopPropagation: () => {} } as any, () => c.closeConversationMenu());
      jasmine.clock().tick(280);
      expect(c.menuConversation).toBeNull();
    } finally { jasmine.clock().uninstall(); }
  });

  it('trois points ordinateur : 1 appui ouvre, le click suivant ne ferme pas', () => {
    jasmine.clock().install();
    try {
      const c = new CommunityComponent({} as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any,
        { hasToken: true, currentUser: { id: 'me' } } as any, { acquire: () => ({ release: () => {} }) } as any);
      const ev = (type: string, detail = 0) => ({ type, detail, pointerType: 'mouse', target: document.createElement('div'), preventDefault: () => {}, stopPropagation: () => {} }) as any;
      c.openConversationMenu({ id: '9' }, ev('pointerdown', 1));
      expect(c.menuConversation?.id).toBe('9');
      c.openConversationMenu({ id: '9' }, ev('click', 1));
      jasmine.clock().tick(1000);
      expect(c.menuConversation?.id).toBe('9');
      expect(c.menuClosing).toBeFalse();
      // Même chose clic message (ex. « hola ») : appui souris ouvre,
      // click du relâchement avalé, menu reste ouvert.
      c.startMessagePress({ id: 'm1', moderationStatus: 'approved' }, ev('pointerdown', 1));
      expect(c.menuMessage?.id).toBe('m1');
      c.openMessageMenu({ id: 'm1', moderationStatus: 'approved' }, ev('click', 1));
      jasmine.clock().tick(1000);
      expect(c.menuMessage?.id).toBe('m1');
      expect(c.menuClosing).toBeFalse();
      // Fermeture en cours + appui sur une ligne : la fermeture finit,
      // menuClosing ne reste pas bloqué, la réouverture est visible.
      c.closeConversationMenu();
      c.cancelLongPress();
      jasmine.clock().tick(280);
      expect(c.menuConversation).toBeNull();
      expect(c.menuClosing).toBeFalse();
      c.openConversationMenu({ id: '9' }, ev('pointerdown', 1));
      expect(c.menuConversation?.id).toBe('9');
      expect(c.menuClosing).toBeFalse();
    } finally { jasmine.clock().uninstall(); }
  });

  it('appui long tactile message : menu seulement à 2 s, permanent après relâchement', () => {
    jasmine.clock().install();
    try {
      const c = new CommunityComponent({} as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any,
        { hasToken: true, currentUser: { id: 'me' } } as any, { acquire: () => ({ release: () => {} }) } as any);
      const touch = (type: string, x = 100, y = 100) => ({ type, pointerId: 7, pointerType: 'touch', detail: 1, clientX: x, clientY: y,
        target: document.createElement('div'), currentTarget: document.createElement('div'),
        preventDefault: () => {}, stopPropagation: () => {} }) as any;
      const msg = { id: 'm1', moderationStatus: 'approved' };
      c.startMessagePress(msg, touch('pointerdown'));
      c.moveMessagePress(touch('pointermove', 108, 106));
      jasmine.clock().tick(1999);
      c.openMessageMenu(msg, touch('contextmenu'));
      expect(c.menuMessage).toBeNull();
      jasmine.clock().tick(1);
      expect(c.menuMessage?.id).toBe('m1');
      expect(c.menuReleaseGuard).toBeTrue();
      const backdrop = document.createElement('div');
      c.onMenuBackdropPointerDown({ target: backdrop, currentTarget: backdrop, timeStamp: performance.now() + 1000, preventDefault: () => {}, stopPropagation: () => {} } as any, () => c.closeMessageMenu());
      c.endMessagePress();
      c.openMessageMenu(msg, touch('click'));
      c.onMenuGuardRelease(touch('pointerup'));
      jasmine.clock().tick(399);
      expect(c.menuMessage?.id).toBe('m1');
      expect(c.menuClosing).toBeFalse();
      jasmine.clock().tick(1);
      expect(c.menuReleaseGuard).toBeFalse();
      expect(c.menuMessage?.id).toBe('m1');
      c.onEscape();
      jasmine.clock().tick(280);
      expect(c.menuMessage).toBeNull();
      c.startMessagePress(msg, touch('pointerdown'));
      jasmine.clock().tick(350);
      c.cancelMessagePress(touch('pointercancel'));
      c.openMessageMenu(msg, touch('click'));
      jasmine.clock().tick(2000);
      expect(c.menuMessage).toBeNull();
      c.startMessagePress(msg, touch('pointerdown'));
      c.moveMessagePress(touch('pointermove', 100, 160));
      jasmine.clock().tick(2000);
      expect(c.menuMessage).toBeNull();
    } finally { jasmine.clock().uninstall(); }
  });
});

describe('CommunityComponent — fil ChefCompass non répondable par défaut', () => {
  function make(role: string, apiExtra: any = {}) {
    const c = new CommunityComponent({} as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any,
      { hasToken: true, currentUser: { id: role + '-1', role }, ...apiExtra } as any, {} as any);
    c.conversationsList = [{ id: '9', adminDirect: true, replyable: false, status: 'approved', otherName: role === 'admin' ? 'Arturo Pimentel' : 'ChefCompass', otherRole: role === 'admin' ? 'user' : 'admin' }];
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

describe('CommunityComponent — retour « Tout » recherche/filtres', () => {
  it('dessert + Japon sans résultat, un geste ramène toutes les recettes', () => {
    const c = new CommunityComponent({} as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any);
    c.recipes = [
      { id: 1, recipeName: 'sushi', description: '', category: { categoryName: 'Plat' }, country: { countryName: 'Japon' } },
      { id: 2, recipeName: 'tiramisu', description: '', category: { categoryName: 'Dessert' }, country: { countryName: 'Italie' } },
    ] as any;
    c.filter = 'dessert'; c.recipeCountry = 'Japon'; c.recipeFilterOpen = true;
    expect(c.hasRecipeFilter).toBeTrue();
    expect(c.visibleRecipes.length).toBe(0);
    c.clearRecipeFilters();
    expect(c.hasRecipeFilter).toBeFalse();
    expect(c.recipeFilterOpen).toBeFalse();
    expect(c.visibleRecipes.length).toBe(2);
  });
});
