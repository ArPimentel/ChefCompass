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

  onClose(): void {
    this.bsModalRef.hide();
  }

  onBackdropClick(event: MouseEvent): void {
    if (event.target === event.currentTarget) { this.onClose(); }
  }

  @HostListener('document:keydown.escape')
  onEscape(): void { this.onClose(); }
}
