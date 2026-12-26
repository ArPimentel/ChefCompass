// Internationalisation FR/EN/ES : la clé de traduction est le libellé
// anglais source, les dictionnaires sont dans translations/. Le service
// synchronise aussi <html lang> pour empêcher le navigateur de
// retraduire la page par-dessus l'application.
import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';

export type Lang = 'fr' | 'en' | 'es';
const KEY = 'chefcompass-lang';

import { FR, FR_API, DESCRIPTIONS_FR } from './translations/fr';
import { ES, ES_API, DESCRIPTIONS_ES } from './translations/es';
import { RECIPE_STEPS_FR } from './translations/recipe-steps-fr';
import { RECIPE_STEPS_ES } from './translations/recipe-steps-es';
import { RECIPE_TITLES_FR, RECIPE_TITLES_ES, INGREDIENTS_FR, INGREDIENTS_ES } from './translations/recipe-names-ingredients';

@Injectable({ providedIn: 'root' })
export class LanguageService {
  lang$ = new BehaviorSubject<Lang>(this.initial());
  // Caches : le pipe tr est impur (réévalué à chaque cycle), donc t()
  // doit être quasi gratuit — dictionnaires fusionnés une seule fois,
  // résultats mémorisés, table des pays construite une seule fois.
  private dictCache: Partial<Record<Lang, Record<string, string>>> = {};
  private resultCache = new Map<string, string>();
  private countryCodes: Map<string, string> | null = null;
  constructor() { try { document.documentElement.lang = this.lang; document.documentElement.setAttribute('translate','no'); } catch {} }
  get lang(): Lang { return this.lang$.value; }

  private initial(): Lang {
    try { const q = new URLSearchParams(location.search).get('lang'); if (q === 'fr' || q === 'en' || q === 'es') return q; } catch {}
    try {
      const saved = localStorage.getItem(KEY);
      if (saved === 'fr' || saved === 'en' || saved === 'es') return saved;
    } catch {}
    const nav = (navigator.language || '').toLowerCase();
    if (nav.startsWith('fr')) return 'fr';
    if (nav.startsWith('es')) return 'es';
    return 'en';
  }

  set(lang: Lang): void {
    try { localStorage.setItem(KEY, lang); } catch {}
    document.documentElement.lang = lang;
    this.resultCache.clear();
    this.lang$.next(lang);
  }

  /** Traduit un libellé anglais vers la langue active (FR/ES) ; EN = tel quel. */
  t(text: string | null | undefined): string {
    if (text == null) return '';
    const s = String(text);
    if (this.lang === 'en') return s;
    const cacheKey = this.lang + '\0' + s;
    const cached = this.resultCache.get(cacheKey);
    if (cached !== undefined) return cached;
    if (!this.dictCache[this.lang]) {
      this.dictCache[this.lang] = this.lang === 'es'
        ? { ...DESCRIPTIONS_ES, ...ES, ...ES_API, ...RECIPE_TITLES_ES, ...INGREDIENTS_ES, ...RECIPE_STEPS_ES }
        : { ...DESCRIPTIONS_FR, ...FR, ...FR_API, ...RECIPE_TITLES_FR, ...INGREDIENTS_FR, ...RECIPE_STEPS_FR };
    }
    const dict = this.dictCache[this.lang]!;
    const trimmed = s.trim().replace(/\s+/g, ' ');
    const titleCaseKey = trimmed.toLowerCase().replace(/(^|\s)(\S)/g, (_m, space, letter) => space + letter.toUpperCase());
    const result = dict[trimmed] || dict[titleCaseKey] || this.countryName(trimmed)
      || (this.lang === 'es' ? this.patternsEs(s) : this.patterns(s));
    if (this.resultCache.size > 4000) this.resultCache.clear();
    this.resultCache.set(cacheKey, result);
    return result;
  }

  /** Date dans la langue active (commentaires), ex. 21 déc. 2026 / Dec 21, 2026 / 21 dic 2026. */
  formatDate(value: string | null | undefined): string {
    if (!value) return '';
    const d = new Date(value);
    if (isNaN(d.getTime())) return String(value);
    try { return new Intl.DateTimeFormat(this.lang, { dateStyle: 'medium' }).format(d); }
    catch { return d.toLocaleDateString(); }
  }

  private countryName(name: string): string | null {
    // Table nom anglais -> code ISO construite une fois via Intl
    // (aucune librairie pays dans le bundle).
    if (!this.countryCodes) {
      this.countryCodes = new Map();
      try {
        const en = new Intl.DisplayNames(['en'], { type: 'region' });
        for (let a = 65; a < 91; a++) for (let b = 65; b < 91; b++) {
          const code = String.fromCharCode(a, b);
          if (code === 'UN' || code === 'EU' || code === 'ZZ') continue;
          try {
            const label = en.of(code);
            if (label && label !== code && !/unknown/i.test(label) && !this.countryCodes.has(label)) {
              this.countryCodes.set(label, code);
            }
          } catch { /* code non attribué */ }
        }
      } catch { /* DisplayNames indisponible : pas de traduction pays */ }
    }
    const code = this.countryCodes.get(name);
    if (!code) return null;
    try {
      return new Intl.DisplayNames([this.lang], { type: 'region' }).of(code) || null;
    } catch { return null; }
  }

  private patterns(s: string): string {
    let out = s
      .replace(/\bTo taste\b/g, 'Au goût').replace(/\bFor serving\b/g, 'Pour servir')
      .replace(/\bFor garnish\b/g, 'Pour décorer').replace(/\bFor drizzling\b/g, 'Pour arroser')
      .replace(/\bFor frying\b/g, 'Pour la friture').replace(/\bFor filling\b/g, 'Pour la garniture')
      .replace(/\bFor decorating\b/g, 'Pour décorer').replace(/\bFor dipping\b/g, 'Pour tremper')
      .replace(/\bAs desired\b/g, 'Selon le goût').replace(/\bA handful\b/g, 'Une poignée')
      .replace(/\btablespoons?\b/gi, 'c. à soupe').replace(/\bteaspoons?\b/gi, 'c. à café')
      .replace(/\bcups?\b/gi, 'tasse(s)').replace(/\bgrams?\b/gi, 'g').replace(/\bgr\b/gi, 'g')
      .replace(/, minced\b/g, ', haché').replace(/, finely chopped\b/g, ', finement haché')
      .replace(/, chopped\b/g, ', haché').replace(/, diced\b/g, ', en dés')
      .replace(/, crumbled\b/g, ', émietté').replace(/, grated\b/g, ', râpé')
      .replace(/\(softened\)/g, '(ramolli)').replace(/\(melted\)/g, '(fondu)')
      .replace(/\(cooked and seasoned\)/g, '(cuit et assaisonné)')
      .replace(/\(store-bought or homemade\)/g, '(du commerce ou maison)')
      .replace(/, store-bought or homemade\b/g, ', du commerce ou maison')
      .replace(/\(beaten, for egg wash\)/g, '(battu, pour dorer)')
      .replace(/\bsmall head\b/g, 'petite tête').replace(/\b1-inch piece\b/g, 'morceau de 2,5 cm')
      .replace(/(\d+)\s*minutes?\b/gi, '$1 min')
      .replace(/(\d+)\s*hours?\b/gi, '$1 h')
      .replace(/\(no cooking required\)/gi, '(sans cuisson)')
      .replace(/\bOnline\b/g, 'En ligne')
      .replace(/\bOffline\b/g, 'Hors ligne')
      .replace(/Example version example — same dish, (.+?)'s version\./g, 'Version d’exemple — même plat, la version de $1.')
      .replace(/Example profile/g, 'Profil d’exemple')
      .replace(/shared recipes/g, 'recettes partagées')
      .replace(/shared recipe\b/g, 'recette partagée')
      .replace(/(\d+) recipes?\b/g, '$1 recettes')
      .replace(/Request sent/g, 'Demande envoyée')
      .replace(/waiting for approval/g, 'en attente d’approbation')
      .replace(/, request sent/g, ', demande envoyée')
      .replace(/^Send this recipe to (.+), (Online|Offline)$/, (_m, n, st) => 'Envoyer cette recette à ' + n + ', ' + (st === 'Online' ? 'en ligne' : 'hors ligne'))
      .replace(/^(.+), (Online|Offline)(, demande envoyée)?$/, (_m, n, st, r) => n + ', ' + (st === 'Online' ? 'en ligne' : 'hors ligne') + (r || ''))
      .replace(/^Comment on (.+)$/, 'Commenter $1')
      .replace(/^Add to my list: (.+)$/, 'Ajouter à ma liste : $1')
      .replace(/^Remove from my list: (.+)$/, 'Retirer de ma liste : $1')
      .replace(/Recipe attached/g, 'Recette jointe')
      .replace(/with ([A-ZÀ-Ÿ][\wÀ-ÿ' -]*)$/, 'avec $1');
    // Phrases dynamiques fréquentes avec nom de profil
    out = out
      .replace(/^Connect with (.+)$/, 'Se connecter avec $1')
      .replace(/^Message (.+)$/, 'Message à $1')
      .replace(/^Go to (.+)'s profile to connect$/, 'Aller sur le profil de $1 pour se connecter')
      .replace(/^Connection request sent — waiting for (.+) to approve\.$/, 'Demande de connexion envoyée — en attente de l’approbation de $1.')
      .replace(/^Request sent — waiting for (.+) to approve\.$/, 'Demande envoyée — en attente de l’approbation de $1.')
      .replace(/^✓ Request sent to (.+) — waiting for approval\.$/, '✓ Demande envoyée à $1 — en attente d’approbation.')
      .replace(/^Step 2 — Send to (.+)\.$/, 'Étape 2 — Envoyer à $1.')
      .replace(/^Send connection request to (.+) with this recipe$/, 'Envoyer la demande de connexion à $1 avec cette recette')
      .replace(/^(.+) receives your connection request, with this recipe attached\.$/, '$1 reçoit ta demande de connexion, avec cette recette jointe.')
      .replace(/^If (.+) approves, your discussion opens and the recipe is sent in the thread\.$/, 'Si $1 approuve, votre discussion s’ouvre et la recette est envoyée dans le fil.')
      .replace(/^If (.+) refuses, nothing is sent\.$/, 'Si $1 refuse, rien n’est envoyé.')
      .replace(/^If (.+) approves, this recipe will be sent in your discussion\. If (.+) refuses, nothing is sent\.$/, 'Si $1 approuve, cette recette sera envoyée dans votre discussion. Si $2 refuse, rien n’est envoyé.')
      .replace(/^You already sent (.+) a connection request\. This will attach the recipe to that request\.$/, 'Tu as déjà envoyé une demande de connexion à $1. La recette sera jointe à cette demande.')
      .replace(/^Recipe attached to your request to (.+):$/, 'Recette jointe à ta demande à $1 :')
      .replace(/^🔒 Private discussion and sending recipes unlock only after (.+) approves your connection request\.$/, '🔒 La discussion privée et l’envoi de recettes se débloquent seulement après l’approbation de ta demande par $1.')
      .replace(/^🔒 To talk with (.+)$/, '🔒 Pour parler avec $1')
      .replace(/^No recipe from (.+) in this browser yet\.$/, 'Pas encore de recette de $1.')
      .replace(/^Hello, Chef! (.+) Welcome to Chefs’ Compass\. Explore flavors and inspiration at your fingertips$/, 'Bonjour, Chef ! $1 Bienvenue sur Chefs’ Compass. Explore les saveurs et l’inspiration du bout des doigts')
      .replace(/^Comments \((\d+)\)$/, 'Commentaires ($1)')
      .replace(/^Country: (.+)$/, (_m, c) => 'Pays : ' + this.t(c))
      .replace(/^by (.+)$/, 'par $1')
      .replace(/^Attach this recipe to my request to (.+)$/, 'Joindre cette recette à ma demande à $1')
      .replace(/^✓ "(.+)" is saved on this device\. Opening your recipe…$/, '✓ « $1 » est enregistrée sur cet appareil. Ouverture de ta recette…')
      .replace(/^✓ "(.+)" is updated on this device\. Opening your recipe…$/, '✓ « $1 » est modifiée sur cet appareil. Ouverture de ta recette…')
      .replace(/ · with (.+)$/, ' · avec $1')
      .replace(/^Add cancelled — you are back on Home\.$/, 'Ajout annulé, tu es de retour sur l’Accueil.')
      .replace(/^Add cancelled — you are back on Community\.$/, 'Ajout annulé, tu es de retour sur la Communauté.')
      .replace(/^Add cancelled — you are back on Favourites\.$/, 'Ajout annulé, tu es de retour sur les Favoris.')
      .replace(/^Add cancelled — you are back on All Recipes\.$/, 'Ajout annulé, tu es de retour sur Toutes les recettes.')
      .replace(/^Add cancelled — you are back on the profile page\.$/, 'Ajout annulé, tu es de retour sur le profil.')
      .replace(/^Add cancelled — you are back on the recipe page\.$/, 'Ajout annulé, tu es de retour sur la recette.')
      .replace(/^✓ "(.+)" is published\. Opening your recipes…$/, '✓ « $1 » est publiée. Ouverture de Mes recettes…')
      .replace(/^✓ "(.+)" is updated\. Opening your recipes…$/, '✓ « $1 » est modifiée. Ouverture de Mes recettes…')
      .replace(/^✓ "(.+)" is updated and waiting for photo approval before publishing again\. Opening your recipes…$/, '✓ « $1 » est modifiée et attend la validation de la photo avant republication. Ouverture de Mes recettes…')
      .replace(/^✓ "(.+)" was received and is waiting for photo approval before publishing\. Opening your recipes…$/, '✓ « $1 » a été reçue et attend la validation de la photo avant publication. Ouverture de Mes recettes…')
      .replace(/^✓ "(.+)" is saved on this device only because the connection failed\. Opening your recipe…$/, '✓ « $1 » est enregistrée sur cet appareil seulement, car la connexion a échoué. Ouverture de ta recette…')
      .replace(/ · you$/, ' · toi');
    return out;
  }

  private patternsEs(s: string): string {
    let out = s
      .replace(/\bTo taste\b/g, 'Al gusto').replace(/\bFor serving\b/g, 'Para servir')
      .replace(/\bFor garnish\b/g, 'Para decorar').replace(/\bFor drizzling\b/g, 'Para rociar')
      .replace(/\bFor frying\b/g, 'Para freír').replace(/\bFor filling\b/g, 'Para el relleno')
      .replace(/\bFor decorating\b/g, 'Para decorar').replace(/\bFor dipping\b/g, 'Para mojar')
      .replace(/\bAs desired\b/g, 'Al gusto').replace(/\bA handful\b/g, 'Un puñado')
      .replace(/\btablespoons?\b/gi, 'cucharadas').replace(/\bteaspoons?\b/gi, 'cucharaditas')
      .replace(/\bcups?\b/gi, 'taza(s)').replace(/\bgrams?\b/gi, 'g').replace(/\bgr\b/gi, 'g')
      .replace(/, minced\b/g, ', picado').replace(/, finely chopped\b/g, ', finamente picado')
      .replace(/, chopped\b/g, ', picado').replace(/, diced\b/g, ', en dados')
      .replace(/, crumbled\b/g, ', desmenuzado').replace(/, grated\b/g, ', rallado')
      .replace(/\(softened\)/g, '(ablandado)').replace(/\(melted\)/g, '(derretido)')
      .replace(/\(cooked and seasoned\)/g, '(cocido y sazonado)')
      .replace(/\(store-bought or homemade\)/g, '(comprado o casero)')
      .replace(/, store-bought or homemade\b/g, ', comprado o casero')
      .replace(/\(beaten, for egg wash\)/g, '(batido, para pincelar)')
      .replace(/\bsmall head\b/g, 'cabeza pequeña').replace(/\b1-inch piece\b/g, 'trozo de 2,5 cm')
      .replace(/(\d+)\s*minutes?\b/gi, '$1 min')
      .replace(/(\d+)\s*hours?\b/gi, '$1 h')
      .replace(/\(no cooking required\)/gi, '(sin cocción)')
      .replace(/\bOnline\b/g, 'En línea')
      .replace(/\bOffline\b/g, 'Desconectado')
      .replace(/Example version example — same dish, (.+?)'s version\./g, 'Versión de ejemplo — mismo plato, la versión de $1.')
      .replace(/Example profile/g, 'Perfil de ejemplo')
      .replace(/shared recipes/g, 'recetas compartidas')
      .replace(/shared recipe\b/g, 'receta compartida')
      .replace(/(\d+) recipes?\b/g, '$1 recetas')
      .replace(/Request sent/g, 'Solicitud enviada')
      .replace(/waiting for approval/g, 'esperando aprobación')
      .replace(/, request sent/g, ', solicitud enviada')
      .replace(/^Send this recipe to (.+), (Online|Offline)$/, (_m, n, st) => 'Enviar esta receta a ' + n + ', ' + (st === 'Online' ? 'en línea' : 'desconectado'))
      .replace(/^(.+), (Online|Offline)(, solicitud enviada)?$/, (_m, n, st, r) => n + ', ' + (st === 'Online' ? 'en línea' : 'desconectado') + (r || ''))
      .replace(/^Comment on (.+)$/, 'Comentar $1')
      .replace(/^Add to my list: (.+)$/, 'Añadir a mi lista: $1')
      .replace(/^Remove from my list: (.+)$/, 'Quitar de mi lista: $1')
      .replace(/Recipe attached/g, 'Receta adjunta')
      .replace(/with ([A-ZÀ-Ÿ][\wÀ-ÿ' -]*)$/, 'con $1');
    out = out
      .replace(/^Connect with (.+)$/, 'Conectarse con $1')
      .replace(/^Message (.+)$/, 'Mensaje a $1')
      .replace(/^Go to (.+)'s profile to connect$/, 'Ir al perfil de $1 para conectarse')
      .replace(/^Connection request sent — waiting for (.+) to approve\.$/, 'Solicitud de conexión enviada — esperando que $1 apruebe.')
      .replace(/^Request sent — waiting for (.+) to approve\.$/, 'Solicitud enviada — esperando que $1 apruebe.')
      .replace(/^✓ Request sent to (.+) — waiting for approval\.$/, '✓ Solicitud enviada a $1 — esperando aprobación.')
      .replace(/^Step 2 — Send to (.+)\.$/, 'Paso 2 — Enviar a $1.')
      .replace(/^Send connection request to (.+) with this recipe$/, 'Enviar la solicitud de conexión a $1 con esta receta')
      .replace(/^(.+) receives your connection request, with this recipe attached\.$/, '$1 recibe tu solicitud de conexión, con esta receta adjunta.')
      .replace(/^If (.+) approves, your discussion opens and the recipe is sent in the thread\.$/, 'Si $1 aprueba, se abre su discusión y la receta se envía en el hilo.')
      .replace(/^If (.+) refuses, nothing is sent\.$/, 'Si $1 rechaza, no se envía nada.')
      .replace(/^If (.+) approves, this recipe will be sent in your discussion\. If (.+) refuses, nothing is sent\.$/, 'Si $1 aprueba, esta receta se enviará en su discusión. Si $2 rechaza, no se envía nada.')
      .replace(/^You already sent (.+) a connection request\. This will attach the recipe to that request\.$/, 'Ya enviaste una solicitud de conexión a $1. La receta se adjuntará a esa solicitud.')
      .replace(/^Recipe attached to your request to (.+):$/, 'Receta adjunta a tu solicitud a $1:')
      .replace(/^🔒 Private discussion and sending recipes unlock only after (.+) approves your connection request\.$/, '🔒 La discusión privada y el envío de recetas se desbloquean solo después de que $1 apruebe tu solicitud de conexión.')
      .replace(/^🔒 To talk with (.+)$/, '🔒 Para hablar con $1')
      .replace(/^No recipe from (.+) in this browser yet\.$/, 'Aún no hay recetas de $1.')
      .replace(/^Hello, Chef! (.+) Welcome to Chefs’ Compass\. Explore flavors and inspiration at your fingertips$/, '¡Hola, Chef! $1 Bienvenido a Chefs’ Compass. Explora sabores e inspiración al alcance de tu mano')
      .replace(/^Comments \((\d+)\)$/, 'Comentarios ($1)')
      .replace(/^Country: (.+)$/, (_m, c) => 'País: ' + this.t(c))
      .replace(/^by (.+)$/, 'por $1')
      .replace(/^Attach this recipe to my request to (.+)$/, 'Adjuntar esta receta a mi solicitud a $1')
      .replace(/^✓ "(.+)" is saved on this device\. Opening your recipe…$/, '✓ «$1» se guardó en este dispositivo. Abriendo tu receta…')
      .replace(/^✓ "(.+)" is updated on this device\. Opening your recipe…$/, '✓ «$1» se actualizó en este dispositivo. Abriendo tu receta…')
      .replace(/ · with (.+)$/, ' · con $1')
      .replace(/^Add cancelled — you are back on Home\.$/, 'Añadido cancelado, estás de vuelta en Inicio.')
      .replace(/^Add cancelled — you are back on Community\.$/, 'Añadido cancelado, estás de vuelta en la Comunidad.')
      .replace(/^Add cancelled — you are back on Favourites\.$/, 'Añadido cancelado, estás de vuelta en Favoritos.')
      .replace(/^Add cancelled — you are back on All Recipes\.$/, 'Añadido cancelado, estás de vuelta en Todas las recetas.')
      .replace(/^Add cancelled — you are back on the profile page\.$/, 'Añadido cancelado, estás de vuelta en el perfil.')
      .replace(/^Add cancelled — you are back on the recipe page\.$/, 'Añadido cancelado, estás de vuelta en la receta.')
      .replace(/^✓ "(.+)" is published\. Opening your recipes…$/, '✓ «$1» se publicó. Abriendo Mis recetas…')
      .replace(/^✓ "(.+)" is updated\. Opening your recipes…$/, '✓ «$1» se actualizó. Abriendo Mis recetas…')
      .replace(/^✓ "(.+)" is updated and waiting for photo approval before publishing again\. Opening your recipes…$/, '✓ «$1» se actualizó y espera la aprobación de la foto antes de volver a publicarse. Abriendo Mis recetas…')
      .replace(/^✓ "(.+)" was received and is waiting for photo approval before publishing\. Opening your recipes…$/, '✓ «$1» se recibió y espera la aprobación de la foto antes de publicarse. Abriendo Mis recetas…')
      .replace(/^✓ "(.+)" is saved on this device only because the connection failed\. Opening your recipe…$/, '✓ «$1» se guardó solo en este dispositivo porque falló la conexión. Abriendo tu receta…')
      .replace(/ · you$/, ' · tú');
    return out;
  }
}
