import { INSTAGRAM_URL } from '../../services/social';
import { Component, ElementRef, HostListener, OnDestroy, OnInit } from '@angular/core';
import { faMagnifyingGlass, faSliders, faUser } from '@fortawesome/free-solid-svg-icons';
import { faFacebook, faInstagram } from '@fortawesome/free-brands-svg-icons';
import { RecipesService } from '../../services/recipes/recipes.service';
import { Router, NavigationEnd } from '@angular/router';
import { filter } from 'rxjs/operators';
import { SearchService } from '../../services/search/search.service';
import { Country } from '../../models/recipe/country.model';
import { Allergen } from '../../models/recipe/allergen.model';
import { Diet } from '../../models/recipe/diet.model';
import { BsModalRef } from 'ngx-bootstrap/modal';
import { LoginModalService } from '../../services/login-modal/login-modal.service';
import { OverlayScrollHandle, OverlayScrollService } from '../../services/overlay-scroll/overlay-scroll.service';
import { AuthUserService } from 'src/app/services/auth-user/auth-user.service';
import { Users } from 'src/app/models/recipe/users.model'; // Import the User interface here
import { Subscription } from 'rxjs';
import { firstCompletion, matchingSuggestions, uniqueSuggestions } from '../../services/autocomplete';
import { FilterSelectOption } from '../filter-select/filter-select.component';

@Component({
  selector: 'app-navbar',
  templateUrl: './navbar.component.html',
  styleUrls: ['./navbar.component.scss'],
})
export class NavbarComponent implements OnInit, OnDestroy {
  readonly instagramUrl = INSTAGRAM_URL;
  isLoggedIn = false;
  email = '';
  password = '';

  userFirstName!: string;
  private loginSuccessSubscription: Subscription;
  private sessionEndedSubscription: Subscription;

  faMagnifyingGlass = faMagnifyingGlass;
  faSliders = faSliders;
  faUser = faUser;
  faInstagram = faInstagram;
  faFacebook = faFacebook;
  searchQuery = '';
  /* Autocomplétion Recettes/Favoris : titres, pays, ingrédients. */
  searchSuggestions: string[] = [];
  showSearchSuggestions = false;
  get visibleSearchSuggestions(): string[] {
    return this.showSearchSuggestions ? matchingSuggestions(this.searchQuery, this.searchSuggestions) : [];
  }
  pickSearchSuggestion(word: string): void {
    this.searchQuery = word;
    this.showSearchSuggestions = false;
    this.searchRecipes();
  }
  // Croix de la barre Recettes : sortie forcée même si des filtres
  // sont actifs. Rouvrir (focus, filtres) remet ce drapeau à false.
  searchClosed = false;
  bsModalRef?: BsModalRef;

  countries!: Country[];
  countriesList: string[] = [];
  selectedCountries = '';
  allergens!: Allergen[];
  allergensList: string[] = [];
  selectedAllergens = '';
  diets!: Diet[];
  dietsList: string[] = [];
  selectedDiets = '';
  selectedMaxTime = '';
  selectedDifficulty = '';
  selectedMaxPrice = '';
  selectedMainIngredient = '';
  readonly mainIngredients = ['Chicken', 'Beef', 'Eggs', 'Chocolate', 'Potatoes', 'Spinach', 'Salmon', 'Shrimp', 'Cheese', 'Tomatoes', 'Mussels', 'Corn'];
  showNav = false;
  filtersClosing = false;
  openFilterSelect = '';
  private filtersHistoryEntry = false;
  private consumingFiltersHistory = false;

  get countryOptions(): FilterSelectOption[] {
    return (this.countries || []).filter((country) => country.countryName).map((country) => ({ value: country.countryName as string, label: country.countryName as string }));
  }
  get allergenOptions(): FilterSelectOption[] {
    return (this.allergens || []).map((allergen) => ({ value: allergen.allergenName, label: allergen.allergenName }));
  }
  get dietOptions(): FilterSelectOption[] {
    return (this.diets || []).map((diet) => ({ value: diet.dietName, label: diet.dietName }));
  }
  readonly maxTimeOptions: FilterSelectOption[] = [
    { value: '15', label: 'Up to 15 min' },
    { value: '30', label: 'Up to 30 min' },
    { value: '60', label: 'Up to 1 hour' },
    { value: '120', label: 'Up to 2 hours' },
  ];
  readonly difficultyOptions: FilterSelectOption[] = [
    { value: 'easy', label: 'Easy' },
    { value: 'medium', label: 'Medium' },
    { value: 'hard', label: 'Hard' },
  ];
  readonly maxPriceOptions: FilterSelectOption[] = [
    { value: '10', label: 'Up to €10' },
    { value: '20', label: 'Up to €20' },
    { value: '30', label: 'Up to €30' },
  ];
  get mainIngredientOptions(): FilterSelectOption[] {
    return this.mainIngredients.map((ingredient) => ({ value: ingredient, label: ingredient }));
  }
  private filtersTouchStart: { x: number; y: number } | null = null;
  private filtersOverlay: OverlayScrollHandle | null = null;
  currentPath = '/';
  dark = false;
  private themeListener = (event: Event) => { this.dark = !!(event as CustomEvent).detail; };

  constructor(
    private recipesService: RecipesService,
    private searchService: SearchService,
    private router: Router,
    private loginModal: LoginModalService,
    private overlayScroll: OverlayScrollService,
    private host: ElementRef<HTMLElement>,
    public authUserService: AuthUserService
  ) {
    this.loginSuccessSubscription = new Subscription();
    this.sessionEndedSubscription = new Subscription();
  }

  ngOnInit(): void {
    const savedTheme = localStorage.getItem('chefcompass-dark');
    this.dark = savedTheme === null ? window.matchMedia('(prefers-color-scheme: dark)').matches : savedTheme === '1';
    document.body.classList.toggle('dark-mode', this.dark);
    window.addEventListener('chefcompass-theme', this.themeListener);
    // Le panneau filtres ne reste jamais bloqué sur un autre onglet.
    this.currentPath = this.pathOf(this.router.url);
    this.router.events.pipe(filter((e) => e instanceof NavigationEnd))
      .subscribe((e) => {
        const nextPath = this.pathOf((e as NavigationEnd).urlAfterRedirects);
        // Retour Android sur la même URL (fermeture d'un sélecteur) :
        // Angular émet NavigationEnd, le panneau doit rester ouvert.
        if (nextPath !== this.currentPath) this.closeFilters(false, false, false);
        this.currentPath = nextPath;
      });
    this.isLoggedIn = this.authUserService.isLoggedIn();
    this.updateUserFirstName();
    // Une seule souscription auth, hors flux recherche : la nav basse
    // passe Se connecter -> Mon profil (et Admin) dès la connexion,
    // puis invité dès révocation/déconnexion, sans recharger.
    this.loginSuccessSubscription = this.authUserService.loginSuccessEvent.subscribe((userFirstName: string) => {
      this.userFirstName = userFirstName;
      this.isLoggedIn = this.authUserService.isLoggedIn();
    });
    this.sessionEndedSubscription = this.authUserService.sessionEndedEvent.subscribe(() => {
      this.userFirstName = '';
      this.isLoggedIn = false;
    });
    this.recipesService.getAllRecipes().subscribe((recipes) => {
      this.searchSuggestions = uniqueSuggestions([
        ...recipes.map((r) => r.recipeName),
        ...recipes.map((r) => r.country?.countryName || ''),
        ...this.mainIngredients,
      ]);
    });
    this.searchService.getMultipleSearch().subscribe(([country, allergen, diet]) => {
      this.countries = country;
      this.allergens = allergen;
      this.diets = diet;
      this.updateUserFirstName();
    });
  }

  private updateUserFirstName(): void {
    this.userFirstName = this.authUserService.getUserFirstName();
  }

  ngOnDestroy(): void {
    window.removeEventListener('chefcompass-theme', this.themeListener);
    this.loginSuccessSubscription.unsubscribe();
    this.sessionEndedSubscription.unsubscribe();
    this.closeFilters(false, false, false);
  }

  toggleDark(): void {
    this.dark = !this.dark;
    localStorage.setItem('chefcompass-dark', this.dark ? '1' : '0');
    document.body.classList.toggle('dark-mode', this.dark);
    window.dispatchEvent(new CustomEvent('chefcompass-theme', { detail: this.dark }));
  }

  showLoginModal(): void {
    // Nav basse mobile visible pendant la connexion : retoucher
    // « Se connecter » referme, comme X / retour.
    if (this.loginModal.isOpen) { this.loginModal.close(); return; }
    this.loginModal.open();
  }

  /** Tap section nav : ferme la connexion ouverte, puis navigation. */
  closeLogin(): void { this.loginModal.closeForNavigation(); }

  onLoginSuccess(users: Users): void {
    this.userFirstName = users.firstname;
  }

  logout(): void {
    this.authUserService.logout();
    window.location.reload();
  }

  private pathOf(url: string): string {
    return (url || '/').split(/[?#]/)[0] || '/';
  }

  /** Fenêtre de connexion ouverte : c'est « Se connecter » qui est en surbrillance. */
  get isLoginOpen(): boolean { return this.loginModal.isOpen; }

  /** Onglet parent logique, pour toujours savoir où l'on est posé. */
  isActiveTab(tab: 'home' | 'recipes' | 'community' | 'favourites' | 'add-recipe'): boolean {
    // Connexion ouverte : un seul onglet en surbrillance, « Se connecter ».
    // À la fermeture, l'onglet de la page revient tout seul.
    if (this.isLoginOpen) { return false; }
    const path = this.currentPath;
    switch (tab) {
      case 'home':
        return path === '/';
      case 'add-recipe':
        return path === '/add-recipe';
      case 'favourites':
        return path === '/favourites' || path.startsWith('/favourites/');
      case 'community':
        // Profil d'une autre personne = Communauté, jamais « Mi perfil ».
        return path === '/community' || path === '/conversations' || (path.startsWith('/profile/') && !this.isOwnProfilePath);
      case 'recipes':
        return path === '/recipes' || path.startsWith('/recipes/');
    }
  }

  private normalizeName(value: string): string {
    let decoded = value || '';
    try { decoded = decodeURIComponent(decoded); } catch { /* nom déjà décodé */ }
    return decoded.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase().replace(/\s+/g, ' ');
  }

  /** Vrai seulement sur /mon-profil ou /profile/<mon nom exact>. */
  get isOwnProfilePath(): boolean {
    if (this.currentPath === '/mon-profil') return true;
    if (!this.currentPath.startsWith('/profile/')) return false;
    const mine = this.normalizeName(this.myProfileName);
    return !!mine && this.normalizeName(this.currentPath.slice('/profile/'.length)) === mine;
  }

  get myProfileName(): string {
    const user = this.authUserService.currentUser;
    const realName = [user?.firstName, user?.lastName].filter(Boolean).join(' ').trim();
    return this.authUserService.isLoggedIn() ? realName : '';
  }

  /** Recherche + filtres recettes uniquement là où ils servent :
   *  Recettes et Favoris (et leurs détails). Jamais sur
   *  Accueil, Mon profil, profil membre, Admin, Ajouter, À propos
   *  ni Conversations (retour Arturo 2026-12-24, desktop inclus :
   *  la barre restait visible sur /mon-profil). Le template retire
   *  le bloc du DOM (*ngIf), aucun CSS ne peut le ressusciter. */
  get showRecipeSearch(): boolean {
    const path = this.currentPath;
    return path === '/recipes'
      ;
  }

  get isAdminPath(): boolean { return this.currentPath === '/admin'; }

  /** Mot court sur Recettes : la barre au repos est réduite de moitié. */
  get searchPlaceholder(): string {
    return this.currentPath === '/recipes' ? 'Dish…' : 'Dishes, ingredients...';
  }

  /** Mon profil / profil membre : jamais de barre de recherche. */
  get isProfilePath(): boolean {
    return this.currentPath === '/profile' || this.currentPath === '/mon-profil'
      || this.currentPath.startsWith('/profile/');
  }

    onNavClick(event: Event, tab: string): void {
    this.closeLogin();
    // Mon profil (Arturo 2026-12-29, desktop/PWA : clic sans effet) :
    // navigation explicite d'après l'URL réelle du routeur, jamais
    // d'après currentPath qui peut être périmé et bloquer le clic.
    if (tab === 'profile') {
      event.preventDefault();
      if (this.pathOf(this.router.url) === '/mon-profil') {
        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        window.scrollTo({ top: 0, left: 0, behavior: reduced ? 'auto' : 'smooth' });
        return;
      }
      void this.router.navigateByUrl('/mon-profil');
      return;
    }
    const paths: Record<string, string[]> = { home: ['/home', '/'], community: ['/community'], favourites: ['/favourites'], add: ['/add-recipe'], recipes: ['/recipes'] };
    const active = (paths[tab] || []).includes(this.currentPath);
    if (!active) return;
    event.preventDefault();
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, left: 0, behavior: reduced ? 'auto' : 'smooth' });
  }

  /** Espace active Mon profil comme un bouton ; Entrée reste native. */
  onProfileKeydown(event: KeyboardEvent): void {
    if (event.key !== ' ' && event.key !== 'Spacebar') return;
    event.preventDefault();
    if (this.currentPath === '/mon-profil') {
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.scrollTo({ top: 0, left: 0, behavior: reduced ? 'auto' : 'smooth' });
      return;
    }
    this.closeLogin();
    void this.router.navigateByUrl('/mon-profil');
  }

toggleNav() {
    if (this.showNav && !this.filtersClosing) this.closeFilters(true);
    else if (!this.showNav) {
      this.searchClosed = false;
      this.filtersOverlay = this.overlayScroll.acquire({
        opener: this.host.nativeElement.querySelector('.search_burger--button') as HTMLElement | null,
      });
      this.showNav = true;
      if (typeof window !== 'undefined' && !this.filtersHistoryEntry) {
        window.history.pushState(
          { ...(window.history.state || {}), ccRecipeFilters: true },
          '',
          window.location.href,
        );
        this.filtersHistoryEntry = true;
      }
    }
  }

  onFilterSelectOpenChange(key: string, open: boolean): void {
    this.openFilterSelect = open ? key : (this.openFilterSelect === key ? '' : this.openFilterSelect);
  }

  /** Fermeture latérale douce (gabarit notifications) ; immédiate si
   *  navigation/destruction/appliquer. */
  closeFilters(restore = true, animate = true, consumeHistory = true): void {
    if (!this.showNav || this.filtersClosing) return;
    if (consumeHistory && this.filtersHistoryEntry && typeof window !== 'undefined') {
      const steps = this.openFilterSelect ? 2 : 1;
      this.filtersHistoryEntry = false;
      this.openFilterSelect = '';
      this.consumingFiltersHistory = true;
      window.history.go(-steps);
    }
    const finish = () => {
      this.showNav = false;
      this.filtersClosing = false;
      this.filtersOverlay?.release(restore);
      this.filtersOverlay = null;
    };
    const reduced = typeof window !== 'undefined'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!animate || reduced) { finish(); return; }
    this.filtersClosing = true;
    setTimeout(finish, 300);
  }

  onFiltersTouchStart(event: TouchEvent): void {
    // Faire défiler une liste d'options ne doit jamais fermer le panneau.
    if ((event.target as HTMLElement).closest('.cc-select__list')) {
      this.filtersTouchStart = null;
      return;
    }
    const t = event.changedTouches[0];
    this.filtersTouchStart = t ? { x: t.clientX, y: t.clientY } : null;
  }

  /** Balayage droite franc = retour, comme les notifications. */
  onFiltersTouchEnd(event: TouchEvent): void {
    const start = this.filtersTouchStart;
    this.filtersTouchStart = null;
    const t = event.changedTouches[0];
    if (!start || !t) return;
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (dx > 70 && Math.abs(dx) > Math.abs(dy) * 1.6) this.closeFilters(true);
  }

  applyFilters(): void {
    // Fermer d'abord : searchRecipes navigue vers /recipes seulement
    // panneau fermé (voir ci-dessous), donc Appliquer = fermer + aller
    // voir les recettes filtrées.
    this.closeFilters(false, false);
    this.searchRecipes();
  }

  clearFilters(): void {
    this.countriesList = []; this.allergensList = []; this.dietsList = [];
    this.selectedCountries = ''; this.selectedAllergens = ''; this.selectedDiets = '';
    this.selectedMaxTime = ''; this.selectedDifficulty = '';
    this.selectedMaxPrice = ''; this.selectedMainIngredient = '';
    this.searchQuery = '';
    this.searchRecipes();
  }

  get activeFilterCount(): number {
    return this.countriesList.length + this.allergensList.length + this.dietsList.length
      + [this.selectedMaxTime, this.selectedDifficulty, this.selectedMaxPrice, this.selectedMainIngredient]
        .filter(Boolean).length;
  }

  /** Croix dans la barre Recettes ouverte : sortir sans appuyer
   *  dehors. Texte présent : premier appui efface et reste ouvert,
   *  focus dans le champ. Vide : referme directement (retour au
   *  repos animé), panneau filtres fermé, clavier baissé. Les
   *  filtres actifs sont gardés, leur badge reste visible. */
  onSearchClose(event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    const input = this.host.nativeElement
      .querySelector<HTMLInputElement>('.search_module--input');
    if (this.searchQuery) {
      this.searchQuery = '';
      this.searchRecipes();
      input?.focus();
      return;
    }
    this.searchClosed = true;
    this.closeFilters(false, false);
    input?.blur();
    (event.currentTarget as HTMLElement | null)?.blur();
  }

  /* Entrée : compléter le mot tapé puis lancer la recherche. */
  completeAndSearch(): void {
    this.showSearchSuggestions = false;
    this.searchQuery = firstCompletion(this.searchQuery, this.searchSuggestions);
    this.searchRecipes();
  }

  searchRecipes(): void {
    const params = new URLSearchParams({
      countryNames: this.countriesList.join(','),
      allergenNames: this.allergensList.join(','),
      dietNames: this.dietsList.join(','),
      maxTime: this.selectedMaxTime,
      difficulty: this.selectedDifficulty,
      maxPrice: this.selectedMaxPrice,
      mainIngredient: this.selectedMainIngredient,
    });
    const url = params.toString();
    this.recipesService.setSearchQuery(this.searchQuery);
    this.recipesService.loadRecipes(this.searchQuery, url);
    // Panneau filtres ouvert : ne pas naviguer, sinon NavigationEnd
    // referme le panneau dès le premier filtre choisi (impossible
    // d'en cumuler). La navigation se fait à « Appliquer ».
    if (!this.showNav || this.filtersClosing) this.router.navigate(['/recipes']);
  }

  countriesSelected(countries: string) {
    if (!countries) { this.countriesList = []; this.searchRecipes(); return; }
    const index = this.countriesList.indexOf(countries);
    if (index !== -1) {
      this.countriesList.splice(index, 1);
    } else {
      this.countriesList.push(countries);
    }
    this.searchRecipes();
  }

  allergensSelected(allergens: string) {
    if (!allergens) { this.allergensList = []; this.searchRecipes(); return; }
    const index = this.allergensList.indexOf(allergens);
    if (index !== -1) {
      this.allergensList.splice(index, 1);
    } else {
      this.allergensList.push(allergens);
    }
    this.searchRecipes();
  }

  dietsSelected(diet: string) {
    if (!diet) { this.dietsList = []; this.searchRecipes(); return; }
    const index = this.dietsList.indexOf(diet);
    if (index !== -1) {
      this.dietsList.splice(index, 1);
    } else {
      this.dietsList.push(diet);
    }
    this.searchRecipes();
  }

  @HostListener('window:popstate')
  onFiltersPopState(): void {
    if (this.consumingFiltersHistory) {
      this.consumingFiltersHistory = false;
      return;
    }
    if (this.openFilterSelect) return; // le sélecteur vient de se fermer
    if (this.showNav && this.filtersHistoryEntry && !(window.history.state as any)?.ccRecipeFilters) {
      this.filtersHistoryEntry = false;
      this.closeFilters(true, true, false);
    } else if (!this.showNav && (window.history.state as any)?.ccRecipeFilters) {
      window.history.back(); // entrée périmée après navigation
    }
  }

  @HostListener('document:keydown.escape')
  onEscapeFilters(): void {
    if (!this.openFilterSelect) this.closeFilters(true);
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: Event): void {
    const target = event.target as HTMLElement;
    // Choix dans un sélecteur : l'option est retirée du DOM avant
    // la remontée du clic, ne pas confondre avec un clic extérieur.
    if (!target.isConnected) return;
    if (this.showNav && !target.closest('.search_burger--nav') && !target.closest('.search') && !target.closest('app-language-switcher')) {
      this.closeFilters(false);
    }
  }
}
