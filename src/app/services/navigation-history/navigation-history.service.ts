import { Injectable } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs/operators';

/** Pile de navigation interne : Retour suit la page précédente réelle
 * de l'app (ex. Mon profil -> Favoris -> Retour = Mon profil), jamais
 * un site externe ; sans historique interne, repli Accueil. */
@Injectable({ providedIn: 'root' })
export class NavigationHistoryService {
  private stack: string[] = [];
  constructor(router: Router) {
    router.events.pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd)).subscribe((e) => {
      const url = e.urlAfterRedirects || '/';
      if (this.stack[this.stack.length - 2] === url) this.stack.pop(); // retour navigateur
      else if (this.stack[this.stack.length - 1] !== url) this.stack.push(url);
    });
  }
  get canGoBack(): boolean { return this.stack.length > 1; }
  /** URL précédente interne, consommée pour un retour fiable iOS. */
  consumePrevious(): string | null {
    if (this.stack.length < 2) return null;
    this.stack.pop();
    return this.stack[this.stack.length - 1] || '/';
  }
}
