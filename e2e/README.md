# Tests automatiques Chefs' Compass

Suite qui se lance seule, sans vrai compte et sans toucher aux vraies données.

## Lancer

```bash
npm run test:auto            # tout : parcours API + smoke UI
npm run test:e2e             # parcours API seul
npm run test:smoke           # smoke UI seul
CC_SMOKE_LIVE=1 npm run test:auto   # + contrôle lecture seule du site/API en ligne
```

Aucune installation nécessaire pour ces tests (Node ≥ 18 suffit) :
le backend tourne en mémoire, les e-mails sont capturés par un faux
serveur local, les comptes de test sont en `@example.com` et disparaissent
à la fin du test.

## Ce qui est vérifié

**Parcours API (`api-journey.js`)** — le vrai chemin d'un membre, de bout en bout :
santé API → inscription → connexion refusée avant vérification →
e-mail de validation simulé → profil complété → validation admin →
connexion → communauté visible → recette créée, modérée, publiée →
favoris → commentaire noté → demande de discussion → acceptation →
messages dans les deux sens → notifications reçues et marquées lues →
zones membre refusées aux invités → déconnexion effective.

**Smoke UI (`ui-smoke.js`)** — routes principales, nav et cloche,
nav basse mobile ≤640px, nav haut dès 641px, palier ultrawide ≥2100px,
mode sombre, image d'accueil relative et assombrie en sombre,
bandeau flash borné, retour arrière, menus ⋯, canonical et marque.
Avec `CC_SMOKE_LIVE=1` : site en ligne en 200, marque présente,
`/health` API OK avec recettes (lecture seule, aucune écriture).

## Automatisation (CI)

`.github/workflows/tests-auto.yml` lance la suite :
- à chaque push sur `main` et chaque pull request,
- tous les jours à 06h00 UTC (avec contrôle du site en ligne),
- manuellement depuis l'onglet Actions (« Run workflow »).

Si une étape casse, le workflow échoue et GitHub envoie l'alerte habituelle.

## Tests navigateur Playwright (Safari inclus)

`e2e/playwright/` — dossier séparé, le `package-lock.json` de production
n'est pas touché. Vrais clics dans un vrai navigateur, lecture seule,
aucun compte :

- **WebKit iPhone 13** : moteur de Safari, tactile, viewport iPhone ;
- **Chromium mobile** (Pixel 7), **Chromium desktop** 1440×900,
  **Chromium ultrawide** 2560×1080.

Parcours : accueil → Recettes → Communauté → Accueil, retour arrière,
mode sombre/clair, page recettes, aucun débordement horizontal.
En cas d'échec : capture d'écran, vidéo et trace gardées
(`test-results/`), rapport HTML dans `playwright-report/`.

```bash
cd e2e/playwright
npm install
npx playwright install chromium webkit   # une seule fois
npm test                                  # les 4 projets
npm run test:webkit                       # Safari iPhone seul
CC_E2E_URL=http://localhost:4200 npm test # autre cible que le site en ligne
```

Depuis la racine : `npm run test:browser`.
En CI, le job « Playwright WebKit iPhone + Chromium » tourne à chaque
push/PR et envoie captures + rapport en artefact si un test casse.
