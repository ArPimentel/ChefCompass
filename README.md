# ChefCompass — front-end

Application web de découverte de recettes : parcourir les recettes, ouvrir le
détail d'une recette, gérer ses favoris et proposer une nouvelle recette via
un formulaire. Projet d'apprentissage réalisé en équipe.

## Stack

- Angular 15.2 (TypeScript 4.9, RxJS 7.8)
- Angular Material 15.2, ngx-bootstrap, FontAwesome, Lucide
- SCSS, ESLint + Prettier
- Tests unitaires : Jasmine / Karma

## Lancer le projet

Prérequis : Node.js et npm.

```bash
npm install
npm start        # ng serve → http://localhost:4200/
npm run build    # build de production dans dist/
npm test         # tests unitaires (Karma)
npm run lint     # ESLint
```

## Pages (routes)

| Route             | Page                              |
| ----------------- | --------------------------------- |
| `/`               | Accueil                           |
| `/recipes`        | Liste des recettes                |
| `/recipes/:name`  | Détail d'une recette              |
| `/favourites`     | Recettes favorites                |
| `/add-recipe`     | Formulaire d'ajout de recette     |
| `/about`          | À propos / équipe                 |
| `**`              | Page introuvable                  |

## Structure

```text
src/app/
  pages/       pages routées (accueil, recettes, favoris, formulaire…)
  component/   composants réutilisables (navbar, cartes recettes, modales…)
  services/    appels HTTP (recettes, recherche, utilisateurs, auth, token…)
  models/      modèles TypeScript (recette, ingrédients, catégories…)
  style/       variables et mixins SCSS partagés
```

## État du projet

Prototype d'apprentissage, pas une application de production :

- Le front attend une API locale, mais les services ne pointent pas tous sur
  la même adresse (`http://localhost:8080` pour certains,
  `http://localhost:3000` pour d'autres) : à harmoniser avant tout usage réel.
- Il subsiste des doublons d'anciens composants à la racine de `src/app/`
  (en plus de `component/` et `pages/`) ; ils n'ont pas été déplacés pour ne
  pas casser les imports.
- Le back-end compagnon est le dépôt
  [ChefCompassBack](https://github.com/ArPimentel/ChefCompassBack).
