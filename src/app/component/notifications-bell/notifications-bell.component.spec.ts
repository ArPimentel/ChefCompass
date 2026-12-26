import { ElementRef } from '@angular/core';
import { fakeAsync, tick } from '@angular/core/testing';
import { Router } from '@angular/router';
import { ApiService } from '../../services/api/api.service';
import { AuthUserService } from '../../services/auth-user/auth-user.service';
import { ConverterRecipesService } from '../../services/converter/converter-recipes.service';
import { LanguageService } from '../../services/language/language.service';
import { LoginModalService } from '../../services/login-modal/login-modal.service';
import { NotificationsBellComponent } from './notifications-bell.component';

describe('NotificationsBellComponent — page plein écran', () => {
  function make(apiOverrides:any={}, navigate:any=()=>Promise.resolve(true)): NotificationsBellComponent {
    return new NotificationsBellComponent(
      { currentUser: null, markNotificationRead: async()=>({}), ...apiOverrides } as unknown as ApiService,
      { isLoggedIn: () => true } as unknown as AuthUserService,
      { lang: 'fr', t: (s: string) => s } as unknown as LanguageService,
      { open: () => undefined } as unknown as LoginModalService,
      { navigate } as unknown as Router,
      { nativeElement: document.createElement('div') } as ElementRef<HTMLElement>,
      { getFormattedRecipeName: (s: string) => s } as unknown as ConverterRecipesService,
    );
  }
  const touch = (x: number, y: number): TouchEvent =>
    ({ changedTouches: [{ clientX: x, clientY: y }] } as unknown as TouchEvent);

  it('premier polling : notification récente sonne et vibre, ancienne silencieuse', async () => {
    const recent = { id: 'n1', type: 'message-received', actorName: 'ChefCompass', read: false, createdAt: new Date().toISOString() };
    const old = { id: 'n0', type: 'message-received', actorName: 'ChefCompass', read: false, createdAt: new Date(Date.now() - 3600000).toISOString() };
    const cmp = new NotificationsBellComponent(
      { currentUser: null, notifications: async () => ({ notifications: [recent, old], unreadCount: 2, preferences: {} }) } as unknown as ApiService,
      { isLoggedIn: () => true } as unknown as AuthUserService,
      { lang: 'fr', t: (x: string) => x } as unknown as LanguageService,
      { open: () => undefined } as unknown as LoginModalService,
      { navigate: () => Promise.resolve(true) } as unknown as Router,
      { nativeElement: document.createElement('div') } as ElementRef<HTMLElement>,
      { getFormattedRecipeName: (x: string) => x } as unknown as ConverterRecipesService,
    );
    const play = spyOn(cmp, 'playSound');
    const vibrate = spyOn(navigator, 'vibrate').and.returnValue(true);
    await cmp.refresh();
    expect(play).toHaveBeenCalledTimes(1);
    expect(vibrate).toHaveBeenCalled();
    expect(cmp.unreadCount).toBe(2);
  });

  it('ferme immédiatement (iPhone Safari, animation figée)', () => {
    const cmp = make();
    cmp.open = true;
    cmp.close();
    expect(cmp.open).toBeFalse();
    expect(cmp.closing).toBeFalse();
  });

  it('balayage franc vers la droite = retour', fakeAsync(() => {
    const cmp = make();
    cmp.open = true;
    cmp.onTouchStart(touch(40, 300));
    cmp.onTouchEnd(touch(220, 320));
    expect(cmp.open).toBeFalse();
    expect(cmp.closing).toBeFalse();
  }));

  it('scroll vertical ou petit geste ne ferme pas la page', () => {
    const cmp = make();
    cmp.open = true;
    cmp.onTouchStart(touch(200, 200));
    cmp.onTouchEnd(touch(230, 520));
    expect(cmp.closing).toBeFalse();
    cmp.onTouchStart(touch(200, 200));
    cmp.onTouchEnd(touch(250, 205));
    expect(cmp.closing).toBeFalse();
    expect(cmp.open).toBeTrue();
  });
});

describe('NotificationsBellComponent — destinations et logo marque', () => {
  function make2(navigate:any) {
    return new NotificationsBellComponent(
      { currentUser:null, markNotificationRead:async()=>({}), deleteNotification:async()=>({}), conversations:async()=>[{id:'conv-42',status:'approved',otherName:"Chefs’ Compass",otherDeleted:false}] } as unknown as ApiService,
      { isLoggedIn:()=>true } as unknown as AuthUserService,
      { lang:'fr', t:(s:string)=>s } as unknown as LanguageService,
      { open:()=>undefined } as unknown as LoginModalService,
      { navigate } as unknown as Router,
      { nativeElement:document.createElement('div') } as ElementRef<HTMLElement>,
      { getFormattedRecipeName:(s:string)=>s } as unknown as ConverterRecipesService,
    );
  }
  it('message Chefs’ Compass ouvre conversation exacte et marque lu', async () => {
    const navigate=jasmine.createSpy('navigate').and.resolveTo(true);
    const c=make2(navigate); c.open=true; c.unreadCount=1;
    const n:any={id:'n1',type:'message-received',actorName:"Chefs' Compass",actorPhoto:'cc-orange.png',conversationId:'conv-42',read:false};
    expect(c.isChefCompass(n)).toBeTrue();
    await c.openNotification(n);
    expect(n.read).toBeTrue(); expect(c.unreadCount).toBe(0); expect(c.open).toBeFalse();
    expect(navigate).toHaveBeenCalledWith(['/conversations'],{queryParams:{conversation:'conv-42'}});
  });
  it('destinations recette, invitation, profil et admin seule', async () => {
    const navigate=jasmine.createSpy('navigate').and.resolveTo(true); const c=make2(navigate);
    await c.openNotification({id:'1',type:'comment-created',recipeSlug:'arepa',recipeId:'7',read:true});
    await c.openNotification({id:'2',type:'request-received',read:true});
    await c.openNotification({id:'3',type:'profile-photo-rejected',read:true});
    await c.openNotification({id:'4',type:'admin-notification',actorName:'Chef Compass',read:true});
    expect(navigate.calls.allArgs()).toEqual([
      [['/recipes','arepa'],{queryParams:{recipeId:'7'}}],
      [['/conversations'],{queryParams:{view:'invitations'}}],
      [['/mon-profil']],
      [['/conversations']],
    ]);
  });
});

describe('NotificationsBellComponent — notifications orphelines', () => {
  function make3(navigate:any, conversations:any) {
    return new NotificationsBellComponent(
      { currentUser:null, markNotificationRead:async()=>({}), deleteNotification:async()=>({}), conversations } as unknown as ApiService,
      { isLoggedIn:()=>true } as unknown as AuthUserService,
      { lang:'fr', t:(s:string)=>s } as unknown as LanguageService,
      { open:()=>undefined } as unknown as LoginModalService,
      { navigate } as unknown as Router,
      { nativeElement:document.createElement('div') } as ElementRef<HTMLElement>,
      { getFormattedRecipeName:(s:string)=>s } as unknown as ConverterRecipesService,
    );
  }
  it('chat supprimé : clic retourne à la liste Discussions sans fil verrouillé', async () => {
    const navigate=jasmine.createSpy('navigate').and.resolveTo(true);
    const c=make3(navigate, async()=>[]);
    const n:any={id:'orphan',type:'message-received',actorName:'Chef not found',conversationId:'gone',read:false};
    c.notifications=[n]; c.unreadCount=1; c.open=true;
    await c.openNotification(n);
    expect(c.notifications.length).toBe(0);
    expect(c.unreadCount).toBe(0);
    expect(navigate).toHaveBeenCalledWith(['/conversations']);
  });
  it('conversation encore autorisée : clic ouvre exactement ce fil', async () => {
    const navigate=jasmine.createSpy('navigate').and.resolveTo(true);
    const c=make3(navigate, async()=>[{id:'c9',status:'approved',otherName:'Marie',otherDeleted:false}]);
    await c.openNotification({id:'ok',type:'message-received',actorName:'Marie',conversationId:'c9',read:true});
    expect(navigate).toHaveBeenCalledWith(['/conversations'],{queryParams:{conversation:'c9'}});
  });
});
