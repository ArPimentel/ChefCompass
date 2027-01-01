import { INSTAGRAM_HANDLE, INSTAGRAM_URL } from '../../services/social';
import { Component, OnDestroy, OnInit } from '@angular/core';
import { faEnvelope, faMoon, faPeopleGroup, faShieldHalved, faSun} from "@fortawesome/free-solid-svg-icons";
import {faFacebook, faInstagram} from "@fortawesome/free-brands-svg-icons";

@Component({
  selector: 'app-footer',
  templateUrl: './footer.component.html',
  styleUrls: ['./footer.component.scss'],
})
export class FooterComponent implements OnInit, OnDestroy {
  readonly instagramUrl = INSTAGRAM_URL;
  readonly instagramHandle = INSTAGRAM_HANDLE;
    faMoon = faMoon;
    faSun = faSun;
    faPeopleGroup = faPeopleGroup;
    faEnvelope = faEnvelope;
    faFacebook = faFacebook;
    faInstagram = faInstagram;
    faShieldHalved = faShieldHalved;
    dark = false;
    private themeListener = (event: Event) => { this.dark = !!(event as CustomEvent).detail; };
    ngOnInit(): void {
      const saved = localStorage.getItem('chefcompass-dark');
      this.dark = saved === null ? window.matchMedia('(prefers-color-scheme: dark)').matches : saved === '1';
      this.apply();
      window.addEventListener('chefcompass-theme', this.themeListener);
    }
    ngOnDestroy(): void { window.removeEventListener('chefcompass-theme', this.themeListener); }
    toggleDark(): void {
      this.dark = !this.dark;
      localStorage.setItem('chefcompass-dark', this.dark ? '1' : '0');
      this.apply();
      window.dispatchEvent(new CustomEvent('chefcompass-theme', { detail: this.dark }));
    }
    private apply(): void { document.body.classList.toggle('dark-mode', this.dark); }
}
