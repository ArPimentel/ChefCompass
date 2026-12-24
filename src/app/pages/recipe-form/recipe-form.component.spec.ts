import { ComponentFixture, TestBed } from '@angular/core/testing';

import { RecipeFormComponent } from './recipe-form.component';

describe('RecipeFormComponent', () => {
  let component: RecipeFormComponent;
  let fixture: ComponentFixture<RecipeFormComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [RecipeFormComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(RecipeFormComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});

describe('RecipeFormComponent navigation libre', () => {
  function bare(): any {
    const c: any = Object.create(RecipeFormComponent.prototype);
    c.currentStep = 1;
    c.flushDraft = () => {};
    c.host = { nativeElement: { querySelector: () => null } };
    return c;
  }
  it('parcours vide 1→2→3→4 sans blocage', () => {
    const c = bare();
    c.nextStep(); expect(c.currentStep).toBe(2);
    c.goToStep(3); expect(c.currentStep).toBe(3);
    c.nextStep(); expect(c.currentStep).toBe(4);
    c.goToStep(2); expect(c.currentStep).toBe(2);
  });
  it('bornes 1 et 4 respectées', () => {
    const c = bare();
    c.previousStep(); expect(c.currentStep).toBe(1);
    c.goToStep(4); c.nextStep(); expect(c.currentStep).toBe(4);
  });
});
