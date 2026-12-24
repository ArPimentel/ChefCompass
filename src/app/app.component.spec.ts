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

import { sectionSwipeTarget, isSectionSwipeBlocked, isHomePath } from './app.component';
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

describe('isSectionSwipeBlocked — zones protégées du swipe de section', () => {
  function el(html: string): HTMLElement {
    const host = document.createElement('div');
    host.innerHTML = html;
    document.body.appendChild(host);
    return host.firstElementChild as HTMLElement;
  }
  afterEach(() => { document.body.innerHTML = ''; });
  it('fond et texte non interactifs : swipe autorisé', () => {
    expect(isSectionSwipeBlocked(el('<section><h1>Titre</h1><p>Texte</p></section>').querySelector('p'))).toBeFalse();
    expect(isSectionSwipeBlocked(el('<div class="hero"></div>'))).toBeFalse();
  });
  it('interactif, formulaire, chat, modale, chips, cartes : bloqué', () => {
    for (const html of [
      '<a href="/recipes">Recettes</a>', '<button type="button">OK</button>',
      '<form><div class="champ"></div></form>', '<div class="chat"><p>msg</p></div>',
      '<div class="modal"><p>x</p></div>', '<div class="taste-chips"><span>Salé</span></div>',
      '<app-card-recipes><div></div></app-card-recipes>', '<input type="range">',
      '<label>Nom</label>', '<div role="dialog"><p>x</p></div>',
    ]) {
      const node = el(html);
      expect(isSectionSwipeBlocked(node.querySelector('p, span, div') || node)).withContext(html).toBeTrue();
    }
  });
  it('conteneur à défilement horizontal : bloqué', () => {
    const scroller = el('<div style="overflow-x:auto;width:100px"><div style="width:400px">large</div></div>');
    expect(isSectionSwipeBlocked(scroller.firstElementChild)).toBeTrue();
  });
  it('cible absente : bloqué', () => {
    expect(isSectionSwipeBlocked(null)).toBeTrue();
  });
});

describe('isHomePath — accueil immersif seulement', () => {
  it('racine, query et fragment : accueil', () => {
    expect(isHomePath('/')).toBeTrue();
    expect(isHomePath('/?welcome=1')).toBeTrue();
    expect(isHomePath('/#contenu')).toBeTrue();
    expect(isHomePath('')).toBeTrue();
  });
  it('autres pages : header habituel', () => {
    for (const path of ['/recipes', '/community', '/mon-profil', '/admin']) {
      expect(isHomePath(path)).withContext(path).toBeFalse();
    }
  });
});
