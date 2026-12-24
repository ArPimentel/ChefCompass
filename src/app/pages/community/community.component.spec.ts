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
