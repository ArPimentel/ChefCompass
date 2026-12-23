import { Component, HostListener, OnInit } from '@angular/core';
import { BsModalRef } from 'ngx-bootstrap/modal';
import { AuthUserService } from 'src/app/services/auth-user/auth-user.service';
import { LanguageService } from 'src/app/services/language/language.service';
import { environment } from 'src/environments/environment'; import { UsersService } from 'src/app/services/users/users.service';

@Component({
  selector: 'app-login-modal',
  templateUrl: './login-modal.component.html',
  styleUrls: ['./login-modal.component.scss'],
})
export class LoginModalComponent implements OnInit {
  isLoggedIn = false;
  mode: 'login' | 'signup' = 'login';
  firstName = '';
  lastName = '';
  created = false;
  showPassword = false;
  showConfirm = false;
  email = '';
  password = '';
  confirmPassword = '';
  errorMessage = '';
  demoMessage = '';
  touched: Record<string, boolean> = {};

  constructor(public bsModalRef: BsModalRef, private authUserService: AuthUserService, private language: LanguageService, private users: UsersService) {}

  ngOnInit(): void { this.isLoggedIn = this.authUserService.isLoggedIn(); }

  @HostListener('document:keydown.escape')
  onEscape(): void { this.bsModalRef.hide(); }

  t(key: string): string {
    const lang = (this.language.lang || 'fr') as 'fr' | 'en' | 'es';
    const dict: Record<string, Record<string, string>> = {
      required: { fr: 'Ce champ est obligatoire.', en: 'This field is required.', es: 'Este campo es obligatorio.' },
      name: { fr: 'Entre un vrai nom, en lettres (2 à 40 caractères, sans chiffres ni charabia).', en: 'Enter a real name in letters (2–40 characters, no digits or gibberish).', es: 'Escribe un nombre real, con letras (2–40 caracteres, sin cifras ni galimatías).' },
      email: { fr: 'Entre une adresse e-mail plausible, par exemple prenom.nom@exemple.fr.', en: 'Enter a plausible email address, e.g. first.last@example.com.', es: 'Escribe un correo plausible, por ejemplo nombre.apellido@ejemplo.es.' },
      password: { fr: 'Le mot de passe ne respecte pas encore toutes les exigences ci-dessous.', en: 'The password does not yet meet all the requirements below.', es: 'La contraseña aún no cumple todos los requisitos siguientes.' },
      confirm: { fr: 'La confirmation doit être identique au mot de passe.', en: 'The confirmation must match the password.', es: 'La confirmación debe coincidir con la contraseña.' },
      loginPassword: { fr: 'Entre ton mot de passe (8 caractères minimum).', en: 'Enter your password (at least 8 characters).', es: 'Escribe tu contraseña (mínimo 8 caracteres).' },
      lastName: { fr: 'Nom', en: 'Last name', es: 'Apellido' },
      confirmLabel: { fr: 'Confirmer le mot de passe', en: 'Confirm password', es: 'Confirmar la contraseña' },
      or: { fr: 'ou', en: 'or', es: 'o' },
      google: { fr: 'Continuer avec Google', en: 'Continue with Google', es: 'Continuar con Google' },
      googleSoon: { fr: 'Connexion Google bientôt disponible : le client ID Google Cloud et la vérification du token côté serveur ne sont pas encore branchés. Aucune connexion Google n’a été effectuée.', en: 'Google sign-in coming soon: the Google Cloud client ID and server-side token verification are not connected yet. No Google sign-in was performed.', es: 'Acceso con Google próximamente: el client ID de Google Cloud y la verificación del token en el servidor aún no están conectados. No se realizó ningún acceso con Google.' },
      demoSignup: { fr: 'Démo : formulaire valide, mais aucun compte n’a été créé et aucun e-mail de confirmation n’a été envoyé, car cet écran reste en mode démo local (API Render en ligne). Quand l’API répondra, cet écran demandera de vérifier ton e-mail.', en: 'Demo: the form is valid, but no account was created and no confirmation email was sent, because this screen stays in local demo mode (Render API online). When the API responds, this screen will ask you to check your email.', es: 'Demo: el formulario es válido, pero no se creó ninguna cuenta ni se envió ningún correo de confirmación, porque el back/API aún no está desplegado. Cuando la API responda, esta pantalla te pedirá revisar tu correo.' },
      checkEmail: { fr: 'Vérifie ton e-mail : nous venons d’envoyer un lien de confirmation.', en: 'Check your email: we just sent a confirmation link.', es: 'Revisa tu correo: acabamos de enviar un enlace de confirmación.' },
      pendingApproval: { fr: 'Profil créé et en attente de validation par l’administrateur. Il ne sera visible dans la communauté qu’après validation explicite.', en: 'Profile created and awaiting administrator approval. It will only appear in the community after explicit approval.', es: 'Perfil creado y en espera de validación del administrador. Solo será visible en la comunidad tras la validación explícita.' },
      demoLogin: { fr: 'Démo : l’API Render est en ligne, mais cet écran de connexion reste en mode démo local. Aucun compte démo n’est présenté comme réel.', en: 'Demo: the Render API is online, but this sign-in screen stays in local demo mode. No demo account is presented as real.', es: 'Demo: el acceso real requiere el back/API, aún no desplegado. Ninguna cuenta demo se presenta como real.' },
      ruleLength: { fr: '8 caractères minimum', en: 'At least 8 characters', es: 'Mínimo 8 caracteres' },
      ruleUpper: { fr: 'Une majuscule', en: 'One uppercase letter', es: 'Una mayúscula' },
      ruleLower: { fr: 'Une minuscule', en: 'One lowercase letter', es: 'Una minúscula' },
      ruleDigit: { fr: 'Un chiffre', en: 'One digit', es: 'Un dígito' },
      ruleSpecial: { fr: 'Un caractère spécial (!@#$…)', en: 'One special character (!@#$…)', es: 'Un carácter especial (!@#$…)' }
    };
    return dict[key]?.[lang] || dict[key]?.['fr'] || key;
  }

  private validName(v: string): boolean {
    const s = (v || '').trim();
    if (s.length < 2 || s.length > 40) return false;
    if (!/^[\p{L}][\p{L}'’ -]*[\p{L}]$/u.test(s)) return false;
    if (/(.)\1\1/i.test(s)) return false;
    const letters = s.replace(/[^\p{L}]/gu, '');
    if (!/[aeiouyàâéèêëîïôöùûüáíóú]/i.test(letters)) return false;
    if (/qwerty|azerty|asdf|zxcv|test|xxx|lorem/i.test(s)) return false;
    return true;
  }
  get firstNameError(): string { return !this.touched['firstName'] ? '' : (!this.firstName.trim() ? this.t('required') : (!this.validName(this.firstName) ? this.t('name') : '')); }
  get lastNameError(): string { return !this.touched['lastName'] ? '' : (!this.lastName.trim() ? this.t('required') : (!this.validName(this.lastName) ? this.t('name') : '')); }
  get emailValid(): boolean { return /^[^\s@]{2,}@[^\s@.]{2,}\.[A-Za-z]{2,}$/.test(this.email.trim()) && !/\.\./.test(this.email) && !/^(test|demo|example)@/i.test(this.email.trim()); }
  get emailError(): string { return !this.touched['email'] ? '' : (!this.email.trim() ? this.t('required') : (!this.emailValid ? this.t('email') : '')); }
  get rules() { return [
    { label: this.t('ruleLength'), ok: this.password.length >= 8 },
    { label: this.t('ruleUpper'), ok: /[A-ZÀ-Þ]/.test(this.password) },
    { label: this.t('ruleLower'), ok: /[a-zà-ÿ]/.test(this.password) },
    { label: this.t('ruleDigit'), ok: /\d/.test(this.password) },
    { label: this.t('ruleSpecial'), ok: /[^A-Za-z0-9À-ÿ]/.test(this.password) }
  ]; }
  get passwordValid(): boolean { return this.rules.every(r => r.ok) && this.password.length <= 72; }
  get passwordError(): string { return !this.touched['password'] || this.mode === 'login' ? '' : (!this.password ? this.t('required') : (!this.passwordValid ? this.t('password') : '')); }
  get loginPasswordError(): string { return this.mode === 'login' && this.touched['password'] && this.password.length < 8 ? this.t('loginPassword') : ''; }
  get confirmError(): string { return !this.touched['confirm'] ? '' : (!this.confirmPassword ? this.t('required') : (this.confirmPassword !== this.password ? this.t('confirm') : '')); }
  get formValid(): boolean {
    return this.mode === 'login'
      ? this.emailValid && this.password.length >= 8
      : this.validName(this.firstName) && this.validName(this.lastName) && this.emailValid && this.passwordValid && this.confirmPassword === this.password && !!this.confirmPassword;
  }
  mark(field: string): void { this.touched[field] = true; }
  switchMode(mode: 'login' | 'signup'): void { this.mode = mode; this.errorMessage = ''; this.demoMessage = ''; this.touched = {}; }

  onGoogle(): void {
    if (!environment.googleClientId) { this.demoMessage = this.t('googleSoon'); return; }
    // Client ID configure : le flux Google Identity Services sera branche ici,
    // le token devra etre verifie par le back avant toute session.
    this.demoMessage = this.t('googleSoon');
  }

  onSubmit(): void {
    ['firstName','lastName','email','password','confirm'].forEach(f => this.mark(f));
    if (!this.formValid) return;
    this.errorMessage = ''; this.demoMessage = '';
    if (this.mode === 'signup') {
      if (!environment.apiBaseUrl) { this.created = false; const added = this.users.mergeGuestFavoritesIntoAccount(this.email); this.demoMessage = this.t('demoSignup') + ' ' + added + ' favori(s) invité fusionné(s) dans ton compte, sans doublons.'; return; }
      fetch(environment.apiBaseUrl + '/auth/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ firstName: this.firstName.trim(), lastName: this.lastName.trim(), email: this.email.trim(), password: this.password }) })
        .then(r => { if (!r.ok) throw new Error('register'); this.created = true; this.demoMessage = this.t('pendingApproval'); })
        .catch(() => { this.demoMessage = this.t('demoSignup'); });
      return;
    }
    if (!environment.apiBaseUrl) { const added = this.users.mergeGuestFavoritesIntoAccount(this.email); this.demoMessage = this.t('demoLogin') + ' ' + added + ' favori(s) invité fusionné(s) dans ton compte, sans doublons.'; return; }
    this.authUserService.login(this.email.trim(), this.password).subscribe(
      (response: any) => {
        const authToken = response?.authToken;
        if (authToken) { this.authUserService.onLoginSuccess(response); this.bsModalRef.hide(); }
        else { this.errorMessage = 'Invalid credentials.'; }
      },
      () => { this.demoMessage = this.t('demoLogin'); }
    );
  }
}
