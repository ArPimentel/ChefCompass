# Développement et déploiement

Guide court pour installer, tester et mettre en ligne Chefs’ Compass.
Architecture et rôles : [ARCHITECTURE.md](ARCHITECTURE.md).
Variables de l'API : [../backend/.env.example](../backend/.env.example).

## Prérequis

- Node.js 18 ou plus, npm.
- Aucun compte ni secret pour essayer en local.

## Lancer en local

```bash
npm install
npm start                        # front : http://localhost:4200/
cd backend && npm install
npm start                        # API : http://localhost:3000/health
```

Sans variable d'environnement, l'API tourne en mémoire (données perdues
au redémarrage) et les services optionnels (e-mail, Google, reCAPTCHA,
IA photo, traduction) répondent « non configuré », sans simuler un succès.
Pour tester avec PostgreSQL, définir `DATABASE_URL` (voir `.env.example`).

## Tester avant de pousser

```bash
cd backend && npm test           # API complète en mémoire, services simulés
npm run build                    # build de production Angular (dist/)
npm run lint                     # ESLint front
```

Pour tout changement d'interface, vérifier aussi mobile (390 px) et
desktop (1280 px), clair et sombre, et les trois langues FR/EN/ES.

Attention aux lockfiles : ne jamais régénérer `package-lock.json` avec un
npm plus récent que celui du projet. Angular 15.2 exige webpack 5.76.1 ;
un lockfile régénéré peut tirer une version incompatible et casser la CI.
En cas de doute, garder le lockfile déjà commité.

## Déploiement (0 € strict)

| Partie | Service | Déclenchement |
| --- | --- | --- |
| Front | Firebase Hosting, projet `chefcompass-58139`, site `chef-compass-lille` | workflow `.github/workflows/firebase-hosting.yml` sur `main` (secret `FIREBASE_SERVICE_ACCOUNT_CHEFCOMPASS` requis), sinon `firebase deploy` manuel |
| API | Render, service `chefcompass-api`, root `backend/` | auto-deploy sur push `main` (voir `render.yaml`) |
| Base | Neon PostgreSQL gratuit | `DATABASE_URL` dans le dashboard Render |
| E-mail | Resend gratuit, domaine `chef-compass.fr` vérifié | `RESEND_API_KEY` + `MAIL_FROM` dans Render |

Site public : https://chef-compass.fr/ (domaine principal, `www` redirige).
Ancienne adresse technique : https://chef-compass-lille.web.app/.
Démo GitHub Pages : workflow `.github/workflows/deploy-pages.yml`.

Après un déploiement, vérifier :

```bash
curl -I https://chef-compass.fr/                       # 200
curl https://chefcompass-api-upc4.onrender.com/health  # ok, 50 recettes
```

## Secrets

Aucun secret dans le dépôt, jamais. Les valeurs vivent dans les
dashboards Render / GitHub Secrets. `.env.example` ne contient que des
noms de variables. Le front (`src/environments/`) ne contient que de la
configuration publique.
