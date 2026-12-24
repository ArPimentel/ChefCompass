import { SingleRecipeComponent } from './single-recipe.component';

describe('SingleRecipeComponent portions et ingrédients', () => {
  let component: SingleRecipeComponent;
  beforeEach(() => {
    const language: any = { lang: 'fr', t: (x: string) => x };
    component = new SingleRecipeComponent(language, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any);
    component.recipe = { servings: 4 } as any;
  });
  it('met les quantités à l’échelle des portions', () => {
    component.changeServings(4);
    expect(component.servings).toBe(8);
    expect(component.scaleQuantity('200 gr')).toBe('400 gr');
    expect(component.scaleQuantity('1/2 teaspoon')).toBe('1 teaspoon');
    expect(component.scaleQuantity('2-3')).toBe('4–6');
  });
  it('ne touche pas aux quantités libres', () => {
    component.changeServings(4);
    expect(component.scaleQuantity('To taste')).toBe('To taste');
    expect(component.scaleQuantity('For garnish')).toBe('For garnish');
  });
  it('borne les portions et coche les ingrédients', () => {
    component.changeServings(-99);
    expect(component.servings).toBe(1);
    component.toggleIngredient(0, true);
    component.toggleIngredient(1, true);
    component.toggleIngredient(0, false);
    expect(component.checkedCount).toBe(1);
    component.resetIngredientChecks();
    expect(component.checkedCount).toBe(0);
  });
});
