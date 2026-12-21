import { Component, HostListener, OnInit } from '@angular/core';
import { LoginModalComponent } from './component/login-modal/login-modal.component';
import { BsModalService } from 'ngx-bootstrap/modal';
@Component({ selector: 'app-root', templateUrl: './app.component.html', styleUrls: ['./app.component.scss'] })
export class AppComponent implements OnInit {
  isNavbarAbove = false; isLoginModalVisible = false; searchQuery = '';
  constructor(private modalService: BsModalService) {}
  ngOnInit(): void { this.updateNavbarPosition(); }
  @HostListener('window:resize') onWindowResize(): void { this.updateNavbarPosition(); }
  onSearchQueryChanged(query: string): void { this.searchQuery = query; }
  showLoginModal(): void { this.modalService.show(LoginModalComponent, { initialState: {}, backdrop: true, keyboard: true, ignoreBackdropClick: false }); }
  updateNavbarPosition(): void { this.isNavbarAbove = window.innerWidth > 768; }
}
