# Chefs’ Compass

Site de recettes et de communauté cuisine, en français, anglais et espagnol.
On peut voir 50 recettes, filtrer par pays, allergènes, régime, temps ou
budget, garder ses favoris, ajouter une recette et discuter avec les membres.

**Site en ligne : https://chef-compass.fr/**

Le nom visible est **Chefs’ Compass** (plusieurs chefs, apostrophe après le
s). Le domaine, les adresses des pages et les noms dans le code gardent
l'ancien nom technique : on ne les change pas, sinon les liens cassent.

## Les 3 parties du projet

| Partie | Rôle | Outil | Hébergement gratuit |
| --- | --- | --- | --- |
| Le site (front) | Ce que voit l'utilisateur | Angular 15, TypeScript, SCSS | Firebase Hosting |
| L'API (back) | Comptes, recettes, messages, règles | Node.js dans `backend/` | Render |
| La base de données | Garder les données pour de vrai | PostgreSQL | Neon |

Les e-mails partent avec Resend. Le projet Spring Boot vit dans un autre
dépôt : l'API utilisée ici est le back Node de `backend/`.

## Démarrer sur son ordinateur

Il faut Node.js 18 ou plus, et npm.

```bash
npm install
npm start
# le site : http://localhost:4200/

cd backend
npm install
npm start
# l'API : http://localhost:3000/health
```

Sans réglage spécial, l'API garde les données en mémoire : elles partent au
redémarrage. C'est fait exprès pour essayer sans secret. Pour garder les
données, il faut une base PostgreSQL (voir `backend/README.md`).

Attention : créer un compte demande de confirmer son e-mail. Sans e-mail
configuré, l'inscription est refusée proprement, pour tout le monde.

## Tester et construire

```bash
npm run build          # construit le site de production dans dist/
cd backend && npm test # tests de l'API, sans vrai service externe
```

## Où est quoi

```text
src/app/pages/       les écrans : accueil, recettes, communauté, profil, admin
src/app/component/   les morceaux réutilisés : barre du haut, cartes, fenêtres
src/app/services/    la logique : API, recettes, langues FR/EN/ES, présence
src/app/models/      les types de données partagés
src/styles/          les styles globaux, en fichiers rangés par sujet
src/environments/    les réglages publics du site (aucun secret)
backend/             l'API Node, un fichier par sujet (voir tableau dessous)
docs/                notes sur le projet
```

| Fichier du back | Son rôle, en mots simples |
| --- | --- |
| `backend/server.js` | Les adresses de l'API et les règles du site |
| `backend/db.js` | Sauvegarder dans PostgreSQL, ou en mémoire si pas de base |
| `backend/auth.js` | Envoyer les e-mails de compte, vérifier Google et reCAPTCHA |
| `backend/emails.js` | Le modèle des e-mails, en FR/EN/ES |
| `backend/email-templates.js` | Les textes d'e-mails modifiables dans l'Admin |
| `backend/site-content.js` | Les textes du site modifiables dans l'Admin |
| `backend/moderation.js` | Contrôler les photos, prévenir l'admin |
| `backend/recipe-validation.js` | Vérifier qu'une recette reçue est correcte |
| `backend/admin-recipe-bulk.js` | Modifier plusieurs recettes d'un coup, export/import JSON |
| `backend/translation.js` | Traduire une recette si un service est configuré |

## Qui peut faire quoi

- **Visiteur** : voir les recettes et les profils validés, favoris sur son
  appareil.
- **Membre** : après confirmation de l'e-mail puis validation du profil par
  l'admin. Il peut ajouter des recettes, mettre des avis, discuter.
- **Modérateur** : valider ou refuser les photos de recettes.
- **Admin** : valider les profils, gérer les membres, bannir si besoin,
  envoyer des messages et des annonces, modifier les textes du site et des
  e-mails, modifier plusieurs recettes d'un coup.

Les suppressions importantes ne se font jamais en un clic : l'admin reçoit
un e-mail, ouvre le lien, tape son mot de passe et le mot `SUPPRIMER`.
Rien n'est supprimé avant cette confirmation.

Si un membre se connecte depuis un nouvel appareil ou un nouveau
navigateur, il reçoit un e-mail d'alerte avec l'appareil, le navigateur, le
lieu approximatif si on le connaît, et la date. Le même appareil ne reçoit
pas l'alerte deux fois.

## Mettre en ligne

- Le site : construire avec `npm run build`, puis déployer `dist/` sur
  Firebase Hosting.
- L'API : Render déploie le dossier `backend/` depuis GitHub.
- Les secrets (mots de passe, clés) vivent dans les réglages de Render et
  Firebase, jamais dans le code. Voir `backend/.env.example` pour la liste
  des noms, sans valeurs.

Plus de détail : [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md),
[docs/DEVELOPPEMENT.md](docs/DEVELOPPEMENT.md),
[backend/README.md](backend/README.md).
