import { Component, HostListener, OnInit } from '@angular/core';
import { LoginModalService } from './services/login-modal/login-modal.service';
import { Router, NavigationEnd } from '@angular/router';
import { filter } from 'rxjs/operators';
import { ApiService } from './services/api/api.service';
import { RecipesService } from './services/recipes/recipes.service';
import { AuthUserService } from './services/auth-user/auth-user.service';
import { UsersService } from './services/users/users.service';
import { SeoService } from './services/seo/seo.service';
import { SiteContentService } from './services/site-content/site-content.service';
import { LanguageService } from './services/language/language.service';
import { PresenceService } from './services/presence/presence.service';
import { ToastService } from './services/toast/toast.service';
export function isHomePath(url: string | null | undefined): boolean {
  return ((url || '/').split(/[?#]/)[0] || '/') === '/';
}
export const SECTION_ORDER = ['/', '/recipes', '/add-recipe', '/community', '/mon-profil'];
/** Zones où le swipe de section ne doit jamais partir : interactif,
 *  formulaires, cartes/carrousels swipe, chat, modales, nav, chips. */
export const SECTION_SWIPE_BLOCKED =
  'a, button, input, textarea, select, label, summary, form, ' +
  '[role="button"], [role="tab"], [role="dialog"], [aria-modal="true"], [contenteditable], ' +
  'app-navbar, app-footer, app-card-recipes, app-recipesdisplay, app-login-modal, app-share-sheet, ' +
  '.bell-panel, .chat, .modal, .sheet, .sheet-backdrop, .error-modal, ' +
  '.conv_menu-backdrop, .chat_menu-backdrop, .taste-chips, .community_tabs, .admin_tabs, .cc-toasts';
export function isSectionSwipeBlocked(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el || typeof el.closest !== 'function') return true;
  if (el.closest(SECTION_SWIPE_BLOCKED)) return true;
  // Tout conteneur qui défile horizontalement (chips, carrousels, onglets…)
  // garde son geste : on remonte les ancêtres, hors html/body.
  for (let node: HTMLElement | null = el; node && node !== document.body; node = node.parentElement) {
    if (node.scrollWidth > node.clientWidth + 4) {
      const overflowX = getComputedStyle(node).overflowX;
      if (overflowX === 'auto' || overflowX === 'scroll') return true;
    }
  }
  return false;
}
/** Balayage mobile : section suivante (gauche) ou précédente (droite). */
export function sectionSwipeTarget(path: string, dx: number): string | null {
  const i = SECTION_ORDER.indexOf(path);
  if (i < 0 || Math.abs(dx) < 80) return null;
  const next = dx < 0 ? i + 1 : i - 1;
  return next >= 0 && next < SECTION_ORDER.length ? SECTION_ORDER[next] : null;
}
@Component({ selector: 'app-root', templateUrl: './app.component.html', styleUrls: ['./app.component.scss'] })
export class AppComponent implements OnInit {
  isNavbarAbove = false; isLoginModalVisible = false; searchQuery = '';
  isHome = true; isSecurity = false;
  flashMessage = '';
  private maintenanceClosedFor = '';
  get maintenanceText(): string { return this.siteContent.content.maintenance.text[this.language.lang]; }
  get maintenanceVisible(): boolean {
    if (!this.siteContent.content.maintenance.enabled) return false;
    // Bandeau générique permanent retiré (Arturo 2026-12-24) : seul un
    // texte de maintenance personnalisé dans l'admin s'affiche.
    if (/Nous améliorons Chefs’ Compass|We are improving Chefs’ Compass|Estamos mejorando Chefs’ Compass/.test(this.maintenanceText)) return false;
    if (this.maintenanceClosedFor === this.maintenanceText) return false;
    try { return localStorage.getItem('chefcompass-maintenance-closed') !== this.maintenanceText; } catch { return true; }
  }
  closeMaintenance(): void { this.maintenanceClosedFor = this.maintenanceText; try { localStorage.setItem('chefcompass-maintenance-closed', this.maintenanceText); } catch {} }
  recipesSource: 'loading' | 'api' | 'waking' | 'demo' = 'loading';
  private lastPath = '/';
  private sectionTouch: { x: number; y: number } | null = null;
  private pendingSwipeDirection: 'next' | 'prev' | null = null;
  constructor(private loginModal: LoginModalService, private router: Router, private api: ApiService, private recipesService: RecipesService, private authUser: AuthUserService, private users: UsersService, private seo: SeoService, private siteContent: SiteContentService, private language: LanguageService, private presence: PresenceService, public toast: ToastService) { this.isHome = isHomePath(this.router.url); this.isSecurity = ['/securite','/confirmation-suppression'].includes(window.location.pathname); document.body.classList.toggle('cc-bare-page', this.isSecurity); }
  ngOnInit(): void {
    // iPhone : nav basse collée au-dessus du clavier (visualViewport).
    try {
      const vv = window.visualViewport;
      if (vv) {
        const syncKeyboard = () => {
          const offset = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
          document.documentElement.style.setProperty('--cc-keyboard-offset', offset + 'px');
          document.body.classList.toggle('cc-keyboard-open', offset > 80);
        };
        vv.addEventListener('resize', syncKeyboard);
        vv.addEventListener('scroll', syncKeyboard);
        syncKeyboard();
      }
    } catch { /* visualViewport absent */ }
    this.siteContent.load();
    this.presence.start(); // heartbeat présence + session 12 s, tous appareils
    this.authUser.sessionEndedEvent.subscribe(() => this.onSessionEnded());
    if (this.api.enabled) { this.authUser.validateSessionOnLoad().then((state) => { if (state === 'ended' && !this.flashMessage) { this.users.setGuestMode(); const lang=(localStorage.getItem('chefcompass-lang')||document.documentElement.lang||'fr').slice(0,2); this.flashMessage = lang==='es' ? 'Tu sesión ha terminado. Vuelve a iniciar sesión o crea tu cuenta.' : lang==='en' ? 'Your session has ended. Sign in again or create your account.' : 'Ta session est terminée. Reconnecte-toi ou recrée ton compte.'; setTimeout(() => (this.flashMessage = ''), 7000); } }).catch(() => {}); }
    if (this.api.enabled) this.api.health().catch(() => { /* API en veille Render : fallback démo étiqueté */ });
    // Lien de confirmation e-mail : /?verify-email-token=… → POST /auth/verify-email
    try {
      const resetToken = new URLSearchParams(window.location.search).get('reset-password-token');
      if (resetToken) { window.history.replaceState({}, '', window.location.pathname + window.location.hash); setTimeout(() => this.loginModal.open({ mode: 'reset', resetToken }), 350); }
      if (new URLSearchParams(window.location.search).get('forgot-password')) { this.router.navigateByUrl('/securite?action=password'); }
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
      this.isHome = path === '/'; this.isSecurity = path === '/securite' || path === '/confirmation-suppression'; document.body.classList.toggle('cc-bare-page', this.isSecurity);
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
      if (this.pendingSwipeDirection) {
        const direction = this.pendingSwipeDirection;
        this.pendingSwipeDirection = null;
        const main = document.querySelector('main');
        if (main) {
          main.classList.remove('swipe-enter-next', 'swipe-enter-prev');
          void (main as HTMLElement).offsetWidth;
          main.classList.add(direction === 'next' ? 'swipe-enter-next' : 'swipe-enter-prev');
          setTimeout(() => main.classList.remove('swipe-enter-next', 'swipe-enter-prev'), 340);
        }
      }
      const pages: Record<string, [string, string]> = {
        '/': ['Chefs’ Compass — Recettes faciles, favoris et communauté de chefs', '50 recettes FR/EN/ES, coût par portion, filtres par goût et allergènes, favoris et communauté de passionnés de cuisine.'],
        '/recipes': ['Toutes les recettes | Chefs’ Compass', 'Parcours les recettes Chefs’ Compass par goût, pays, allergènes, temps et budget, en français, anglais et espagnol.'],
        '/community': ['Communauté de chefs | Chefs’ Compass', 'Découvre les profils de passionnés de cuisine, leurs recettes et leurs versions des grands plats.'],
        '/conversations': ['Mes discussions | Chefs’ Compass', 'Tes discussions privées et tes invitations Chefs’ Compass.'],
        '/contact': ['Contactez-nous | Chefs’ Compass', 'Une question, une idée ou un problème ? Écris à Chefs’ Compass.'],
        '/beta': ['Teste la bêta | Chefs’ Compass', 'Teste Chefs’ Compass gratuitement et donne ton avis en 3 questions.'],
        '/about': ['À propos | Chefs’ Compass', 'Chefs’ Compass célèbre le métier, la curiosité et la joie de la table. Découvre Arturo, son fondateur.'],
      };
      const page = pages[path];
      if (page) this.seo.setPage({ title: page[0], description: page[1], path, noindex: path === '/conversations' });
      else this.seo.setRobots(false); // retour sur une page publique : réindexable
    });
  }
  @HostListener('window:resize') onWindowResize(): void { this.updateNavbarPosition(); }
  /* Gestes mobile : balayage latéral franc sur le fond / les zones non
     interactives de toute la page (pas seulement le bord) = section
     suivante (gauche) ou précédente (droite), dans l'ordre de la nav
     basse Accueil ↔ Recettes ↔ Ajouter ↔ Communauté ↔ Profil.
     Seuil 80 px et geste nettement horizontal : le scroll vertical,
     les cartes swipe, formulaires, chat, chips défilantes, sliders et
     modales gardent leur geste (zones bloquées ci-dessus). Admin et
     détail recette exclus : seules les 5 sections répondent. */
  @HostListener('document:touchstart', ['$event'])
  onSectionTouchStart(event: TouchEvent): void {
    if (window.innerWidth > 900 || !window.matchMedia('(pointer: coarse)').matches || event.touches.length > 1) { this.sectionTouch = null; return; }
    const path = (this.router.url || '/').split(/[?#]/)[0] || '/';
    if (!SECTION_ORDER.includes(path) || isSectionSwipeBlocked(event.target)) { this.sectionTouch = null; return; }
    const t = event.changedTouches[0];
    this.sectionTouch = { x: t.clientX, y: t.clientY };
  }
  @HostListener('document:touchend', ['$event'])
  onSectionTouchEnd(event: TouchEvent): void {
    if (!this.sectionTouch) return;
    const t = event.changedTouches[0];
    const dx = t.clientX - this.sectionTouch.x;
    const dy = Math.abs(t.clientY - this.sectionTouch.y);
    this.sectionTouch = null;
    if (Math.abs(dx) < dy * 1.6) return;
    const path = (this.router.url || '/').split(/[?#]/)[0] || '/';
    const dest = sectionSwipeTarget(path, dx);
    if (dest) {
      this.pendingSwipeDirection = dx < 0 ? 'next' : 'prev';
      try { navigator.vibrate?.(10); } catch { /* non supporté */ }
      void this.router.navigateByUrl(dest);
    }
  }
  @HostListener('document:touchcancel')
  onSectionTouchCancel(): void { this.sectionTouch = null; }
  /* Desktop immersif simplifié : parallaxe douce des bannières, révélation au
     scroll. Desktop uniquement, jamais si animations réduites. Aucun effet mobile. */
  private initImmersive(): void {
    const fine = window.matchMedia("(min-width: 769px) and (pointer: fine)").matches;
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
      .querySelectorAll("app-card-recipes, .community_share, .taste-banner")
      .forEach((el) => { if (!el.classList.contains("reveal")) el.classList.add("reveal"); if (!el.classList.contains("is-revealed")) io.observe(el); });
    scan();
    // Bannière Communauté NON préchargée : 633 Kio sur toutes les routes
    // desktop pour une image vue seulement dans la Communauté.
    this.router.events.pipe(filter((e) => e instanceof NavigationEnd)).subscribe(() => {
      // La parallaxe de la page précédente ne doit jamais décaler la
      // bannière de la nouvelle route (clignotement Favoris→Communauté).
      document.body.style.setProperty("--parallax", "0px");
      setTimeout(scan, 300);
    });
  }

  /** Session révoquée depuis un autre appareil : invité + message + sortie des pages privées. */
  private onSessionEnded(): void {
    this.users.setGuestMode();
    const lang=(localStorage.getItem('chefcompass-lang')||document.documentElement.lang||'fr').slice(0,2);
    this.flashMessage = lang==='es' ? 'Has sido desconectado desde otro dispositivo. Vuelve a iniciar sesión para continuar.' : lang==='en' ? 'You were signed out from another device. Sign in again to continue.' : 'Tu as été déconnecté depuis un autre appareil. Reconnecte-toi pour continuer.';
    setTimeout(() => (this.flashMessage = ''), 7000);
    const path = (this.router.url || '/').split(/[?#]/)[0];
    if (['/mon-profil', '/conversations', '/add-recipe'].includes(path)) void this.router.navigateByUrl('/');
  }
  onSearchQueryChanged(query: string): void { this.searchQuery = query; }
  showLoginModal(): void { this.loginModal.open(); }
  updateNavbarPosition(): void { this.isNavbarAbove = true; } // Arturo 2026-12-23 : header haut toujours, nav basse fixe séparée
}
