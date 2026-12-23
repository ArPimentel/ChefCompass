import { Component, HostListener, OnInit } from '@angular/core';
import { LoginModalComponent } from './component/login-modal/login-modal.component';
import { BsModalService } from 'ngx-bootstrap/modal';
import { Router, NavigationEnd } from '@angular/router';
import { filter } from 'rxjs/operators';
import { ApiService } from './services/api/api.service';
import { RecipesService } from './services/recipes/recipes.service';
@Component({ selector: 'app-root', templateUrl: './app.component.html', styleUrls: ['./app.component.scss'] })
export class AppComponent implements OnInit {
  isNavbarAbove = false; isLoginModalVisible = false; searchQuery = '';
  flashMessage = '';
  recipesSource: 'loading' | 'api' | 'demo' = 'loading';
  private lastPath = '/';
  constructor(private modalService: BsModalService, private router: Router, private api: ApiService, private recipesService: RecipesService) {}
  ngOnInit(): void {
    if (this.api.enabled) this.api.health().catch(() => { /* API en veille Render : fallback démo étiqueté */ });
    // Lien de confirmation e-mail : /?verify-email-token=… → POST /auth/verify-email
    try {
      const resetToken = new URLSearchParams(window.location.search).get('reset-password-token');
      if (resetToken) { window.history.replaceState({}, '', window.location.pathname + window.location.hash); this.modalService.show(LoginModalComponent, { initialState: { mode: 'reset', resetToken } }); }
      const token = new URLSearchParams(window.location.search).get('verify-email-token');
      if (token) {
        window.history.replaceState({}, '', window.location.pathname + window.location.hash);
        this.api.verifyEmail(token)
          .then(() => { this.flashMessage = 'E-mail confirmé ✅ Tu peux te connecter.'; setTimeout(() => (this.flashMessage = ''), 6000); })
          .catch(() => { this.flashMessage = 'Lien de confirmation invalide ou expiré. Demande un nouvel e-mail.'; setTimeout(() => (this.flashMessage = ''), 6000); });
      }
    } catch { /* URL illisible */ }
    this.recipesService.source$.subscribe((source) => { this.recipesSource = source; });
    this.updateNavbarPosition();
    this.initImmersive();
    // Mémorise d'où l'on vient avant Ajouter une recette, pour qu'Annuler
    // ramène à cette page (accueil, communauté, favoris, profil...).
    this.router.events.pipe(filter((e) => e instanceof NavigationEnd)).subscribe((e) => {
      const path = ((e as NavigationEnd).urlAfterRedirects || '/').split(/[?#]/)[0] || '/';
      try {
        if (path === '/add-recipe' && this.lastPath !== '/add-recipe') {
          sessionStorage.setItem('chefcompass-before-add', this.lastPath);
        }
        const flash = sessionStorage.getItem('chefcompass-flash');
        if (flash) {
          sessionStorage.removeItem('chefcompass-flash');
          this.flashMessage = flash;
          setTimeout(() => (this.flashMessage = ''), 4500);
        }
      } catch { /* stockage indisponible */ }
      this.lastPath = path;
    });
  }
  @HostListener('window:resize') onWindowResize(): void { this.updateNavbarPosition(); }
  /* Desktop immersif simplifié : parallaxe douce des bannières, révélation au
     scroll. Desktop uniquement, jamais si animations réduites. Aucun effet mobile. */
  private initImmersive(): void {
    const fine = window.matchMedia("(min-width: 1024px) and (pointer: fine)").matches;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!fine || reduced) return;
    document.body.classList.add("immersive");
    let raf = 0;
    window.addEventListener("scroll", () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        document.body.style.setProperty("--parallax", String(Math.round(window.scrollY * 0.18)) + "px");
        raf = 0;
      });
    }, { passive: true });
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (en.isIntersecting) { en.target.classList.add("is-revealed"); io.unobserve(en.target); }
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -6% 0px" });
    const scan = () => document
      .querySelectorAll("app-card-recipes, .community_card, .community_share, .taste-banner")
      .forEach((el) => { if (!el.classList.contains("reveal")) el.classList.add("reveal"); if (!el.classList.contains("is-revealed")) io.observe(el); });
    scan();
    this.router.events.pipe(filter((e) => e instanceof NavigationEnd)).subscribe(() => setTimeout(scan, 300));
  }

  onSearchQueryChanged(query: string): void { this.searchQuery = query; }
  showLoginModal(): void { this.modalService.show(LoginModalComponent, { initialState: {}, backdrop: true, keyboard: true, ignoreBackdropClick: false }); }
  updateNavbarPosition(): void { this.isNavbarAbove = true; } // Arturo 2026-12-23 : header haut toujours, nav basse fixe séparée
}
