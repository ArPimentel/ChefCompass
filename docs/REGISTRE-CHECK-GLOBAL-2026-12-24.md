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

## Lot retour Admin, admin invisible, carte appareils, partage, chat, audit (24 décembre 2026)
- Admin : bouton Retour unique en haut de page, historique réel du
  navigateur, sinon Accueil. Spec dédiée ajoutée.
- Admin Chefs’ Compass invisible en Communauté même connecté admin :
  backend exclut toujours role=admin (compteur paginé inclus),
  front ne réinjecte plus le compte courant admin, présence admin
  toujours hors ligne (heartbeat, /presence, conversation, profil).
  Appareils connectés de l'admin visibles par lui seul (pas public).
- Appareils connectés : lieu approximatif ville/pays sans API
  payante (en-têtes hébergeur, sinon ipwho.is gratuit sans clé,
  IP_GEO_URL/off, IP jamais stockée/affichée, coordonnées arrondies
  ~1 km), carte OpenStreetMap intégrée à la demande si coordonnées,
  sinon texte honnête « Carte non disponible ». FR/ES ajoutés.
- Partage recette : lignes orange haut/bas retirées, titre complet
  sans ellipsis, bouton bas sans bordure.
- Chat : bulles max 75% largeur au contenu (fini le vide), avatar
  aligné bas de bulle, réaction en flux sous la bulle sans
  chevauchement. Nav basse : colonnes automatiques (6 membre /
  7 admin), libellé Communauté entier, police adaptative.
- Audit pages/modales (11 pages, 13 composants) : boutons sans
  type corrigés (error/warning modal, navbar filtres, carrousel,
  recette) ; images toutes avec alt ; traductions FR/ES complètes
  sur les libellés statiques (seul placeholder URL non traduit) ;
  Échap présent login/partage ; textes en dur restants légitimes
  (marque, langues, SUPPRIMER, attribution OSM).
- Preuves : tests backend, compilation specs tsc, build production
  (voir rapport du lot). Limites : aucun test navigateur/téléphone
  réel ici ; rendu mobile/desktop clair/sombre FR/EN/ES, swipe,
  carte et présence à confirmer après déploiement sur appareils.
  Ne pas annoncer « 100% » sans cette vérification réelle.
- Recette dans le chat : clic ouvre le détail exact (identifiant
  recette transmis, correspondance par id avant slug), plus jamais
  la liste des entrées. Supprimer un profil en Admin : icône
  poubelle discrète 44px avec libellé accessible, pas gros bouton.

## Refonte système B — 2026-12-24 (depuis backup-2026-12-24-0742)
- Tokens beige/orange/brun, échelles espacements/rayons/texte/ombres/z-index, 4 breakpoints nouveau code (`_variables.scss`), couche `_design-system.scss` boutons/cartes/champs/modales/toast/vides/squelette.
- Nav mobile 5 entrées max (Accueil, Recettes, Ajouter, Communauté, Profil) ; Favoris/Admin secondaires via Mon profil ; desktop barre complète.
- Bannière permanente supprimée (maintenance seulement si active, sinon chargement/erreur seulement).
- Ajout recette : parcours 4 étapes, progression visible, données conservées (FormGroup + brouillon), validation par étape, retour direct à l'étape fautive.
- Limite : migration complète de `_final-fixes.scss` (1871 !important) reste progressive page par page ; vérification appareils réels requise avant « 100 % ».

## Refonte B suite — démantèlement _final-fixes (2026-12-24)
- `_final-fixes.scss` (2331 lignes, 1206 !important) devenu index de 14 lignes.
  Blocs répartis page par page dans `src/styles/pages/` : _global (164 blocs),
  _accueil (23), _recettes (175), _communaute-conversations (89), _favoris (14),
  _profil (64), _admin (2, le reste vit dans admin.component.scss tokenisé),
  _cascade-ordre (88 blocs gagnants historiques dont le déplacement aurait
  inversé un conflit même sélecteur/propriété/importance ; importé en dernier).
- Couleurs tokenisées à valeur identique (palette beige/orange/brun étendue
  dans `_variables.scss` : bruns 500-950, crèmes, pêches, oranges 400/600/800,
  cuivres, sable foncé) dans les partiels et les .scss des pages/composants
  accueil, recettes, détail, ajout, communauté/conversations, favoris,
  profil, mon profil, admin, navbar, cartes, notifications, partage.
- 3 règles exactes en double supprimées (copie ancienne, gagnante conservée).
- Preuve zéro régression CSS : build avant/après, CSS global compilé comparé
  règle par règle (contexte média + sélecteur + déclarations) : 4494 règles
  des deux côtés, 0 règle perdue, 0 règle ajoutée (#ffffff -> #fff près).
  Tests backend OK, build production OK (avertissements budgets préexistants).
- Limite honnête : pas de test navigateur/téléphone réel dans ce lot ;
  l'ordre relatif de blocs de sélecteurs différents a changé (conflits
  identiques protégés par _cascade-ordre). Vérification visuelle après
  déploiement : accueil, recettes, communauté, conversations, favoris,
  profil, admin, mobile + desktop, clair + sombre. Prochaine étape :
  migrer _cascade-ordre et _global vers les composants, réduire !important
  (1872 restants sur tout src) page par page avec la même preuve CSS.

## Refonte B suite2 — !important, états, toasts, perf, AA (2026-12-24)
- !important : 5775 -> 5647 déclarations (-128) dans src/styles/pages/*
  (global 27, accueil 3, recettes 15, communauté-conversations 31, favoris 1,
  profil 2, admin 1, cascade-ordre 48). Retrait seulement si aucun concurrent
  !important partageant un token (classe/id/élément), aucun style inline
  plausible, familles shorthand/longhand incluses, styles composants
  (+attribut Angular) et tiers (Material/FontAwesome) inclus. Compensation :
  clone de règle à spécificité renforcée (classe répétée, 70 sans boost,
  15 x1, 39 x2, 4 x3) battant tout concurrent normal partageant un token.
- Preuve CSS : global compilé avant/après, 11102 déclarations des deux
  côtés, 0 perdue/ajoutée hors normalisation (classe répétée, 6 sélecteurs
  préfixés :root body visant les mêmes éléments).
- Toasts : ToastService (file max 3, auto 3,2 s, fermeture 44px, aria-live),
  branché favori ajouté/retiré FR/EN/ES, bas d'écran au-dessus nav mobile.
- États vides uniformes .cc-empty (icône+phrase+action) favoris/recettes/
  conversations ; squelettes .cc-skeleton-grid communauté (profils) et
  recettes (chargement), reduced-motion respecté.
- Performance : routes lazy Admin (chunk 82,78 kB) et confirmation
  suppression (4,51 kB) via SharedModule (pipe tr + bouton retour) ;
  images loading=lazy + decoding=async partout sauf logo nav (dimensions).
- Accessibilité AA calculée : brun/beige 12,21:1, brun doux/beige 6,60:1,
  blanc/orange foncé 5,18:1, brun/orange doux 6,96:1, crème/brun sombre
  14,39:1, erreur/crème 6,21:1. Blanc sur orange vif #f96b11 (2,94:1,
  échec) remplacé par orange foncé sur boutons/badges texte (communauté,
  ajout, détail, admin, partage). Lien d'évitement + focus-visible global.
- Preuves : tests backend OK, tsc specs OK, build production OK
  (avertissements budgets préexistants, initial 2,18 MB).
- Limites : pas de test navigateur/téléphone réel ; analyse !important
  par tokens partagés (un élément cumulant des classes disjointes reste
  théoriquement possible) ; vérifier après déploiement toast favori,
  squelettes, Admin lazy, focus clavier, clair/sombre FR/EN/ES.

## Refonte B suite3 — cascade/composants, détail recette, accueil (2026-12-24)
- Déduplication cascade globale : 549 déclarations exactement écrasées plus
  tard dans l'ordre d'import (même contexte média, même sélecteur, même
  propriété, importance supérieure ou égale) retirées, dont 430 !important.
  Total src : 5647 -> 5218 !important. Preuve : CSS global compilé
  avant/après, 9784 valeurs gagnantes (contexte/sélecteur/propriété)
  identiques des deux côtés, 0 différence.
- Migration composants : 64 règles navbar (60) et footer (4) déplacées de
  _cascade-ordre.scss vers navbar/footer.component.scss (:host /
  :host-context(body.dark-mode), !important conservés, spécificité :host
  gagnante comme la couche cascade). Gardées dans la cascade : règles que
  _design-system (importé après) écrase (li/ul nav, flex-direction et
  min-height des onglets, white-space des libellés) pour ne pas casser la
  nav mobile 5 entrées. _cascade-ordre : 1062 -> 961 lignes.
  Navbar composant dédupliqué (133 déclarations écrasées en interne) pour
  rester sous le budget composant 30 kB.
- Détail recette : portions ajustables 1-48 (boutons 44px, aria-live),
  quantités recalculées (nombres, fractions, intervalles ; « au goût » et
  garniture intacts), ingrédients cochables (cible 48px, progression
  x/y, tout décocher, reset à chaque recette), FR/EN/ES.
- Accueil : hiérarchie hero -> slogan -> sous-titre -> action recettes ->
  secondaires communauté/favoris ; l'animation ne redirige plus d'office
  vers /recipes. Aucune recette du jour imposée (décision Arturo en attente).
- Micro-animations : boutons/cartes transition 150-250ms courbe unique,
  hover lift seulement appareils hover, active scale .98,
  prefers-reduced-motion coupe tout.
- Preuves : tests backend OK, tsc specs OK (nouveaux tests portions/
  cochage/accueil), build production OK (initial 2,17 MB, avertissements
  budgets préexistants).
- Limites : pas de test navigateur/téléphone réel ; vérifier après
  déploiement nav mobile 5 entrées + desktop, footer, portions/cochage
  sur recette démo et membre traduite, accueil sans redirection,
  clair/sombre FR/EN/ES. Reste ~5218 !important : continuer page par page.

## Refonte B suite4 (2026-12-24)
- Lazy : communauté + conversations (même module, data conversationsPage
  lue aussi sur la route parente), profil membre (:name lu aussi sur la
  route parente) et mon profil sortent du bundle initial. Directives
  cartes/champs + photo-picker déplacées dans SharedModule.
  Chunks vérifiés : communauté ~140 kB, mon profil ~73 kB, profil ~48 kB.
- Bundle initial : 2,17 MB -> 1,86 MB. FontAwesome CSS retiré
  (fa-icon = SVG, aucune classe fa- dans les templates) :
  styles 424 kB -> 352 kB. Thème Material conservé (dialogues).
- !important composants : 177 déclarations mortes retirées des .scss
  composants/pages (même contexte+sélecteur+propriété, écrasées plus
  loin à importance >=) + 6 !important sans concurrent global retirés.
  Total src : 5218 -> 5212. .chat--open garde ses !important
  (conflit réel avec .chat global).
- Parcours automatisés : suite backend complète OK (inscription,
  vérification e-mail, connexion, recette, favori, chat, admin) +
  nouveau spec routes lazy (tsc specs OK, Karma non lancé).
- Limites : pas de test navigateur/téléphone réel ; vérifier après
  déploiement communauté, conversations, profil membre, mon profil,
  icônes (FontAwesome CSS retiré), clair/sombre FR/EN/ES.

## Refonte B suite5 — audit final code (2026-12-24)
- Audit statique 27 templates / 11 pages / modales (connexion, partage,
  photo-recadrage, filtres, notifications, menus chat, dialogues Material
  erreur/succès/avertissement) : boutons tous typés, images toutes avec
  alt, aucun id en double, aucun tabindex positif, aucun lien _blank sans
  rel, champs étiquetés (label englobant ou aria-label), Échap présent
  connexion/partage/filtres/notifications/langue/communauté.
- Traductions : 583 clés statiques |tr vérifiées FR et ES, 0 manquante
  (hors URL d'exemple ; espaces normalisés par le service).
- Corrections : 3 console.log filtres navbar retirés ; page Ajout recette
  gagne un vrai h1 (« Ajouter/Modifier ma recette », slogan bannière en
  paragraphe stylé à l'identique) ; recherche partage recette étiquetée
  aria-label FR/EN/ES.
- Préparation vérification réelle (à faire après déploiement, appareils
  d'Arturo) : 320/390/768/1024/1450/1920, Xiaomi Chrome + iPhone Safari,
  clair/sombre, FR/EN/ES ; parcours inscription→e-mail→validation→
  connexion, ajout recette 4 étapes + brouillon, partage recette chat,
  clic recette chat→carte exacte, Admin mobile (profils/signalements/
  photos/envoi/membres) vs PC complet, son notification Tester, présence
  téléphone/admin, déconnexion appareil révoqué ~12 s.
- Limite honnête : audit code seulement, aucun navigateur réel dans ce
  lot ; ne pas annoncer « 100 % » avant cette grille sur appareils réels.
