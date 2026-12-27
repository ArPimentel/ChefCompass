import { Component } from '@angular/core';
import { ApiService } from 'src/app/services/api/api.service';
import { LanguageService } from 'src/app/services/language/language.service';

@Component({
  selector: 'app-contact',
  templateUrl: './contact.component.html',
  styleUrls: ['./contact.component.scss'],
})
export class ContactComponent {
  name = '';
  email = '';
  message = '';
  website = '';
  busy = false;
  sent = false;
  error = '';

  constructor(private api: ApiService, private language: LanguageService) {}

  async submit(): Promise<void> {
    if (this.busy) return;
    this.error = '';
    const name = this.name.trim();
    const email = this.email.trim();
    const message = this.message.trim();
    if (name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || message.length < 10) {
      this.error = 'Check your name, email and message (10 characters minimum). Nothing was sent.';
      return;
    }
    this.busy = true;
    try {
      await this.api.contact({ name, email, message, website: this.website, lang: this.language.lang });
      this.sent = true;
      this.message = '';
    } catch (err: any) {
      this.error = err?.status === 429
        ? 'Too many messages. Please wait a few minutes. Nothing was sent.'
        : 'Your message could not be sent. Please try again or write to contact@chef-compass.fr.';
    } finally {
      this.busy = false;
    }
  }

  sendAnother(): void {
    this.sent = false;
    this.error = '';
  }
}
