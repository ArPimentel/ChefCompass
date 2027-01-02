import { Component, DoCheck, Input, OnChanges } from '@angular/core';
import { ApiService } from '../../services/api/api.service';
import { LanguageService } from '../../services/language/language.service';
import { Recipe } from '../../models/recipe/recipe.model';
import { directionsUrl, distance, Family, FAMILY_LABELS, findPlace, inCity, nearbyShops, Position, recipeFamilies, Shop, ShopBasket } from '../../services/shops/shop-match';

/** Bouton « Où trouver ? » : boutiques proches qui vendent les rayons de
 *  la recette. Le public voit seulement les partenaires ; l'admin reçoit
 *  aussi, en aperçu, les boutiques à démarcher. */
@Component({ selector: 'app-where-to-find', templateUrl: './where-to-find.component.html', styleUrls: ['./where-to-find.component.scss'] })
export class WhereToFindComponent implements OnChanges, DoCheck {
  @Input() recipe!: Recipe;
  private static shops: Promise<Shop[]> | null = null; private static viewer = '';
  matching: Shop[] = []; results: { shop: Shop; meters: number | null }[] = [];
  families: Family[] = []; labels = FAMILY_LABELS;
  open = false; city = ''; locating = false; message = ''; showAll = false;
  from = ''; private searchedCity = ''; notFound = false;
  /* Position gardée en mémoire seulement : jamais envoyée ni enregistrée. */
  private position: Position | null = null; private token = 0;
  constructor(private api: ApiService, public language: LanguageService) {}

  private get viewer(): string { return String(this.api.currentUser?.id || ''); }
  /** Connexion ou déconnexion : la liste change, on la redemande. */
  ngDoCheck(): void { if (this.loadedFor !== null && this.loadedFor !== this.viewer) void this.ngOnChanges(); }
  private loadedFor: string | null = null; private shownKey = '';
  async ngOnChanges(): Promise<void> {
    this.loadedFor = this.viewer;
    if (WhereToFindComponent.viewer !== this.loadedFor) { WhereToFindComponent.viewer = this.loadedFor; WhereToFindComponent.shops = null; }
    const run = ++this.token;
    // Le cache réémet la même recette pendant le chargement : ne pas
    // refermer la liste sous les doigts de la personne.
    const key = (this.recipe?.recipeSlug || '') + '|' + this.loadedFor;
    if (key !== this.shownKey) { this.shownKey = key; this.open = false; this.matching = []; this.showAll = false; this.message = ''; }
    if (!this.recipe) return;
    this.families = recipeFamilies((this.recipe.ingredientRecipes || []).map((i) => i.ingredient.ingredientName));
    if (!WhereToFindComponent.shops) {
      WhereToFindComponent.shops = this.api.shops().then((r: any) => (Array.isArray(r?.shops) ? r.shops : []))
        .catch(() => { WhereToFindComponent.shops = null; return []; });
    }
    const all = await WhereToFindComponent.shops;
    if (run !== this.token) return;
    this.matching = all.filter((shop) => shop.families.some((f) => this.families.includes(f)));
    this.refresh();
  }
  get visible() { return this.showAll ? this.results : this.results.slice(0, 5); }
  get sorted(): boolean { return !!this.position; }
  get preview(): boolean { return this.matching.some((shop) => shop.preview); }
  toggle(): void { this.open = !this.open; if (this.open) this.track(); }
  refresh(): void {
    if (this.notFound) { this.results = []; return; }
    if (this.position) { this.results = nearbyShops(this.matching, this.position, this.searchedCity); return; }
    // Une rue n'est pas une ville : tant qu'on la tape, la liste reste entière.
    const byCity = this.matching.some((shop) => inCity(shop, this.city)) || /^\d+$/.test(this.city.trim());
    this.results = this.matching.filter((shop) => !byCity || inCity(shop, this.city))
      .map((shop) => ({ shop, meters: null })).sort((a, b) => a.shop.name.localeCompare(b.shop.name));
  }
  private forget(): void { this.position = null; this.from = ''; this.searchedCity = ''; this.notFound = false; this.message = ''; this.showAll = false; }
  /** Nouveau texte : les distances de l'ancien endroit ne valent plus. */
  typing(): void { this.forget(); this.refresh(); }
  async search(): Promise<void> {
    if (this.locating) return;
    const query = this.city.trim();
    this.forget();
    if (query.length < 3) { this.refresh(); this.track(); return; }
    this.locating = true;
    const near = { lat: this.matching.reduce((s, x) => s + x.lat, 0) / this.matching.length, lng: this.matching.reduce((s, x) => s + x.lng, 0) / this.matching.length };
    try {
      const place = await findPlace(query, near);
      if (query !== this.city.trim()) return;
      if (place) { this.position = place; this.from = place.label; this.searchedCity = place.isCity ? place.city : ''; }
      else { this.notFound = true; this.message = 'Address not found. Check the street and the city, for example: rue Gambetta, Lille.'; }
    } catch {
      if (query === this.city.trim()) this.message = 'The address search is not available. Type your city instead.';
    } finally { this.locating = false; }
    this.refresh(); this.track();
  }
  more(): void { this.showAll = true; this.track(); }
  locate(): void {
    if (this.locating) return;
    this.forget(); this.city = ''; this.refresh();
    if (typeof navigator === 'undefined' || !navigator.geolocation) { this.message = 'Your position is not available. Type your city instead.'; return; }
    this.locating = true;
    navigator.geolocation.getCurrentPosition((p) => {
      this.locating = false;
      if (this.city.trim()) return; // Une adresse a été tapée entre-temps.
      this.position = { lat: p.coords.latitude, lng: p.coords.longitude };
      // Sans GPS, un ordinateur se situe parfois à des kilomètres près.
      if (p.coords.accuracy > 1000) this.message = 'Your position is not precise. For better distances, type your street.';
      this.refresh(); this.track();
    }, () => { this.locating = false; this.message = 'Your position is not available. Type your city instead.'; },
    { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
  }
  useful(shop: Shop): Family[] { return shop.families.filter((f) => this.families.includes(f)); }
  basket(shop: Shop): ShopBasket | undefined { return shop.baskets.find((b) => b.recipe === (this.recipe.recipeSlug || '').toLowerCase()); }
  money(value: number): string { return new Intl.NumberFormat(this.language.lang, { style: 'currency', currency: 'EUR' }).format(value); }
  day(value: string): string { return new Intl.DateTimeFormat(this.language.lang, { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(value + 'T00:00:00Z')); }
  far(meters: number): string {
    return meters < 950 ? Math.max(50, Math.round(meters / 50) * 50) + ' m'
      : new Intl.NumberFormat(this.language.lang, { maximumFractionDigits: 1 }).format(meters / 1000) + ' km';
  }
  directions(shop: Shop): string { return directionsUrl(shop); }
  tel(shop: Shop): string { return 'tel:' + shop.phone.replace(/[^\d+]/g, ''); }
  click(shop: Shop, action: 'directions' | 'call' | 'website'): void {
    if (!shop.preview) void this.api.trackAudience('partner_click', { partnerId: shop.id, action, source: action, subjectId: this.subject });
  }
  private get subject(): string { return String(this.recipe.apiId || this.recipe.id); }
  private track(): void {
    const partnerIds = this.visible.filter((r) => !r.shop.preview).map((r) => r.shop.id).slice(0, 20);
    if (partnerIds.length) void this.api.trackAudience('where_to_find_viewed', { partnerIds, subjectId: this.subject });
  }
}
