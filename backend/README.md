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
