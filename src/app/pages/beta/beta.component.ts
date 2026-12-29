import { Component } from '@angular/core';
import { ApiService } from 'src/app/services/api/api.service';
import { LanguageService } from 'src/app/services/language/language.service';

/**
 * Avis des testeurs de la bêta : 3 questions envoyées par la route
 * /contact existante (mêmes limites anti-abus, même boîte de réception),
 * donc aucun nouveau stockage côté serveur.
 */
@Component({
  selector: 'app-beta',
  templateUrl: './beta.component.html',
  // Même carte et mêmes champs que Contact : un seul style à maintenir.
  styleUrls: ['../contact/contact.component.scss', './beta.component.scss'],
})
export class BetaComponent {
  readonly foundOptions = ['Yes, easily', 'Yes, but I had to search', 'No'];
  readonly returnOptions = ['Yes', 'Maybe', 'No'];
  found = '';
  blocked = '';
  comeBack = '';
  name = '';
  email = '';
  website = '';
  busy = false;
  sent = false;
  error = '';

  constructor(private api: ApiService, private language: LanguageService) {}

  /** Réponses en anglais source : lisibles d'un coup quelle que soit la langue du testeur. */
  get message(): string {
    return [
      '[BETA]',
      `Found a recipe: ${this.found}`,
      `Would come back: ${this.comeBack}`,
      `Blocked / missing: ${this.blocked.trim() || '-'}`,
    ].join('\n');
  }

  async submit(): Promise<void> {
    if (this.busy) return;
    this.error = '';
    const name = this.name.trim();
    const email = this.email.trim();
    if (!this.found || !this.comeBack || name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      this.error = 'Answer questions 1 and 3, then check your name and email. Nothing was sent.';
      return;
    }
    this.busy = true;
    try {
      await this.api.contact({ name, email, message: this.message, website: this.website, lang: this.language.lang });
      this.sent = true;
    } catch (err: any) {
      this.error =
        err?.status === 429
          ? 'Too many messages. Please wait a few minutes. Nothing was sent.'
          : 'Your message could not be sent. Please try again or write to contact@chef-compass.fr.';
    } finally {
      this.busy = false;
    }
  }
}
