// Internationalisation FR/EN/ES : la clé de traduction est le libellé
// anglais source, les dictionnaires sont dans translations/. Le service
// synchronise aussi <html lang> pour empêcher le navigateur de
// retraduire la page par-dessus l'application.
import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import * as countriesList from 'countries-list';

export type Lang = 'fr' | 'en' | 'es';
const KEY = 'chefcompass-lang';

import { FR, FR_API, DESCRIPTIONS_FR } from './translations/fr';
import { ES, ES_API, DESCRIPTIONS_ES } from './translations/es';

@Injectable({ providedIn: 'root' })
export class LanguageService {
  lang$ = new BehaviorSubject<Lang>(this.initial());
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
    this.lang$.next(lang);
  }

  /** Traduit un libellé anglais vers la langue active (FR/ES) ; EN = tel quel. */
  t(text: string | null | undefined): string {
    if (text == null) return '';
    const s = String(text);
    if (this.lang === 'en') return s;
    const dict = this.lang === 'es' ? { ...ES, ...ES_API } : { ...FR, ...FR_API };
    const descriptions = this.lang === 'es' ? DESCRIPTIONS_ES : DESCRIPTIONS_FR;
    const trimmed = s.trim().replace(/\s+/g, ' ');
    if (dict[trimmed]) return dict[trimmed];
    if (descriptions[trimmed]) return descriptions[trimmed];
    const country = this.countryName(trimmed);
    if (country) return country;
    return this.lang === 'es' ? this.patternsEs(s) : this.patterns(s);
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
    const entry = Object.entries((countriesList as any).countries || {})
      .find(([, c]: any) => c.name === name);
    if (!entry) return null;
    try {
      return new Intl.DisplayNames([this.lang], { type: 'region' }).of(entry[0]) || null;
    } catch { return null; }
  }

  private patterns(s: string): string {
    let out = s
      .replace(/(\d+)\s*minutes?\b/gi, '$1 min')
      .replace(/(\d+)\s*hours?\b/gi, '$1 h')
      .replace(/\(no cooking required\)/gi, '(sans cuisson)')
      .replace(/\bOnline\b/g, 'En ligne')
      .replace(/\bOffline\b/g, 'Hors ligne')
      .replace(/Demo version example — same dish, (.+?)'s version\./g, 'Version démo d’exemple — même plat, la version de $1.')
      .replace(/Demo profile/g, 'Profil démo')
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
      .replace(/^If (.+) approves, your conversation opens and the recipe is sent in the thread\.$/, 'Si $1 approuve, votre conversation s’ouvre et la recette est envoyée dans le fil.')
      .replace(/^If (.+) refuses, nothing is sent\.$/, 'Si $1 refuse, rien n’est envoyé.')
      .replace(/^If (.+) approves, this recipe will be sent in your conversation\. If (.+) refuses, nothing is sent\.$/, 'Si $1 approuve, cette recette sera envoyée dans votre conversation. Si $2 refuse, rien n’est envoyé.')
      .replace(/^You already sent (.+) a connection request\. This will attach the recipe to that request\.$/, 'Tu as déjà envoyé une demande de connexion à $1. La recette sera jointe à cette demande.')
      .replace(/^Recipe attached to your request to (.+):$/, 'Recette jointe à ta demande à $1 :')
      .replace(/^🔒 Private conversation and sending recipes unlock only after (.+) approves your connection request\.$/, '🔒 La conversation privée et l’envoi de recettes se débloquent seulement après l’approbation de ta demande par $1.')
      .replace(/^🔒 To talk with (.+)$/, '🔒 Pour parler avec $1')
      .replace(/^Demo preview: this request is simulated in this browser\. The real approval and private conversation will come with the back-end and user accounts\. Nothing has been sent to (.+) yet\.$/, 'Aperçu démo : cette demande est simulée dans ce navigateur. La vraie approbation et la conversation privée arriveront avec le back-end et les comptes utilisateurs. Rien n’a encore été envoyé à $1.')
      .replace(/^Demo: simulated in this browser only — nothing has really been sent to (.+) yet\. Real approval and conversation will come with accounts and the back-end\.$/, 'Démo : simulé dans ce navigateur seulement — rien n’a vraiment été envoyé à $1 pour l’instant. La vraie approbation et la conversation arriveront avec les comptes et le back-end.')
      .replace(/^No recipe from (.+) in this browser yet\.$/, 'Pas encore de recette de $1 dans ce navigateur.')
      .replace(/^(.+) — example author of the demo, not a real member yet\. Real accounts will come with the back-end\.$/, '$1 — auteur d’exemple de la démo, pas encore un vrai membre. Les vrais comptes arriveront avec le back-end.')
      .replace(/^Hello, Chef! (.+) Welcome to Chef's Compass\. Explore flavors and inspiration at your fingertips$/, 'Bonjour, Chef ! $1 Bienvenue sur Chef’s Compass. Explore les saveurs et l’inspiration du bout des doigts')
      .replace(/^Comments \((\d+)\)$/, 'Commentaires ($1)')
      .replace(/^Country: (.+)$/, (_m, c) => 'Pays : ' + this.t(c))
      .replace(/^by (.+)$/, 'par $1')
      .replace(/^Attach this recipe to my request to (.+)$/, 'Joindre cette recette à ma demande à $1')
      .replace(/^✓ "(.+)" is saved in this browser\. Opening your recipe…$/, '✓ « $1 » est enregistrée dans ce navigateur. Ouverture de ta recette…')
      .replace(/^✓ "(.+)" is updated in this browser\. Opening your recipe…$/, '✓ « $1 » est modifiée dans ce navigateur. Ouverture de ta recette…')
      .replace(/ · with (.+)$/, ' · avec $1')
      .replace(/^Add cancelled — you are back on Home\.$/, 'Ajout annulé, tu es de retour sur l’Accueil.')
      .replace(/^Add cancelled — you are back on Community\.$/, 'Ajout annulé, tu es de retour sur la Communauté.')
      .replace(/^Add cancelled — you are back on Favourites\.$/, 'Ajout annulé, tu es de retour sur les Favoris.')
      .replace(/^Add cancelled — you are back on All Recipes\.$/, 'Ajout annulé, tu es de retour sur Toutes les recettes.')
      .replace(/^Add cancelled — you are back on the profile page\.$/, 'Ajout annulé, tu es de retour sur le profil.')
      .replace(/^Add cancelled — you are back on the recipe page\.$/, 'Ajout annulé, tu es de retour sur la recette.')
      .replace(/^✓ "(.+)" is published through the API\. Opening the community…$/, '✓ « $1 » est publiée via l’API. Ouverture de la communauté…')
      .replace(/^✓ "(.+)" was sent to the API and is awaiting photo moderation before publishing\.$/, '✓ « $1 » a été envoyée à l’API et attend la modération de la photo avant publication.')
      .replace(/^✓ "(.+)" is saved in this browser only \(demo fallback, API unreachable\)\. Opening your recipe…$/, '✓ « $1 » est enregistrée dans ce navigateur seulement (fallback démo, API injoignable). Ouverture de ta recette…')
      .replace(/ · you$/, ' · toi');
    return out;
  }

  private patternsEs(s: string): string {
    let out = s
      .replace(/(\d+)\s*minutes?\b/gi, '$1 min')
      .replace(/(\d+)\s*hours?\b/gi, '$1 h')
      .replace(/\(no cooking required\)/gi, '(sin cocción)')
      .replace(/\bOnline\b/g, 'En línea')
      .replace(/\bOffline\b/g, 'Desconectado')
      .replace(/Demo version example — same dish, (.+?)'s version\./g, 'Versión demo de ejemplo — mismo plato, la versión de $1.')
      .replace(/Demo profile/g, 'Perfil demo')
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
      .replace(/^If (.+) approves, your conversation opens and the recipe is sent in the thread\.$/, 'Si $1 aprueba, se abre su conversación y la receta se envía en el hilo.')
      .replace(/^If (.+) refuses, nothing is sent\.$/, 'Si $1 rechaza, no se envía nada.')
      .replace(/^If (.+) approves, this recipe will be sent in your conversation\. If (.+) refuses, nothing is sent\.$/, 'Si $1 aprueba, esta receta se enviará en su conversación. Si $2 rechaza, no se envía nada.')
      .replace(/^You already sent (.+) a connection request\. This will attach the recipe to that request\.$/, 'Ya enviaste una solicitud de conexión a $1. La receta se adjuntará a esa solicitud.')
      .replace(/^Recipe attached to your request to (.+):$/, 'Receta adjunta a tu solicitud a $1:')
      .replace(/^🔒 Private conversation and sending recipes unlock only after (.+) approves your connection request\.$/, '🔒 La conversación privada y el envío de recetas se desbloquean solo después de que $1 apruebe tu solicitud de conexión.')
      .replace(/^🔒 To talk with (.+)$/, '🔒 Para hablar con $1')
      .replace(/^Demo preview: this request is simulated in this browser\. The real approval and private conversation will come with the back-end and user accounts\. Nothing has been sent to (.+) yet\.$/, 'Vista previa demo: esta solicitud se simula en este navegador. La aprobación real y la conversación privada llegarán con el back-end y las cuentas de usuario. Aún no se ha enviado nada a $1.')
      .replace(/^Demo: simulated in this browser only — nothing has really been sent to (.+) yet\. Real approval and conversation will come with accounts and the back-end\.$/, 'Demo: simulado solo en este navegador — en realidad no se ha enviado nada a $1 todavía. La aprobación real y la conversación llegarán con las cuentas y el back-end.')
      .replace(/^No recipe from (.+) in this browser yet\.$/, 'Aún no hay recetas de $1 en este navegador.')
      .replace(/^(.+) — example author of the demo, not a real member yet\. Real accounts will come with the back-end\.$/, '$1 — autor de ejemplo de la demo, aún no es un miembro real. Las cuentas reales llegarán con el back-end.')
      .replace(/^Hello, Chef! (.+) Welcome to Chef's Compass\. Explore flavors and inspiration at your fingertips$/, '¡Hola, Chef! $1 Bienvenido a Chef’s Compass. Explora sabores e inspiración al alcance de tu mano')
      .replace(/^Comments \((\d+)\)$/, 'Comentarios ($1)')
      .replace(/^Country: (.+)$/, (_m, c) => 'País: ' + this.t(c))
      .replace(/^by (.+)$/, 'por $1')
      .replace(/^Attach this recipe to my request to (.+)$/, 'Adjuntar esta receta a mi solicitud a $1')
      .replace(/^✓ "(.+)" is saved in this browser\. Opening your recipe…$/, '✓ «$1» se guardó en este navegador. Abriendo tu receta…')
      .replace(/^✓ "(.+)" is updated in this browser\. Opening your recipe…$/, '✓ «$1» se actualizó en este navegador. Abriendo tu receta…')
      .replace(/ · with (.+)$/, ' · con $1')
      .replace(/^Add cancelled — you are back on Home\.$/, 'Añadido cancelado, estás de vuelta en Inicio.')
      .replace(/^Add cancelled — you are back on Community\.$/, 'Añadido cancelado, estás de vuelta en la Comunidad.')
      .replace(/^Add cancelled — you are back on Favourites\.$/, 'Añadido cancelado, estás de vuelta en Favoritos.')
      .replace(/^Add cancelled — you are back on All Recipes\.$/, 'Añadido cancelado, estás de vuelta en Todas las recetas.')
      .replace(/^Add cancelled — you are back on the profile page\.$/, 'Añadido cancelado, estás de vuelta en el perfil.')
      .replace(/^Add cancelled — you are back on the recipe page\.$/, 'Añadido cancelado, estás de vuelta en la receta.')
      .replace(/^✓ "(.+)" is published through the API\. Opening the community…$/, '✓ «$1» se publicó a través de la API. Abriendo la comunidad…')
      .replace(/^✓ "(.+)" was sent to the API and is awaiting photo moderation before publishing\.$/, '✓ «$1» se envió a la API y espera la moderación de la foto antes de publicarse.')
      .replace(/^✓ "(.+)" is saved in this browser only \(demo fallback, API unreachable\)\. Opening your recipe…$/, '✓ «$1» se guardó solo en este navegador (alternativa demo, API no disponible). Abriendo tu receta…')
      .replace(/ · you$/, ' · tú');
    return out;
  }
}
