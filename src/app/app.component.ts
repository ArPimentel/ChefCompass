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
import { SiteContentService } from './services/site-content/site-content.service';
import { LanguageService } from './services/language/language.service';
import { PresenceService } from './services/presence/presence.service';
import { ToastService } from './services/toast/toast.service';
export const SECTION_ORDER = ['/', '/recipes', '/add-recipe', '/community', '/mon-profil'];
/** Balayage de bord mobile : section suivante (gauche) ou précédente (droite). */
export function sectionSwipeTarget(path: string, dx: number): string | null {
  const i = SECTION_ORDER.indexOf(path);
  if (i < 0 || Math.abs(dx) < 80) return null;
  const next = dx < 0 ? i + 1 : i - 1;
  return next >= 0 && next < SECTION_ORDER.length ? SECTION_ORDER[next] : null;
}
@Component({ selector: 'app-root', templateUrl: './app.component.html', styleUrls: ['./app.component.scss'] })
export class AppComponent implements OnInit {
  isNavbarAbove = false; isLoginModalVisible = false; searchQuery = '';
  flashMessage = '';
  private maintenanceClosedFor = '';
  get maintenanceText(): string { return this.siteContent.content.maintenance.text[this.language.lang]; }
  get maintenanceVisible(): boolean {
    if (!this.siteContent.content.maintenance.enabled) return false;
    if (this.maintenanceClosedFor === this.maintenanceText) return false;
    try { return localStorage.getItem('chefcompass-maintenance-closed') !== this.maintenanceText; } catch { return true; }
  }
  closeMaintenance(): void { this.maintenanceClosedFor = this.maintenanceText; try { localStorage.setItem('chefcompass-maintenance-closed', this.maintenanceText); } catch {} }
  recipesSource: 'loading' | 'api' | 'demo' = 'loading';
  private lastPath = '/';
  private edgeTouch: { x: number; y: number } | null = null;
  constructor(private loginModal: LoginModalService, private router: Router, private api: ApiService, private recipesService: RecipesService, private authUser: AuthUserService, private users: UsersService, private seo: SeoService, private siteContent: SiteContentService, private language: LanguageService, private presence: PresenceService, public toast: ToastService) {}
  ngOnInit(): void {
    this.siteContent.load();
    this.presence.start(); // heartbeat présence + session 12 s, tous appareils
    this.authUser.sessionEndedEvent.subscribe(() => this.onSessionEnded());
    if (this.api.enabled) { this.authUser.validateSessionOnLoad().then((state) => { if (state === 'ended' && !this.flashMessage) { this.users.setGuestMode(); const lang=(localStorage.getItem('chefcompass-lang')||document.documentElement.lang||'fr').slice(0,2); this.flashMessage = lang==='es' ? 'Tu sesión ha terminado. Vuelve a iniciar sesión o crea tu cuenta.' : lang==='en' ? 'Your session has ended. Sign in again or create your account.' : 'Ta session est terminée. Reconnecte-toi ou recrée ton compte.'; setTimeout(() => (this.flashMessage = ''), 7000); } }).catch(() => {}); }
    if (this.api.enabled) this.api.health().catch(() => { /* API en veille Render : fallback démo étiqueté */ });
    // Lien de confirmation e-mail : /?verify-email-token=… → POST /auth/verify-email
    try {
      const resetToken = new URLSearchParams(window.location.search).get('reset-password-token');
      if (resetToken) { window.history.replaceState({}, '', window.location.pathname + window.location.hash); this.loginModal.open({ mode: 'reset', resetToken }); }
      const token = new URLSearchParams(window.location.search).get('verify-email-token');
      const welcome = new URLSearchParams(window.location.search).get('welcome');
      if (welcome && !token) {
        window.history.replaceState({}, '', window.location.pathname + window.location.hash);
        const lang=(localStorage.getItem('chefcompass-lang')||document.documentElement.lang||'fr').slice(0,2);
        if (this.api.hasToken) { this.flashMessage = lang==='es' ? 'Completa tu perfil para unirte a la comunidad.' : lang==='en' ? 'Complete your profile to join the community.' : 'Complète ton profil pour rejoindre la communauté.'; }
        else { this.flashMessage = lang==='es' ? 'Cuenta confirmada ✅ Inicia sesión para completar tu perfil.' : lang==='en' ? 'Account confirmed ✅ Sign in to complete your profile.' : 'Compte confirmé ✅ Connecte-toi pour compléter ton profil.'; this.loginModal.open(); }
        setTimeout(() => (this.flashMessage = ''), 7000);
      }
      if (token) {
        window.history.replaceState({}, '', window.location.pathname + window.location.hash);
        this.api.verifyEmail(token)
          .then(async (r:any) => { const lang=(localStorage.getItem('chefcompass-lang')||document.documentElement.lang||'fr').slice(0,2); const pending=r?.moderationStatus==='pending';
            if (r?.token) { await this.authUser.onLoginSuccess(r); this.flashMessage = lang==='es' ? (pending?'Correo confirmado ✅ Sesión abierta: completa tu perfil; la comunidad se abrirá tras la validación.':'Correo confirmado ✅ Sesión abierta: completa tu perfil.') : lang==='en' ? (pending?'Email confirmed ✅ Signed in: complete your profile; the community opens after approval.':'Email confirmed ✅ Signed in: complete your profile.') : (pending?'E-mail confirmé ✅ Tu es connecté : complète ton profil, la communauté s’ouvrira après validation.':'E-mail confirmé ✅ Tu es connecté : complète ton profil.'); this.router.navigateByUrl('/mon-profil'); }
            else { this.flashMessage = lang==='es' ? 'Cuenta ya confirmada ✅ Inicia sesión para continuar.' : lang==='en' ? 'Account already confirmed ✅ Sign in to continue.' : 'Compte déjà confirmé ✅ Connecte-toi pour continuer.'; this.loginModal.open(); }
            setTimeout(() => (this.flashMessage = ''), 8000); })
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
        '/conversations': ['Mes discussions | ChefCompass', 'Tes discussions privées et tes invitations ChefCompass.'],
        '/about': ['À propos | ChefCompass', 'ChefCompass célèbre le métier, la curiosité et la joie de la table. Découvre Arturo, son fondateur.'],
      };
      const page = pages[path];
      if (page) this.seo.setPage({ title: page[0], description: page[1], path });
    });
  }
  @HostListener('window:resize') onWindowResize(): void { this.updateNavbarPosition(); }
  /* Gestes mobile : balayage depuis le bord de l'écran = section
     suivante/précédente (chemin court, pouce seul). Bord uniquement :
     les swipes cartes/formulaire/chat au centre restent intacts. */
  @HostListener('document:touchstart', ['$event'])
  onEdgeTouchStart(event: TouchEvent): void {
    if (window.innerWidth > 900 || !window.matchMedia('(pointer: coarse)').matches) { this.edgeTouch = null; return; }
    const t = event.changedTouches[0];
    const fromEdge = t.clientX <= 28 || t.clientX >= window.innerWidth - 28;
    const target = event.target as HTMLElement;
    const blocked = !!target.closest('input, textarea, select, .bell-panel, .chat, [contenteditable]');
    this.edgeTouch = fromEdge && !blocked ? { x: t.clientX, y: t.clientY } : null;
  }
  @HostListener('document:touchend', ['$event'])
  onEdgeTouchEnd(event: TouchEvent): void {
    if (!this.edgeTouch) return;
    const t = event.changedTouches[0];
    const dx = t.clientX - this.edgeTouch.x;
    const dy = Math.abs(t.clientY - this.edgeTouch.y);
    this.edgeTouch = null;
    if (Math.abs(dx) < dy * 1.6) return;
    const path = (this.router.url || '/').split(/[?#]/)[0] || '/';
    const dest = sectionSwipeTarget(path, dx);
    if (dest) {
      try { navigator.vibrate?.(10); } catch { /* non supporté */ }
      void this.router.navigateByUrl(dest);
    }
  }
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

  /** Session révoquée depuis un autre appareil : invité + message + sortie des pages privées. */
  private onSessionEnded(): void {
    this.users.setGuestMode();
    const lang=(localStorage.getItem('chefcompass-lang')||document.documentElement.lang||'fr').slice(0,2);
    this.flashMessage = lang==='es' ? 'Has sido desconectado desde otro dispositivo. Vuelve a iniciar sesión para continuar.' : lang==='en' ? 'You were signed out from another device. Sign in again to continue.' : 'Tu as été déconnecté depuis un autre appareil. Reconnecte-toi pour continuer.';
    setTimeout(() => (this.flashMessage = ''), 7000);
    const path = (this.router.url || '/').split(/[?#]/)[0];
    if (['/mon-profil', '/admin', '/conversations', '/add-recipe'].includes(path)) void this.router.navigateByUrl('/');
  }
  onSearchQueryChanged(query: string): void { this.searchQuery = query; }
  showLoginModal(): void { this.loginModal.open(); }
  updateNavbarPosition(): void { this.isNavbarAbove = true; } // Arturo 2026-12-23 : header haut toujours, nav basse fixe séparée
}
