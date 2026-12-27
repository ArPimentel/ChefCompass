import { Component, OnDestroy, OnInit } from '@angular/core';
import { LoginModalService } from 'src/app/services/login-modal/login-modal.service';
import { ApiError, ApiService } from 'src/app/services/api/api.service';
import { AuthUserService } from 'src/app/services/auth-user/auth-user.service';
import { Router } from '@angular/router';
import { LanguageService } from 'src/app/services/language/language.service';
import { Subscription } from 'rxjs';
import { isBrandName } from 'src/app/services/brand-name';
import { firstCompletion, uniqueSuggestions } from 'src/app/services/autocomplete';

/**
 * Mon profil réel via l'API : GET /profile puis PUT /profile.
 * - sans jeton : invitation à se connecter, rien n'est simulé ;
 * - profil pending : statut affiché, l'API refuse l'édition (403)
 *   jusqu'à validation admin, on le dit honnêtement ;
 * - photo : contrôlée côté serveur, en attente de modération si besoin,
 *   l'ancienne photo reste visible jusque-là.
 */
@Component({
  selector: 'app-my-profile',
  templateUrl: './my-profile.component.html',
  styleUrls: ['./my-profile.component.scss'],
})
export class MyProfileComponent implements OnInit, OnDestroy {
  firstName = '';
  lastName = '';
  email = '';
  role = '';
  status = '';
  profilePaused = false;
  pauseBusy = false;
  confirmPause = false;
  blockedUsers: any[] = [];
  // Paramètres de connexion : appareils connectés (sessions serveur)
  deviceSessions: any[] = [];
  sessionsLoading = false;
  sessionsError = '';
  sessionsMessage = '';
  revokingSessionId: string | null = null;
  confirmRevokeOthers = false;
  revokingOthers = false;
  private sessionsTimer: any = null;
  private authSubscriptions = new Subscription();
  private loadedUserId = '';
  bio = '';
  readonly bioMinLength = 30;
  bioSaveAttempted = false;
  saveAttempted = false;
  specialties = '';
  manualCity = '';
  photo = '';
  currentPhoto = '';
  pendingPhoto = '';
  photoPending = false;
  photoFileName = '';
  photoProcessing = false; // feedback immédiat pendant la préparation de la photo
  message = '';
  error = '';
  loading = true;
  saving = false;
  needsLogin = false;
  hasPassword = true;
  // Mes recettes (propriétaire seulement : cette page exige ta session)
  myRecipes: any[] = [];
  recipesLoading = false;
  recipesError = '';
  recipeMessage = '';
  confirmDeleteRecipeId: string | null = null;
  deletingRecipeId: string | null = null;
  selectedRecipeIds = new Set<string>();
  confirmBulkDelete = false;
  deletingSelected = false;
  // Catalogue visuel d'abord ; édition/sélection en mode Gérer (Arturo 2026-12-25)
  manageRecipes = false;
  // Plusieurs recettes : recherche + filtre statut + affichage par lots de 8
  recipeSearch = '';
  recipeStatusFilter: 'all' | 'approved' | 'pending' | 'rejected' = 'all';
  visibleRecipeCount = 8;
  readonly recipePageSize = 8;
  // Zone danger : suppression définitive du compte
  dangerOpen = false;
  deletePassword = '';
  deleteConfirmation = '';
  recipesChoice: 'delete' | 'anonymize' = 'anonymize';
  deletingAccount = false;
  deleteError = '';
  pasteMessage = '';
  requestingPasswordChange = false;
  passwordMessage = '';
  passwordError = '';

  constructor(private api: ApiService, private loginModal: LoginModalService, private auth: AuthUserService, private router: Router, private language: LanguageService) {}

  async ngOnInit(): Promise<void> {
    if (new URLSearchParams(window.location.search).get('security')) { void this.router.navigateByUrl('/securite'); return; }
    // Connexion depuis cette page invitée (ex. après révocation sur un
    // autre appareil) : recharger le vrai profil sans refresh manuel.
    this.authSubscriptions.add(this.auth.loginSuccessEvent.subscribe(() => {
      if (this.auth.isLoggedIn()) void this.reloadAfterLogin();
    }));
    this.authSubscriptions.add(this.auth.sessionEndedEvent.subscribe(() => {
      this.needsLogin = true;
      this.loading = false;
      this.loadedUserId = '';
      this.error = 'Sign in to complete your profile.';
    }));
    if (!this.api.hasToken) {
      this.needsLogin = true;
      this.loading = false;
      this.error = 'Sign in to complete your profile.';
      return;
    }
    this.prefillLocal();
    await this.load();
    // Liens directs Mon profil : Mes recettes après publication, zone danger suppression.
    if (!this.needsLogin && (['#danger-zone','#mes-recettes','#confidentialite'].includes(window.location.hash))) {
      const target = window.location.hash.slice(1);
      if (target === 'danger-zone') this.dangerOpen = true;
      setTimeout(() => document.getElementById(target)?.scrollIntoView({ block: 'start' }), 50);
    }
  }

  private async reloadAfterLogin(): Promise<void> {
    const userId = this.api.currentUser?.id || '';
    if (!this.needsLogin && userId && userId === this.loadedUserId) return;
    this.needsLogin = false;
    this.error = '';
    this.prefillLocal();
    await this.load();
  }

  private draftKey(): string { const id = this.api.currentUser?.id || this.email; return id ? 'chefcompass-profile-draft-' + id : ''; }
  private readDraft(): any { try { const k = this.draftKey(); return k ? JSON.parse(localStorage.getItem(k) || 'null') : null; } catch { return null; } }
  onProfileDraftChange(): void {
    try { const k = this.draftKey(); if (k) localStorage.setItem(k, JSON.stringify({ bio: this.bio, specialties: this.specialties })); } catch {}
  }
  private clearDraft(): void { try { const k = this.draftKey(); if (k) localStorage.removeItem(k); } catch {} }
  /** Préremplissage immédiat depuis la session locale, le serveur tranche ensuite. */
  private prefillLocal(): void {
    const u = this.api.currentUser; if (!u) return;
    this.firstName = u.firstName || ''; this.lastName = u.lastName || ''; this.normalizeBrandFields();
    this.email = u.email || ''; this.role = u.role || ''; this.status = u.moderationStatus || '';
    this.bio = u.bio || ''; this.specialties = (u.specialties || []).join(', ');
    this.currentPhoto = u.photo || '';
    const d = this.readDraft();
    if (d?.bio) this.bio = d.bio;
    if (d?.specialties) this.specialties = d.specialties;
  }

  async load(): Promise<void> {
    this.loading = true;
    this.error = '';
    if (this.api.hasToken) this.needsLogin = false;
    try {
      // Parallèle : profil (valide la session), bloqués, recettes,
      // sessions — plus d'attente séquentielle ~1,5 s.
      const [profile, blocked] = await Promise.all([
        this.api.profile(),
        this.api.blockedUsers().catch(() => []),
        this.loadMyRecipes().catch(() => undefined),
        this.loadSessions().catch(() => undefined),
      ]);
      this.needsLogin = false;
      this.loadedUserId = String(profile.id || this.api.currentUser?.id || '');
      this.applyProfile(profile);
      this.blockedUsers = this.role !== 'admin' ? blocked : [];
      this.startSessionsRefresh();
      this.api.updateSessionUser({
        id: profile.id, email: profile.email, firstName: profile.firstName,
        lastName: profile.lastName, role: profile.role,
        moderationStatus: profile.moderationStatus,
        photo: profile.photo ?? this.currentPhoto ?? null, bio: this.bio,
        specialties: this.specialties.split(',').map((x) => x.trim()).filter(Boolean),
      });
      this.hasPassword = profile.hasPassword !== false;
      if (profile.photoPending) this.message = 'Photo pending moderation, current photo stays visible';
    } catch (e) {
      const err = e as ApiError;
      if (err?.status === 401) {
        this.needsLogin = true;
        this.error = err.code === 'session-expired' ? 'Please sign in again.' : 'Sign in to complete your profile.';
        this.api.clearSession();
      } else {
        this.error = 'Connection problem: your profile could not be loaded. Please try again.';
      }
    } finally {
      this.loading = false;
    }
  }

  /** Ancien nom admin « Chef Compass » stocké en base : affiché au pluriel. */
  private normalizeBrandFields(): void {
    if (isBrandName([this.firstName, this.lastName].filter(Boolean).join(' ').trim())) {
      this.firstName = 'Chefs’'; this.lastName = 'Compass';
    }
  }
  private applyProfile(profile: any): void {
    this.firstName = profile.firstName || '';
    this.lastName = profile.lastName || '';
    this.normalizeBrandFields();
    this.email = profile.email || '';
    this.role = profile.role || '';
    this.status = profile.moderationStatus || '';
    this.profilePaused = profile.profilePaused === true;
    this.hideOnline = profile.hideOnline === true;
    // Serveur non vide = vérité. Serveur vide : on garde le brouillon
    // local/session au lieu d'afficher 0/30 et de perdre le texte.
    const draft = this.readDraft();
    this.bio = (profile.bio || '').trim() ? profile.bio : (draft?.bio || this.bio || '');
    const serverSpecs = (profile.specialties || []).join(', ');
    this.specialties = serverSpecs || draft?.specialties || this.specialties || '';
    this.manualCity = profile.manualCity || '';
    this.currentPhoto = profile.photo || this.currentPhoto || '';
    this.pendingPhoto = profile.pendingPhoto || '';
    this.photoPending = !!profile.photoPending;
  }

  get bioLength(): number { return this.bio.trim().length; }
  get bioValid(): boolean { return this.bioLength >= this.bioMinLength; }
  get specialtiesList(): string[] { return this.specialties.split(',').map((x) => x.trim()).filter(Boolean); }
  /** Champs obligatoires manquants, dans l'ordre du formulaire. */
  get missingFields(): string[] {
    const missing: string[] = [];
    if (!this.firstName.trim()) missing.push('firstName');
    if (!this.lastName.trim()) missing.push('lastName');
    if (this.role !== 'admin' && !this.bioValid) missing.push('bio');
    if (this.role !== 'admin' && !this.specialtiesList.length) missing.push('specialties');
    return missing;
  }
  get shownMissingFields(): string[] { return this.saveAttempted ? this.missingFields : []; }
  fieldInvalid(field: string): boolean { return this.saveAttempted && this.missingFields.includes(field); }
  missingLabel(field: string): string {
    return field === 'firstName' ? 'First name'
      : field === 'lastName' ? 'Last name'
      : field === 'bio' ? 'Description (at least 30 characters)'
      : 'At least one specialty';
  }
  get initials(): string { return [this.firstName, this.lastName].filter(Boolean).map((x) => x.trim()[0]).join('').slice(0, 2).toUpperCase() || 'CC'; }
  openLogin(): void { this.loginModal.open(); }
  logout(): void { this.auth.logout(); this.router.navigate(['/']); }

  async unblock(user: any): Promise<void> {
    try {
      await this.api.unblockUser(String(user.id));
      this.blockedUsers = this.blockedUsers.filter((u) => String(u.id) !== String(user.id));
      this.message = 'Member unblocked.';
    } catch { this.error = 'Connection problem: nothing was changed. Please try again.'; }
  }

  ngOnDestroy(): void { this.authSubscriptions.unsubscribe(); if (this.sessionsTimer) clearInterval(this.sessionsTimer); }
  private startSessionsRefresh(): void {
    if (this.sessionsTimer) return;
    this.sessionsTimer = setInterval(() => { if (!document.hidden) void this.loadSessions(true); }, 12000);
  }
  // ---- Paramètres de connexion : nombre d'appareils, liste, révocation ----
  async loadSessions(silent = false): Promise<void> {
    if (!silent) { this.sessionsLoading = true; this.sessionsError = ''; }
    try {
      const r = await this.api.sessions();
      this.deviceSessions = Array.isArray(r?.sessions) ? r.sessions : [];
      this.sessionsError = '';
    } catch {
      if (!silent) { this.deviceSessions = []; this.sessionsError = 'Your connected devices could not be loaded. Please try again.'; }
    } finally { if (!silent) this.sessionsLoading = false; }
  }
  sessionActive(session: any): boolean {
    if (session.active === true || session.online === true) return true;
    const t = Date.parse(session.lastSeenAt || '');
    return !isNaN(t) && Date.now() - t < 60000;
  }
  get otherSessionsCount(): number { return this.deviceSessions.filter((x) => !x.current).length; }
  deviceLabel(session: any): string {
    if (session.brand === 'Xiaomi' && session.device === 'phone') return 'Xiaomi phone';
    if (session.brand === 'Xiaomi' && session.device === 'tablet') return 'Xiaomi tablet';
    if (session.device === 'phone' && session.os === 'Android') return 'Android phone';
    if (session.device === 'phone' && session.os === 'iOS') return 'iPhone';
    if (session.device === 'tablet' && session.os === 'iOS') return 'iPad';
    return session.device === 'phone' ? 'Phone'
      : session.device === 'tablet' ? 'Tablet'
      : session.device === 'computer' ? 'Computer' : 'Unknown device';
  }
  sessionPlace(session: any): string {
    const country = session.country ? this.countryName(session.country) : '';
    return [session.city, country].filter(Boolean).join(', ');
  }
  private countryName(code: string): string {
    try {
      const locale = this.language.lang === 'es' ? 'es' : this.language.lang === 'en' ? 'en' : 'fr';
      return new Intl.DisplayNames([locale], { type: 'region' }).of(code) || code;
    } catch { return code; }
  }
  sessionDetail(session: any): string {
    const os = (session.device === 'phone' && (session.os === 'Android' || session.os === 'iOS')) || (session.device === 'tablet' && session.os === 'iOS') ? '' : session.os;
    const model = session.brand === 'Xiaomi' ? String(session.model || '').replace(/^Xiaomi\s+/i, '').trim() : '';
    return [model, os, session.browser].filter(Boolean).join(' · ');
  }
  lastActivity(session: any): string {
    const d = new Date(session.lastSeenAt);
    if (isNaN(d.getTime())) return '';
    const locale = this.language.lang === 'es' ? 'es-ES' : this.language.lang === 'en' ? 'en-GB' : 'fr-FR';
    return d.toLocaleString(locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  }
  async revokeSession(session: any): Promise<void> {
    if (this.revokingSessionId || session.current) return;
    this.revokingSessionId = String(session.id); this.sessionsError = ''; this.sessionsMessage = '';
    try {
      const r = await this.api.revokeSession(String(session.id));
      this.deviceSessions = Array.isArray(r?.sessions) ? r.sessions : this.deviceSessions.filter((x) => x.id !== session.id);
      this.sessionsMessage = 'Device signed out.';
    } catch {
      this.sessionsError = 'Nothing changed. Please try again.';
    } finally { this.revokingSessionId = null; }
  }
  async revokeOtherSessions(): Promise<void> {
    if (this.revokingOthers) return;
    this.revokingOthers = true; this.sessionsError = ''; this.sessionsMessage = '';
    try {
      const r = await this.api.revokeOtherSessions();
      this.deviceSessions = Array.isArray(r?.sessions) ? r.sessions : this.deviceSessions.filter((x) => x.current);
      this.confirmRevokeOthers = false;
      this.sessionsMessage = 'Other devices signed out. This device stays connected.';
    } catch {
      this.sessionsError = 'Nothing changed. Please try again.';
    } finally { this.revokingOthers = false; }
  }

  hideOnline = false;
  async togglePresence(): Promise<void> {
    const previous = this.hideOnline;
    this.hideOnline = !previous; // point vert/gris et texte : mise à jour immédiate
    try {
      const r = await this.api.setPresence(this.hideOnline);
      this.hideOnline = r?.hideOnline === true;
      this.message = this.hideOnline ? 'You now appear offline.' : 'You now appear online when you are active.';
    } catch {
      this.hideOnline = previous;
      this.error = 'Connection problem: nothing was changed. Please try again.';
    }
  }
  async togglePause(): Promise<void> {
    if (this.pauseBusy) return;
    this.pauseBusy = true; this.error = '';
    try {
      const wasPaused = this.profilePaused;
      const r = wasPaused ? await this.api.resumeProfile() : await this.api.pauseProfile();
      this.profilePaused = r?.profilePaused === true;
      this.confirmPause = false;
      if (!wasPaused && this.profilePaused) { this.auth.logout(); await this.router.navigate(['/']); return; }
      this.message = this.profilePaused ? 'Your profile is paused. It is hidden from the community and your recipes are hidden. You can reactivate it whenever you want.' : 'Your profile is active again and visible in the community.';
    } catch {
      this.error = 'Connection problem: nothing was changed. Please try again.';
    } finally { this.pauseBusy = false; }
  }

  /** Caméra ou galerie : validation, puis compression rapide (512 px profil). */
  onPhotoFile(file: File): void {
    if (this.photoProcessing) return; // anti double envoi
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
      this.error = 'Photo refused: JPG, PNG or WebP, 5 MB maximum.';
      return;
    }
    this.photoProcessing = true; // « Enregistrement… » visible tout de suite
    this.error = '';
    const done = (): void => { this.photoProcessing = false; };
    // Photo déjà découpée par l'outil (JPEG léger) : aucun ré-encodage,
    // lecture directe, affichage immédiat.
    if (file.type === 'image/jpeg' && file.size <= 700 * 1024) {
      const reader = new FileReader();
      reader.onload = () => { this.photo = String(reader.result); this.photoFileName = file.name; done(); };
      reader.onerror = () => { this.error = 'Unreadable photo, try another one.'; done(); };
      reader.readAsDataURL(file);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        if (img.width < 200 || img.height < 200) {
          this.error = 'Photo refused: too small, 200×200 pixels minimum.';
          done();
          return;
        }
        const scale = Math.min(1, 512 / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) { this.error = 'Unreadable photo, try another one.'; done(); return; }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        this.photo = canvas.toDataURL('image/jpeg', 0.8);
        this.photoFileName = file.name;
        done();
      };
      img.onerror = () => { this.error = 'Unreadable photo, try another one.'; done(); };
      img.src = String(reader.result);
    };
    reader.onerror = () => { this.error = 'Unreadable photo, try another one.'; done(); };
    reader.readAsDataURL(file);
  }

  /** Tap dès pointerdown : « Enregistrement… » immédiat, click ignoré ensuite. */
  onSavePointerDown(event: PointerEvent): void {
    if (this.saving || this.photoProcessing) return;
    event.preventDefault();
    void this.save();
  }
  reviewBusy = false;
  async requestReview(): Promise<void> {
    if (this.reviewBusy || this.status !== 'rejected') return;
    this.saveAttempted = true;
    if (this.missingFields.length) { this.error = 'Complete your profile before saving. Still missing:'; return; }
    this.reviewBusy = true; this.error = ''; this.message = '';
    try {
      const r: any = await this.api.requestProfileReview();
      this.status = r?.moderationStatus || 'pending';
      this.api.updateSessionUser({ moderationStatus: this.status });
      this.message = 'Review requested. Your profile stays hidden until the administrator approves it.';
    } catch (e) {
      this.error = (e as ApiError)?.code === 'profile-incomplete'
        ? 'Complete your profile before saving. Still missing:'
        : 'Connection problem: your profile was not saved. Please try again.';
    } finally { this.reviewBusy = false; }
  }
  async save(): Promise<void> {
    if (this.saving || this.photoProcessing) return; // anti double tap
    this.bioSaveAttempted = true;
    this.saveAttempted = true;
    if (this.missingFields.length) {
      // Profil incomplet : on reste sur la page, liste des manquants
      // affichée, champs en erreur, focus sur le premier. Rien n'est envoyé.
      this.error = 'Complete your profile before saving. Still missing:';
      this.message = '';
      const firstId: string = ({ firstName: 'profile-first-name', lastName: 'profile-last-name', bio: 'profile-bio', specialties: 'profile-specialties' }[this.missingFields[0]] || 'profile-bio');
      document.getElementById(firstId)?.focus();
      document.getElementById(firstId)?.scrollIntoView({ block: 'center' });
      return;
    }
    this.saving = true; // bouton désactivé + texte changé avant tout réseau
    this.error = '';
    this.message = '';
    try {
      const profile = await this.api.updateProfile(this.role === 'admin'
        ? { firstName: this.firstName.trim(), lastName: this.lastName.trim() }
        : {
            firstName: this.firstName.trim(),
            lastName: this.lastName.trim(),
            bio: this.bio.trim(),
            specialties: this.specialties.split(',').map((x) => x.trim()).filter(Boolean),
            manualCity: this.manualCity.trim(),
            ...(this.photo ? { photo: this.photo } : {}),
          });
      const sentBio = this.bio.trim();
      if (this.role !== 'admin' && (profile.bio || '').trim() !== sentBio) throw new ApiError(503, { error: 'persistence-failed' });
      const verified = await this.api.profile();
      if (this.role !== 'admin' && (verified.bio || '').trim() !== sentBio) throw new ApiError(503, { error: 'persistence-failed' });
      this.applyProfile({ ...verified, moderationStatus: verified.moderationStatus || this.status, email: verified.email || this.email });
      this.clearDraft();
      this.photo = ''; this.photoFileName = '';
      this.api.updateSessionUser({
        firstName: this.firstName, lastName: this.lastName,
        photo: this.currentPhoto || null, bio: this.bio,
        specialties: this.specialties.split(',').map((x) => x.trim()).filter(Boolean),
      });
      this.saveAttempted = false;
      // Sauvegarde vérifiée serveur : on quitte la page vers Communauté,
      // confirmation en bandeau flash à l'arrivée.
      if (this.role === 'admin') { this.message = 'Profile saved'; return; }
      if (profile.reviewRequested || this.status === 'pending') {
        this.api.updateSessionUser({ moderationStatus: this.status });
        this.message = 'Review requested. Your profile stays hidden until the administrator approves it.';
        return;
      }
      try { sessionStorage.setItem('chefcompass-flash', verified.photoPending ? 'Photo pending moderation, current photo stays visible' : 'Profile saved'); } catch {}
      void this.router.navigate(['/community']);
    } catch (e) {
      const err = e as ApiError;
      if (err?.code === 'profile-incomplete' || err?.code === 'bio-required') {
        this.saveAttempted = true;
        this.error = 'Complete your profile before saving. Still missing:';
        const firstMissing = this.missingFields[0] || 'bio';
        const firstId: string = ({ firstName: 'profile-first-name', lastName: 'profile-last-name', bio: 'profile-bio', specialties: 'profile-specialties' }[firstMissing] || 'profile-bio');
        document.getElementById(firstId)?.focus();
      } else if (err?.code === 'persistence-failed') {
        this.error = 'Your profile was not saved on the server. Your text is kept here, please try again.';
      } else if (err?.status === 403) {
        this.error = 'Your profile is awaiting administrator approval: editing unlocks after approval. Nothing was saved.';
      } else if (err?.status === 400) {
        this.error = 'Photo refused by the server: JPG, PNG or WebP, 200×200 minimum, 5 MB maximum. Nothing was saved.';
      } else if (err?.status === 401) {
        this.needsLogin = true;
        this.error = err.code === 'session-expired' ? 'Please sign in again.' : 'Sign in to complete your profile.';
        this.api.clearSession();
      } else {
        this.error = 'Connection problem: your profile was not saved. Please try again.';
      }
    } finally {
      this.saving = false;
    }
  }

  // ---- Mes recettes : Modifier / Supprimer, propriétaire seulement ----
  async loadMyRecipes(): Promise<void> {
    this.recipesLoading = true; this.recipesError = '';
    try {
      const list = await this.api.myRecipes();
      this.myRecipes = Array.isArray(list) ? list : [];
    } catch {
      this.myRecipes = [];
      this.recipesError = 'Your recipes could not be loaded. Please try again.';
    } finally { this.recipesLoading = false; }
  }
  recipeTitle(recipe: any): string { return recipe.recipe_name || recipe.recipeName || recipe.name || ''; }
  recipeImage(recipe: any): string { return recipe.picture || recipe.imgUrl || recipe.imageUrl || ''; }
  private normalizeText(value: string): string {
    return value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/œ/g, 'oe');
  }
  private recipeStatusKey(recipe: any): 'approved' | 'pending' | 'rejected' {
    return recipe.moderationStatus === 'approved' ? 'approved'
      : recipe.moderationStatus === 'rejected' ? 'rejected' : 'pending';
  }
  get filteredMyRecipes(): any[] {
    const query = this.normalizeText(this.recipeSearch.trim());
    return this.myRecipes.filter((recipe) => {
      if (this.recipeStatusFilter !== 'all' && this.recipeStatusKey(recipe) !== this.recipeStatusFilter) return false;
      if (!query) return true;
      const haystack = this.normalizeText([
        this.recipeTitle(recipe),
        recipe.description || '',
        Array.isArray(recipe.ingredients) ? recipe.ingredients.join(' ') : (recipe.ingredients || ''),
      ].join(' '));
      return query.split(/\s+/).every((word) => haystack.includes(word));
    });
  }
  get visibleMyRecipes(): any[] { return this.filteredMyRecipes.slice(0, this.visibleRecipeCount); }
  get hasMoreMyRecipes(): boolean { return this.filteredMyRecipes.length > this.visibleRecipeCount; }
  onRecipeFilterChange(): void { this.visibleRecipeCount = this.recipePageSize; this.confirmDeleteRecipeId = null; }
  /* Autocomplétion dès les premières lettres, Entrée complète et lance. */
  get myRecipeSuggestions(): string[] { return uniqueSuggestions(this.myRecipes.map((r) => this.recipeTitle(r))); }
  completeRecipeSearch(): void { this.recipeSearch = firstCompletion(this.recipeSearch, this.myRecipeSuggestions); this.onRecipeFilterChange(); }
  clearRecipeSearch(): void { this.recipeSearch = ''; this.recipeStatusFilter = 'all'; this.onRecipeFilterChange(); }
  showMoreMyRecipes(): void { this.visibleRecipeCount += this.recipePageSize; }
  recipeSlug(recipe: any): string { return recipe.recipeSlug || this.recipeTitle(recipe); }
  recipeMeta(recipe: any): string {
    const parts: string[] = [];
    const mins = Number(recipe.totalTime || recipe.time || recipe.preparationTime || 0);
    if (mins > 0) parts.push(mins >= 60 ? Math.floor(mins / 60) + ' h' + (mins % 60 ? ' ' + (mins % 60) + ' min' : '') : mins + ' min');
    if (recipe.category) parts.push(String(recipe.category));
    if (recipe.price) parts.push('≈ ' + recipe.price + ' €');
    return parts.join(' · ');
  }
  recipeStatus(recipe: any): string {
    return recipe.moderationStatus === 'approved' ? 'Published'
      : recipe.moderationStatus === 'rejected' ? 'Refused after checking'
      : 'Waiting for photo approval';
  }
  toggleSelectedRecipe(id: string, checked: boolean): void {
    if (checked && this.selectedRecipeIds.size >= 50 && !this.selectedRecipeIds.has(id)) { this.recipesError = 'Maximum 50 recipes at a time.'; return; }
    checked ? this.selectedRecipeIds.add(id) : this.selectedRecipeIds.delete(id);
    this.confirmBulkDelete = false;
  }
  selectAllMyRecipes(): void { this.selectedRecipeIds = new Set(this.filteredMyRecipes.slice(0, 50).map((r) => String(r.id))); this.confirmBulkDelete = false; if (this.filteredMyRecipes.length > 50) this.recipesError = 'Maximum 50 recipes at a time.'; }
  async deleteSelectedRecipes(): Promise<void> {
    const ids = [...this.selectedRecipeIds]; if (!ids.length || this.deletingSelected) return;
    this.deletingSelected = true; this.recipesError = '';
    try {
      await this.api.requestDeletions(ids.map((id) => ({ type: 'recipe', id })));
      this.selectedRecipeIds.clear(); this.confirmBulkDelete = false;
      this.recipeMessage = 'Deletion requested: check the admin email to confirm. Nothing is deleted yet.';
    } catch (e) {
      const err = e as ApiError;
      this.recipesError = err?.status === 403 ? 'You can only delete your own recipes. Nothing was deleted.' : 'The recipe was not deleted. Please try again.';
    } finally { this.deletingSelected = false; }
  }
  askDeleteRecipe(recipe: any): void { this.confirmDeleteRecipeId = String(recipe.id); this.recipeMessage = ''; }
  cancelDeleteRecipe(): void { this.confirmDeleteRecipeId = null; }
  async deleteRecipe(recipe: any): Promise<void> {
    if (this.deletingRecipeId) return;
    this.deletingRecipeId = String(recipe.id); this.recipesError = '';
    try {
      await this.api.deleteRecipe(String(recipe.id));
      this.confirmDeleteRecipeId = null;
      this.recipeMessage = 'Deletion requested: check the admin email to confirm. Nothing is deleted yet.';
    } catch (e) {
      const err = e as ApiError;
      this.recipesError = err?.status === 403
        ? 'You can only delete your own recipes. Nothing was deleted.'
        : 'The recipe was not deleted. Please try again.';
    } finally { this.deletingRecipeId = null; }
  }


  async requestPasswordChange(): Promise<void> {
    if (this.requestingPasswordChange) return;
    this.passwordMessage = ''; this.passwordError = '';
    this.requestingPasswordChange = true;
    try {
      await this.api.requestPasswordChange(this.language.lang);
      this.passwordMessage = 'Secure link sent. Check your email: it is valid for 1 hour.';
    } catch (e) {
      const err = e as ApiError;
      this.passwordError = err?.code === 'password-change-email-cooldown'
        ? 'A secure link was just sent. Wait a minute before asking for another one.'
        : 'The secure link could not be sent. Please try again.';
    } finally { this.requestingPasswordChange = false; }
  }

  // ---- Zone danger : suppression définitive du compte ----
  get confirmWord(): string {
    return this.language.lang === 'es' ? 'ELIMINAR' : this.language.lang === 'en' ? 'DELETE' : 'SUPPRIMER';
  }
  get canDeleteAccount(): boolean {
    return !this.deletingAccount
      && this.deleteConfirmation.trim().toUpperCase() === this.confirmWord
      && (!this.hasPassword || this.deletePassword.length > 0);
  }
  blockPaste(event: Event): void {
    event.preventDefault(); event.stopPropagation();
    this.pasteMessage = 'For your security, type your password manually, without copy-paste.';
  }
  blockPasteInput(event: Event): void {
    const t = (event as InputEvent).inputType || '';
    if (t === 'insertFromPaste' || t === 'insertFromDrop' || t === 'insertReplacementText') this.blockPaste(event);
  }
  /** Ouverture immédiate dès le tap, le click suivant ne fait rien de plus. */
  openDangerZone(event: PointerEvent): void { event.preventDefault(); this.dangerOpen = true; }
  cancelDeleteAccount(): void {
    this.dangerOpen = false; this.deletePassword = ''; this.deleteConfirmation = ''; this.deleteError = ''; this.pasteMessage = '';
  }
  async deleteAccount(): Promise<void> {
    if (this.deletingAccount) return; // anti double tap
    // Jamais de bouton muet : si quelque chose manque, on le dit et on
    // amène l'utilisateur au champ concerné.
    if (this.hasPassword && !this.deletePassword) {
      this.deleteError = 'Enter your password to confirm.';
      document.getElementById('delete-password')?.focus();
      return;
    }
    if (this.deleteConfirmation.trim().toUpperCase() !== this.confirmWord) {
      this.deleteError = 'Type the confirmation word exactly to continue.';
      document.getElementById('delete-confirmation')?.focus();
      return;
    }
    this.deletingAccount = true; // feedback immédiat : texte + bouton désactivé
    this.deleteError = '';
    try {
      await this.api.deleteAccount({
        password: this.hasPassword ? this.deletePassword : undefined,
        confirmation: this.deleteConfirmation.trim().toUpperCase(),
        recipes: this.recipesChoice,
        lang: this.language.lang,
      });
      this.auth.onAccountDeleted();
      try { sessionStorage.setItem('chefcompass-flash', 'Your account has been deleted.'); } catch {}
      this.router.navigate(['/']);
    } catch (e) {
      const err = e as ApiError;
      this.deleteError = err?.code === 'invalid-password'
        ? 'Wrong password. Nothing was deleted.'
        : err?.status === 429
          ? 'Too many attempts. Wait a moment, then try again. Nothing was deleted.'
          : err?.status === 401
            ? 'Please sign in again.'
            : err?.status === 400
              ? 'Type the confirmation word exactly to continue.'
              : 'Your account was not deleted. Please try again.';
      if (err?.code === 'invalid-password') document.getElementById('delete-password')?.focus();
    } finally { this.deletingAccount = false; }
  }
}
