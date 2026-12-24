import { Component, OnInit } from '@angular/core';
import { ApiError, ApiService } from 'src/app/services/api/api.service';
import { LanguageService } from 'src/app/services/language/language.service';
import { SiteContentService } from 'src/app/services/site-content/site-content.service';

/**
 * Modération API : file (profils en attente pour l'admin, images pour
 * admin/modérateur) et rôles (admin seulement).
 * Accès : session admin/modérateur approuvée, ou token admin saisi ici
 * (gardé en sessionStorage seulement, jamais affiché ni journalisé).
 * Toute action ne se dit réussie qu'après réponse API + rechargement.
 */
@Component({
  selector: 'app-admin',
  templateUrl: './admin.component.html',
  styleUrls: ['./admin.component.scss'],
})
export class AdminComponent implements OnInit {
  token = '';
  queue: any = null;
  users: any[] = [];
  error = '';
  message = '';
  loading = false;
  busyId = '';
  directUserId = '';
  directText = '';
  announcementText = '';
  announcementChannel = 'site';
  emailTemplates: any = null;
  siteContent: any = null;
  contentLang = 'fr';
  emailKind = 'verify';
  emailLang = 'fr';
  emailKinds = [
    { id: 'verify', label: 'Welcome / email confirmation' },
    { id: 'welcome', label: 'Welcome after confirmation' },
    { id: 'profileApproved', label: 'Profile approved' },
    { id: 'profileRejected', label: 'Profile refused' },
    { id: 'reset', label: 'Forgot password' },
    { id: 'announcement', label: 'Announcement to everyone (email)' },
    { id: 'banned', label: 'Account suspended (ban)' },
    { id: 'unbanned', label: 'Ban lifted' },
  ];

  constructor(private api: ApiService, private language: LanguageService, private siteContentService: SiteContentService) {
    try { this.token = sessionStorage.getItem('chefcompass-admin-token') || ''; } catch { this.token = ''; }
  }

  ngOnInit(): void {
    if (this.api.hasToken || this.token) void this.load();
  }

  get role(): string { return this.queue?.role || ''; }
  get isAdmin(): boolean { return this.role === 'admin'; }
  get profiles(): any[] { return this.queue?.profiles || []; }
  get images(): any[] { return this.queue?.images || []; }
  get reports(): any[] { return this.queue?.reports || []; }

  async load(): Promise<void> {
    this.loading = true;
    this.error = '';
    try {
      try {
        if (this.token) sessionStorage.setItem('chefcompass-admin-token', this.token);
        else sessionStorage.removeItem('chefcompass-admin-token');
      } catch { /* stockage indisponible */ }
      this.queue = await this.api.adminQueue(this.token || undefined);
      this.users = this.isAdmin ? await this.api.adminUsers(this.token || undefined) : [];
      if (this.signedInAdmin) { try { const r = await this.api.adminEmailTemplates(); this.emailTemplates = r.templates; } catch { this.emailTemplates = null; } try { const c = await this.api.adminSiteContent(); this.siteContent = c.content; } catch { this.siteContent = null; } }
    } catch (e) {
      const err = e as ApiError;
      this.queue = null;
      this.users = [];
      this.error = err?.unreachable
        ? 'Connection problem: nothing was changed. Please try again.'
        : 'Access refused: sign in as admin or moderator, or enter the admin access code.';
    } finally {
      this.loading = false;
    }
  }

  private async run(id: string, action: () => Promise<any>, successKey: string): Promise<void> {
    if (this.busyId) return;
    this.busyId = id;
    this.error = '';
    this.message = '';
    try {
      const y = window.scrollY;
      await action();
      this.message = successKey;
      await this.load();
      requestAnimationFrame(() => window.scrollTo(0, y));
    } catch (e) {
      const err = e as ApiError;
      this.error = err?.unreachable
        ? 'Connection problem: nothing was changed. Please try again.'
        : 'This action was refused. Nothing was changed.';
    } finally {
      this.busyId = '';
    }
  }

  approveProfile(id: string): Promise<void> {
    return this.run('profile-' + id, () => this.api.adminProfileAction(id, 'approve', this.token || undefined), 'Profile approved.');
  }
  rejectProfile(id: string): Promise<void> {
    return this.run('profile-' + id, () => this.api.adminProfileAction(id, 'reject', this.token || undefined), 'Profile rejected.');
  }
  approveImage(id: string): Promise<void> {
    return this.run('image-' + id, () => this.api.adminImageAction(id, 'approve', this.token || undefined), 'Image approved.');
  }
  rejectImage(id: string): Promise<void> {
    return this.run('image-' + id, () => this.api.adminImageAction(id, 'reject', this.token || undefined), 'Image rejected.');
  }
  hideReported(id: string): Promise<void> {
    return this.run('report-' + id, () => this.api.adminContentAction(id, 'approve', this.token || undefined), 'Content hidden.');
  }
  keepReported(id: string): Promise<void> {
    return this.run('report-' + id, () => this.api.adminContentAction(id, 'reject', this.token || undefined), 'Content kept.');
  }
  private confirmAction(question: string): boolean {
    try { return window.confirm(this.language.t(question)); } catch { return false; }
  }
  selectedUserIds = new Set<string>();
  toggleSelectedUser(id: string, checked: boolean): void { checked ? this.selectedUserIds.add(id) : this.selectedUserIds.delete(id); }
  deleteSelectedUsers(): Promise<void> | void {
    const ids = [...this.selectedUserIds]; if (!ids.length) return;
    if (!this.confirmAction('Request deletion of the selected profiles? An admin email confirmation will be required.')) return;
    return this.run('bulk-delete', async () => { const r = await this.api.requestDeletions(ids.map((id) => ({ type: 'user', id }))); this.selectedUserIds.clear(); return r; }, 'Deletion requested: check the admin email to confirm. Nothing is deleted yet.');
  }
  banFormId = ''; banReason = ''; banDuration = '7';
  banUser(u: any): Promise<void> | void {
    if (this.banReason.trim().length < 3) { this.error = 'Write the ban reason: it will be sent to the member by email.'; return; }
    if (!this.confirmAction('Ban this member? They will be signed out immediately and receive an email with the reason and end date.')) return;
    const reason = this.banReason.trim();
    const days = this.banDuration === 'permanent' ? null : Number(this.banDuration);
    return this.run('member-' + u.id, async () => { const r = await this.api.adminBanUser(u.id, reason, days, this.token || undefined); this.banFormId = ''; this.banReason = ''; return r; }, 'Member banned.');
  }
  unbanUser(u: any): Promise<void> | void {
    if (!this.confirmAction('Lift the ban for this member?')) return;
    return this.run('member-' + u.id, () => this.api.adminUnbanUser(u.id, this.token || undefined), 'Ban lifted.');
  }
  removePhoto(u: any): Promise<void> | void {
    if (!this.confirmAction('Remove this member’s profile photo?')) return;
    return this.run('member-' + u.id, () => this.api.adminRemovePhoto(u.id, this.token || undefined), 'Deletion requested: check the admin email to confirm. Nothing is deleted yet.');
  }
  deleteUser(u: any): Promise<void> | void {
    if (!this.confirmAction('Delete this profile for good, with its recipes and comments? This cannot be undone.')) return;
    return this.run('member-' + u.id, () => this.api.adminDeleteUser(u.id, this.token || undefined), 'Deletion requested: check the admin email to confirm. Nothing is deleted yet.');
  }
  resumeUser(u: any): Promise<void> {
    return this.run('member-' + u.id, () => this.api.adminResumeUser(u.id, this.token || undefined), 'Profile reactivated.');
  }
  profileName(u: any): string { return [u?.firstName, u?.lastName].filter(Boolean).join(' ').trim(); }
  missingFields(u: any): string[] {
    const missing: string[] = [];
    if (String(u?.bio || '').trim().length < 30) missing.push('a bio of at least 30 characters');
    if (!Array.isArray(u?.specialties) || !u.specialties.some((x: any) => String(x || '').trim())) missing.push('at least one specialty');
    return missing;
  }
  canApprove(u: any): boolean { return this.missingFields(u).length === 0; }
  communityReasons(u: any): string[] {
    if (Array.isArray(u?.communityHiddenReasons)) return u.communityHiddenReasons;
    if (u?.role === 'admin') return ['admin-private'];
    const reasons: string[] = [];
    if (u?.moderationStatus === 'banned') reasons.push('banned');
    else if (u?.moderationStatus !== 'approved') reasons.push('not-approved');
    if (u?.verified === false) reasons.push('email-unverified');
    if (u?.profilePaused) reasons.push('profile-paused');
    if (String(u?.bio || '').trim().length < 30) reasons.push('bio-too-short');
    return reasons;
  }
  communityVisible(u: any): boolean {
    return typeof u?.communityVisible === 'boolean' ? u.communityVisible : this.communityReasons(u).length === 0;
  }
  communityReasonLabel(reason: string): string {
    return ({
      'admin-private': 'admin account is private',
      banned: 'account is banned',
      'not-approved': 'profile not approved yet',
      'email-unverified': 'email not verified',
      'profile-paused': 'profile paused',
      'bio-too-short': 'bio too short',
    } as Record<string, string>)[reason] || reason;
  }
  bioLength(u: any): number { return Number(u?.bioLength ?? String(u?.bio || '').trim().length); }
  hasSpecialty(u: any): boolean {
    return typeof u?.hasSpecialty === 'boolean' ? u.hasSpecialty
      : Array.isArray(u?.specialties) && u.specialties.some((x: any) => String(x || '').trim());
  }
  hasPhoto(u: any): boolean { return typeof u?.hasPhoto === 'boolean' ? u.hasPhoto : Boolean(u?.photo); }
  statusLabel(u: any): string {
    return u.profilePaused ? 'Paused'
      : u.moderationStatus === 'banned' ? 'Banned'
      : u.moderationStatus === 'approved' ? 'Approved'
      : u.moderationStatus === 'rejected' ? 'Refused' : 'Awaiting approval';
  }
  get canMessage(): boolean { return this.api.currentUser?.role === 'admin'; }
  /** Admin connecté : pas de code d'accès à saisir. */
  get signedInAdmin(): boolean { return this.api.currentUser?.role === 'admin' && this.api.currentUser?.moderationStatus === 'approved'; }
  initials(u: any): string {
    return [u?.firstName, u?.lastName].filter(Boolean).map((x: string) => x.trim()[0]).join('').slice(0, 2).toUpperCase() || 'CC';
  }
  statusClass(u: any): string {
    return u.profilePaused ? 'badge--paused'
      : u.moderationStatus === 'banned' ? 'badge--banned'
      : u.moderationStatus === 'approved' ? 'badge--approved'
      : u.moderationStatus === 'rejected' ? 'badge--refused' : 'badge--pending';
  }
  sendDirect(): Promise<void> | void {
    const target = this.users.find((u) => u.id === this.directUserId);
    if (!target || !this.directText.trim()) return;
    if (!this.confirmAction('Send this private message to this member, without a connection request?')) return;
    const text = this.directText.trim();
    return this.run('direct-message', async () => { const r = await this.api.adminMessageUser(target.id, text); this.directText = ''; return r; }, 'Message sent.');
  }
  sendAnnouncement(): Promise<void> | void {
    if (!this.announcementText.trim()) return;
    if (!this.confirmAction('Send this announcement to all members?')) return;
    const text = this.announcementText.trim(); const channel = this.announcementChannel;
    return this.run('announcement', async () => { const r = await this.api.adminAnnouncement(text, channel); this.announcementText = ''; return r; }, 'Announcement sent to all members.');
  }
  get currentTemplate(): any { return this.emailTemplates?.[this.emailKind]?.[this.emailLang] || { subject: '', body: '' }; }
  get emailPreview(): string {
    return (this.currentTemplate.subject + '\n\n' + this.currentTemplate.body)
      .split('{{prenom}}').join(this.api.currentUser?.firstName || 'Arturo')
      .split('{{lien}}').join('https://chef-compass.fr/')
      .split('{{annonce}}').join('Ceci est une annonce de test ChefCompass.')
      .split('{{motif}}').join('Commentaires contraires aux règles de politesse')
      .split('{{duree}}').join('pour 7 jours')
      .split('{{date_fin}}').join('31 décembre 2026');
  }
  saveEmailTemplates(): Promise<void> | void {
    if (!this.confirmAction('Are you sure you want to save these changes?')) return;
    return this.run('email-templates', () => this.api.adminSaveEmailTemplates(this.emailTemplates), 'Email templates saved.');
  }
  resetEmailTemplates(): Promise<void> | void {
    if (!this.confirmAction('Reset all email templates to the original texts?')) return;
    return this.run('email-templates', async () => { const r = await this.api.adminResetEmailTemplates(); this.emailTemplates = r.templates; return r; }, 'Email templates reset.');
  }
  testEmail(): Promise<void> {
    return this.run('email-test', () => this.api.adminTestEmail(this.emailKind, this.emailLang, this.emailTemplates), 'Test email sent to your admin address.');
  }
  get currentHome(): any { return this.siteContent?.home?.[this.contentLang] || { title: '', slogan: '', subtitle: '' }; }
  saveSiteContent(): Promise<void> | void {
    if (!this.confirmAction('Are you sure you want to save these changes?')) return;
    return this.run('site-content', async () => { const r = await this.api.adminSaveSiteContent(this.siteContent); this.siteContent = r.content; this.siteContentService.apply(r.content); return r; }, 'Site content saved.');
  }
  resetSiteContent(): Promise<void> | void {
    if (!this.confirmAction('Reset site content to the original texts, colour and banner?')) return;
    return this.run('site-content', async () => { const r = await this.api.adminResetSiteContent(); this.siteContent = r.content; this.siteContentService.apply(r.content); return r; }, 'Site content reset.');
  }
  /** Bannière accueil : image compressée côté navigateur (max 1600px, JPEG). */
  onBannerFile(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files && input.files[0];
    if (!file || !this.siteContent) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 8 * 1024 * 1024) {
      this.error = 'Banner refused: JPG, PNG or WebP, 8 MB maximum.'; input.value = ''; return;
    }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const scale = Math.min(1, 1600 / Math.max(img.width, 1));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale); canvas.height = Math.round(img.height * scale);
        canvas.getContext('2d')?.drawImage(img, 0, 0, canvas.width, canvas.height);
        this.siteContent.bannerImage = canvas.toDataURL('image/jpeg', 0.82);
      } catch { this.error = 'Banner refused: JPG, PNG or WebP, 8 MB maximum.'; }
      URL.revokeObjectURL(url); input.value = '';
    };
    img.onerror = () => { URL.revokeObjectURL(url); input.value = ''; this.error = 'Banner refused: JPG, PNG or WebP, 8 MB maximum.'; };
    img.src = url;
  }
  setRole(id: string, role: string): Promise<void> | void {
    if (!this.confirmAction('Are you sure you want to save these changes?')) return;
    return this.run('role-' + id, () => this.api.adminSetRole(id, role, this.token || undefined), 'Role updated.');
  }
}
