import { Component, OnInit } from '@angular/core';
import { ApiError, ApiService } from 'src/app/services/api/api.service';
import { LanguageService } from 'src/app/services/language/language.service';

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

  constructor(private api: ApiService, private language: LanguageService) {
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
  banUser(u: any): Promise<void> | void {
    if (!this.confirmAction('Ban this member? They will no longer be able to sign in, and their profile and recipes will be hidden.')) return;
    return this.run('member-' + u.id, () => this.api.adminBanUser(u.id, this.token || undefined), 'Member banned.');
  }
  unbanUser(u: any): Promise<void> | void {
    if (!this.confirmAction('Lift the ban for this member?')) return;
    return this.run('member-' + u.id, () => this.api.adminUnbanUser(u.id, this.token || undefined), 'Ban lifted.');
  }
  removePhoto(u: any): Promise<void> | void {
    if (!this.confirmAction('Remove this member’s profile photo?')) return;
    return this.run('member-' + u.id, () => this.api.adminRemovePhoto(u.id, this.token || undefined), 'Profile photo removed.');
  }
  deleteUser(u: any): Promise<void> | void {
    if (!this.confirmAction('Delete this profile for good, with its recipes and comments? This cannot be undone.')) return;
    return this.run('member-' + u.id, () => this.api.adminDeleteUser(u.id, this.token || undefined), 'Profile deleted.');
  }
  resumeUser(u: any): Promise<void> {
    return this.run('member-' + u.id, () => this.api.adminResumeUser(u.id, this.token || undefined), 'Profile reactivated.');
  }
  statusLabel(u: any): string {
    return u.profilePaused ? 'Paused'
      : u.moderationStatus === 'banned' ? 'Banned'
      : u.moderationStatus === 'approved' ? 'Approved'
      : u.moderationStatus === 'rejected' ? 'Refused' : 'Awaiting approval';
  }
  get canMessage(): boolean { return this.api.currentUser?.role === 'admin'; }
  sendDirect(): Promise<void> | void {
    const target = this.users.find((u) => u.id === this.directUserId);
    if (!target || !this.directText.trim()) return;
    if (!this.confirmAction('Send this private message to this member, without a connection request?')) return;
    const text = this.directText.trim();
    return this.run('direct-message', async () => { const r = await this.api.adminMessageUser(target.id, text); this.directText = ''; return r; }, 'Message sent.');
  }
  sendAnnouncement(): Promise<void> | void {
    if (!this.announcementText.trim()) return;
    if (!this.confirmAction('Send this announcement to all members? Everyone will receive a notification and a message.')) return;
    const text = this.announcementText.trim();
    return this.run('announcement', async () => { const r = await this.api.adminAnnouncement(text); this.announcementText = ''; return r; }, 'Announcement sent to all members.');
  }
  setRole(id: string, role: string): Promise<void> {
    return this.run('role-' + id, () => this.api.adminSetRole(id, role, this.token || undefined), 'Role updated.');
  }
}
