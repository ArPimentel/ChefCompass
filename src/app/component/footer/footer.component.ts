import { Component, OnInit } from '@angular/core';
import { faGear, faPeopleGroup} from "@fortawesome/free-solid-svg-icons";
import {faFacebook, faInstagram} from "@fortawesome/free-brands-svg-icons";

@Component({
  selector: 'app-footer',
  templateUrl: './footer.component.html',
  styleUrls: ['./footer.component.scss'],
})
export class FooterComponent implements OnInit {
    faGear = faGear;
    faPeopleGroup = faPeopleGroup;
    faFacebook = faFacebook;
    faInstagram = faInstagram;
    dark = false;
    ngOnInit(): void {
      this.dark = localStorage.getItem('chefcompass-dark') === '1';
      this.apply();
    }
    toggleDark(): void {
      this.dark = !this.dark;
      localStorage.setItem('chefcompass-dark', this.dark ? '1' : '0');
      this.apply();
    }
    private apply(): void { document.body.classList.toggle('dark-mode', this.dark); }
}
