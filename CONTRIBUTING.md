# Conventions de code

Objectif : qu'un autre développeur comprenne vite où vit chaque chose.

## Front Angular

- Écran routé → `src/app/pages/<nom>/` ; composant réutilisable →
  `src/app/component/<nom>/`. Un dossier par composant
  (`.ts`, `.html`, `.scss`).
- Logique métier et appels réseau → `src/app/services/<domaine>/`.
  Les composants affichent et délèguent ; ils ne font pas de `fetch`
  direct (passer par `services/api/`).
- Types partagés → `src/app/models/`.
- Tout texte visible passe par le pipe `tr` et doit exister en FR/EN/ES
  (`services/language/translations/`). Clé = libellé anglais source.
- Styles : le `.scss` du composant d'abord ; les partiels globaux
  `src/styles/` seulement pour ce qui est vraiment transverse, en
  respectant l'ordre de cascade documenté dans `src/styles.scss`.
- Noms en anglais, fichiers et dossiers en kebab-case
  (`recipe-form.component.ts`, `models/recipe/recipe.model.ts`).

## Back Node

- Une responsabilité par fichier (voir le tableau du README) : routes
  (`server.js`), persistance (`db.js`), authentification externe
  (`auth.js`), modération (`moderation.js`)… Pas de fichier fourre-tout.
- Toute configuration passe par l'environnement ; voir
  `backend/.env.example`. Aucun secret, token ou mot de passe commité,
  même de test réaliste.
- Un service non configuré doit répondre honnêtement (état dans
  `/health` et `/auth/config`), jamais simuler un succès.

## Commentaires

Commenter le **pourquoi** (contrainte, piège, choix), pas le quoi que le
code dit déjà. Les correctifs visuels vérifiés sur capture gardent une
note courte de la raison.

## Avant de pousser

```bash
npm run build && npm run lint
cd backend && npm test
```

Vérifier aussi l'affichage mobile (390 px) et desktop (1280 px), clair et
sombre, pour tout changement d'interface.
