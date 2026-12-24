# Registre check global — 24 décembre 2026

Périmètre relu dans le code : invité, membre, admin ; smartphone
(nav basse ≤1450px) et ordinateur ; navigation, doublons,
contraste, cibles tactiles, responsive, FR/EN/ES.
Pas de test navigateur réel dans ce lot : build + tests backend.

## Corrigé dans ce lot
- 404 : « Retour à l'accueil » menait aux Recettes → accueil.
- Recettes vides : deux boutons, même action → un seul.
- Profil propre : double titre H1, badge « Exemple » en double,
  liens « Modifier mon profil » en double avec le tableau de bord,
  bouton Message désactivé + lien « Ouvrir la conversation » en
  double du bouton Message → retirés, un seul chemin par action.
- Communauté : onglet actif « Personnes et recettes » était un
  bouton sans action → libellé actif ; titre « Mes conversations »
  en double de l'onglet → retiré.
- Navbar : icône Admin = bouclier (≠ Communauté), libellés
  accessibles sur les 3 premiers filtres, boutons de filtres
  typés, template mort retiré.
- Contraste : texte blanc sur orange actif foncé (#c2410c→#9a3412,
  AA) au lieu du dégradé clair ; chips/filtres ≥44px.

## Vérifié sans défaut évident
- Nav : 6 entrées membre/invité, 7 admin, libellés FR/EN/ES,
  actif lisible clair/sombre, cibles 52px mobile.
- Favoris seulement onglet étoile ; Ajouter seulement nav ;
  Conversations page à part + Invitations ; profil épuré.
- Recherche absente Accueil/Profil/Admin, présente Recettes.
- Dictionnaires FR/ES : clés utilisées couvertes (hors clés
  internes login), dates localisées, html lang synchronisé.
- Focus visible global, reduced-motion, safe-area nav basse.

## À vérifier en réel (non fait ici)
- Rendu 320/390/768/1024/1450/1920px, Safari iPhone, zoom 200%.
- Parcours complets connecté membre et admin sur appareils réels.
- Bundle initial ~2,0 Mo : candidat optimisation ultérieure.

## Lot fenêtre chat + épuration (24 décembre 2026, matin)
- Conversation ouverte : fenêtre flottante compacte (760px max,
  marges 12px mobile), hauteur fil limitée (52dvh/480px desktop,
  50dvh/440px mobile), scroll interne fluide (overscroll contain),
  poignée swipe doux : bas = réduire (26dvh/200px) puis masquer
  (en-tête + saisie seulement), haut = rouvrir/agrandir, tap =
  bascule, bouton ⌄/⌃ accessible, suivi du doigt amorti,
  transitions cubic-bezier, reduced-motion respecté.
  Saisie toujours visible, page jamais élargie par le fil.
- Doublons conversation : fil ouvert = un seul Retour
  (« ← Retour · Mes conversations »), titre « Conversation » et
  onglets Mes conversations/Invitations masqués, fil prioritaire.
  Titre liste compact (1,35–1,6rem au lieu de 2,6rem).
- Lignes démodées retirées : aucun soulignement de lien sur tout
  le site (hover = couleur orange foncée), bordures pleines
  header/nav/carte/desktop → transparentes, erreur formulaire
  en pastille douce au lieu du soulignement rouge.
- Check global code : aucun h1 en double simultané (conditionnels
  exclusifs), un seul bouton retour par page, overflow-x clip
  global, images max-width 100%, tap-highlight transparent,
  titre hero Communauté clamp 2–2,6rem (était 50px fixe).
- Limites : pas de test navigateur/téléphone réel dans ce lot ;
  swipe poignée, scroll interne et rendu 320–1920px à confirmer
  après déploiement. Karma non lancé (specs compilées tsc).
