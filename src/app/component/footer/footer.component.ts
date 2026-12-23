import { Component, OnInit } from '@angular/core';
import { faMoon, faPeopleGroup, faSun} from "@fortawesome/free-solid-svg-icons";
import {faFacebook, faInstagram} from "@fortawesome/free-brands-svg-icons";

@Component({
  selector: 'app-footer',
  templateUrl: './footer.component.html',
  styleUrls: ['./footer.component.scss'],
})
export class FooterComponent implements OnInit {
    faMoon = faMoon;
    faSun = faSun;
    faPeopleGroup = faPeopleGroup;
    faFacebook = faFacebook;
    faInstagram = faInstagram;
    dark = false;
    ngOnInit(): void {
      const saved = localStorage.getItem('chefcompass-dark');
      this.dark = saved === null ? window.matchMedia('(prefers-color-scheme: dark)').matches : saved === '1';
      this.apply();
    }
    toggleDark(): void {
      this.dark = !this.dark;
      localStorage.setItem('chefcompass-dark', this.dark ? '1' : '0');
      this.apply();
    }
    private apply(): void { document.body.classList.toggle('dark-mode', this.dark); }
}
