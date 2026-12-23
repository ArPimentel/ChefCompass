import { Component, AfterViewInit, OnDestroy, Output, EventEmitter } from '@angular/core';
import { Router } from '@angular/router';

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
  private animationFinished = false;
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
    } else if (!this.overlayOpen && this.animationFinished) {
      this.scheduleRedirect(500);
    }
  };
  @Output() animationComplete = new EventEmitter<void>();

  constructor(private router: Router) {}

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
      this.animationFinished = true;
      if (!this.overlayOpen) this.scheduleRedirect(500);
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
    });

    const svgPath = document.querySelectorAll('.path');

    const svgText = anime({
      targets: svgPath,
      loop: false,
      direction: 'normal',
      strokeDashoffset: [anime.setDashoffset, 0],
      easing: 'easeInOutSine',
      duration: 2600,
      fill: '#181a1b',

      delay: (el: any, i: number) => {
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

      delay: (el: any, i: number) => {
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
      delay: (el: any, i: number) => {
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
      delay: (el: any, i: number) => {
        return i * 260;
      },
    });

    this.animations.push(timeline2, svgText, svgText_s, svgText2, svgText3);
    // Modale déjà ouverte pendant le chargement d'animejs : figée d'emblée.
    if (this.overlayOpen) this.animations.forEach((a) => { try { a.pause(); } catch { /* noop */ } });
    timeline2.finished.then(() => {
      this.animationFinished = true;
      if (!this.overlayOpen) this.scheduleRedirect(500);
    });
  }

  private scheduleRedirect(delayMs: number): void {
    if (this.destroyed || this.overlayOpen || this.redirectTimer) { return; }
    this.redirectTimer = setTimeout(() => {
        // Redirection seulement si on est toujours sur l'accueil :
        // un clic Favoris/Ajouter pendant l'intro gagne toujours.
        const path = (this.router.url || '/').split(/[?#]/)[0] || '/';
        if (!this.destroyed && path === '/') {
          this.router.navigate(['/recipes']);
        }
      }, delayMs);
  }
}
