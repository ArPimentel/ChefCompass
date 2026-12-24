import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { ApiService } from '../api/api.service';
import { Lang } from '../language/language.service';

export interface SiteContent {
  home: Record<Lang, { title: string; slogan: string; subtitle: string }>;
  maintenance: { enabled: boolean; text: Record<Lang, string> };
  primaryColor: string;
  bannerImage: string;
}

/** Valeurs actuelles du site : fallback si l'API est absente/injoignable. */
export const DEFAULT_SITE_CONTENT: SiteContent = {
  home: {
    fr: { title: "Bienvenue sur Chef's Compass", slogan: 'Les saveurs du monde depuis ta cuisine', subtitle: 'Bienvenue sur Chef’s Compass. Explore les saveurs et l’inspiration du bout des doigts' },
    en: { title: "Welcome to Chef's Compass", slogan: 'Global flavours from your kitchen', subtitle: "Welcome to Chef's Compass. Explore flavors and inspiration at your fingertips" },
    es: { title: "Bienvenido a Chef's Compass", slogan: 'Los sabores del mundo desde tu cocina', subtitle: 'Bienvenido a Chef’s Compass. Explora sabores e inspiración al alcance de tu mano' },
  },
  maintenance: {
    enabled: true,
    text: {
      fr: 'Nous améliorons ChefCompass. Si quelque chose ne fonctionne pas, recharge la page dans quelques minutes.',
      en: 'We are improving ChefCompass. If something does not work, please reload in a few minutes.',
      es: 'Estamos mejorando ChefCompass. Si algo no funciona, recarga la página en unos minutos.',
    },
  },
  primaryColor: '#f96b11',
  bannerImage: '',
};

const clone = (v: any) => JSON.parse(JSON.stringify(v));

/**
 * Contenu éditable depuis Admin > Contenu du site (textes accueil,
 * bandeau, couleur principale, bannière). Chargé depuis l'API au
 * démarrage ; en cas d'échec, les valeurs actuelles restent affichées,
 * aucune casse.
 */
@Injectable({ providedIn: 'root' })
export class SiteContentService {
  content$ = new BehaviorSubject<SiteContent>(clone(DEFAULT_SITE_CONTENT));
  private loaded = false;

  constructor(private api: ApiService) {}

  get content(): SiteContent { return this.content$.value; }

  load(): void {
    if (this.loaded || !this.api.enabled) return;
    this.loaded = true;
    this.api.siteContent()
      .then((r: any) => { if (r?.content) this.apply(r.content); })
      .catch(() => { /* fallback actuel conservé */ });
  }

  /** Applique un contenu (API ou sauvegarde admin) + couleur principale. */
  apply(raw: any): void {
    const merged = clone(DEFAULT_SITE_CONTENT);
    try {
      for (const lang of ['fr', 'en', 'es'] as Lang[]) {
        const h = raw?.home?.[lang];
        if (h) for (const k of ['title', 'slogan', 'subtitle'] as const) {
          if (typeof h[k] === 'string' && h[k].trim()) merged.home[lang][k] = h[k];
        }
        const t = raw?.maintenance?.text?.[lang];
        if (typeof t === 'string' && t.trim()) merged.maintenance.text[lang] = t;
      }
      if (typeof raw?.maintenance?.enabled === 'boolean') merged.maintenance.enabled = raw.maintenance.enabled;
      if (typeof raw?.primaryColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw.primaryColor)) merged.primaryColor = raw.primaryColor.toLowerCase();
      if (typeof raw?.bannerImage === 'string') merged.bannerImage = raw.bannerImage;
    } catch { /* contenu illisible : défauts */ }
    this.content$.next(merged);
    try { document.documentElement.style.setProperty('--cc-primary', merged.primaryColor); } catch { /* SSR/tests */ }
  }
}
