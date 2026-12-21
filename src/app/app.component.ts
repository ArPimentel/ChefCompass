import { Component, HostListener, OnInit } from '@angular/core';
import { LoginModalComponent } from './component/login-modal/login-modal.component';
import { BsModalService } from 'ngx-bootstrap/modal';
import { Router, NavigationEnd } from '@angular/router';
import { filter } from 'rxjs/operators';
@Component({ selector: 'app-root', templateUrl: './app.component.html', styleUrls: ['./app.component.scss'] })
export class AppComponent implements OnInit {
  isNavbarAbove = false; isLoginModalVisible = false; searchQuery = '';
  flashMessage = '';
  private lastPath = '/';
  constructor(private modalService: BsModalService, private router: Router) {}
  ngOnInit(): void {
    this.updateNavbarPosition();
    // Mémorise d'où l'on vient avant Ajouter une recette, pour qu'Annuler
    // ramène à cette page (accueil, communauté, favoris, profil...).
    this.router.events.pipe(filter((e) => e instanceof NavigationEnd)).subscribe((e) => {
      const path = ((e as NavigationEnd).urlAfterRedirects || '/').split(/[?#]/)[0] || '/';
      try {
        if (path === '/add-recipe' && this.lastPath !== '/add-recipe') {
          sessionStorage.setItem('chefcompass-before-add', this.lastPath);
        }
        const flash = sessionStorage.getItem('chefcompass-flash');
        if (flash) {
          sessionStorage.removeItem('chefcompass-flash');
          this.flashMessage = flash;
          setTimeout(() => (this.flashMessage = ''), 4500);
        }
      } catch { /* stockage indisponible */ }
      this.lastPath = path;
    });
  }
  @HostListener('window:resize') onWindowResize(): void { this.updateNavbarPosition(); }
  onSearchQueryChanged(query: string): void { this.searchQuery = query; }
  showLoginModal(): void { this.modalService.show(LoginModalComponent, { initialState: {}, backdrop: true, keyboard: true, ignoreBackdropClick: false }); }
  updateNavbarPosition(): void { this.isNavbarAbove = window.innerWidth > 768; }
}
