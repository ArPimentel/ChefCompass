# Back Chefs’ Compass (Node)

C'est l'API que j'utilise pour le site : comptes, recettes, favoris, messages, notifications
et Admin. Elle tourne sur Render gratuit, avec une base PostgreSQL gratuite
chez Neon. Aucun secret dans le code : tout passe par les variables
d'environnement réglées dans Render. La liste des noms est dans
`.env.example`, sans les valeurs.

## Démarrer

```bash
npm install
npm start
# vérifier : http://localhost:3000/health
npm test
```

## La base de données

- Si `DATABASE_URL` est réglée et que la base répond : les données sont
  gardées dans PostgreSQL. Les tables sont créées toutes seules au
  démarrage, sans effacer ce qui existe.
- Si la base n'est pas réglée ou ne répond pas : l'API démarre quand même
  en mémoire. Les données disparaissent au redémarrage. `/health` indique
  clairement dans quel cas on est (`persistence: "postgres"` ou `"memory"`).
- Les 50 recettes de départ viennent de `src/assets/data/recipes.json`.
  Seules les modifications de l'admin sont gardées en base.

## Les comptes

- **Inscription** : l'e-mail doit être confirmé avant de pouvoir se
  connecter. C'est vrai pour tout le monde, admin compris. Sans e-mail
  configuré, l'inscription est refusée avec un message clair.
- **Google** : possible si `GOOGLE_CLIENT_ID` est réglé. Le compte Google
  doit quand même confirmer son e-mail avec le lien reçu.
- **reCAPTCHA** : contrôle anti-robot à l'inscription, si les clés sont
  réglées.
- **Sessions** : chaque connexion crée une session. Le site garde seulement
  une empreinte du jeton, jamais le jeton lui-même. Dans « Mon profil », on
  voit ses appareils connectés et on peut les déconnecter.
- **Nouvel appareil** : connexion depuis un appareil ou un navigateur
  jamais vu = e-mail d'alerte au membre (appareil, navigateur, lieu
  approximatif si connu, date et heure, liens pour sécuriser le compte).
  Même appareil ensuite : pas de nouvel e-mail. Première connexion après
  inscription : pas d'alerte.
- **Mot de passe oublié** : lien par e-mail, valable 1 heure, utilisable
  une seule fois. Après le changement, les anciennes sessions se ferment.

## Les rôles

- **Visiteur** : recettes et profils validés, en lecture.
- **Membre** : ses recettes, ses favoris, ses avis, ses discussions.
  Un nouveau profil reste invisible jusqu'à validation par l'admin
  (description d'au moins 30 caractères et une spécialité).
- **Modérateur** : valider ou refuser les photos de recettes.
- **Admin** : tout gérer depuis l'écran Admin. Le premier admin est
  l'adresse réglée dans `ADMIN_EMAIL`.

## Admin : recettes en lot et JSON

Dans Admin > Recettes, on peut cocher plusieurs recettes (50 maximum) puis :

- **Modifier en lot** : catégorie, pays, difficulté, temps, budget, statut,
  allergènes, régimes, étiquettes. On coche seulement les champs à changer,
  on voit l'avant/après pour chaque recette, puis on confirme. Si une
  écriture échoue en base, tout est annulé : pas de moitié modifiée.
- **Exporter en JSON** : télécharger les recettes cochées dans un fichier.
- **Importer un JSON** : relire le fichier, montrer les différences
  (titre, ingrédients, étapes, infos), confirmer, puis écrire. Un identifiant
  inconnu est refusé : l'import ne crée et ne supprime jamais de recette.

Seul l'admin peut utiliser ces adresses. Le modérateur est refusé.

## Suppressions importantes

Profil, photo, recette de l'admin : jamais en un clic. Le site envoie un
e-mail à l'admin avec un lien valable 1 heure. Pour finir, il faut ouvrir
le lien, taper le mot de passe admin et le mot `SUPPRIMER`. Avant ça, rien
n'est supprimé.

## Les adresses principales

- Santé et réglages publics : `GET /health`, `GET /auth/config`
- Compte : `/auth/register`, `/auth/login`, `/auth/google`,
  `/auth/verify-email`, `/auth/forgot-password`, `/auth/sessions`
- Recettes : `GET /recipes`, `POST /recipes`, `PUT|DELETE /recipes/:id`
- Favoris et avis : `/favorites`, `/recipes/:id/comments`
- Communauté : `/community/profiles`, `/conversations`, `/notifications`
- Admin : `/admin/...` (modération, membres, recettes en lot, annonces,
  textes du site et des e-mails)

Le détail exact est dans `server.js`, adresse par adresse.

## Variables d'environnement

Les noms sont dans `.env.example`. Les plus importantes :

- `DATABASE_URL` : la base Neon.
- `FRONTEND_URL` : l'adresse du site, pour les liens dans les e-mails.
- `RESEND_API_KEY` et `MAIL_FROM` : envoyer les e-mails.
- `ADMIN_EMAIL` : le premier admin. `ADMIN_NOTIFICATION_EMAIL` : où
  recevoir les alertes admin.
- `GOOGLE_CLIENT_ID`, `RECAPTCHA_SECRET`, `RECAPTCHA_SITE_KEY` : connexion
  Google et anti-robot, si on les active.

Ne jamais écrire une vraie valeur dans le code ou dans Git.

## Tests

`npm test` lance toute l'API en mémoire, avec de faux services locaux pour
les e-mails, Google et reCAPTCHA. Aucun vrai service, aucun secret.

## Mettre en ligne

Render déploie ce dossier depuis GitHub. Après un déploiement, vérifier
`/health` : la base doit répondre et le nombre de recettes doit être bon.
