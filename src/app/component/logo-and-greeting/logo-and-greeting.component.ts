import { Component, AfterViewInit, OnDestroy, Output, EventEmitter } from '@angular/core';
import anime from 'animejs/lib/anime.es.js';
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
  @Output() animationComplete = new EventEmitter<void>();

  constructor(private router: Router) {}

  ngAfterViewInit() {
    this.create_animation();
  }

  ngOnDestroy(): void {
    // Si l'utilisateur quitte l'accueil pendant l'intro (Favoris,
    // Ajouter…), l'animation ne doit jamais le ramener de force
    // sur Recettes quelques secondes plus tard.
    this.destroyed = true;
    if (this.redirectTimer) { clearTimeout(this.redirectTimer); this.redirectTimer = null; }
    this.animations.forEach((a) => { try { a.pause(); } catch { /* déjà terminée */ } });
    this.animations = [];
  }

  create_animation() {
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

      delay: (el, i) => {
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

      delay: (el, i) => {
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
      delay: (el, i) => {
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
      delay: (el, i) => {
        return i * 260;
      },
    });

    this.animations.push(timeline2, svgText, svgText_s, svgText2, svgText3);
    timeline2.finished.then(() => {
      if (this.destroyed) { return; }
      this.redirectTimer = setTimeout(() => {
        // Redirection seulement si on est toujours sur l'accueil :
        // un clic Favoris/Ajouter pendant l'intro gagne toujours.
        const path = (this.router.url || '/').split(/[?#]/)[0] || '/';
        if (!this.destroyed && path === '/') {
          this.router.navigate(['/recipes']);
        }
      }, 500);
    });
  }
}
