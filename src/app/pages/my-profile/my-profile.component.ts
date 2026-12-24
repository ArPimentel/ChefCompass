import { Component, OnInit } from '@angular/core';
import { LoginModalService } from 'src/app/services/login-modal/login-modal.service';
import { ApiError, ApiService } from 'src/app/services/api/api.service';
import { AuthUserService } from 'src/app/services/auth-user/auth-user.service';
import { Router } from '@angular/router';
import { LanguageService } from 'src/app/services/language/language.service';
import { RecipesService } from 'src/app/services/recipes/recipes.service';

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
export class MyProfileComponent implements OnInit {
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
  bio = '';
  readonly bioMinLength = 30;
  bioSaveAttempted = false;
  saveAttempted = false;
  specialties = '';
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
  // Plusieurs recettes : recherche + filtre statut + affichage par lots de 8
  recipeSearch = '';
  recipeStatusFilter: 'all' | 'approved' | 'pending' | 'rejected' = 'all';
  visibleRecipeCount = 8;
  readonly recipePageSize = 8;
  // Demandes de connexion reçues / envoyées (état réel via l'API)
  requests: any[] = [];
  requestsLoading = false;
  requestsError = '';
  requestMessage = '';
  actingRequestId: string | null = null;
  // Zone danger : suppression définitive du compte
  dangerOpen = false;
  deletePassword = '';
  deleteConfirmation = '';
  recipesChoice: 'delete' | 'anonymize' = 'delete';
  deletingAccount = false;
  deleteError = '';
  pasteMessage = '';
  currentPassword = '';
  newPassword = '';
  confirmNewPassword = '';
  changingPassword = false;
  passwordMessage = '';
  passwordError = '';

  constructor(private api: ApiService, private loginModal: LoginModalService, private auth: AuthUserService, private router: Router, private language: LanguageService, private recipesService: RecipesService) {}

  async ngOnInit(): Promise<void> {
    if (!this.api.hasToken) {
      this.needsLogin = true;
      this.loading = false;
      this.error = 'Sign in to complete your profile.';
      return;
    }
    this.prefillLocal();
    await this.load();
    // Liens directs Mon profil : Mes recettes après publication, zone danger suppression.
    if (!this.needsLogin && (window.location.hash === '#danger-zone' || window.location.hash === '#mes-recettes')) {
      const target = window.location.hash.slice(1);
      if (target === 'danger-zone') this.dangerOpen = true;
      setTimeout(() => document.getElementById(target)?.scrollIntoView({ block: 'start' }), 50);
    }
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
    this.firstName = u.firstName || ''; this.lastName = u.lastName || '';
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
    try {
      await this.api.session(); // valide + prolonge la session glissante 7 jours
      const profile = await this.api.profile();
      this.applyProfile(profile);
      if (this.role !== 'admin') { try { this.blockedUsers = await this.api.blockedUsers(); } catch { this.blockedUsers = []; } }
      void this.loadSessions();
      this.api.updateSessionUser({
        id: profile.id, email: profile.email, firstName: profile.firstName,
        lastName: profile.lastName, role: profile.role,
        moderationStatus: profile.moderationStatus,
        photo: profile.photo ?? this.currentPhoto ?? null, bio: this.bio,
        specialties: this.specialties.split(',').map((x) => x.trim()).filter(Boolean),
      });
      this.hasPassword = profile.hasPassword !== false;
      if (profile.photoPending) this.message = 'Photo pending moderation, current photo stays visible';
      if (this.role !== 'admin') await Promise.all([this.loadMyRecipes(), this.loadRequests()]);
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

  private applyProfile(profile: any): void {
    this.firstName = profile.firstName || '';
    this.lastName = profile.lastName || '';
    this.email = profile.email || '';
    this.role = profile.role || '';
    this.status = profile.moderationStatus || '';
    this.profilePaused = profile.profilePaused === true;
    // Serveur non vide = vérité. Serveur vide : on garde le brouillon
    // local/session au lieu d'afficher 0/30 et de perdre le texte.
    const draft = this.readDraft();
    this.bio = (profile.bio || '').trim() ? profile.bio : (draft?.bio || this.bio || '');
    const serverSpecs = (profile.specialties || []).join(', ');
    this.specialties = serverSpecs || draft?.specialties || this.specialties || '';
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

  // ---- Paramètres de connexion : nombre d'appareils, liste, révocation ----
  async loadSessions(): Promise<void> {
    this.sessionsLoading = true; this.sessionsError = '';
    try {
      const r = await this.api.sessions();
      this.deviceSessions = Array.isArray(r?.sessions) ? r.sessions : [];
    } catch {
      this.deviceSessions = [];
      this.sessionsError = 'Your connected devices could not be loaded. Please try again.';
    } finally { this.sessionsLoading = false; }
  }
  get otherSessionsCount(): number { return this.deviceSessions.filter((x) => !x.current).length; }
  deviceLabel(session: any): string {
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
    return [session.os, session.browser].filter(Boolean).join(' · ');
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
  async togglePresence(): Promise<void> { try { const r = await this.api.setPresence(!this.hideOnline); this.hideOnline = r?.hideOnline === true; this.message = this.hideOnline ? 'You now appear offline.' : 'You now appear online when you are active.'; } catch { this.error = 'Connection problem: nothing was changed. Please try again.'; } }
  async togglePause(): Promise<void> {
    if (this.pauseBusy) return;
    this.pauseBusy = true; this.error = '';
    try {
      const r = this.profilePaused ? await this.api.resumeProfile() : await this.api.pauseProfile();
      this.profilePaused = r?.profilePaused === true;
      this.confirmPause = false;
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
  clearRecipeSearch(): void { this.recipeSearch = ''; this.recipeStatusFilter = 'all'; this.onRecipeFilterChange(); }
  showMoreMyRecipes(): void { this.visibleRecipeCount += this.recipePageSize; }
  recipeStatus(recipe: any): string {
    return recipe.moderationStatus === 'approved' ? 'Published'
      : recipe.moderationStatus === 'rejected' ? 'Refused after checking'
      : 'Waiting for photo approval';
  }
  askDeleteRecipe(recipe: any): void { this.confirmDeleteRecipeId = String(recipe.id); this.recipeMessage = ''; }
  cancelDeleteRecipe(): void { this.confirmDeleteRecipeId = null; }
  async deleteRecipe(recipe: any): Promise<void> {
    if (this.deletingRecipeId) return;
    this.deletingRecipeId = String(recipe.id); this.recipesError = '';
    try {
      await this.api.deleteRecipe(String(recipe.id));
      this.myRecipes = this.myRecipes.filter((r) => String(r.id) !== String(recipe.id));
      this.confirmDeleteRecipeId = null;
      this.recipeMessage = 'Recipe deleted.';
      this.recipesService.forgetApiRecipe(String(recipe.id));
      void this.recipesService.refreshAll();
    } catch (e) {
      const err = e as ApiError;
      this.recipesError = err?.status === 403
        ? 'You can only delete your own recipes. Nothing was deleted.'
        : 'The recipe was not deleted. Please try again.';
    } finally { this.deletingRecipeId = null; }
  }

  // ---- Demandes reçues / envoyées : accepter, refuser, annuler ----
  async loadRequests(): Promise<void> {
    this.requestsLoading = true; this.requestsError = '';
    try {
      const list = await this.api.conversations();
      this.requests = Array.isArray(list) ? list : [];
    } catch {
      this.requests = [];
      this.requestsError = 'Your connection requests could not be loaded. Please try again.';
    } finally { this.requestsLoading = false; }
  }
  get receivedRequests(): any[] { return this.requests.filter((r) => !r.adminDirect && r.direction === 'received'); }
  get sentRequests(): any[] { return this.requests.filter((r) => !r.adminDirect && r.direction === 'sent'); }
  requestState(r: any): string {
    if (r.status === 'approved') return 'Accepted — you can now talk to each other.';
    if (r.status === 'rejected') return r.direction === 'received' ? 'You declined this request.' : 'Declined.';
    return r.direction === 'received' ? 'Waiting for your answer.' : 'Sent — waiting for their answer.';
  }
  private async actOnRequest(r: any, action: 'approve' | 'reject' | 'cancel'): Promise<void> {
    if (this.actingRequestId) return;
    this.actingRequestId = String(r.id); this.requestsError = ''; this.requestMessage = '';
    try {
      if (action === 'approve') await this.api.approveConversation(String(r.id));
      else if (action === 'reject') await this.api.rejectConversation(String(r.id));
      else await this.api.cancelConversation(String(r.id));
      this.requestMessage = action === 'approve' ? 'Request accepted.'
        : action === 'reject' ? 'Request declined.' : 'Request cancelled.';
      await this.loadRequests();
    } catch {
      this.requestsError = 'Nothing changed. Please try again.';
    } finally { this.actingRequestId = null; }
  }
  approveRequest(r: any): Promise<void> { return this.actOnRequest(r, 'approve'); }
  rejectRequest(r: any): Promise<void> { return this.actOnRequest(r, 'reject'); }
  cancelRequest(r: any): Promise<void> { return this.actOnRequest(r, 'cancel'); }

  async changePassword(): Promise<void> {
    if (this.changingPassword) return;
    this.passwordMessage = ''; this.passwordError = '';
    if (!this.currentPassword) { this.passwordError = 'Enter your current password.'; return; }
    if (this.newPassword.length < 8) { this.passwordError = 'New password: 8 characters minimum.'; return; }
    if (this.newPassword !== this.confirmNewPassword) { this.passwordError = 'The two new passwords do not match.'; return; }
    this.changingPassword = true;
    try {
      await this.api.changePassword(this.currentPassword, this.newPassword);
      this.currentPassword = ''; this.newPassword = ''; this.confirmNewPassword = '';
      this.passwordMessage = 'Password changed. Other devices have been signed out.';
      void this.loadSessions();
    } catch (e) {
      const err = e as ApiError;
      this.passwordError = err?.code === 'invalid-password' ? 'Wrong current password. Nothing was changed.' : 'Connection problem: password was not changed. Please try again.';
    } finally { this.changingPassword = false; }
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
