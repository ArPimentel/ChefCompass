# ChefCompass — Référencement gratuit, PWA, puis stores

Objectif : faire connaître ChefCompass sans dépenser 1 €, prouver la traction,
puis seulement payer les stores. Domaine canonique unique :
https://chef-compass-lille.web.app/ (Firebase Spark, 0 €).

## 1. Fait le 23 décembre 2026 (déployé, vérifié en ligne)

- `src/index.html` : titre/description uniques FR, canonical, hreflang
  fr/en/es + x-default (`?lang=`), Open Graph + Twitter Card (image hero),
  JSON-LD WebSite (SearchAction) + Organization, noscript trilingue.
- `src/robots.txt` : tout public sauf /admin, /mon-profil, /favourites,
  /add-recipe, /logout ; pointe le sitemap.
- `src/sitemap.xml` : 53 URLs (accueil, recettes, communauté, à propos +
  49 recettes uniques), hreflang par URL. Régénérer :
  `node tools/generate-sitemap.mjs` quand les recettes changent.
- `SeoService` : titre/description/OG/canonical par page ; fiche recette =
  JSON-LD schema.org/Recipe (ingrédients, étapes, temps ISO, portions,
  catégorie, cuisine, auteur). Aucune note inventée (pas d'aggregateRating
  tant qu'il n'y a pas de vrais avis publics).
- PWA installable : `manifest.webmanifest` (icônes 192/512, raccourcis
  Recettes/Communauté/Ajouter), `sw.js` (réseau d'abord pour les pages,
  cache assets, repli hors-ligne, API jamais cachée), theme-color,
  apple-touch-icon. Android : « Installer l'application » dans Chrome.
  iPhone : Partager → « Sur l'écran d'accueil ».

Limite honnête : SPA Angular sans pré-rendu. Google exécute le JS et lira
titres/JSON-LD dynamiques, mais plus lentement et moins sûrement qu'un HTML
pré-rendu. Étape suivante si traction : pré-rendu des fiches recettes
(Angular Universal/SSG) ou pages statiques générées depuis l'API — gratuit
sur Firebase, mais chantier à part. Ne pas promettre la 1re page Google.

## 2. À faire par Arturo (gratuit, ~20 min, comptes à son nom)

1. Google Search Console (search.google.com/search-console) : ajouter la
   propriété préfixe d'URL `https://chef-compass-lille.web.app/`, vérifier
   par balise HTML (me donner le code, je l'ajoute) ou fichier, puis
   Sitemaps → soumettre `sitemap.xml`. Demander l'indexation de l'accueil
   et de 5 recettes phares (arepa, tiramisu, moules-frites…).
2. Bing Webmaster Tools (bing.com/webmasters) : importer depuis Search
   Console en 1 clic, soumettre le même sitemap (couvre aussi DuckDuckGo/
   Yahoo via Bing).
3. Google Business Profile : seulement si adresse/activité locale réelle
   à Lille — ne pas inventer d'établissement.
4. Mesure sans tracking payant : Search Console (requêtes, impressions,
   clics) + statistiques Firebase Hosting. Pas d'analytics tiers sans
   décision explicite (RGPD/consentement).

## 3. Contenu qui attire (gratuit, régulier)

- Chaque recette = une page cherchable : titres FR/EN/ES natifs déjà en
  place ; ajouter au fil de l'eau des recettes « longue traîne »
  (ex. « arepa venezolana receta fácil », « moules frites maison »)
  plutôt que des plats génériques ultra-concurrentiels.
- 1 recette mise en avant / semaine sur les réseaux existants
  (TikTok @arturo.dev.lille, Instagram, LinkedIn) avec lien direct fiche
  recette + `?lang=` adapté ; vidéo courte navigation réelle, sa voix.
- Partage intégré : boutons partage fiche recette déjà là ; OG fait le
  reste (aperçu propre sur WhatsApp/Facebook/X).
- Backlinks gratuits : portfolio, GitHub (README + site du dépôt),
  LinkedIn (projets/sélection), signature e-mail. Aucun achat de liens,
  aucun spam de commentaires.
- Communauté : chaque profil approuvé et chaque recette publiée par un
  membre = contenu frais indexable (après modération).

## 4. Critères de traction avant de payer les stores

Ne pas payer tant que ces seuils ne sont pas atteints (mesurés Search
Console + comptes réels, pas des impressions de vanité) :

- ≥ 1 000 visites/mois organiques ou sociales, 2 mois de suite ;
- ≥ 100 comptes créés avec e-mail vérifié, ≥ 30 % reviennent sous 30 jours ;
- ≥ 20 recettes publiées par des membres (pas seulement le seed) ;
- PWA installée par ≥ 50 personnes (signal d'usage répété) ;
- messagerie privée et modération stables, zéro bug bloquant connu.

En dessous : la PWA gratuite suffit, les stores n'apportent pas de trafic
à eux seuls (découverte store ≈ faible sans notoriété).

## 5. Stores, le jour où les critères sont atteints (coûts réels)

- Google Play : 25 USD une seule fois (compte développeur). Compte
  personnel récent : test fermé 12 testeurs / 14 jours avant production.
  Emballage PWA → TWA (Trusted Web Activity, Bubblewrap/PWABuilder,
  gratuit) : même code, pas de réécriture.
- Apple App Store : 99 USD/an (Apple Developer Program), Mac requis pour
  compiler (ou CI macOS). Emballage Capacitor (gratuit) autour du même
  build web ; Apple refuse les simples coquilles web sans valeur native :
  prévoir notifications, partage natif, hors-ligne renforcé.
- Année 1 les deux : ~124 USD, puis 99 USD/an. Aucun achat sans feu vert
  explicite d'Arturo ; l'exigence 0 € reste la règle jusque-là.
- Avant soumission : politique de confidentialité publique, suppression de
  compte dans l'app, captures FR/EN/ES, icône 1024, description stores
  trilingue, âge/notes de contenu.
