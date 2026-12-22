# ChefCompass — front-end

Application web de découverte de recettes : parcourir les recettes, ouvrir le
détail d'une recette, gérer ses favoris et proposer une nouvelle recette via
un formulaire. Projet d'apprentissage réalisé en équipe.

## Démo en ligne

**https://arpimentel.github.io/ChefCompass/**

Démo publique hébergée sur GitHub Pages : les 49 recettes de démonstration
sont servies localement (`src/assets/data/recipes.json`), la recherche et les
filtres (pays, allergènes, régimes) fonctionnent côté client, et les favoris
et commentaires sont stockés dans le navigateur du visiteur. La connexion,
l'ajout et la suppression de recettes nécessitent le back-end et sont
désactivés dans la démo.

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

## Animation d’introduction

L’animation d’introduction utilise **Anime.js** avec un **SVG** : les lettres
sont des chemins SVG dont le contour se dessine progressivement à l’écran.

Voir le résumé simplifié : [docs/animation-introduction.md](docs/animation-introduction.md)

## État du projet

Prototype d'apprentissage, pas une application de production :

- Version démo sans back-end : aucun appel `localhost`, données locales.
  Ce dépôt public est la démo front-end ; il n'est pas branché sur une API.
- Le vrai couple full-stack du projet (front Angular + back-end Spring Boot)
  se trouve dans les dépôts privés `FrontDeVopsSpring` et
  `BackDeVopsSpring`. Ils ne sont pas encore publics : un portage local est
  préparé, et leur nettoyage puis leur publication propre sont en cours.
  Tant que ce travail n'est pas terminé, aucun lien public vers le back-end
  n'est fourni ici.
- `ChefCompassBack` est un ancien squelette incomplet : ce n'est pas le
  back-end actuel du projet et il ne doit pas servir de référence.
- Il subsiste des doublons d'anciens composants à la racine de `src/app/`
  (en plus de `component/` et `pages/`) ; ils n'ont pas été déplacés pour ne
  pas casser les imports. Leur suppression fait partie du nettoyage à venir.
