# Backend ChefCompass (prêt, non hébergé)

Hébergement en dernier, décision Arturo. Aucun hébergement ni paiement engagé.

## Endpoints prévus
- POST /auth/register, POST /auth/login, POST /auth/google, GET /auth/verify-email?token=, POST /auth/resend-verification
- GET/POST/PUT/DELETE /recipes (propriétaire seulement pour modifier/supprimer)
- GET/POST/DELETE /favorites (fusion favoris invité à la connexion)
- GET/POST /recipes/:id/reviews (notes réelles, remplace notes démo)
- GET/PUT /profile, POST /conversations/requests, GET /conversations

## Rôles
- guest : lecture recettes/profils, favoris locaux
- user : recettes propres, favoris compte, avis, demandes conversation
- admin : modération

## Variables environnement (jamais commiter de secret)
PORT, DATABASE_URL, JWT_SECRET, FRONTEND_URL, SMTP_HOST, SMTP_USER, SMTP_PASS, MAIL_FROM, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET

## E-mail confirmation
Token aléatoire hashé en base, expiration 24 h, renvoi limité, envoi SMTP/Resend côté serveur uniquement. Le front n’affiche « vérifie ton e-mail » que si l’API répond OK.

## Google OAuth
Créer dans Google Cloud un client OAuth Web, origines autorisées = URL front, redirection API. Vérifier le token côté serveur, jamais côté front seul. Renseigner GOOGLE_CLIENT_ID côté back et googleClientId côté front.

## Seed référence
Importer src/assets/data/recipes.json comme recettes de référence, goût Salé/Doux/Épicé/Frais classé, notes démo remplacées par vrais avis dès le back actif.

## Docker / CI
Dockerfile backend + workflow CI build/test à ajouter au moment du choix d’hébergement ; front GitHub Pages inchangé tant que useBackend=false.

## Étapes hébergement (dernier)
1. Choisir hébergeur API + base PostgreSQL. 2. Définir variables ci-dessus. 3. Déployer backend, tester /health. 4. Front : apiBaseUrl = URL API, useBackend=true, googleClientId renseigné. 5. Build Pages, tester auth/recettes/favoris/avis. 6. Seulement ensuite annoncer comptes réels.

## Modération (validation admin + photos)
- Inscription : profil `pending`, invisible dans `GET /community/profiles`, actions communauté (recette, avis, conversation) refusées 403 `profile-pending-approval` jusqu'à validation.
- Admin : `GET /admin/moderation/queue`, `POST /admin/moderation/profiles/:id/approve|reject`, `POST /admin/moderation/images/:id/approve|reject`, header `X-Admin-Token` = variable `ADMIN_TOKEN` (absente = 503, jamais ouvert).
- Notification admin à chaque profil/image en attente : webhook `MODERATION_WEBHOOK_URL` et/ou e-mail Resend (`RESEND_API_KEY` + `ADMIN_EMAIL`) si configurés ; sinon journal serveur seulement, réponse `adminNotified:false` honnête.
- Photos : JPG/PNG/WebP réels (magic bytes), 5 Mo max, 200–6000 px, contrôlés front et back. Recette publiée seulement si image `approved`.
- IA plats : provider HTTP `IMAGE_MODERATION_URL` (+ `IMAGE_MODERATION_API_KEY`) recevant `{image, task:'food-or-not'}` et répondant `{food, score, labels}` ; seuil `IMAGE_MODERATION_THRESHOLD` (défaut 0.7). Sans provider ou doute : `pending` manuel, jamais publication automatique. Aucun service payant requis par le code (0 € : brancher un provider gratuit/auto-hébergé ou modérer à la main).
