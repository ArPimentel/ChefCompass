import { Component, ElementRef, HostListener, OnDestroy, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { ApiService } from '../../services/api/api.service';
import { AuthUserService } from '../../services/auth-user/auth-user.service';
import { LanguageService } from '../../services/language/language.service';
import { LoginModalService } from '../../services/login-modal/login-modal.service';
import { ConverterRecipesService } from '../../services/converter/converter-recipes.service';

/**
 * Cloche de notifications du header : badge des non-lues, panneau
 * (demandes reçues/approuvées/refusées/annulées, recette approuvée/
 * refusée, profil, compte vérifié), lu/non-lu, tout marquer lu.
 * Données réelles via GET /notifications (Neon), rafraîchi à
 * l'ouverture, à la connexion et toutes les 45 s. Invité : la cloche
 * reste visible et invite à se connecter, rien n'est simulé.
 */
@Component({
  selector: 'app-notifications-bell',
  templateUrl: './notifications-bell.component.html',
  styleUrls: ['./notifications-bell.component.scss'],
})
export class NotificationsBellComponent implements OnInit, OnDestroy {
  open = false;
  loading = false;
  error = '';
  notifications: any[] = [];
  unreadCount = 0;
  panelLeft: number | null = null;
  panelTop: number | null = null;
  private timer: any = null;
  private subs = new Subscription();

  constructor(
    private api: ApiService,
    public auth: AuthUserService,
    private language: LanguageService,
    private loginModal: LoginModalService,
    private router: Router,
    private host: ElementRef<HTMLElement>,
    private converter: ConverterRecipesService,
  ) {}

  ngOnInit(): void {
    this.refresh();
    this.timer = setInterval(() => this.refresh(), 45000);
    this.subs.add(this.auth.loginSuccessEvent.subscribe(() => this.refresh()));
    this.subs.add(this.auth.sessionEndedEvent.subscribe(() => {
      this.notifications = []; this.unreadCount = 0; this.open = false;
    }));
  }
  ngOnDestroy(): void {
    if (this.timer) clearInterval(this.timer);
    this.subs.unsubscribe();
  }

  get loggedIn(): boolean { return this.auth.isLoggedIn(); }
  get badge(): string { return this.unreadCount > 9 ? '9+' : String(this.unreadCount); }

  async refresh(): Promise<void> {
    if (!this.loggedIn) { this.notifications = []; this.unreadCount = 0; return; }
    try {
      const data = await this.api.notifications();
      this.notifications = Array.isArray(data?.notifications) ? data.notifications : [];
      this.unreadCount = Number(data?.unreadCount ?? this.notifications.filter((n) => !n.read).length);
      this.error = '';
    } catch { /* veille réseau : on garde l'état connu, pas de faux zéro */ }
  }

  /** Desktop : overlay compact 340px ancré à la cloche, clampé dans l'écran
   *  (jamais écrasé à droite ni hors écran, quelle que soit la grille header). */
  private positionPanel(): void {
    if (window.innerWidth <= 760) { this.panelLeft = null; this.panelTop = null; return; }
    const rect = this.host.nativeElement.getBoundingClientRect();
    const width = Math.min(340, window.innerWidth - 32);
    this.panelLeft = Math.max(16, Math.min(rect.right - width, window.innerWidth - width - 16));
    this.panelTop = rect.bottom + 10;
  }
  @HostListener('window:resize')
  onResize(): void { if (this.open) this.positionPanel(); }

  async toggle(): Promise<void> {
    this.open = !this.open;
    if (this.open) this.positionPanel();
    if (this.open && this.loggedIn) {
      this.loading = true;
      await this.refresh();
      this.loading = false;
      if (!this.notifications.length && !this.error) this.error = '';
    }
  }
  close(): void { this.open = false; }
  openLogin(): void { this.close(); this.loginModal.open(); }

  /** Texte simple, traduit FR/EN/ES, avec le nom de la personne/recette. */
  text(n: any): string {
    // Anciennes notifications : « ChefCompass (admin) » / « … admin » → « ChefCompass » seul.
    const rawActor = String(n.actorName || '').trim();
    const actor = /\(admin\)\s*$/i.test(rawActor) || /\sadmin\s*$/i.test(rawActor) ? 'ChefCompass' : (rawActor || this.language.t('A member'));
    // Anciennes notifications : recipeName peut être le slug (Grilled-Shrimp-Skewers).
    // On le reformate en titre propre avant traduction dans la langue du destinataire.
    const rawName = String(n.recipeName || '').trim();
    const title = rawName && !rawName.includes(' ') && rawName.includes('-')
      ? this.converter.getFormattedRecipeName(rawName) : rawName;
    const recipe = title ? '« ' + this.language.t(title) + ' »' : '';
    switch (n.type) {
      case 'request-received': return actor + ' ' + this.language.t('sent you a connection request.') + (recipe ? ' ' + recipe : '');
      case 'request-approved': return actor + ' ' + this.language.t('accepted your connection request.');
      case 'request-rejected': return actor + ' ' + this.language.t('declined your connection request.');
      case 'request-cancelled': return actor + ' ' + this.language.t('cancelled the connection request.');
      case 'recipe-approved': return this.language.t('Your recipe was approved and is now visible.') + (recipe ? ' ' + recipe : '');
      case 'recipe-rejected': return this.language.t('Your recipe was refused after checking.') + (recipe ? ' ' + recipe : '');
      case 'profile-approved': return this.language.t('Your profile was approved: you are visible in the community.');
      case 'profile-rejected': return this.language.t('Your profile was refused by the administrator.');
      case 'account-verified': return this.language.t('Your email is confirmed. Welcome to ChefCompass!');
      case 'admin-announcement': return this.language.t('Announcement from ChefCompass:') + ' ' + (n.text || '');
      case 'message-received': return actor + ' ' + this.language.t('sent you a private message.');
      case 'comment-created': return actor + ' ' + this.language.t('commented on your recipe.') + (recipe ? ' ' + recipe : '');
      case 'comment-hidden': return this.language.t('Your comment was hidden after moderation.');
      case 'message-hidden': return this.language.t('Your message was hidden after moderation.');
      case 'profile-banned': return this.language.t('Your account was suspended by the administrator.');
      case 'profile-unbanned': return this.language.t('Your account is active again.');
      case 'profile-resumed': return this.language.t('Your profile is active again.');
      case 'profile-photo-removed': return this.language.t('Your profile photo was removed by the administrator.');
      default: return this.language.t('New notification');
    }
  }
  date(n: any): string { return this.language.formatDate(n.createdAt); }

  async openNotification(n: any): Promise<void> {
    // Marquer lu + fermer le panneau, toujours, avant de naviguer.
    if (!n.read) {
      n.read = true;
      this.unreadCount = Math.max(0, this.unreadCount - 1);
      this.api.markNotificationRead(n.id).catch(() => this.refresh());
    }
    this.close();
    const type = String(n.type || '');
    const conversation = n.conversationId ? { conversation: n.conversationId } : (n.actorName ? { with: n.actorName } : null);
    // Invitation reçue/refusée/annulée : onglet Invitations.
    if (type === 'request-received' || type === 'request-rejected' || type === 'request-cancelled') {
      await this.router.navigate(['/conversations'], { queryParams: { view: 'invitations' } });
      return;
    }
    // Message / annonce / demande acceptée : la conversation concernée.
    if ((type === 'message-received' || type === 'admin-announcement' || type === 'request-approved') && conversation) {
      await this.router.navigate(['/conversations'], { queryParams: conversation });
      return;
    }
    // Recette / commentaire : la recette concernée.
    if ((type.startsWith('recipe-') || type === 'comment-created' || type === 'comment-hidden') && n.recipeSlug) {
      await this.router.navigate(['/recipes', n.recipeSlug]);
      return;
    }
    if (type === 'recipe-approved' || type === 'recipe-rejected') {
      await this.router.navigate(['/mon-profil'], { fragment: 'mes-recettes' });
      setTimeout(() => document.getElementById('mes-recettes')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 120);
      return;
    }
    // Profil approuvé : la communauté, là où il est maintenant visible.
    if (type === 'profile-approved') {
      await this.router.navigate(['/community']);
      return;
    }
    if (type.startsWith('request-')) {
      await this.router.navigate(['/conversations'], { queryParams: { view: 'invitations' } });
      return;
    }
    await this.router.navigate(['/mon-profil']);
  }

  async markAllRead(): Promise<void> {
    this.notifications.forEach((n) => (n.read = true));
    this.unreadCount = 0;
    try { await this.api.markAllNotificationsRead(); } catch { this.refresh(); }
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: Event): void {
    if (this.open && !this.host.nativeElement.contains(event.target as Node)) this.close();
  }
  @HostListener('document:keydown.escape')
  onEscape(): void { this.close(); }
}
