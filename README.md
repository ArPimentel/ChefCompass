# ChefCompass

Application web de recettes et de communauté cuisine, en français, anglais
et espagnol : parcourir 50 recettes, filtrer (pays, allergènes, régimes,
temps, budget, ingrédient), gérer ses favoris, proposer une recette,
découvrir des profils et demander un contact — avec modération des profils
et des photos avant publication.

**Site en ligne : https://chef-compass.fr/**

## Stack

| Partie | Technologie | Hébergement |
| --- | --- | --- |
| Front | Angular 15, TypeScript, RxJS, SCSS, Anime.js | Firebase Hosting (gratuit) |
| API | Node.js (http natif, aucune dépendance hormis `pg`) | Render (gratuit) |
| Base | PostgreSQL | Neon (gratuit), fallback mémoire si non configurée |
| E-mail | Resend (optionnel, configurable) | — |

Le code Spring Boot du projet vit dans un dépôt séparé
(`ChefCompass-backend`) ; l'API déployée ici est le back Node de `backend/`.

## Démarrage rapide

Prérequis : Node.js 18+ et npm.

```bash
npm install
npm start                 # front : http://localhost:4200/
cd backend && npm install && npm start   # API : http://localhost:3000/health
```

Sans variable d'environnement, l'API démarre en mémoire (données perdues au
redémarrage) et le front bascule sur ses données de démonstration étiquetées
si l'API est injoignable. Aucun secret n'est nécessaire pour essayer.

## Commandes

```bash
npm run build             # build de production (dist/)
npm run lint              # ESLint front
cd backend && npm test    # tests API (mémoire + services simulés en local)
```

## Structure du dépôt

```text
src/app/
  pages/        écrans routés (accueil, recettes, communauté, profil, admin…)
  component/    composants réutilisables (navbar, cartes, modales…)
  services/     logique métier et accès données
    api/          client HTTP de l'API (erreurs typées, fallback démo)
    recipes/      recettes, auteurs démo, images, prix estimés
    language/     i18n FR/EN/ES (service + dictionnaires translations/)
    users/ auth-user/ token/ search/ share/ …
  models/       types TypeScript partagés
  directives/ pipes/ style/ (variables et mixins SCSS)
src/styles/     styles globaux en partiels ordonnés (voir src/styles.scss)
src/environments/  configuration publique du front (aucun secret)
backend/        API Node, un fichier par responsabilité (voir ci-dessous)
docs/           architecture, développement/déploiement, notes techniques
```

| Fichier back | Rôle |
| --- | --- |
| `backend/server.js` | routes HTTP et règles métier |
| `backend/db.js` | persistance PostgreSQL ou mémoire |
| `backend/auth.js` | e-mails de compte, Google, reCAPTCHA |
| `backend/emails.js` | rendu HTML des e-mails FR/EN/ES |
| `backend/email-templates.js` | textes d'e-mails éditables dans Admin |
| `backend/site-content.js` | contenu du site éditable dans Admin |
| `backend/moderation.js` | contrôle des photos, notification admin |
| `backend/recipe-validation.js` | validation serveur des recettes |
| `backend/translation.js` | traduction recettes (fournisseur optionnel) |

Détail des flux, des rôles et des choix techniques :
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).
Installer, tester et déployer : [docs/DEVELOPPEMENT.md](docs/DEVELOPPEMENT.md).
Variables d'environnement de l'API : [backend/README.md](backend/README.md)
et [backend/.env.example](backend/.env.example).

## Rôles et modération

- **Invité** : lecture des recettes et profils approuvés, favoris locaux.
- **Utilisateur validé** : recettes, favoris du compte, avis, demandes de
  contact. Un nouveau profil reste `pending` (invisible) jusqu'à validation.
- **Modérateur** : validation des photos de recettes.
- **Admin** : validation des profils, rôles, photos, bannissement
  (7 jours par défaut), messages/annonces, e-mails et contenu du site
  éditables depuis l'écran Admin, sans passer par Git.

Les photos sont contrôlées côté front et back (format réel, taille,
dimensions) et ne sont publiées qu'après approbation manuelle ou
classification « plat » par un fournisseur IA configurable ; sans
fournisseur, elles attendent une validation manuelle.

## Conventions

Voir [CONTRIBUTING.md](CONTRIBUTING.md). En résumé : composants dans
`pages/` ou `component/`, logique dans `services/`, aucun secret commité,
textes d'interface traduits FR/EN/ES, commentaires qui expliquent le
pourquoi.
