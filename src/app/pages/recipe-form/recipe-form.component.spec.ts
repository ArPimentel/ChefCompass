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

describe('RecipeFormComponent swipe carte entière', () => {
  function bare(step=2): any { const c:any=Object.create(RecipeFormComponent.prototype); c.currentStep=step; c.flushDraft=()=>{}; c.host={nativeElement:{querySelector:()=>null}}; return c; }
  const ev=(target:any,x:number,y:number):any=>({target,changedTouches:[{clientX:x,clientY:y}]});
  it('swipe depuis un champ texte change étape', () => { const c=bare(); const input=document.createElement('input'); document.body.appendChild(input); c.onFormTouchStart(ev(input,200,100)); c.onFormTouchEnd(ev(input,110,108)); expect(c.currentStep).toBe(3); input.remove(); });
  it('petit déplacement dans champ ne change pas étape', () => { const c=bare(); const input=document.createElement('input'); c.onFormTouchStart(ev(input,200,100)); c.onFormTouchEnd(ev(input,175,102)); expect(c.currentStep).toBe(2); });
  it('scroll vertical depuis textarea ne change pas étape', () => { const c=bare(); const ta=document.createElement('textarea'); c.onFormTouchStart(ev(ta,200,100)); c.onFormTouchEnd(ev(ta,130,220)); expect(c.currentStep).toBe(2); });
  it('bouton et curseur protégés', () => { const c=bare(); const b=document.createElement('button'); c.onFormTouchStart(ev(b,200,100)); c.onFormTouchEnd(ev(b,100,100)); expect(c.currentStep).toBe(2); const r=document.createElement('input'); r.type='range'; c.onFormTouchStart(ev(r,200,100)); c.onFormTouchEnd(ev(r,100,100)); expect(c.currentStep).toBe(2); });
});
