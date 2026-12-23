# ChefCompass — site déployé sur Firebase (note GitHub Pages)

Site déployé sur Firebase : https://chef-compass-lille.web.app/ · API Render en ligne · code back-end Spring Boot séparé. Cette note concerne uniquement l'option GitHub Pages (URL envisagée : https://arpimentel.github.io/ChefCompass/).

## État vérifié le 2026-12-21

- Workflow prêt : `.github/workflows/deploy-pages.yml`
  - Node 18, `npm ci --ignore-scripts` (évite la compilation native de node-sass ; Dart Sass est déjà présent via le paquet `sass`)
  - build production avec `--base-href /ChefCompass/`
  - copie `index.html` → `404.html` pour le routing SPA
  - actions officielles configure-pages / upload-pages-artifact / deploy-pages
  - suppose la branche par défaut `main` : à vérifier avant push
- Build local NON exécuté : le contrôle de sécurité de l'environnement a bloqué l'installation/build de ce code cloné sans validation explicite. Aucun push, Pages non activé.
- De toute façon, le code actuel ne compilerait pas tel quel :
  - `src/app/services/users/users.service.ts` est vide (0 octet) alors que `UsersService` est importé par card-recipes, recipes-display, favorites, single-recipe et AddRecipes.
  - `src/app/services/recipies/recipes.service.ts` contient deux versions fusionnées : `getRecipes()` imbriqué ligne 47 dans celui ligne 44, `getRecipeById` en double (lignes 59 et 69), `loadRecipes` en double (lignes 96 et 129), `setSearchQuery` non fermé ligne 127.
  - `src/app/pages/single-recipe/single-recipe.component.ts` contient aussi deux versions fusionnées : `ngOnInit` en double (lignes 42 et 113), `deleteRecipe` non fermé ligne 105, `addComment` en double (lignes 142 et 167) et accolades surnuméraires lignes 163-173.

## Appels API qui casseront en public

- `auth-user.service.ts` : `POST http://localhost:3000/auth/login` → connexion impossible, contenu mixte bloqué par le navigateur.
- `search.service.ts` : `GET http://localhost:3000/recipes/countries|allergens|diets` → filtres de recherche et listes du formulaire vides.
- `add-recipes-services.service.ts` : `http://localhost:8080` (countries, allergens, diets, categories, POST recipes/steps/ingredients-recipe/recipesdiets/recipesallergens) → ajout de recette impossible.
- `delete-recipe.service.ts` : `DELETE http://localhost:8080/recipes/:id` → suppression impossible.
- `recipes.service.ts` : `recipesUrl = '../../assets/data/recipes.json'` puis appels `recipes.json/search?...` et `recipes.json/:slug` → 404 sur Pages ; le chemin relatif `../../` sort aussi du sous-dossier `/ChefCompass/`.

## Minimum pour une démo utilisable (à valider avant modification du repo)

1. Réparer les deux fichiers fusionnés et recréer un `UsersService` local minimal (favoris + commentaires en mémoire/localStorage, étiquetés démo).
2. Brancher `RecipesService` sur les données locales déjà présentes : `src/assets/data/recipes.json` (49 recettes) via `assets/data/recipes.json` (sans `../../`), filtrage par catégorie et recherche côté client. Normaliser les catégories : le JSON utilise Dessert/MainDish/Appetizer/Breakfast/SideDish (avec quelques variantes), le code attend Desserts/MainDishes/Appetizers/Breakfasts/SideDishes.
3. Détail recette : retrouver la recette par `recipe_name` dans le JSON local au lieu de `recipes.json/:slug`.
4. Connexion, ajout et suppression : désactiver ou étiqueter clairement « Démo — nécessite le back-end » plutôt que laisser échouer en silence. Ne pas simuler un vrai compte.
5. Bandeau discret « Démo publique — données de démonstration locales ».

## Restera non fonctionnel sans back-end

- Connexion / comptes utilisateurs réels et token JWT.
- Ajout, modification et suppression persistants de recettes.
- Commentaires et favoris partagés entre utilisateurs (au mieux locaux au navigateur en démo).
- Filtres pays/allergènes/régimes servis par l'API (remplaçables par des listes locales dérivées du JSON).

## Fichiers à pousser après validation du build

- `.github/workflows/deploy-pages.yml`
- Les correctifs des fichiers ci-dessus (recipes.service.ts, single-recipe.component.ts, users.service.ts, services auth/search/add/delete en mode démo étiqueté)
- Puis activer Settings → Pages → Source : GitHub Actions dans le repo ChefCompass.
