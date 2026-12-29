# Architecture Chefs’ Compass

Vue simple pour un développeur qui découvre le projet.

## Vue d'ensemble

```text
Navigateur
  │  Angular (src/) — pages, composants, services
  ▼
Firebase Hosting ── sert le front compilé (dist/)
  │
  │  fetch JSON (services/api/api.service.ts)
  ▼
API Node (backend/server.js) sur Render
  ├── db.js                PostgreSQL Neon si DATABASE_URL, sinon mémoire
  ├── auth.js              e-mails de compte, Google, reCAPTCHA (optionnels)
  ├── emails.js            rendu HTML des e-mails FR/EN/ES
  ├── email-templates.js   textes d'e-mails éditables dans Admin
  ├── site-content.js      contenu du site éditable dans Admin
  ├── moderation.js        contrôle des photos + notification admin
  ├── recipe-validation.js validation serveur des recettes
  └── translation.js       traduction recettes (fournisseur optionnel)
```

Mon principe : **dire l'état réel**. Si l'API est injoignable ou
qu'un service (e-mail, Google, IA photo) n'est pas configuré, l'interface
le dit et bascule sur un mode démo étiqueté. Je ne simule jamais un succès.

## Front (Angular)

- `src/app/pages/` : un dossier par écran routé (voir
  `app-routing.module.ts` pour la liste des routes).
- `src/app/component/` : composants réutilisables (navbar, carte recette,
  modales, partage). Les styles d'un composant vivent dans son `.scss`.
- `src/app/services/` : toute la logique non visuelle.
  - `api/` : seul point d'appel HTTP vers le back ; erreurs typées
    (`ApiError`, statut 0 = injoignable → fallback démo).
  - `recipes/` : catalogue, filtres, prix estimés, auteurs de démo,
    choix d'image et fallback.
  - `language/` : i18n. Le service traduit un libellé anglais source vers
    FR/ES ; les dictionnaires sont des données pures dans
    `language/translations/fr.ts` et `es.ts`. Le pipe `tr` applique la
    traduction dans les templates.
  - `users/`, `auth-user/`, `token/` : session et profils.
- `src/styles.scss` ne contient que l'ordre d'import des partiels globaux
  `src/styles/` (base → desktop → mobile → correctifs finaux). Cet ordre
  est l'ordre de cascade historique : le modifier demande une vérification
  visuelle mobile et desktop.
- `src/environments/environment.ts` : configuration publique uniquement
  (URL de l'API, identifiants publics). Aucun secret côté front.

## Back (Node)

Un fichier par responsabilité (tableau complet dans le README) :
`server.js` routes et règles métier, `db.js` persistance, `auth.js`
comptes externes, `moderation.js` photos. Les textes d'e-mails et le
contenu du site sont éditables depuis l'écran Admin et persistés en base
(table `cc_settings`) ; les fichiers `email-templates.js` et
`site-content.js` ne contiennent que les valeurs par défaut et la
validation. Aucun HTML libre n'est accepté : texte brut, rendu échappé.

- Les 50 recettes de référence viennent de `src/assets/data/recipes.json`
  (seed) ; seules les modifications utilisateur sont persistées.
- Mots de passe : scrypt salé ; sessions et tokens de confirmation :
  seul le hash est stocké.
- Configuration uniquement par variables d'environnement
  (`backend/.env.example`) ; `GET /health` et `GET /auth/config` annoncent
  ce qui est réellement configuré, sans exposer de secret.

## Rôles

`guest` (lecture) → `user` validé (écriture) → `moderator` (photos) →
`admin` (profils, rôles, photos, bannissement, annonces, e-mails et contenu du site). Le profil admin est privé : invisible dans la communauté, contactable seulement s'il écrit le premier. Un compte créé reste `pending` et
invisible tant qu'un admin ne l'approuve pas. Aucun rôle n'est
auto-attribuable à l'inscription ; le premier admin vient de la variable
`ADMIN_EMAIL`.

## Tests

- `cd backend && npm test` : API complète en mémoire, rôles, modération,
  et flux e-mail/Google/reCAPTCHA contre un serveur simulé local.
- Front : `npm run build` (production) et `npm run lint`.
