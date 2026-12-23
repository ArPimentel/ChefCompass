import { Component, OnInit } from '@angular/core';
import { LoginModalService } from 'src/app/services/login-modal/login-modal.service';
import { ApiError, ApiService } from 'src/app/services/api/api.service';
import { AuthUserService } from 'src/app/services/auth-user/auth-user.service';
import { Router } from '@angular/router';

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
  bio = '';
  specialties = '';
  photo = '';
  currentPhoto = '';
  photoPending = false;
  photoFileName = '';
  message = '';
  error = '';
  loading = true;
  saving = false;
  needsLogin = false;

  constructor(private api: ApiService, private loginModal: LoginModalService, private auth: AuthUserService, private router: Router) {}

  async ngOnInit(): Promise<void> {
    if (!this.api.hasToken) {
      this.needsLogin = true;
      this.loading = false;
      this.error = 'Sign in to complete your profile. Nothing is simulated here.';
      return;
    }
    await this.load();
  }

  async load(): Promise<void> {
    this.loading = true;
    this.error = '';
    try {
      await this.api.session(); // valide + prolonge la session glissante 7 jours
      const profile = await this.api.profile();
      this.applyProfile(profile);
      this.api.updateSessionUser({
        id: profile.id, email: profile.email, firstName: profile.firstName,
        lastName: profile.lastName, role: profile.role,
        moderationStatus: profile.moderationStatus,
        photo: profile.photo ?? null, bio: profile.bio || '',
        specialties: profile.specialties || [],
      });
      if (profile.photoPending) this.message = 'Photo pending moderation, current photo stays visible';
    } catch (e) {
      const err = e as ApiError;
      if (err?.status === 401) {
        this.needsLogin = true;
        this.error = err.code === 'session-expired' ? 'Your session has expired: sign in again.' : 'Sign in to complete your profile. Nothing is simulated here.';
        this.api.clearSession();
      } else {
        this.error = 'API unreachable: your profile could not be loaded. Try again.';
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
    this.bio = profile.bio || '';
    this.specialties = (profile.specialties || []).join(', ');
    this.currentPhoto = profile.photo || '';
    this.photoPending = !!profile.photoPending;
  }

  openLogin(): void { this.loginModal.open(); }
  logout(): void { this.auth.logout(); this.router.navigate(['/']); }

  /** Caméra ou galerie : même validation, puis compression avant envoi. */
  onPhotoFile(file: File): void {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
      this.error = 'Photo refused: JPG, PNG or WebP, 5 MB maximum.';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        if (img.width < 200 || img.height < 200) {
          this.error = 'Photo refused: too small, 200×200 pixels minimum.';
          return;
        }
        const scale = Math.min(1, 900 / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) { this.error = 'Unreadable photo, try another one.'; return; }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        this.photo = canvas.toDataURL('image/jpeg', 0.82);
        this.photoFileName = file.name;
        this.error = '';
      };
      img.onerror = () => { this.error = 'Unreadable photo, try another one.'; };
      img.src = String(reader.result);
    };
    reader.onerror = () => { this.error = 'Unreadable photo, try another one.'; };
    reader.readAsDataURL(file);
  }

  async save(): Promise<void> {
    if (this.saving) return;
    this.error = '';
    this.message = '';
    this.saving = true;
    try {
      const profile = await this.api.updateProfile({
        firstName: this.firstName.trim(),
        lastName: this.lastName.trim(),
        bio: this.bio,
        specialties: this.specialties.split(',').map((x) => x.trim()).filter(Boolean),
        ...(this.photo ? { photo: this.photo } : {}),
      });
      this.applyProfile({ ...profile, moderationStatus: profile.moderationStatus || this.status, email: profile.email || this.email });
      this.photo = ''; this.photoFileName = '';
      this.api.updateSessionUser({
        firstName: this.firstName, lastName: this.lastName,
        photo: this.currentPhoto || null, bio: this.bio,
        specialties: this.specialties.split(',').map((x) => x.trim()).filter(Boolean),
      });
      this.message = profile.photoPending
        ? 'Photo pending moderation, current photo stays visible'
        : 'Profile saved';
    } catch (e) {
      const err = e as ApiError;
      if (err?.status === 403) {
        this.error = 'Your profile is awaiting administrator approval: editing unlocks after approval. Nothing was saved.';
      } else if (err?.status === 400) {
        this.error = 'Photo refused by the server: JPG, PNG or WebP, 200×200 minimum, 5 MB maximum. Nothing was saved.';
      } else if (err?.status === 401) {
        this.needsLogin = true;
        this.error = err.code === 'session-expired' ? 'Your session has expired: sign in again.' : 'Sign in to complete your profile. Nothing is simulated here.';
        this.api.clearSession();
      } else {
        this.error = 'API unreachable: your profile was not saved. Try again.';
      }
    } finally {
      this.saving = false;
    }
  }
}
