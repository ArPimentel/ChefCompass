import { AllRecipesComponent } from './all-recipes.component';

describe('AllRecipesComponent taste filters', () => {
  let component: AllRecipesComponent;

  beforeEach(() => {
    component = new AllRecipesComponent({} as any, { currentUser: null } as any);
  });

  it('starts on Everything', () => {
    expect(component.taste).toBe('');
  });

  it('selects a taste, then re-clicking it returns to Everything', () => {
    component.chooseTaste('spicy');
    expect(component.taste).toBe('spicy');
    component.chooseTaste('spicy');
    expect(component.taste).toBe('');
  });

  it('switches directly between tastes and Everything stays Everything', () => {
    component.chooseTaste('spicy');
    component.chooseTaste('sweet');
    expect(component.taste).toBe('sweet');
    component.chooseTaste('');
    expect(component.taste).toBe('');
    component.chooseTaste('');
    expect(component.taste).toBe('');
  });
});
