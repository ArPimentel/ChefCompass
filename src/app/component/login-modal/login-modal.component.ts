import { Component, HostListener, OnInit } from '@angular/core';
import { BsModalRef } from 'ngx-bootstrap/modal';
import { AuthUserService } from 'src/app/services/auth-user/auth-user.service';

@Component({
  selector: 'app-login-modal',
  templateUrl: './login-modal.component.html',
  styleUrls: ['./login-modal.component.scss'],
})
export class LoginModalComponent implements OnInit {
  isLoggedIn = false;
  mode: 'login' | 'signup' = 'login';
  firstName = '';
  created = false;
  showPassword = false;
  email = '';
  password = '';
  errorMessage = '';

  constructor(public bsModalRef: BsModalRef, private authUserService: AuthUserService) {}

  ngOnInit(): void {
    this.isLoggedIn = this.authUserService.isLoggedIn();
  }

  onSubmit(): void {
    this.authUserService.login(this.email, this.password).subscribe(
      (response: any) => {
        console.log('Response object from backend:', response);
        const authToken = response?.authToken;
        if (authToken) {
          this.authUserService.onLoginSuccess(response);
          this.bsModalRef.hide();
        }
      },
      (error) => {
        console.error('Login failed:', error);
        this.errorMessage = 'Demo — login requires the back-end. Favourites and comments work locally in your browser.';
      }
    );
  }

  onSignup(): void {
    const name = this.firstName.trim();
    if (!name || !this.email.trim() || !this.password) {
      this.errorMessage = 'Please fill in your first name, email and password.';
      return;
    }
    // Profil local de démo uniquement : aucun compte réel, aucun envoi
    // serveur, et le mot de passe n'est jamais stocké (ni en clair ni haché).
    let existing: any = {};
    try { existing = JSON.parse(localStorage.getItem('chefcompass-local-profile') || '{}'); } catch {}
    try {
      localStorage.setItem('chefcompass-local-profile', JSON.stringify({
        name, email: this.email.trim(),
        specialty: existing.specialty || '', photo: existing.photo || '',
      }));
      localStorage.setItem('chefcompass-chat-name', name);
    } catch {}
    this.password = '';
    this.errorMessage = '';
    this.created = true;
  }

  onClose(): void {
    this.bsModalRef.hide();
  }

  onBackdropClick(event: MouseEvent): void {
    if (event.target === event.currentTarget) { this.onClose(); }
  }

  @HostListener('document:keydown.escape')
  onEscape(): void { this.onClose(); }
}
