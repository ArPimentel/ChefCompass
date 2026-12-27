import { Component, HostListener, OnDestroy, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { Recipe } from 'src/app/models/recipe/recipe.model';
import { authorColor, authorInitials, optimizedRecipeImage, recipeAuthor, recipeImageFallback, storedAuthorName } from 'src/app/services/recipes/recipes.service';
import { ConverterRecipesService } from 'src/app/services/converter/converter-recipes.service';
import { ShareService } from 'src/app/services/share/share.service';
import { ApiService } from 'src/app/services/api/api.service';
import { RecipesService } from 'src/app/services/recipes/recipes.service';
import { AuthUserService } from 'src/app/services/auth-user/auth-user.service';
import { LoginModalService } from 'src/app/services/login-modal/login-modal.service';
import { LanguageService } from 'src/app/services/language/language.service';
import { firstCompletion, uniqueSuggestions } from 'src/app/services/autocomplete';

interface Person { id: string; name: string; specialty: string; color: string; initials: string; photo: string; }

@Component({
  selector: 'app-share-sheet',
  templateUrl: './share-sheet.component.html',
  styleUrls: ['./share-sheet.component.scss'],
})
export class ShareSheetComponent implements OnInit, OnDestroy {
  recipe: Recipe | null = null;
  query = '';
  selectedIds = new Set<string>();
  sentTo: Person[] = [];
  failedTo: Person[] = [];
  sent = false;
  apiProfiles: any[] = [];
  conversationsList: any[] = [];
  loadingPeople = false;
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

  constructor(private share: ShareService, public converter: ConverterRecipesService, private api: ApiService, private recipesService: RecipesService, public auth: AuthUserService, private loginModal: LoginModalService, public language: LanguageService, private router: Router) {}

  ngOnInit(): void {
    this.sub = this.share.recipe$.subscribe(r => {
      this.recipe = r; this.selectedIds.clear(); this.sentTo = []; this.failedTo = []; this.sent = false; this.query = ''; this.sendError = ''; this.preset = 'look';
      if (r && this.auth.isLoggedIn()) void this.loadPeople();
    });
  }
  ngOnDestroy(): void { this.sub?.unsubscribe(); }
  @HostListener('document:keydown.escape') onEsc(): void { this.close(); }
  close(): void { this.share.close(); }
  back(): void { this.sent = false; this.sentTo = []; this.failedTo = []; }
  imageSrc(r: Recipe): string { return optimizedRecipeImage(r?.imageUrl, 400); }
  onImageError(e: Event): void { recipeImageFallback(e); }
  get author(): string { return this.recipe ? recipeAuthor(this.recipe) : ''; }

  openLogin(mode: 'login' | 'signup', event: Event): void {
    const opener = event.currentTarget as HTMLElement;
    const { recipe, replaceHistory } = this.share.closeForLogin();
    try {
      this.loginModal.open({ mode }, opener, {
        history: replaceHistory ? 'replace' : 'push',
        // Intention conservée proprement : après une vraie connexion,
        // le partage de la même recette rouvre une seule fois. Croix ou
        // retour Android avant connexion : rien ne rouvre.
        onAuthenticated: () => { if (recipe) this.share.open(recipe); },
      });
    } catch {
      if (recipe) this.share.open(recipe);
    }
  }

  /** Aucun ami approuvé : aller se connecter dans la Communauté. */
  goCommunity(): void {
    this.share.closeForNavigation();
    void this.router.navigateByUrl('/community');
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
    this.loadingPeople = true;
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
    this.loadingPeople = false;
  }

  /**
   * Destinataires = amis réels approuvés uniquement (conversation
   * approuvée). Aucun profil d'exemple, aucun point/case trompeur :
   * chaque ligne affichée est sélectionnable.
   */
  private get approvedFriends(): Person[] {
    if (!this.auth.isLoggedIn()) return [];
    const mine = this.myNames();
    const myId = this.api.currentUser?.id || '';
    return this.apiProfiles
      .filter((profile) => {
        if (String(profile.id) === myId) return false;
        if (mine.has(this.normalizeName([profile.firstName, profile.lastName].filter(Boolean).join(' ')))) return false;
        const conversation = this.conversationsList.find((c) =>
          (c.from === myId && String(c.to) === String(profile.id)) ||
          (c.to === myId && String(c.from) === String(profile.id)));
        return conversation?.status === 'approved';
      })
      .map((profile) => {
        const name = [profile.firstName, profile.lastName].filter(Boolean).join(' ').trim() || 'Approved member';
        return {
          id: String(profile.id), name,
          specialty: (profile.specialties || []).join(', ') || 'Member profile',
          color: authorColor(name), initials: authorInitials(name), photo: profile.photo || '',
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }
  get hasApprovedFriends(): boolean { return this.approvedFriends.length > 0; }
  get friends(): Person[] {
    return this.approvedFriends.filter((p) => !this.query || p.name.toLowerCase().includes(this.query.toLowerCase()));
  }
  /* Autocomplétion dès les premières lettres, Entrée complète. */
  get peopleSuggestions(): string[] {
    return uniqueSuggestions(this.approvedFriends.map((p) => p.name));
  }
  completePeopleSearch(): void { this.query = firstCompletion(this.query, this.peopleSuggestions); }
  get selectedFriends(): Person[] { return this.approvedFriends.filter((p) => this.selectedIds.has(p.id)); }
  trackPerson(_index: number, p: Person): string { return p.id; }
  isSelected(p: Person): boolean { return this.selectedIds.has(p.id); }
  toggle(p: Person): void {
    this.selectedIds.has(p.id) ? this.selectedIds.delete(p.id) : this.selectedIds.add(p.id);
    this.sendError = '';
  }
  toggleAllFriends(): void {
    const all = this.friends.length > 0 && this.friends.every((p) => this.selectedIds.has(p.id));
    this.friends.forEach((p) => all ? this.selectedIds.delete(p.id) : this.selectedIds.add(p.id));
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
}
