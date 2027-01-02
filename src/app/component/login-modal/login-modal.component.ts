import { Component, ElementRef, HostListener, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { BsModalRef } from 'ngx-bootstrap/modal';
import { AuthUserService } from 'src/app/services/auth-user/auth-user.service';
import { LanguageService } from 'src/app/services/language/language.service';
import { UsersService } from 'src/app/services/users/users.service';
import { ApiError, ApiService } from 'src/app/services/api/api.service';
import { environment } from 'src/environments/environment';
import { Router } from '@angular/router';

@Component({
  selector: 'app-login-modal',
  templateUrl: './login-modal.component.html',
  styleUrls: ['./login-modal.component.scss'],
})
export class LoginModalComponent implements OnInit, OnDestroy {
  isLoggedIn = false;
  /** Vraie session ouverte pendant cette modale (reprise d'intention). */
  authenticated = false;
  mode: 'login' | 'signup' | 'forgot' | 'reset' | 'created' = 'login';
  resetToken = '';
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
  pausedPrompt = false;
  pasteMessage = '';
  serverFields: string[] = [];
  touched: Record<string, boolean> = {};
  busy = false;
  /** Config publique réelle : vide = bouton/widget non affichés. */
  googleClientId = (environment as any).googleClientId || '';
  // Clé publique connue d'avance : le formulaire est prêt tout de suite,
  // sans attendre le réveil de l'API (Render Free peut être lent).
  recaptchaSiteKey = (environment as any).recaptchaSiteKey || '';
  configLoaded = !!this.recaptchaSiteKey;
  recaptchaToken = '';
  recaptchaState: 'idle' | 'loading' | 'ready' | 'failed' | 'expired' = 'idle';
  signupAttempted = false;
  emailNotVerified = false;
  googleNoPassword = false;
  googleState: 'idle' | 'choosing' | 'authenticating' | 'done' = 'idle';
  private googleRenderStarted = false;
  private googleFocusTimer: ReturnType<typeof setTimeout> | null = null;
  googleLockArmed = false;
  private googlePopupPending = false;
  private googleLockTimer: ReturnType<typeof setTimeout> | null = null;
  /** État visible du mot de passe oublié : jamais un clic sans retour. */
  forgotState: 'idle' | 'sending' | 'success' | 'error' = 'idle';
  forgotMessage = '';
  forgotCooldownSeconds = 0;
  private forgotCooldownTimer: ReturnType<typeof setInterval> | null = null;
  private recaptchaWidgetId: number | null = null;
  private destroyed = false;
  private closing = false;
  private originPath = '/';
  @ViewChild('googleButton') googleButton?: ElementRef<HTMLDivElement>;
  @ViewChild('recaptchaBox') recaptchaBox?: ElementRef<HTMLDivElement>;

  constructor(public bsModalRef: BsModalRef, private authUserService: AuthUserService, private language: LanguageService, private users: UsersService, private api: ApiService, private router: Router) {}

  ngOnInit(): void {
    this.originPath = (this.router.url || '/').split(/[?#]/)[0] || '/';
    this.isLoggedIn = this.authUserService.isLoggedIn();
    void this.loadAuthConfig();
  }
  ngOnDestroy(): void {
    this.destroyed = true;
    if (this.forgotCooldownTimer) clearInterval(this.forgotCooldownTimer);
    if (this.googleFocusTimer) clearTimeout(this.googleFocusTimer);
    if (this.googleLockTimer) clearTimeout(this.googleLockTimer);
  }

  /**
   * Fermeture immédiate, jamais bloquée par busy/réseau/reCAPTCHA :
   * déclenchée dès pointerdown sur le X (avant le click), idempotente.
   */
  close(): void {
    if (this.closing) return;
    this.closing = true;
    this.bsModalRef.hide();
  }
  /** Tap sur le fond (hors carte) : ferme aussi, tout de suite. */
  onBackdropTap(event: Event): void {
    if (event.target === event.currentTarget) this.close();
  }
  /** Flèche ← : étape précédente dans la connexion, jamais sortie
      directe depuis mot de passe oublié / inscription / nouveau mot
      de passe. Seul le formulaire initial e-mail + mot de passe ferme. */
  goBack(): void {
    if (this.mode === 'login') { this.close(); return; }
    if (this.mode === 'reset') { this.password = ''; this.confirmPassword = ''; }
    this.switchMode('login');
  }
  get backLabel(): string {
    return this.mode === 'login' ? this.language.t('Close login') : this.t('backLogin');
  }
  /** Titre unique de l'en-tête (retour ← + titre, gabarit notifications). */
  get authTitle(): string {
    if (this.mode === 'signup') return this.language.t('Create account');
    if (this.mode === 'forgot') return this.t('forgotTitle');
    if (this.mode === 'reset') return this.t('resetTitle');
    return this.language.t('Login');
  }
  get forgotButtonLabel(): string {
    if (this.forgotState === 'sending') return this.t('resetSending');
    if (this.forgotCooldownSeconds > 0) return this.t('resetResendIn').replace('{seconds}', String(this.forgotCooldownSeconds));
    return this.forgotState === 'success' ? this.t('resetResend') : this.t('sendReset');
  }
  private startForgotCooldown(): void {
    this.forgotCooldownSeconds = 60;
    if (this.forgotCooldownTimer) clearInterval(this.forgotCooldownTimer);
    this.forgotCooldownTimer = setInterval(() => {
      this.forgotCooldownSeconds = Math.max(0, this.forgotCooldownSeconds - 1);
      if (this.forgotCooldownSeconds === 0 && this.forgotCooldownTimer) {
        clearInterval(this.forgotCooldownTimer);
        this.forgotCooldownTimer = null;
      }
    }, 1000);
  }

  /** Google/reCAPTCHA seulement si une clé publique est configurée
   *  (GET /auth/config ou environment). Sinon, rien n'est affiché. */
  private async loadAuthConfig(): Promise<void> {
    const config = await this.api.authConfig();
    if (this.destroyed || this.closing) return;
    const keyChanged = config.recaptchaSiteKey && config.recaptchaSiteKey !== this.recaptchaSiteKey;
    this.googleClientId = config.googleClientId || this.googleClientId;
    if (keyChanged && this.recaptchaWidgetId === null) this.recaptchaSiteKey = config.recaptchaSiteKey;
    this.configLoaded = true;
    if (this.googleClientId) setTimeout(() => void this.renderGoogleButton(), 0);
    /* Préchargement dès l'ouverture connexion : basculer vers
       inscription ne recharge rien, le script est déjà là. */
    if (this.recaptchaSiteKey) this.preloadRecaptcha();
    if (this.recaptchaSiteKey && this.mode === 'signup') this.scheduleRecaptcha();
  }
  get googleConfigured(): boolean { return !!this.googleClientId; }
  get recaptchaConfigured(): boolean { return !!this.recaptchaSiteKey; }

  private static scriptPromises = new Map<string, Promise<void>>();
  private loadScript(src: string): Promise<void> {
    const existing = LoginModalComponent.scriptPromises.get(src);
    if (existing) return existing;
    const promise = new Promise<void>((resolve, reject) => {
      if (document.querySelector('script[src="' + src + '"]')) { resolve(); return; }
      const script = document.createElement('script');
      script.src = src; script.async = true; script.defer = true;
      const timer = setTimeout(() => reject(new Error('script-load-timeout')), 8000);
      script.onload = () => { clearTimeout(timer); resolve(); };
      script.onerror = () => { clearTimeout(timer); reject(new Error('script-load-failed')); };
      document.head.appendChild(script);
    });
    LoginModalComponent.scriptPromises.set(src, promise);
    promise.catch(() => LoginModalComponent.scriptPromises.delete(src));
    return promise;
  }
  /** Script reCAPTCHA unique, préchargé à l'ouverture de la connexion
      (avant même l'onglet inscription) : la bascule est instantanée. */
  private preloadRecaptcha(): void {
    for (const href of ['https://www.google.com', 'https://www.gstatic.com']) {
      if (!document.querySelector('link[rel="preconnect"][href="' + href + '"]')) {
        const link = document.createElement('link');
        link.rel = 'preconnect'; link.href = href;
        document.head.appendChild(link);
      }
    }
    void this.loadScript('https://www.google.com/recaptcha/api.js?render=explicit').catch(() => undefined);
  }

  private async renderGoogleButton(): Promise<void> {
    if (this.googleRenderStarted) return;
    this.googleRenderStarted = true;
    try {
      await this.loadScript('https://accounts.google.com/gsi/client');
      const google = (window as any).google;
      if (this.destroyed || this.closing) return;
      if (!google?.accounts?.id || !this.googleButton) throw new Error('google-unavailable');
      google.accounts.id.initialize({
        client_id: this.googleClientId,
        callback: (response: any) => void this.onGoogleCredential(response?.credential),
        ux_mode: 'popup',
        auto_select: false,
        cancel_on_tap_outside: true,
      });
      this.googleButton.nativeElement.innerHTML = '';
      google.accounts.id.renderButton(this.googleButton.nativeElement, { theme: 'outline', size: 'large', width: 320 });
    } catch {
      this.googleRenderStarted = false;
      if (!this.destroyed && !this.closing) this.demoMessage = this.t('googleUnavailable');
    }
  }

  get googleBusy(): boolean { return this.googleState !== 'idle'; }
  get googleStatusLabel(): string {
    return this.googleState === 'choosing' ? this.t('googleChoosing') : this.t('googleLoading');
  }

  private clearGoogleFocusTimer(): void {
    if (this.googleFocusTimer) clearTimeout(this.googleFocusTimer);
    this.googleFocusTimer = null;
  }

  private beginGoogleChoice(immediate = false): void {
    if (this.googleState !== 'idle' || this.googlePopupPending || this.destroyed || this.closing) return;
    this.clearGoogleFocusTimer();
    const showLock = () => {
      this.googlePopupPending = false;
      this.googleState = 'choosing';
      this.googleLockArmed = true;
      this.errorMessage = '';
      this.demoMessage = this.t('googleChoosing');
    };
    if (immediate) { showLock(); return; }
    // Le blur peut arriver pendant le tap dans l'iframe Google : laisser
    // le clic se terminer avant d'afficher le verrou qui le couvrirait.
    this.googlePopupPending = true;
    if (this.googleLockTimer) clearTimeout(this.googleLockTimer);
    this.googleLockTimer = setTimeout(showLock, 900);
  }

  private cancelGoogleChoice(): void {
    if (this.googleState !== 'choosing' && !this.googlePopupPending) return;
    this.clearGoogleFocusTimer();
    if (this.googleLockTimer) clearTimeout(this.googleLockTimer);
    this.googlePopupPending = false;
    this.googleLockArmed = false;
    this.googleState = 'idle';
    this.busy = false;
    this.demoMessage = this.t('googleCancelled');
  }

  // Le bouton Google vit dans une iframe : son clic ne remonte pas ici.
  // L'ouverture du popup fait perdre le focus à la fenêtre avec l'iframe
  // active ; on verrouille alors la zone pour empêcher un second popup.
  @HostListener('window:blur')
  onWindowBlur(): void {
    const active = document.activeElement;
    // Focus de l'iframe seule (tap mobile) : document.hasFocus() reste
    // vrai et le clic Google doit pouvoir se terminer. Popup ouvert :
    // la fenêtre perd vraiment le focus, on verrouille.
    if (!document.hasFocus() && active && this.googleButton?.nativeElement.contains(active)) {
      this.beginGoogleChoice();
    }
  }

  @HostListener('window:focus')
  onWindowFocus(): void {
    if (this.googleState !== 'choosing' && !this.googlePopupPending) return;
    this.clearGoogleFocusTimer();
    // Le credential arrive juste après la fermeture du popup en cas de
    // succès. Sans credential, c'est une annulation : retour propre.
    this.googleFocusTimer = setTimeout(() => this.cancelGoogleChoice(), 900);
  }

  private googleErrorLabel(err: ApiError): string {
    if (err?.code === 'email-not-verified') return this.t('emailNotVerified');
    if (err?.status === 501 || err?.code === 'google-not-configured') return this.t('googleNotVerified');
    if (err?.code === 'google-account-mismatch') return this.t('googleMismatch');
    if (err?.code === 'profile-banned') return this.t('bannedLogin');
    if (err?.status === 429 || err?.code === 'rate-limited') return this.t('googleRateLimited');
    if (err?.code?.startsWith('google-token') || err?.status === 401) return this.t('googleInvalid');
    if (err?.code === 'google-unreachable') return this.t('googleUnavailable');
    return this.t('apiUnreachableLogin');
  }

  private async onGoogleCredential(idToken: string): Promise<void> {
    if (this.destroyed || this.closing) return;
    if (!idToken) { this.cancelGoogleChoice(); return; }
    // Un double retour Google ne relance ni l'API ni la session, même
    // après la fin du premier appel pendant le délai de fermeture.
    if (this.googleState === 'authenticating' || this.googleState === 'done' || this.busy) return;
    this.clearGoogleFocusTimer();
    if (this.googleLockTimer) clearTimeout(this.googleLockTimer);
    this.googlePopupPending = false;
    this.googleLockArmed = true;
    this.googleState = 'authenticating';
    this.busy = true; this.errorMessage = ''; this.demoMessage = this.t('googleLoading');
    try {
      const response = await this.api.google(idToken, this.language.lang);
      if (this.destroyed || this.closing) return;
      await this.afterLogin(response);
      if (!this.authenticated) {
        this.googleState = 'idle';
        this.busy = false;
        return;
      }
      this.googleState = 'done';
      // Profil en pause : les boutons de choix doivent redevenir actifs.
      if (this.pausedPrompt) this.busy = false;
    } catch (e) {
      if (this.destroyed || this.closing) return;
      const err = e as ApiError;
      this.googleState = 'idle';
      this.googleLockArmed = false;
      this.busy = false;
      this.emailNotVerified = err?.code === 'email-not-verified';
      this.demoMessage = this.googleErrorLabel(err);
    }
  }

  /** reCAPTCHA différé : le formulaire s'affiche et se remplit d'abord,
   *  le script Google ne charge qu'ensuite (idle, sinon 250 ms). */
  private recaptchaScheduled = false;
  private scheduleRecaptcha(): void {
    if (this.recaptchaScheduled || this.recaptchaWidgetId !== null) return;
    this.recaptchaScheduled = true;
    this.recaptchaState = 'loading';
    for (const href of ['https://www.google.com', 'https://www.gstatic.com']) {
      if (!document.querySelector('link[rel="preconnect"][href="' + href + '"]')) {
        const link = document.createElement('link');
        link.rel = 'preconnect'; link.href = href;
        document.head.appendChild(link);
      }
    }
    /* Plus d'attente idle : script préchargé, rendu immédiat. */
    const run = () => { this.recaptchaScheduled = false; if (!this.destroyed && !this.closing) void this.renderRecaptcha(); };
    setTimeout(run, 0);
  }
  async retryRecaptcha(): Promise<void> {
    this.recaptchaState = 'idle'; this.recaptchaWidgetId = null; this.recaptchaToken = '';
    if (this.recaptchaBox) this.recaptchaBox.nativeElement.innerHTML = '';
    await this.renderRecaptcha();
  }
  private async renderRecaptcha(): Promise<void> {
    if (!this.recaptchaConfigured || this.mode !== 'signup') return;
    if (this.recaptchaWidgetId !== null) { this.recaptchaState = this.recaptchaToken ? 'ready' : 'ready'; return; }
    this.recaptchaState = 'loading';
    try {
      await this.loadScript('https://www.google.com/recaptcha/api.js?render=explicit');
      // Le script peut déjà être présent mais grecaptcha pas encore prêt,
      // et le conteneur *ngIf peut apparaître après le changement d'onglet.
      for (let attempt = 0; attempt < 40; attempt++) {
        const grecaptcha = (window as any).grecaptcha;
        if (grecaptcha?.render && this.recaptchaBox?.nativeElement) {
          await new Promise<void>((resolve) => {
            const render = () => {
              try {
                if (this.recaptchaWidgetId === null && this.recaptchaBox) {
                  this.recaptchaWidgetId = grecaptcha.render(this.recaptchaBox.nativeElement, {
                    sitekey: this.recaptchaSiteKey,
                    callback: (token: string) => { this.recaptchaToken = token; this.recaptchaState = 'ready'; this.errorMessage = ''; },
                    'expired-callback': () => { this.recaptchaToken = ''; this.recaptchaState = 'expired'; },
                    'error-callback': () => { this.recaptchaToken = ''; this.recaptchaState = 'failed'; },
                  });
                }
                this.recaptchaState = 'ready';
              } catch { this.recaptchaState = 'failed'; }
              resolve();
            };
            if (grecaptcha.ready) grecaptcha.ready(render); else render();
          });
          return;
        }
        if (this.destroyed || this.closing) return;
        await new Promise((r) => setTimeout(r, 100));
      }
      this.recaptchaState = 'failed';
    } catch {
      this.recaptchaState = 'failed';
      this.demoMessage = this.t('recaptchaUnavailable');
    }
  }

  @HostListener('document:keydown.escape')
  onEscape(): void { this.close(); }

  t(key: string): string {
    const lang = (this.language.lang || 'fr') as 'fr' | 'en' | 'es';
    const dict: Record<string, Record<string, string>> = {
      required: { fr: 'Ce champ est obligatoire.', en: 'This field is required.', es: 'Este campo es obligatorio.' },
      name: { fr: 'Entre un vrai nom, en lettres (2 à 40 caractères, sans chiffres ni charabia).', en: 'Enter a real name in letters (2–40 characters, no digits or gibberish).', es: 'Escribe un nombre real, con letras (2–40 caracteres, sin cifras ni galimatías).' },
      email: { fr: 'Entre une adresse e-mail plausible, par exemple prenom.nom@exemple.fr.', en: 'Enter a plausible email address, e.g. first.last@example.com.', es: 'Escribe un correo plausible, por ejemplo nombre.apellido@ejemplo.es.' },
      password: { fr: 'Le mot de passe ne respecte pas encore toutes les exigences ci-dessous.', en: 'The password does not yet meet all the requirements below.', es: 'La contraseña aún no cumple todos los requisitos siguientes.' },
      confirm: { fr: 'La confirmation doit être identique au mot de passe.', en: 'The confirmation must match the password.', es: 'La confirmación debe coincidir con la contraseña.' },
      loginPassword: { fr: 'Entre ton mot de passe.', en: 'Enter your password.', es: 'Escribe tu contraseña.' },
      lastName: { fr: 'Nom', en: 'Last name', es: 'Apellido' },
      confirmLabel: { fr: 'Confirmer le mot de passe', en: 'Confirm password', es: 'Confirmar la contraseña' },
      or: { fr: 'ou', en: 'or', es: 'o' },
      google: { fr: 'Continuer avec Google', en: 'Continue with Google', es: 'Continuar con Google' },
      googleUnavailable: { fr: 'La connexion Google n’est pas disponible pour le moment. Tu n’es pas connecté.', en: 'Google sign-in is not available right now. You are not signed in.', es: 'El acceso con Google no está disponible por ahora. No has iniciado sesión.' },
      googleNotVerified: { fr: 'La connexion Google n’est pas encore disponible. Utilise ton e-mail et ton mot de passe. Tu n’es pas connecté.', en: 'Google sign-in is not available yet. Use your email and password. You are not signed in.', es: 'El acceso con Google aún no está disponible. Usa tu correo y tu contraseña. No has iniciado sesión.' },
      googleChoosing: { fr: 'Choisis ton compte Google…', en: 'Choose your Google account…', es: 'Elige tu cuenta de Google…' },
      googleLoading: { fr: 'Connexion avec Google…', en: 'Signing in with Google…', es: 'Iniciando sesión con Google…' },
      googleCancelled: { fr: 'Connexion Google annulée. Tu n’es pas connecté, tu peux réessayer.', en: 'Google sign-in cancelled. You are not signed in, you can try again.', es: 'Acceso con Google cancelado. No has iniciado sesión, puedes intentarlo de nuevo.' },
      googleInvalid: { fr: 'Google n’a pas pu confirmer ce compte. Tu n’es pas connecté, réessaie.', en: 'Google could not confirm this account. You are not signed in, please try again.', es: 'Google no pudo confirmar esta cuenta. No has iniciado sesión, inténtalo de nuevo.' },
      googleMismatch: { fr: 'Ce compte Google ne correspond pas au compte Chefs’ Compass existant. Tu n’es pas connecté.', en: 'This Google account does not match the existing Chefs’ Compass account. You are not signed in.', es: 'Esta cuenta de Google no coincide con la cuenta existente de Chefs’ Compass. No has iniciado sesión.' },
      googleRateLimited: { fr: 'Trop de tentatives Google. Attends un moment, puis réessaie. Tu n’es pas connecté.', en: 'Too many Google attempts. Wait a moment, then try again. You are not signed in.', es: 'Demasiados intentos con Google. Espera un momento e inténtalo de nuevo. No has iniciado sesión.' },
      apiUnreachableSignup: { fr: 'Problème de connexion : aucun compte n’a été créé et aucun e-mail n’a été envoyé. Réessaie dans un moment.', en: 'Connection problem: no account was created and no email was sent. Please try again in a moment.', es: 'Problema de conexión: no se creó ninguna cuenta ni se envió ningún correo. Inténtalo de nuevo en un momento.' },
      signupExists: { fr: 'Cet e-mail a déjà un compte. Connecte-toi, ou utilise « Mot de passe oublié ? ». Aucun nouveau compte n’a été créé.', en: 'This email already has an account. Sign in, or use “Forgot your password?”. No new account was created.', es: 'Este correo ya tiene una cuenta. Inicia sesión o usa «¿Olvidaste tu contraseña?». No se creó ninguna cuenta nueva.' },
      signupInvalid: { fr: 'Corrige les champs surlignés, puis réessaie. Aucun compte n’a été créé.', en: 'Fix the highlighted fields, then try again. No account was created.', es: 'Corrige los campos marcados e inténtalo de nuevo. No se creó ninguna cuenta.' },
      pasteBlocked: { fr: 'Pour ta sécurité, saisis ton mot de passe manuellement, sans copier-coller.', en: 'For your security, type your password manually, without copy-paste.', es: 'Por tu seguridad, escribe tu contraseña manualmente, sin copiar y pegar.' },
      pendingNoEmail: { fr: 'L’inscription n’est pas encore disponible : l’e-mail de confirmation ne peut pas être envoyé. Aucun compte n’a été créé.', en: 'Sign-up is not available yet: the confirmation email cannot be sent. No account was created.', es: 'El registro aún no está disponible: no se puede enviar el correo de confirmación. No se creó ninguna cuenta.' },
      approvedSignup: { fr: 'Compte créé et profil déjà validé. Tu peux te connecter.', en: 'Account created and profile already approved. You can sign in.', es: 'Cuenta creada y perfil ya validado. Puedes iniciar sesión.' },
      recaptchaMissing: { fr: 'Aucun contrôle anti-robot n’est affiché pour l’inscription.', en: 'No anti-robot check is shown for sign-up.', es: 'No se muestra ningún control anti-robot para el registro.' },
      recaptchaRequired: { fr: 'Fais le contrôle anti-robot pour créer ton compte.', en: 'Complete the anti-robot check to create your account.', es: 'Completa el control anti-robot para crear tu cuenta.' },
      configLoading: { fr: 'Préparation de l’inscription…', en: 'Preparing sign-up…', es: 'Preparando el registro…' },
      signupCreating: { fr: 'Création du compte…', en: 'Creating your account…', es: 'Creando tu cuenta…' },
      signupMissingPrefix: { fr: 'Pour créer ton compte, il manque :', en: 'To create your account, you still need:', es: 'Para crear tu cuenta, aún falta:' },
      missingFirstName: { fr: 'ton prénom', en: 'your first name', es: 'tu nombre' },
      missingLastName: { fr: 'ton nom', en: 'your last name', es: 'tu apellido' },
      missingEmail: { fr: 'une adresse e-mail valide', en: 'a valid email address', es: 'un correo válido' },
      missingPassword: { fr: 'un mot de passe qui respecte les règles', en: 'a password that meets the rules', es: 'una contraseña que cumpla las reglas' },
      missingConfirm: { fr: 'la confirmation identique du mot de passe', en: 'the matching password confirmation', es: 'la confirmación idéntica de la contraseña' },
      missingCaptcha: { fr: 'cocher le contrôle anti-robot ci-dessus', en: 'tick the anti-robot check above', es: 'marcar el control anti-robot de arriba' },
      captchaLoading: { fr: 'le contrôle anti-robot est en train de se charger', en: 'the anti-robot check is loading', es: 'el control anti-robot se está cargando' },
      captchaRetry: { fr: 'Réessayer le contrôle anti-robot', en: 'Retry the anti-robot check', es: 'Reintentar el control anti-robot' },
      recaptchaUnavailable: { fr: 'Le contrôle anti-robot n’a pas pu se charger. Aucun compte n’a été créé, réessaie dans un moment.', en: 'The anti-robot check could not load. No account was created, please try again in a moment.', es: 'El control anti-robot no pudo cargarse. No se creó ninguna cuenta, inténtalo de nuevo en un momento.' },
      checkEmail: { fr: 'Vérifie ton e-mail', en: 'Check your email', es: 'Revisa tu correo' },
      createdTitle: { fr: 'Compte créé ! Vérifie ton e-mail', en: 'Account created! Check your email', es: '¡Cuenta creada! Revisa tu correo' },
      createdBody: { fr: 'Nous venons d’envoyer un lien de confirmation à ton adresse e-mail. Ouvre ta boîte mail (et les spams), clique sur le lien, puis reviens te connecter. Ton profil sera ensuite validé par l’administrateur avant d’apparaître dans la communauté.', en: 'We just sent a confirmation link to your email address. Open your inbox (and spam folder), click the link, then come back and sign in. Your profile will then be approved by the administrator before appearing in the community.', es: 'Acabamos de enviar un enlace de confirmación a tu correo. Abre tu bandeja de entrada (y el spam), haz clic en el enlace y vuelve a iniciar sesión. Tu perfil será validado después por el administrador antes de aparecer en la comunidad.' },
      createdClose: { fr: 'J’ai compris', en: 'Got it', es: 'Entendido' },
      pendingApproval: { fr: 'Profil créé et en attente de validation par l’administrateur. Il ne sera visible dans la communauté qu’après validation explicite.', en: 'Profile created and awaiting administrator approval. It will only appear in the community after explicit approval.', es: 'Perfil creado y en espera de validación del administrador. Solo será visible en la comunidad tras la validación explícita.' },
      apiUnreachableLogin: { fr: 'Problème de connexion : tu n’es pas connecté. Tes favoris restent sur cet appareil.', en: 'Connection problem: you are not signed in. Your favourites stay on this device.', es: 'Problema de conexión: no has iniciado sesión. Tus favoritos quedan en este dispositivo.' },
      googleNoPassword: { fr: 'Ce compte a été créé avec Google et n’a pas encore de mot de passe Chefs’ Compass. Continue avec Google, ou définis un mot de passe par e-mail.', en: 'This account was created with Google and has no Chefs’ Compass password yet. Continue with Google, or set a password by email.', es: 'Esta cuenta se creó con Google y aún no tiene contraseña de Chefs’ Compass. Continúa con Google o define una contraseña por correo.' },
      definePassword: { fr: 'Définir un mot de passe par e-mail', en: 'Set a password by email', es: 'Definir una contraseña por correo' },
      googleSetPasswordHint: { fr: 'Compte Google : envoie-toi le lien pour définir un mot de passe Chefs’ Compass. Tu pourras ensuite te connecter avec Google ou avec ce mot de passe.', en: 'Google account: send yourself the link to set a Chefs’ Compass password. You can then sign in with Google or with that password.', es: 'Cuenta de Google: envíate el enlace para definir una contraseña de Chefs’ Compass. Después podrás entrar con Google o con esa contraseña.' },
      invalidLogin: { fr: 'E-mail ou mot de passe incorrect. Tu n’es pas connecté.', en: 'Incorrect email or password. You are not signed in.', es: 'Correo o contraseña incorrectos. No has iniciado sesión.' },
      bannedLogin: { fr: 'Ton compte a été suspendu par l’administrateur : connexion impossible.', en: 'Your account was suspended by the administrator: sign-in is not possible.', es: 'Tu cuenta fue suspendida por el administrador: no es posible iniciar sesión.' },
      rejectedLogin: { fr: 'Ton profil a été refusé et il est masqué. Connecte-toi pour le corriger puis redemander la validation.', en: 'Your profile was refused and is hidden. Sign in to correct it and request a new review.', es: 'Tu perfil fue rechazado y está oculto. Inicia sesión para corregirlo y solicitar una nueva revisión.' },
      pendingLogin: { fr: 'Connecté, mais ton profil est encore en attente de validation par l’administrateur : il n’est pas visible dans la communauté et les demandes de discussion sont bloquées jusque-là. Tes favoris sont synchronisés.', en: 'Signed in, but your profile is still awaiting administrator approval: it is not visible in the community and discussion requests are blocked until then. Your favourites are synced.', es: 'Sesión iniciada, pero tu perfil sigue en espera de validación del administrador: no es visible en la comunidad y las solicitudes de discusión están bloqueadas hasta entonces. Tus favoritos están sincronizados.' },
      pausedLogin: { fr: 'Ton profil est en pause et invisible dans la communauté. Veux-tu le réactiver ?', en: 'Your profile is paused and invisible in the community. Reactivate it?', es: 'Tu perfil está en pausa e invisible en la comunidad. ¿Quieres reactivarlo?' },
      approvedLogin: { fr: 'Bienvenue ! Tu es connecté.', en: 'Welcome! You are signed in.', es: '¡Bienvenido! Has iniciado sesión.' },
      working: { fr: 'Connexion…', en: 'Signing in…', es: 'Iniciando sesión…' },
      emailNotVerified: { fr: 'Vérifie ton e-mail', en: 'Check your email', es: 'Revisa tu correo' },
      resendVerification: { fr: 'Renvoyer l’e-mail de vérification', en: 'Resend the verification email', es: 'Reenviar el correo de verificación' },
      verificationResent: { fr: 'Si un compte non vérifié existe, un nouvel e-mail vient d’être envoyé : vérifie ta boîte mail et tes spams.', en: 'If an unverified account exists, a new email has just been sent: check your inbox and spam.', es: 'Si existe una cuenta no verificada, se acaba de enviar un correo nuevo: revisa tu bandeja y el spam.' },
      verificationCooldown: { fr: 'Attends 60 secondes avant de demander un nouvel e-mail de vérification.', en: 'Wait 60 seconds before requesting another verification email.', es: 'Espera 60 segundos antes de pedir otro correo de verificación.' },
      verificationNotSent: { fr: 'Aucun e-mail n’a été envoyé. Réessaie dans un moment.', en: 'No email was sent. Please try again in a moment.', es: 'No se envió ningún correo. Inténtalo de nuevo en un momento.' },
      recaptchaFailed: { fr: 'Le contrôle anti-robot a échoué. Aucun compte n’a été créé, réessaie.', en: 'The anti-robot check failed. No account was created, please try again.', es: 'El control anti-robot falló. No se creó ninguna cuenta, inténtalo de nuevo.' },
      forgot: { fr: 'Mot de passe oublié ?', en: 'Forgot your password?', es: '¿Olvidaste tu contraseña?' },
      forgotTitle: { fr: 'Mot de passe oublié', en: 'Forgot password', es: 'Contraseña olvidada' },
      sendReset: { fr: 'Envoyer le lien de réinitialisation', en: 'Send the reset link', es: 'Enviar el enlace de restablecimiento' },
      resetSending: { fr: 'Envoi en cours…', en: 'Sending…', es: 'Enviando…' },
      resetSent: { fr: 'Demande reçue. Si un compte existe avec cet e-mail, un lien de réinitialisation vient d’être envoyé (valable 1 h). Vérifie aussi tes spams / courriers indésirables.', en: 'Request received. If an account exists with this email, a reset link has just been sent (valid 1 hour). Also check your spam / junk folder.', es: 'Solicitud recibida. Si existe una cuenta con este correo, se acaba de enviar un enlace de restablecimiento (válido 1 h). Revisa también tu carpeta de spam / correo no deseado.' },
      resetResend: { fr: 'Renvoyer le lien', en: 'Resend the link', es: 'Reenviar el enlace' },
      resetResendIn: { fr: 'Renvoyer dans {seconds} s', en: 'Resend in {seconds}s', es: 'Reenviar en {seconds} s' },
      resetNetworkError: { fr: 'Envoi impossible. Vérifie ta connexion, puis réessaie.', en: 'Could not send. Check your connection, then try again.', es: 'No se pudo enviar. Revisa tu conexión e inténtalo de nuevo.' },
      resetRateLimited: { fr: 'Trop de demandes. Attends 60 secondes avant de renvoyer le lien.', en: 'Too many requests. Wait 60 seconds before resending the link.', es: 'Demasiadas solicitudes. Espera 60 segundos antes de reenviar el enlace.' },
      resetNoEmail: { fr: 'Si un compte existe, la demande est enregistrée, mais l’envoi e-mail n’est pas configuré : contacte l’administrateur pour réinitialiser ton mot de passe.', en: 'If an account exists, the request is recorded, but email sending is not configured: contact the administrator to reset your password.', es: 'Si existe una cuenta, la solicitud quedó registrada, pero el envío de correo no está configurado: contacta al administrador para restablecer tu contraseña.' },
      resetTitle: { fr: 'Nouveau mot de passe', en: 'New password', es: 'Nueva contraseña' },
      resetSave: { fr: 'Enregistrer le nouveau mot de passe', en: 'Save the new password', es: 'Guardar la nueva contraseña' },
      resetDone: { fr: 'Mot de passe modifié. Connecte-toi avec le nouveau.', en: 'Password changed. Sign in with the new one.', es: 'Contraseña cambiada. Inicia sesión con la nueva.' },
      resetInvalid: { fr: 'Lien invalide ou expiré (1 h, usage unique). Demande un nouveau lien.', en: 'Invalid or expired link (1 hour, single use). Request a new link.', es: 'Enlace inválido o caducado (1 h, un solo uso). Pide un enlace nuevo.' },
      backLogin: { fr: 'Retour à la connexion', en: 'Back to sign in', es: 'Volver a iniciar sesión' },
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
  get firstNameError(): string { if (this.serverFields.includes('firstName')) return this.t('name'); return !this.touched['firstName'] ? '' : (!this.firstName.trim() ? this.t('required') : (!this.validName(this.firstName) ? this.t('name') : '')); }
  get lastNameError(): string { if (this.serverFields.includes('lastName')) return this.t('name'); return !this.touched['lastName'] ? '' : (!this.lastName.trim() ? this.t('required') : (!this.validName(this.lastName) ? this.t('name') : '')); }
  get emailValid(): boolean { return /^[^\s@]{2,}@[^\s@.]{2,}\.[A-Za-z]{2,}$/.test(this.email.trim()) && !/\.\./.test(this.email) && !/^(test|demo|example)@/i.test(this.email.trim()); }
  get emailError(): string { if (this.serverFields.includes('email') && this.mode === 'signup') return this.t('signupExists'); return !this.touched['email'] ? '' : (!this.email.trim() ? this.t('required') : (!this.emailValid ? this.t('email') : '')); }
  get rules() { return [
    { label: this.t('ruleLength'), ok: this.password.length >= 8 },
    { label: this.t('ruleUpper'), ok: /[A-ZÀ-Þ]/.test(this.password) },
    { label: this.t('ruleLower'), ok: /[a-zà-ÿ]/.test(this.password) },
    { label: this.t('ruleDigit'), ok: /\d/.test(this.password) },
    { label: this.t('ruleSpecial'), ok: /[^A-Za-z0-9À-ÿ]/.test(this.password) }
  ]; }
  get passwordValid(): boolean { return this.rules.every(r => r.ok) && this.password.length <= 72; }
  get passwordError(): string { return !this.touched['password'] || this.mode === 'login' ? '' : (!this.password ? this.t('required') : (!this.passwordValid ? this.t('password') : '')); }
  get loginPasswordError(): string { return this.mode === 'login' && this.touched['password'] && !this.password ? this.t('loginPassword') : ''; }
  get confirmError(): string { return !this.touched['confirm'] ? '' : (!this.confirmPassword ? this.t('required') : (this.confirmPassword !== this.password ? this.t('confirm') : '')); }
  get formValid(): boolean {
    if (this.mode === 'forgot') return this.emailValid;
    if (this.mode === 'reset') return !!this.resetToken && this.passwordValid && this.confirmPassword === this.password;
    return this.mode === 'login'
      ? this.emailValid && !!this.password
      : this.validName(this.firstName) && this.validName(this.lastName) && this.emailValid && this.passwordValid && this.confirmPassword === this.password && !!this.confirmPassword && (!this.recaptchaConfigured || !!this.recaptchaToken);
  }
  get signupMissing(): string[] {
    if (this.mode !== 'signup') return [];
    const missing: string[] = [];
    if (!this.configLoaded) missing.push(this.t('configLoading'));
    if (!this.validName(this.firstName)) missing.push(this.t('missingFirstName'));
    if (!this.validName(this.lastName)) missing.push(this.t('missingLastName'));
    if (!this.emailValid) missing.push(this.t('missingEmail'));
    if (!this.passwordValid) missing.push(this.t('missingPassword'));
    if (!this.confirmPassword || this.confirmPassword !== this.password) missing.push(this.t('missingConfirm'));
    if (this.recaptchaConfigured && !this.recaptchaToken) {
      missing.push(this.recaptchaState === 'loading' || this.recaptchaState === 'idle' ? this.t('captchaLoading') : this.recaptchaState === 'failed' ? this.t('recaptchaUnavailable') : this.t('missingCaptcha'));
    }
    return missing;
  }
  get signupHint(): string {
    if (this.busy) return this.t('signupCreating');
    const missing = this.signupMissing;
    return missing.length ? this.t('signupMissingPrefix') + ' ' + missing.join(' · ') + '.' : '';
  }
  mark(field: string): void { this.touched[field] = true; }
  blockPaste(event: Event): void { event.preventDefault(); event.stopPropagation(); this.pasteMessage = this.t('pasteBlocked'); }
  blockPasteInput(event: Event): void { const t = (event as InputEvent).inputType || ''; if (t === 'insertFromPaste' || t === 'insertFromDrop' || t === 'insertReplacementText') this.blockPaste(event); }
  switchMode(mode: 'login' | 'signup' | 'forgot' | 'reset' | 'created'): void {
    if (this.googleState !== 'idle' || this.googlePopupPending) return;
    this.mode = mode; this.errorMessage = ''; this.demoMessage = ''; this.pasteMessage = ''; this.serverFields = []; this.touched = {}; this.showPassword = false; this.showConfirm = false; this.signupAttempted = false;
    if (mode !== 'forgot') { this.forgotState = 'idle'; this.forgotMessage = ''; }
    if (mode === 'signup' && this.recaptchaConfigured) this.scheduleRecaptcha();
  }

  /** Ferme la modale et ouvre le compte quand la connexion part de
   *  l'accueil ou de Mon profil invité. Depuis une recette/autre page,
   *  on reste sur place : nav et état auth sont déjà à jour. */
  private finishLogin(delayMs = 600): void {
    setTimeout(() => {
      this.close();
      const currentPath = (this.router.url || '/').split(/[?#]/)[0] || '/';
      if ((this.originPath === '/' || this.originPath === '/mon-profil') && currentPath !== '/mon-profil') {
        void this.router.navigateByUrl('/mon-profil');
      }
    }, delayMs);
  }

  /** Après une vraie réponse API avec jeton : session + favoris sync. */
  private async afterLogin(response: any): Promise<void> {
    const user = await this.authUserService.onLoginSuccess(response);
    this.isLoggedIn = this.authUserService.isLoggedIn();
    if (!user) { this.errorMessage = this.t('invalidLogin'); return; }
    this.authenticated = true;
    // Aucun stockage d'identifiants par le site : autocomplete natif seulement.
    this.users.mergeGuestFavoritesIntoAccount(user.id || '');
    await this.users.syncFavoritesFromApi();
    if ((user as any).profilePaused) { this.pausedPrompt = true; this.demoMessage = this.t('pausedLogin'); return; }
    if (user.moderationStatus === 'pending') {
      // Session ouverte mais profil non validé : on le dit et on laisse
      // l'écran ouvert pour que le message soit lu.
      this.demoMessage = this.t('pendingLogin');
      this.finishLogin(1600);
      return;
    }
    this.demoMessage = this.t('approvedLogin');
    this.finishLogin();
  }

  /** Compte Google sans mot de passe : définir un mot de passe par e-mail. */
  definePassword(): void {
    this.switchMode('forgot');
    this.forgotMessage = this.t('googleSetPasswordHint');
  }
  /** Compte Google : relancer le choix de compte Google. */
  continueWithGoogle(): void {
    if (this.googleState !== 'idle' || this.busy) return;
    const google = (window as any).google;
    if (!google?.accounts?.id?.prompt) {
      this.googleButton?.nativeElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    this.beginGoogleChoice(true);
    try {
      google.accounts.id.prompt((notification: any) => {
        const closed = notification?.isNotDisplayed?.()
          || notification?.isSkippedMoment?.()
          || notification?.isDismissedMoment?.();
        if (closed) this.cancelGoogleChoice();
      });
    } catch {
      this.googleState = 'idle';
      this.demoMessage = this.t('googleUnavailable');
    }
  }
  async reactivateProfile(): Promise<void> { this.busy = true; try { await this.api.resumeProfile(); this.pausedPrompt = false; this.demoMessage = this.t('approvedLogin'); this.finishLogin(); } catch { this.errorMessage = this.t('apiUnreachableLogin'); } finally { this.busy = false; } }
  stayPaused(): void { this.pausedPrompt = false; this.finishLogin(0); }
  async resendVerification(): Promise<void> {
    if (!this.emailValid || this.busy) return;
    this.busy = true;
    try {
      const response = await this.api.resendVerification(this.email.trim(), this.language.lang);
      this.demoMessage = response?.cooldownSeconds ? this.t('verificationCooldown') : response?.verificationEmailSent ? this.t('verificationResent') : this.t('verificationNotSent');
    } catch {
      this.demoMessage = this.t('verificationNotSent');
    } finally { this.busy = false; }
  }

  /** Remplissage automatique (gestionnaire de mots de passe, surtout sur
   *  ordinateur) : le champ affiche la valeur mais ngModel ne l'a pas reçue.
   *  Le bouton restait grisé et le clic ne faisait rien : on relit les champs. */
  private readAutofill(): void {
    const form = document.querySelector('app-login-modal');
    const email = form?.querySelector<HTMLInputElement>('#email')?.value;
    const password = form?.querySelector<HTMLInputElement>('#password')?.value;
    if (email) this.email = email;
    if (password) this.password = password;
  }

  async onSubmit(): Promise<void> {
    if (this.mode === 'login') this.readAutofill();
    ['firstName', 'lastName', 'email', 'password', 'confirm'].forEach((f) => this.mark(f));
    if (this.mode === 'signup') {
      this.signupAttempted = true;
      if (!this.formValid) {
        // Jamais un clic sans retour : raison précise sous le bouton,
        // affichée aussi en erreur, et focus sur le premier blocage.
        this.errorMessage = this.signupHint;
        const firstInvalid = !this.validName(this.firstName) ? 'firstName'
          : !this.validName(this.lastName) ? 'lastName'
          : !this.emailValid ? 'signupEmail'
          : !this.passwordValid ? 'signupPassword'
          : (!this.confirmPassword || this.confirmPassword !== this.password) ? 'confirmPassword' : '';
        if (firstInvalid) document.getElementById(firstInvalid)?.focus();
        else { this.recaptchaBox?.nativeElement.scrollIntoView({ behavior: 'smooth', block: 'center' }); void this.renderRecaptcha(); }
        return;
      }
    }
    if (!this.formValid || this.busy || (this.mode === 'forgot' && this.forgotCooldownSeconds > 0)) return;
    this.errorMessage = ''; this.demoMessage = ''; this.emailNotVerified = false; this.googleNoPassword = false; this.busy = true;
    try {
      if (this.mode === 'forgot') {
        this.forgotState = 'sending';
        this.forgotMessage = this.t('resetSending');
        const response = await this.api.forgotPassword(this.email.trim(), this.language.lang);
        this.forgotState = 'success';
        this.forgotMessage = response?.emailConfigured ? this.t('resetSent') : this.t('resetNoEmail');
        this.startForgotCooldown();
        return;
      }
      if (this.mode === 'reset') {
        await this.api.resetPassword(this.resetToken, this.password, this.language.lang);
        this.demoMessage = this.t('resetDone'); this.mode = 'login'; this.password = ''; this.confirmPassword = '';
        return;
      }
      if (this.mode === 'signup') {
        const response = await this.api.register({
          firstName: this.firstName.trim(), lastName: this.lastName.trim(),
          email: this.email.trim(), password: this.password, lang: this.language.lang,
          ...(this.recaptchaToken ? { recaptchaToken: this.recaptchaToken } : {}),
        });
        this.created = true;
        if (response?.verificationEmailSent || response?.emailVerificationRequired) {
          this.demoMessage = this.t('checkEmail');
          this.emailNotVerified = true;
        } else {
          this.demoMessage = this.t('pendingNoEmail');
        }
        this.mode = 'created'; this.showPassword = false; this.showConfirm = false;
        this.password = ''; this.confirmPassword = '';
        return;
      }
      const response = await this.api.login({ email: this.email.trim(), password: this.password });
      await this.afterLogin(response);
    } catch (e) {
      const err = e as ApiError;
      this.created = false;
      if (this.mode === 'forgot') {
        this.forgotState = 'error';
        if (err?.status === 429) {
          this.forgotMessage = this.t('resetRateLimited');
          this.startForgotCooldown();
        } else {
          this.forgotMessage = this.t('resetNetworkError');
        }
      } else if (this.mode === 'reset') {
        this.errorMessage = this.t('resetInvalid');
      } else if (this.mode === 'signup') {
        this.serverFields = Array.isArray(err?.body?.fields) ? err.body.fields : (err?.code === 'email-already-used' ? ['email'] : []);
        this.serverFields.forEach(f => { this.touched[f] = true; });
        this.demoMessage = err?.unreachable ? this.t('apiUnreachableSignup')
          : err?.code === 'email-verification-unavailable' ? this.t('pendingNoEmail')
          : (err?.code || '').startsWith('recaptcha') ? this.t('recaptchaFailed')
          : err?.code === 'email-already-used' ? this.t('signupExists')
          : this.t('signupInvalid');
        if ((err?.code || '').startsWith('recaptcha')) { this.recaptchaToken = ''; this.recaptchaState = 'expired'; const g = (window as any).grecaptcha; if (g?.reset && this.recaptchaWidgetId !== null) { try { g.reset(this.recaptchaWidgetId); } catch {} } }
      } else if (err?.code === 'google-account-no-password') {
        this.googleNoPassword = true;
        this.errorMessage = this.t('googleNoPassword');
      } else if (err?.code === 'email-not-verified') {
        this.emailNotVerified = true;
        this.errorMessage = this.t('emailNotVerified');
      } else if (err?.code === 'profile-banned') {
        this.errorMessage = this.t('bannedLogin');
      } else if (err?.code === 'profile-rejected' || err?.status === 403) {
        this.errorMessage = this.t('rejectedLogin');
      } else if (err?.status === 401) {
        this.errorMessage = this.t('invalidLogin');
      } else {
        this.demoMessage = this.t('apiUnreachableLogin');
      }
    } finally {
      this.busy = false;
      setTimeout(() => document.querySelector('app-login-modal .error-message, app-login-modal .demo-note, app-login-modal .signup-hint')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50);
    }
  }
}
