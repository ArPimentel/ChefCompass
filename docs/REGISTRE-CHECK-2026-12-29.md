# Chefs' Compass — registre check complet 2026-12-29

Base : PR #63 `fix/iphone-anonyme-menus-2026-12-29` (tête distante
`c45db908`), site en ligne = main `61f0dbe` (PR #63 non fusionnée,
non déployée au début du check).

## Corrigé dans ce check
- Communauté ES, état vide : bouton orange « Ver todas las recetas »
  chevauchait le texte « compartir una », libellé orange sur orange
  illisible. Cause : lien inline, marge verticale sans effet, couleur
  écrasée. Correctif `src/styles/_search-expand.scss` : inline-flex,
  marge 16 px, texte blanc. Test ajouté
  `e2e/playwright/tests/communaute-vide-bouton.spec.js`
  (FR/EN/ES × clair/sombre, mobile + desktop + ultrawide).

## Déjà corrigé dans PR #63 (à déployer)
- Ajout recette membres connectés seulement, auteur = profil.
- Titre « Pabellón criollo » accepté.
- Menus premium ajout recette, plus de menus natifs basiques.
- Safe-area iPhone, nav basse 5 boutons, footer contraste,
  badges étapes, feuille connexion au-dessus nav.
- Retour natif navigateur, 404 responsive, admin mobile
  (onglets sticky, actions 50 px, swipe sans bloquer boutons).
- Inscription : écran « Vérifie ton e-mail » FR/EN/ES + renvoi.
- Écrou paramètres : libellé « Mode clair » après bascule sombre
  (`c45db908`), cause template toujours `darkLabel`.

## Trous de couverture (pas des bugs prouvés)
- 404 : aucun test Playwright.
- Chaîne membre UI bout en bout jamais prouvée
  (inscription → e-mail → validation admin → ajout recette) :
  couverte en API seulement, UI mockée par morceaux.
- Admin UI : aucun e2e de l'app admin (login, valider/refuser,
  audience, doublons, mobile admin).
- Favori jamais basculé en UI, message jamais envoyé en UI,
  profil jamais sauvegardé en UI, déconnexion/reset UI absents.
- WebKit iPhone local cassé par l'environnement
  (`libgstreamer-1.0.so.0` absent) : iPhone prouvé seulement en CI.
- Tests unitaires backend et Karma hors CI.
- Logo e-mail confirmation cassé/coupé (vu 2026-12-29) :
  à corriger/vérifier, non confirmé dans PR #63.

## Performance
- Build prod OK, bundle initial 2,41 MB (budget 500 kB dépassé),
  admin 1,12 MB. Avertissements SCSS budgets dépassés
  (community 29,83 kB, admin 19,86 kB). Pas de casse, à optimiser.

## Desktop 1920 / 2560×1080
- Colonne contenu 1680 px centrée, header/footer alignés.
- Specs dédiées : grand-ecran-header-footer, desktop-grand-ecran,
  mon-profil-desktop, parametres-ecrou, filtres-communaute,
  filtres-selecteurs, reseaux-header-desktop (1025/1440/2560).
