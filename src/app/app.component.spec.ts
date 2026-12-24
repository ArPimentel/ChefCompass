import { TestBed } from '@angular/core/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { AppComponent } from './app.component';

describe('AppComponent', () => {
  beforeEach(() =>
    TestBed.configureTestingModule({
      imports: [RouterTestingModule],
      declarations: [AppComponent],
    })
  );

  it('should create the app', () => {
    const fixture = TestBed.createComponent(AppComponent);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });
});

import { sectionSwipeTarget } from './app.component';
describe('sectionSwipeTarget — gestes mobile', () => {
  it('balayage gauche = section suivante, droite = précédente', () => {
    expect(sectionSwipeTarget('/', -120)).toBe('/recipes');
    expect(sectionSwipeTarget('/recipes', 120)).toBe('/');
    expect(sectionSwipeTarget('/community', -120)).toBe('/mon-profil');
  });
  it('bords et petit geste : rien', () => {
    expect(sectionSwipeTarget('/', 120)).toBeNull();
    expect(sectionSwipeTarget('/mon-profil', -120)).toBeNull();
    expect(sectionSwipeTarget('/recipes', -40)).toBeNull();
    expect(sectionSwipeTarget('/admin', -120)).toBeNull();
  });
});
