import { Component, HostListener, OnDestroy, OnInit } from '@angular/core';
import { Subscription } from 'rxjs';
import { Recipe } from 'src/app/models/recipe/recipe.model';
import { DEMO_PROFILES, authorColor, authorInitials, optimizedRecipeImage, recipeAuthor, recipeImageFallback, storedAuthorName } from 'src/app/services/recipes/recipes.service';
import { ConverterRecipesService } from 'src/app/services/converter/converter-recipes.service';
import { ShareService } from 'src/app/services/share/share.service';
import { ApiError, ApiService } from 'src/app/services/api/api.service';
import { RecipesService } from 'src/app/services/recipes/recipes.service';
import { AuthUserService } from 'src/app/services/auth-user/auth-user.service';
import { LoginModalService } from 'src/app/services/login-modal/login-modal.service';
import { LanguageService } from 'src/app/services/language/language.service';
import { firstCompletion, uniqueSuggestions } from 'src/app/services/autocomplete';

interface Person { id: string; name: string; specialty: string; color: string; online: boolean; isFriend: boolean; initials: string; isDemo: boolean; photo: string; }

@Component({
  selector: 'app-share-sheet',
  templateUrl: './share-sheet.component.html',
  styleUrls: ['./share-sheet.component.scss'],
})
export class ShareSheetComponent implements OnInit, OnDestroy {
  recipe: Recipe | null = null;
  query = '';
  chosen: Person | null = null;
  selectedIds = new Set<string>();
  sentTo: Person[] = [];
  failedTo: Person[] = [];
  sent = false;
  apiProfiles: any[] = [];
  conversationsList: any[] = [];
  sendError = '';
  busy = false;
  preset = 'look';
  readonly presets = [
    { id: 'look', label: 'Take a look at this recipe, you might like it! 👀' },
    { id: 'taste', label: 'You have to taste this one! 😋' },
    { id: 'tonight', label: "Idea for tonight's dinner? 🍽️" },
    { id: 'none', label: 'No message, just the recipe' },
  ];
  private sub?: Subscription;

  constructor(private share: ShareService, public converter: ConverterRecipesService, private api: ApiService, private recipesService: RecipesService, public auth: AuthUserService, private loginModal: LoginModalService, public language: LanguageService) {}

  ngOnInit(): void {
    this.sub = this.share.recipe$.subscribe(r => {
      this.recipe = r; this.chosen = null; this.selectedIds.clear(); this.sentTo = []; this.failedTo = []; this.sent = false; this.query = ''; this.sendError = ''; this.preset = 'look';
      if (r && this.auth.isLoggedIn()) void this.loadPeople();
    });
  }
  ngOnDestroy(): void { this.sub?.unsubscribe(); }
  @HostListener('document:keydown.escape') onEsc(): void { this.close(); }
  close(): void { this.share.close(); }
  back(): void { this.chosen = null; this.sent = false; this.sentTo = []; this.failedTo = []; }
  imageSrc(r: Recipe): string { return optimizedRecipeImage(r?.imageUrl, 400); }
  onImageError(e: Event): void { recipeImageFallback(e); }
  get author(): string { return this.recipe ? recipeAuthor(this.recipe) : ''; }

  openLogin(mode: 'login' | 'signup', event: Event): void {
    const opener = event.currentTarget as HTMLElement;
    this.close();
    this.loginModal.open({ mode }, opener);
  }
  private normalizeName(value: string): string {
    return (value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
  }
  private myNames(): Set<string> {
    const u = this.auth.currentUser;
    const full = [u?.firstName, u?.lastName].filter(Boolean).join(' ').trim();
    return new Set([full, u?.firstName || '', storedAuthorName() || ''].map((v) => this.normalizeName(v)).filter(Boolean));
  }
  private async loadPeople(): Promise<void> {
    if (!this.auth.isLoggedIn()) { this.apiProfiles = []; this.conversationsList = []; return; }
    try {
      const profiles: any = await this.api.communityProfiles('', 50, 0);
      this.apiProfiles = Array.isArray(profiles) ? profiles : (Array.isArray(profiles?.profiles) ? profiles.profiles : []);
    } catch { this.apiProfiles = []; }
    if (this.api.hasToken) {
      try {
        const list = await this.api.conversations();
        this.conversationsList = Array.isArray(list) ? list : [];
      } catch { this.conversationsList = []; }
    }
  }
  private requests(): Record<string, unknown> {
    try { return JSON.parse(localStorage.getItem('chefcompass-connect-requests') || '{}'); } catch { return {}; }
  }
  /** Approuvés réels d'abord (amis = conversation approuvée), puis démo étiquetés. */
  get people(): Person[] {
    if (!this.auth.isLoggedIn()) return [];
    const mine = this.myNames();
    const myId = this.api.currentUser?.id || '';
    const real: Person[] = this.apiProfiles
      .filter((profile) => String(profile.id) !== myId && !mine.has(this.normalizeName([profile.firstName, profile.lastName].filter(Boolean).join(' '))))
      .map((profile) => {
        const name = [profile.firstName, profile.lastName].filter(Boolean).join(' ').trim() || 'Approved member';
        const conversation = this.conversationsList.find((c) =>
          (c.from === myId && String(c.to) === String(profile.id)) ||
          (c.to === myId && String(c.from) === String(profile.id)));
        return {
          id: String(profile.id), name,
          specialty: (profile.specialties || []).join(', ') || 'Member profile',
          color: authorColor(name), online: false,
          isFriend: conversation?.status === 'approved',
          initials: authorInitials(name), isDemo: false, photo: profile.photo || '',
        };
      });
    const realNames = new Set(real.map((person) => person.name.toLowerCase()));
    const demo: Person[] = DEMO_PROFILES
      .filter((profile) => !mine.has(this.normalizeName(profile.name)) && !realNames.has(profile.name.toLowerCase()))
      .map((profile) => ({
        id: '', name: profile.name, specialty: profile.specialty,
        color: profile.color || authorColor(profile.name), online: false,
        // Une ancienne demande locale ne transforme jamais un profil
        // d'exemple en ami envoyable : seuls les comptes réels approuvés
        // avec conversation approuvée sont sélectionnables.
        isFriend: false, initials: authorInitials(profile.name),
        isDemo: true, photo: '',
      }));
    return [...real, ...demo]
      .filter((person) => !this.query || person.name.toLowerCase().includes(this.query.toLowerCase()))
      .sort((a, b) => Number(a.isDemo) - Number(b.isDemo) || Number(b.isFriend) - Number(a.isFriend) || a.name.localeCompare(b.name));
  }
  get isAdmin(): boolean { return this.api.currentUser?.role === 'admin'; }
  /* Autocomplétion dès les premières lettres, Entrée complète. */
  get peopleSuggestions(): string[] {
    return uniqueSuggestions([
      ...this.apiProfiles.map((p) => [p.firstName, p.lastName].filter(Boolean).join(' ')),
      ...DEMO_PROFILES.map((p) => p.name),
    ]);
  }
  completePeopleSearch(): void { this.query = firstCompletion(this.query, this.peopleSuggestions); }
  get friends(): Person[] { return this.people.filter(p => p.isFriend); }
  get others(): Person[] { return this.isAdmin ? [] : this.people.filter(p => !p.isFriend); }
  get selectedFriends(): Person[] { return this.friends.filter((p) => p.id && this.selectedIds.has(p.id)); }
  trackPerson(_index: number, p: Person): string { return p.id || `demo-${p.name}`; }
  isSelected(p: Person): boolean { return !!p.id && this.selectedIds.has(p.id); }
  toggle(p: Person): void {
    if (!p.id || p.isDemo || !p.isFriend) return;
    this.selectedIds.has(p.id) ? this.selectedIds.delete(p.id) : this.selectedIds.add(p.id);
    this.sendError = '';
  }
  toggleAllFriends(): void {
    const selectable = this.friends.filter((p) => p.id && !p.isDemo);
    const all = selectable.length > 0 && selectable.every((p) => this.selectedIds.has(p.id));
    selectable.forEach((p) => all ? this.selectedIds.delete(p.id) : this.selectedIds.add(p.id));
  }

  /** Raison précise du refus serveur, jamais un message vague. */
  private shareErrorMessage(e: any): string {
    const code = e?.code || e?.error || e?.body?.error || e?.body?.results?.find((r: any) => r?.error)?.error || '';
    if (code === 'profile-pending-approval') return 'Your profile is awaiting administrator approval: sending recipes unlocks after approval. Nothing was sent.';
    if (code === 'profile-paused') return 'Your profile is paused: reactivate it before sending. Nothing was sent.';
    if (code === 'recipe-not-found') return 'This recipe is not published yet, so it cannot be sent. Nothing was sent.';
    if (code === 'connection-not-approved') return 'This person is not an approved friend yet. Nothing was sent to them.';
    if (code === 'recipient-unavailable' || code === 'admin-contact-only') return 'This person cannot receive recipes right now. Nothing was sent.';
    if (e?.status === 401) return 'Sign in to send your request. Nothing has been sent.';
    return 'Nothing has been sent. Please try again.';
  }

  async sendSelected(): Promise<void> {
    const recipients = this.selectedFriends;
    if (!this.auth.isLoggedIn() || !this.recipe || !recipients.length || this.busy) return;
    this.busy = true; this.sendError = ''; this.sentTo = []; this.failedTo = [];
    try {
      const response = await this.api.shareRecipeMany(recipients.map((p) => p.id), this.recipesService.apiIdFor(this.recipe.id), this.preset, this.language.lang);
      const results = Array.isArray(response?.results) ? response.results : [];
      this.sentTo = recipients.filter((p) => results.find((r: any) => String(r.userId) === p.id)?.ok);
      this.failedTo = recipients.filter((p) => !this.sentTo.includes(p));
      this.sent = this.sentTo.length > 0;
      if (!this.sent) this.sendError = this.shareErrorMessage({ code: results.find((r: any) => r?.error)?.error });
    } catch (e) {
      this.failedTo = recipients;
      this.sendError = this.shareErrorMessage(e);
    } finally { this.busy = false; }
  }
  choose(p: Person): void { if (this.isAdmin && !p.isFriend) return; if (!this.auth.isLoggedIn() || this.myNames().has(this.normalizeName(p.name)) || (p.id && p.id === this.auth.currentUser?.id)) return; this.chosen = p; this.sent = false; }
  async send(): Promise<void> {
    if (this.isAdmin && !this.chosen?.isFriend) { this.sendError = 'Admins do not send or receive invitations. Nothing was sent.'; return; }
    if (!this.auth.isLoggedIn() || !this.chosen || !this.recipe || this.busy || this.myNames().has(this.normalizeName(this.chosen.name))) { this.sendError = 'Sign in to send your request. Nothing has been sent.'; return; }
    this.sendError = '';
    if (this.chosen.id && !this.chosen.isDemo) {
      if (!this.api.hasToken) {
        this.sendError = 'Sign in to send your request. Nothing has been sent.';
        return;
      }
      this.busy = true;
      try {
        await this.api.shareRecipe(this.chosen.id, this.recipesService.apiIdFor(this.recipe.id), this.preset, this.language.lang);
        this.sent = true;
      } catch (e) {
        const err = e as ApiError;
        this.sendError = this.shareErrorMessage(err);
      } finally { this.busy = false; }
      return;
    }
    const all = this.requests() as Record<string, unknown>;
    all[this.chosen.name] = { status: 'pending', date: new Date().toISOString(), recipeSlug: this.recipe.recipeSlug, recipeName: this.converter.getFormattedRecipeName(this.recipe.recipeName) };
    try { localStorage.setItem('chefcompass-connect-requests', JSON.stringify(all)); } catch { /* mémoire seulement */ }
    this.sent = true;
  }
}
