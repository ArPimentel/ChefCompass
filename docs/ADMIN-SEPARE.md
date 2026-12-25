# Panneau admin séparé — chefcompass.fr

Décision Arturo (2026-12-25) : réutiliser le domaine libéré
`chefcompass.fr` (sans tiret) pour l'administration, sans acheter de
nouveau domaine. Le site public reste `chef-compass.fr`.

## Architecture (même dépôt, deux apps Angular, même API)

- Site public : `src/` (projet `angular-template`), inchangé.
- Admin : `projects/admin/` (projet `admin`, port dev 4201).
  Coquille de connexion + réutilisation telle quelle de la page
  existante `src/app/pages/admin` (membres, recettes, modération,
  réglages bannières/e-mails/sécurité/maintenance).
- Même API Render (`environment.apiBaseUrl`), aucune base séparée.
- La session est par domaine (localStorage) : connexion e-mail +
  mot de passe du compte admin directement sur chefcompass.fr.
  Rôle admin ou modérateur approuvé exigé, sinon accès refusé.
  Le serveur revérifie le rôle sur chaque route `/admin/*`.
- `noindex, nofollow` (meta + robots.txt + en-tête X-Robots-Tag),
  pas de service worker, pas de PWA.
- CORS API : `https://chefcompass.fr` et `https://www.chefcompass.fr`
  ajoutés dans `backend/server.js` (à redéployer via Render).
  Penser aussi au CORS Spring avant la bascule Spring Boot.

## Commandes

- Dev admin : `npm run start:admin` (http://localhost:4201)
- Build admin : `npm run build:admin` -> `dist/admin`
- Build public inchangé : `npm run build` -> `dist/angular-template`

## Mise en ligne (à faire dans le navigateur, comptes d'Arturo)

1. Appliquer ce lot sur le `main` GitHub actuel (PR + CI verte),
   sans écraser les correctifs récents du site public/mobile.
2. Render : le push redéploie l'API (CORS chefcompass.fr).
3. Firebase (projet `chefcompass-58139`, compte
   pimentel.arturo@gmail.com) : créer le site Hosting
   `chef-compass-admin`, puis
   `firebase deploy --only hosting:chef-compass-admin`
   (l'entrée est déjà dans `firebase.json`, le site public
   `chef-compass-lille` n'est pas touché).
4. Firebase Hosting > chef-compass-admin > domaine personnalisé :
   `chefcompass.fr` (+ `www` en redirection), puis créer chez
   Squarespace (registrar du domaine) les enregistrements DNS
   exacts affichés par Firebase. Attendre le certificat SSL.
5. Tester : connexion admin sur https://chefcompass.fr,
   compte non-admin refusé, membres/recettes/modération/réglages,
   et site public + mobile inchangés.
6. Seulement après validation d'Arturo : retirer le lien/route
   `/admin` du site public. En attendant, les deux coexistent.
