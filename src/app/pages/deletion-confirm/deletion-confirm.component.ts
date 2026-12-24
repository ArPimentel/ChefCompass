import { Component, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { ApiService } from 'src/app/services/api/api.service';
@Component({ selector: 'app-deletion-confirm', templateUrl: './deletion-confirm.component.html', styleUrls: ['./deletion-confirm.component.scss'] })
export class DeletionConfirmComponent implements OnInit {
  token = ''; items: any[] = []; reason = ''; password = ''; confirmation = '';
  loading = true; busy = false; error = ''; done = false; deleted = 0;
  constructor(private route: ActivatedRoute, private api: ApiService) {}
  async ngOnInit(): Promise<void> {
    this.token = this.route.snapshot.queryParamMap.get('token') || '';
    try { const r = await this.api.deletionConfirmInfo(this.token); this.items = r.items || []; this.reason = r.reason || ''; }
    catch { this.error = 'This deletion link is invalid, expired or already used. Nothing was deleted.'; }
    finally { this.loading = false; }
  }
  async submit(): Promise<void> {
    if (this.busy || !this.password || this.confirmation !== 'SUPPRIMER') return;
    this.busy = true; this.error = '';
    try { const r = await this.api.deletionConfirm(this.token, this.password, this.confirmation); this.deleted = r.deleted || 0; this.done = true; this.password = ''; }
    catch { this.error = 'Confirmation refused: check the admin password and type exactly SUPPRIMER. Nothing was deleted.'; }
    finally { this.busy = false; }
  }
}
