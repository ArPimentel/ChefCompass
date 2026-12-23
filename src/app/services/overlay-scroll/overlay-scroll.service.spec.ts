import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { OverlayScrollService } from './overlay-scroll.service';

describe('OverlayScrollService', () => {
  let service: OverlayScrollService;
  let tall: HTMLDivElement;
  let opener: HTMLButtonElement;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [{ provide: MatDialog, useValue: { open: jasmine.createSpy('open') } }],
    });
    service = TestBed.inject(OverlayScrollService);
    tall = document.createElement('div');
    tall.style.height = '4000px';
    opener = document.createElement('button');
    opener.textContent = 'Ouvrir';
    document.body.append(tall, opener);
    window.scrollTo(0, 900);
    opener.focus({ preventScroll: true });
    window.scrollTo(0, 900);
  });

  afterEach(() => {
    tall.remove();
    opener.remove();
    document.body.removeAttribute('style');
    document.body.classList.remove('cc-overlay-open');
    document.documentElement.removeAttribute('style');
    window.scrollTo(0, 0);
  });

  it('restaure scroll exact et focus après une modale verrouillée', () => {
    const before = window.scrollY;
    const handle = service.acquire({ lockPage: true, opener });
    expect(document.body.style.position).toBe('fixed');
    expect(document.body.style.top).toBe(`-${before}px`);

    handle.release(true);

    expect(document.body.style.position).toBe('');
    expect(window.scrollY).toBe(before);
    expect(document.activeElement).toBe(opener);
  });

  it('restaure aussi un menu léger sans verrouiller la page', () => {
    const before = window.scrollY;
    const handle = service.acquire({ opener });
    expect(document.body.style.position).toBe('');
    window.scrollTo(0, 2000);
    handle.release(true);
    expect(window.scrollY).toBe(before);
    expect(document.activeElement).toBe(opener);
  });

  it('conserve la première capture quand les couches s’empilent', () => {
    const before = window.scrollY;
    const guestGate = service.acquire({ lockPage: true, opener });
    const login = service.acquire({ lockPage: true });
    guestGate.release(false);
    expect(document.body.style.position).toBe('fixed');
    login.release(true);
    expect(window.scrollY).toBe(before);
    expect(document.activeElement).toBe(opener);
  });

  it('fige les animations tant qu’une couche est ouverte, reprend après la dernière', () => {
    const events: boolean[] = [];
    const listener = (e: Event) => events.push(!!(e as CustomEvent).detail?.open);
    window.addEventListener('cc-overlay-state', listener);
    const first = service.acquire({ lockPage: true, opener });
    const second = service.acquire({ opener });
    expect(document.body.classList.contains('cc-overlay-open')).toBeTrue();
    first.release(false);
    expect(document.body.classList.contains('cc-overlay-open')).toBeTrue();
    second.release(false);
    expect(document.body.classList.contains('cc-overlay-open')).toBeFalse();
    window.removeEventListener('cc-overlay-state', listener);
    expect(events).toEqual([true, false]);
  });

  it('ne restaure pas quand la fermeture navigue ou supprime le contenu', () => {
    const handle = service.acquire({ lockPage: true, opener });
    handle.release(false);
    expect(document.body.style.position).toBe('');
  });
});
