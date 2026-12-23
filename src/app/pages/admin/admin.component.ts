import { Component, OnInit } from '@angular/core';
import { ApiError, ApiService } from 'src/app/services/api/api.service';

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

  constructor(private api: ApiService) {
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
      await action();
      this.message = successKey;
      await this.load();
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
  setRole(id: string, role: string): Promise<void> {
    return this.run('role-' + id, () => this.api.adminSetRole(id, role, this.token || undefined), 'Role updated.');
  }
}
