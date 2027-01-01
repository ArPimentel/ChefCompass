import { Component, OnInit } from '@angular/core';
import { ApiService } from '../../../services/api/api.service';
import { LanguageService } from '../../../services/language/language.service';
import { FAMILIES, FAMILY_LABELS, Family } from '../../../services/shops/shop-match';

const FIELD_LABELS: Record<string, string> = {
  name: 'Shop name', address: 'Address', postalCode: 'Postcode', city: 'City', families: 'What it sells', position: 'Position on the map',
  phone: 'Phone', website: 'Website (https)', agreementDate: 'Date of the agreement', agreementName: 'Who agreed?', baskets: 'Basket prices',
};
/** Fiches boutiques : cachée, adresse affichée, ou partenaire avec accord. */
@Component({ selector: 'app-admin-shops', templateUrl: './admin-shops.component.html', styleUrls: ['./admin-shops.component.scss'] })
export class AdminShopsComponent implements OnInit {
  shops: any[] = []; draft: any = null; busy = false; error = ''; success = ''; confirmDelete = false;
  families = FAMILIES; labels = FAMILY_LABELS;
  readonly statuses = [
    { id: 'hidden', label: 'Hidden' }, { id: 'listed', label: 'Address shown' }, { id: 'partner', label: 'Partner' },
  ];
  constructor(private api: ApiService, private language: LanguageService) {}
  ngOnInit(): void { void this.load(); }
  async load(): Promise<void> {
    this.error = '';
    try { this.shops = (await this.api.adminShops()).shops || []; } catch { this.error = 'Shops could not be loaded. Please try again.'; }
  }
  statusLabel(id: string): string { return this.statuses.find((s) => s.id === id)?.label || 'Hidden'; }
  edit(shop?: any): void {
    this.error = ''; this.success = ''; this.confirmDelete = false;
    this.draft = shop ? JSON.parse(JSON.stringify(shop)) : { name: '', kind: '', address: '', postalCode: '', city: 'Lille', families: [], lat: null, lng: null, phone: '', website: '', hours: '', baskets: [], agreementDate: '', agreementName: '', status: 'hidden' };
  }
  toggleFamily(family: Family): void {
    const list: Family[] = this.draft.families;
    this.draft.families = list.includes(family) ? list.filter((f) => f !== family) : [...list, family];
  }
  addBasket(): void { this.draft.baskets.push({ recipe: 'carbonade-flamande', price: null, servings: 4, date: this.today }); }
  get today(): string { const d = new Date(); return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-'); }
  /** Adresse → coordonnées, service public de l'adresse (Géoplateforme). */
  async locateAddress(): Promise<void> {
    this.error = ''; this.success = ''; this.busy = true;
    try {
      const q = [this.draft.address, this.draft.postalCode, this.draft.city].join(' ');
      const res = await fetch('https://data.geopf.fr/geocodage/search?limit=1&q=' + encodeURIComponent(q));
      const found = (await res.json())?.features?.[0];
      if (!res.ok || !found || found.properties.score < 0.5) throw new Error('not-found');
      [this.draft.lng, this.draft.lat] = found.geometry.coordinates;
      this.success = this.language.t('Address found:') + ' ' + found.properties.label;
    } catch { this.error = 'Address not found. Check it, or use your position in front of the shop.'; }
    finally { this.busy = false; }
  }
  useMyPosition(): void {
    this.error = ''; this.success = '';
    if (!navigator.geolocation) { this.error = 'Your position is not available.'; return; }
    this.busy = true;
    navigator.geolocation.getCurrentPosition((p) => {
      this.busy = false; this.draft.lat = Number(p.coords.latitude.toFixed(6)); this.draft.lng = Number(p.coords.longitude.toFixed(6));
      this.success = 'Position saved in the form.';
    }, () => { this.busy = false; this.error = 'Your position is not available.'; }, { enableHighAccuracy: true, timeout: 15000 });
  }
  async save(): Promise<void> {
    if (this.busy) return;
    this.error = ''; this.success = ''; this.busy = true;
    try {
      await this.api.adminSaveShop(this.draft.id || '', this.draft);
      this.draft = null; await this.load(); this.success = 'Shop saved.';
    } catch (e: any) {
      const fields: string[] = e?.body?.fields || [];
      this.error = fields.length ? this.language.t('To complete or correct:') + ' ' + fields.map((f) => this.language.t(FIELD_LABELS[f] || f)).join(', ') : 'The shop was not saved. Please try again.';
    } finally { this.busy = false; }
  }
  async remove(): Promise<void> {
    if (!this.confirmDelete) { this.confirmDelete = true; return; }
    this.busy = true; this.error = '';
    try { await this.api.adminDeleteShop(this.draft.id); this.draft = null; await this.load(); this.success = 'Shop deleted.'; }
    catch { this.error = 'The shop was not deleted. Please try again.'; } finally { this.busy = false; }
  }
}
