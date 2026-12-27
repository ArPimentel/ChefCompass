import { Component, AfterViewInit, OnDestroy, Output, EventEmitter } from '@angular/core';

// Timing du chapeau blanc (Arturo, 2026-12-26) : avant, il attendait la
// fin des trois segments précédents (2000 + 2000 + 1800 = 5800 ms), puis
// descendait pendant 1000 ms et s'arrêtait à 6800 ms. Il démarre
// maintenant 2000 ms plus tôt, à 3800 ms, et s'arrête à 4800 ms. La
// descente garde sa durée de 1000 ms et son easeInOutSine : accélération
// douce au départ, décélération douce à l'arrivée, aucun rebond.
export const HAT_DESCENT_START_MS = 3800;
export const HAT_DESCENT_DURATION_MS = 1000;
export const HAT_DESCENT_END_MS = HAT_DESCENT_START_MS + HAT_DESCENT_DURATION_MS;

@Component({
  selector: 'app-logo-and-greeting',
  templateUrl: './logo-and-greeting.component.html',
  styleUrls: ['./logo-and-greeting.component.scss'],
})
export class LogoAndGreetingComponent implements AfterViewInit, OnDestroy {
  private destroyed = false;
  private redirectTimer: ReturnType<typeof setTimeout> | null = null;
  private animations: any[] = [];
  private overlayOpen = false;
  private onOverlayState = (event: Event): void => {
    this.overlayOpen = !!(event as CustomEvent).detail?.open;
    // Pause = frame courante conservée ; play = reprise au même point,
    // aucun redémarrage ni saut visuel.
    this.animations.forEach((a) => {
      try { this.overlayOpen ? a.pause() : a.play(); } catch { /* terminée */ }
    });
    if (this.overlayOpen && this.redirectTimer) {
      clearTimeout(this.redirectTimer);
      this.redirectTimer = null;
    }
  };
  @Output() animationComplete = new EventEmitter<void>();


  ngAfterViewInit() {
    this.overlayOpen = document.body.classList.contains('cc-overlay-open');
    window.addEventListener('cc-overlay-state', this.onOverlayState);
    this.create_animation();
  }

  ngOnDestroy(): void {
    // Si l'utilisateur quitte l'accueil pendant l'intro (Favoris,
    // Ajouter…), l'animation ne doit jamais le ramener de force
    // sur Recettes quelques secondes plus tard.
    this.destroyed = true;
    window.removeEventListener('cc-overlay-state', this.onOverlayState);
    if (this.redirectTimer) { clearTimeout(this.redirectTimer); this.redirectTimer = null; }
    this.animations.forEach((a) => { try { a.pause(); } catch { /* déjà terminée */ } });
    this.animations = [];
  }

  async create_animation() {
    // Animations réduites demandées : aucune animation, on garde
    // seulement la redirection douce vers Recettes.
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      // Aucun mouvement : le chapeau est posé immédiatement dans sa
      // position finale, exactement comme à la fin de l'animation.
      document.querySelectorAll<SVGPathElement>('.path3').forEach((hat) => {
        hat.style.transform = 'translate(-5px, 5px) rotate(-10deg)';
        hat.style.opacity = '1';
        hat.style.fill = '#eeeeee';
      });
      // Accueil : aucune bascule automatique, l'utilisateur reste sur place.
      this.animationComplete.emit();
      return;
    }
    // Chargé en différé : animejs ne pèse plus sur le bundle initial
    // (ouverture de la modale compte plus rapide partout).
    const anime = ((await import('animejs/lib/anime.es.js')) as any).default;
    if (this.destroyed) return;
    const timeline2 = anime.timeline({
      direction: 'linear',
      duration: 3000,
      transformOrigin: '50% 50%',
      loop: false,
    });

    timeline2.add({
      targets: '.path',
      fill: '#181a1b',
      translateX: [0, 0],
      opacity: {
        value: 1,
        duration: 50,
        easing: 'linear',
      },
      duration: 2000,
      easing: 'linear',
      offset: 100,
    });

    timeline2.add({
      targets: '.path_s',
      fill: '#e9e9e9',
      translateX: [0, 0],
      opacity: {
        value: 1,
        duration: 50,
        easing: 'linear',
      },
      duration: 2000,
      easing: 'linear',
      offset: 100,
    });

    timeline2.add({
      targets: '.path2',
      fill: '#f96b11',
      fillOpacity: 0.9,
      translateY: [0, 0],
      opacity: {
        value: 1,
        duration: 5,
        easing: 'linear',
      },
      duration: 600 * 3,
      easing: 'linear',
    });

    timeline2.add({
      targets: '.path3',
      translateY: [50, 5],
      translateX: [-5, -5],
      rotate: -10,
      opacity: {
        value: 1,
        duration: 200,
        easing: 'linear',
      },
      fill: '#eeeeee',
      duration: HAT_DESCENT_DURATION_MS,
      easing: 'easeInOutSine',
    }, HAT_DESCENT_START_MS);

    const svgPath = document.querySelectorAll('.path');

    const svgText = anime({
      targets: svgPath,
      loop: false,
      direction: 'normal',
      strokeDashoffset: [anime.setDashoffset, 0],
      easing: 'easeInOutSine',
      duration: 2600,
      fill: '#181a1b',

      delay: (_el: any, i: number) => {
        return i * 110;
      },
    });

    const svgPath_s = document.querySelectorAll('.path_s');

    const svgText_s = anime({
      targets: svgPath_s,
      loop: false,
      direction: 'normal',
      strokeDashoffset: [anime.setDashoffset, 0],
      easing: 'easeInOutSine',
      duration: 2600,
      fill: '#e9e9e9',

      delay: (_el: any, i: number) => {
        return i * 110;
      },
    });

    const svgPath2 = document.querySelectorAll('.path2');

    const svgText2 = anime({
      targets: svgPath2,
      loop: false,
      direction: 'static',
      strokeDashoffset: [anime.setDashoffset, 0],
      easing: 'easeInOutSine',
      duration: 2600,
      fill: '#181a1b',
      delay: (_el: any, i: number) => {
        return i * 110;
      },
    });

    const svgPath3 = document.querySelectorAll('.path3');

    const svgText3 = anime({
      targets: svgPath3,
      loop: false,
      direction: 'normal',
      strokeDashoffset: [anime.setDashoffset, 0],
      easing: 'easeInOutSine',
      duration: 3200,
      fill: '#eeeeee',
      delay: (_el: any, i: number) => {
        return i * 260;
      },
    });

    this.animations.push(timeline2, svgText, svgText_s, svgText2, svgText3);
    // Modale déjà ouverte pendant le chargement d'animejs : figée d'emblée.
    if (this.overlayOpen) this.animations.forEach((a) => { try { a.pause(); } catch { /* noop */ } });
    timeline2.finished.then(() => {
      // Accueil : aucune bascule automatique, l'utilisateur reste sur place.
      this.animationComplete.emit();
    });
  }

}
