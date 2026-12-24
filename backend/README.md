# Backend ChefCompass (Node, 0 € strict)

Code prêt pour Render gratuit + Neon PostgreSQL gratuit. Aucun secret dans le
repo : tout passe par les variables d'environnement (dashboard Render).

## Persistance (Neon PostgreSQL)
- `DATABASE_URL` présente et joignable : driver `pg`, schéma créé de façon
  idempotente au démarrage (`CREATE TABLE IF NOT EXISTS`, voir `db.js`),
  état chargé depuis la base, chaque mutation persistée : utilisateurs
  (profils pending, rôles, hash mot de passe/session/confirmation), recettes,
  favoris, avis, conversations, file de modération.
- `DATABASE_URL` absente, driver manquant ou base injoignable : fallback
  mémoire honnête, le serveur démarre quand même. Visible dans `GET /health`
  (`persistence: "postgres" | "memory"`, `databaseConfigured`,
  `persistenceError`) et `GET /auth/config`.
- Aucune donnée existante n'est migrée : la base démarre vide. Les 50 recettes
  de référence (seed `src/assets/data/recipes.json`) restent en mémoire ;
  seule une modification admin (override) ou suppression (tombstone) est
  persistée.
- Écriture base en échec : la requête réussit avec la donnée en mémoire,
  erreur journalisée sans l'URL de connexion, `persistenceError: true` dans
  `/health`.

Tables : `cc_users`, `cc_recipes`, `cc_favorites`, `cc_reviews`,
`cc_conversations`, `cc_moderation_queue`, `cc_deleted_seed_recipes`
(colonnes clés + payload `data JSONB` pour garder l'API existante).

## Auth : e-mail, Google, reCAPTCHA (configurables, jamais simulés)
`GET /auth/config` (public, sans secret) annonce ce qui est réellement
configuré : `emailConfigured`, `emailVerificationRequired`,
`googleConfigured`, `googleClientId` (public), `recaptchaConfigured`,
`recaptchaSiteKey` (publique), `imageModerationConfigured`,
`databaseConfigured`, `persistence`.

- **E-mail de confirmation** : `RESEND_API_KEY` (+ `MAIL_FROM`). Token brut
  envoyé par e-mail seulement, hash stocké, expiration 24 h, usage unique,
  renvoi = nouveau token (`POST /auth/resend-verification`).
  `GET /auth/verify-email?token=` ou `POST /auth/verify-email {token}`.
  Lien : `EMAIL_VERIFICATION_URL` si défini, sinon `PUBLIC_API_URL`, sinon
  `FRONTEND_URL/?verify-email-token=…` (le front appelle alors l'API).
  Sans clé : aucun envoi, `emailVerificationRequired: false` à l'inscription,
  connexion non bloquée. Avec clé : inscription `emailVerificationRequired:
  true`, connexion refusée `403 email-not-verified` tant que non confirmé
  (seuls les comptes créés pendant que l'e-mail était configuré sont bloqués).
  ⚠️ Resend gratuit sans domaine vérifié : l'expéditeur
  `onboarding@resend.dev` n'envoie qu'au propriétaire du compte Resend.
  Pour envoyer à tout le monde : vérifier un domaine (gratuit) et définir
  `MAIL_FROM`.
- **Google** : `POST /auth/google {idToken}` vérifié côté serveur via
  l'endpoint `tokeninfo` de Google (audience `GOOGLE_CLIENT_ID`, émetteur,
  expiration, e-mail vérifié). Sans `GOOGLE_CLIENT_ID` : `501
  google-not-configured`. Nouveau compte Google = profil `pending` comme une
  inscription classique (sauf `ADMIN_EMAIL`), e-mail déjà vérifié, pas de mot
  de passe. Aucun secret Google requis pour ce flux.
- **reCAPTCHA** (création de compte) : si `RECAPTCHA_SECRET` présent,
  `POST /auth/register` exige `recaptchaToken` et le vérifie via `siteverify`
  (fail-closed). Sans secret : aucun contrôle, `recaptchaConfigured: false`.
  Le front lit `recaptchaSiteKey` dans `/auth/config`.
- Sessions : token aléatoire renvoyé au client, seul son hash est stocké.

## Endpoints (résumé, détail dans server.js)
- Santé/config : `GET /health`, `GET /auth/config`, `GET /site-content`
- Compte : `POST /auth/register|login|google|logout`,
  `GET|POST /auth/verify-email`, `POST /auth/resend-verification`,
  `POST /auth/forgot-password|reset-password|request-password-change`,
  `GET /auth/session`, `GET|DELETE /auth/sessions[/:id]`
- Recettes : `GET /recipes`, `GET /recipes/mine`,
  `POST /recipes`, `PUT|DELETE /recipes/:id`,
  `POST /recipes/:id/translate[/report]`
- Favoris/avis : `GET|POST /favorites`, `DELETE /favorites/:id`,
  `GET|POST /recipes/:id/comments`, `PUT|DELETE /comments/:id`,
  `POST /comments/:id/report`
- Profil/communauté : `GET|PUT /profile`, `GET /community/profiles`,
  `POST /users/:id/block|unblock`, `DELETE /account`
- Conversations : `POST /conversations/requests|share-recipe`,
  `GET /conversations`, `GET|POST /conversations/:id/messages`,
  `POST /conversations/:id/approve|reject|read`, `DELETE /conversations/:id`,
  `POST /messages/:id/report`, `DELETE /messages/:id`,
  `GET /friends`, `DELETE /friends/:id`
- Notifications : `GET /notifications`, `POST /notifications/:id/read`
- Admin/modération : voir ci-dessous.

## Rôles
- guest : lecture recettes/profils approuvés, favoris locaux côté front
- user : recettes propres, favoris compte, avis, demandes conversation
- moderator : modération images seulement
- admin : profils, rôles, images (`ADMIN_EMAIL` = premier admin approuvé,
  ou header `X-Admin-Token` = `ADMIN_TOKEN`)

## Variables d'environnement (jamais commiter de secret)
`PORT`, `FRONTEND_URL`, `DATABASE_URL` (Neon poolée, `?sslmode=require`),
`ADMIN_TOKEN`, `ADMIN_EMAIL`, `ADMIN_NOTIFICATION_EMAIL`,
`RESEND_API_KEY`, `MAIL_FROM`, `TRANSLATION_URL`, `TRANSLATION_API_KEY`,
`EMAIL_VERIFICATION_URL` (optionnel), `PUBLIC_API_URL` (optionnel),
`GOOGLE_CLIENT_ID`, `RECAPTCHA_SECRET`, `RECAPTCHA_SITE_KEY`,
`MODERATION_WEBHOOK_URL`, `IMAGE_MODERATION_URL`, `IMAGE_MODERATION_API_KEY`,
`IMAGE_MODERATION_THRESHOLD`.

## Modération (validation admin + photos)
- Inscription : profil `pending`, invisible dans `GET /community/profiles`,
  actions communauté (recette, avis, conversation) refusées `403
  profile-pending-approval` jusqu'à validation.
- Admin : `GET /admin/moderation/queue`,
  `POST /admin/moderation/profiles/:id/approve|reject` (profil complet
  requis : bio 30+ et spécialité, sinon 409),
  `POST /admin/moderation/images/:id/approve|reject`,
  `POST /admin/moderation/content/:id/approve|reject`,
  `GET|POST /admin/users`, `PATCH /admin/users/:id/role`,
  `POST /admin/users/:id/message|ban|unban|resume`, `DELETE /admin/users/:id`,
  `DELETE /admin/users/:id/photo`, `PUT|DELETE /admin/comments/:id`,
  `GET|PUT|DELETE /admin/email-templates`, `GET|PUT|DELETE /admin/site-content`,
  `POST /admin/announce`. Bannissement : motif obligatoire, 7 jours par
  défaut (1/7/30 ou définitif), e-mail automatique, retour auto à échéance.
- Notification admin à chaque profil/image en attente : webhook
  `MODERATION_WEBHOOK_URL` et/ou e-mail Resend (`RESEND_API_KEY` +
  `ADMIN_EMAIL`) si configurés ; sinon journal serveur seulement, réponse
  `adminNotified: false` honnête.
- Photos : JPG/PNG/WebP réels (magic bytes), 5 Mo max, 200–6000 px, contrôlés
  front et back. Recette publiée seulement si image `approved`.
- IA plats : provider HTTP `IMAGE_MODERATION_URL` (+ `IMAGE_MODERATION_API_KEY`)
  recevant `{image, task: 'food-or-not'}` et répondant `{food, score, labels}` ;
  seuil `IMAGE_MODERATION_THRESHOLD` (défaut 0.7). Sans provider ou doute :
  `pending` manuel, jamais publication automatique. Aucun service payant
  requis par le code (0 € : provider gratuit/auto-hébergé ou modération
  manuelle).

## Tests
`npm test` (dans `backend/`) : API complète en mémoire, config honnête sans
service, fallback si `DATABASE_URL` injoignable, et flux configurés contre un
stub local (Resend + reCAPTCHA + Google tokeninfo). Aucun vrai service ni
secret utilisé par les tests.

## Branchement (étapes restantes, hors code)
1. Neon : projet gratuit, copier la connection string poolée.
2. Render : service depuis `render.yaml`, renseigner les variables
   `sync: false` dans le dashboard (dont `DATABASE_URL`).
3. Resend : clé API ; domaine vérifié + `MAIL_FROM` pour envoyer à tous.
4. Google Cloud : client OAuth Web → `GOOGLE_CLIENT_ID` (origines = URL front).
5. reCAPTCHA : paire de clés → `RECAPTCHA_SITE_KEY` / `RECAPTCHA_SECRET`.
6. Vérifier `GET /health` (`persistence: "postgres"`) et `GET /auth/config`,
   puis brancher le front sur ces endpoints.
