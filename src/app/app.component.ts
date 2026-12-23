import { Component, HostListener, OnInit } from '@angular/core';
import { LoginModalService } from './services/login-modal/login-modal.service';
import { Router, NavigationEnd } from '@angular/router';
import { filter } from 'rxjs/operators';
import { ApiService } from './services/api/api.service';
import { RecipesService } from './services/recipes/recipes.service';
import { AuthUserService } from './services/auth-user/auth-user.service';
import { UsersService } from './services/users/users.service';
import { environment } from '../environments/environment';
import { SeoService } from './services/seo/seo.service';
@Component({ selector: 'app-root', templateUrl: './app.component.html', styleUrls: ['./app.component.scss'] })
export class AppComponent implements OnInit {
  isNavbarAbove = false; isLoginModalVisible = false; searchQuery = '';
  flashMessage = '';
  maintenanceVisible = !!(environment as any).maintenanceBanner && (() => { try { return sessionStorage.getItem('chefcompass-maintenance-closed') !== '1'; } catch { return true; } })();
  closeMaintenance(): void { this.maintenanceVisible = false; try { sessionStorage.setItem('chefcompass-maintenance-closed','1'); } catch {} }
  recipesSource: 'loading' | 'api' | 'demo' = 'loading';
  private lastPath = '/';
  constructor(private loginModal: LoginModalService, private router: Router, private api: ApiService, private recipesService: RecipesService, private authUser: AuthUserService, private users: UsersService, private seo: SeoService) {}
  ngOnInit(): void {
    if (this.api.enabled) { this.authUser.validateSessionOnLoad().then((state) => { if (state === 'ended') { this.users.setGuestMode(); const lang=(localStorage.getItem('chefcompass-lang')||document.documentElement.lang||'fr').slice(0,2); this.flashMessage = lang==='es' ? 'Tu sesión ha terminado. Vuelve a iniciar sesión o crea tu cuenta.' : lang==='en' ? 'Your session has ended. Sign in again or create your account.' : 'Ta session est terminée. Reconnecte-toi ou recrée ton compte.'; setTimeout(() => (this.flashMessage = ''), 7000); } }).catch(() => {}); }
    if (this.api.enabled) this.api.health().catch(() => { /* API en veille Render : fallback démo étiqueté */ });
    // Lien de confirmation e-mail : /?verify-email-token=… → POST /auth/verify-email
    try {
      const resetToken = new URLSearchParams(window.location.search).get('reset-password-token');
      if (resetToken) { window.history.replaceState({}, '', window.location.pathname + window.location.hash); this.loginModal.open({ mode: 'reset', resetToken }); }
      const token = new URLSearchParams(window.location.search).get('verify-email-token');
      if (token) {
        window.history.replaceState({}, '', window.location.pathname + window.location.hash);
        this.api.verifyEmail(token)
          .then((r:any) => { const lang=(localStorage.getItem('chefcompass-lang')||document.documentElement.lang||'fr').slice(0,2); const pending=r?.moderationStatus==='pending'; this.flashMessage = lang==='es' ? (pending?'Correo confirmado ✅ Ahora espera la validación del administrador; luego podrás iniciar sesión.':'Correo confirmado ✅ Ya puedes iniciar sesión.') : lang==='en' ? (pending?'Email confirmed ✅ Now awaiting administrator approval; then you can sign in.':'Email confirmed ✅ You can now sign in.') : (pending?'E-mail confirmé ✅ En attente de validation administrateur, puis tu pourras te connecter.':'E-mail confirmé ✅ Tu peux te connecter.'); setTimeout(() => (this.flashMessage = ''), 6000); })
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
      const pages: Record<string, [string, string]> = {
        '/': ['ChefCompass — Recettes faciles, favoris et communauté de chefs', '50 recettes FR/EN/ES, coût par portion, filtres par goût et allergènes, favoris et communauté de passionnés de cuisine.'],
        '/recipes': ['Toutes les recettes | ChefCompass', 'Parcours les recettes ChefCompass par goût, pays, allergènes, temps et budget, en français, anglais et espagnol.'],
        '/community': ['Communauté de chefs | ChefCompass', 'Découvre les profils de passionnés de cuisine, leurs recettes et leurs versions des grands plats.'],
        '/about': ['À propos et équipe | ChefCompass', 'ChefCompass célèbre le métier, la curiosité et la joie de la table. Découvre l’équipe derrière le projet.'],
      };
      const page = pages[path];
      if (page) this.seo.setPage({ title: page[0], description: page[1], path });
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
  showLoginModal(): void { this.loginModal.open(); }
  updateNavbarPosition(): void { this.isNavbarAbove = true; } // Arturo 2026-12-23 : header haut toujours, nav basse fixe séparée
}
