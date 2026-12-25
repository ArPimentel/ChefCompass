// Smoke UI Chefs' Compass — contrôles statiques du code livré (routes,
// nav, menus, retour, mobile/desktop/ultrawide, clair/sombre) + contrôle
// lecture seule du site et de l'API en ligne si CC_SMOKE_LIVE=1.
// Aucune écriture, aucun compte. Lancement : node e2e/ui-smoke.js
'use strict';
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const exists = (p) => fs.existsSync(path.join(root, p));
const allStyles = () => fs.readdirSync(path.join(root, 'src/styles'))
  .filter((f) => f.endsWith('.scss'))
  .map((f) => read('src/styles/' + f)).join('\n');

let ok = 0, total = 0;
function check(name, cond) {
  total++;
  if (cond) { ok++; console.log('  ✓ ' + name); }
  else console.log('  ✗ ' + name);
}

console.log('Smoke UI Chefs’ Compass (statique + lecture seule)');
const routing = read('src/app/app-routing.module.ts');
for (const route of ["path: ''", "path: 'recipes'", "path: 'community'",
  "path: 'conversations'", "path: 'favourites'", "path: 'add-recipe'",
  "path: 'mon-profil'", "path: 'admin'"])
  check('Route ' + route, routing.includes(route));

const navbar = fs.readdirSync(path.join(root, 'src/app/component/navbar'))
  .map((f) => read('src/app/component/navbar/' + f)).join('\n');
check('Nav : entrées principales présentes',
  /Accueil|home/i.test(navbar) && /Recettes|recipes/i.test(navbar) &&
  /Communauté|community/i.test(navbar));
check('Cloche notifications dans le header', /bell|notif/i.test(navbar));
check('Recettes mobile : marque bornée, cloche sans chevaucher le titre',
  /brand-name\.brand-name\s*\{[^}]*text-overflow:\s*ellipsis/.test(allStyles()));

const styles = allStyles();
check('Mobile : nav basse ≤640px', /max-width:\s*640px/.test(styles));
check('Desktop/tablette : nav haut dès 641px', /min-width:\s*641px/.test(styles));
check('Ultrawide 2560 : palier ≥2100px', /min-width:\s*2100px/.test(styles));
check('Mode sombre défini', /dark-mode/.test(styles));
check('Accueil : image hero relative (fonctionne partout)',
  read('src/app/pages/homepage/homepage.component.html')
    .includes('src="assets/banners/hero-accueil.webp"'));
check('Accueil sombre : image assombrie',
  /dark-mode[^{]*\.home-hero-img\s*\{[^}]*brightness\(0?\.38\)/.test(styles) ||
  /\.home-hero-img/.test(styles) && /brightness\(\.38\)/.test(styles));
check('Admin : aucun champ code d’accès, bouton taille normale',
  !/Admin access code|admin_token|admin_access/.test(read('src/app/pages/admin/admin.component.html')) &&
  /\.admin_reload\s*\{[^}]*max-width:\s*min\(320px/.test(read('src/app/pages/admin/admin.component.scss')));
check('Communauté mobile : recherche personne dans le flux, marge sous la barre',
  /\.community_filter\.people_search\s*\{[^}]*position:\s*static/.test(styles) &&
  /\.community_filter\.people_search\s*\{[^}]*margin-bottom:\s*12px/.test(styles));
const communityHtml = read('src/app/pages/community/community.component.html');
const communityTs = read('src/app/pages/community/community.component.ts');
check('Communauté humaine : chefs + créations, filtres catégorie/pays custom sans catalogue',
  communityHtml.includes('Latest member creations') &&
  communityHtml.includes('creation-filters__panel') &&
  communityHtml.includes('Apply filters') &&
  !communityHtml.includes('community_recipe-search') &&
  communityTs.includes('appliedCategories') &&
  communityTs.includes('slice(0, this.activeCreationFilterCount ? 24 : 8)'));
check('Admin doublons : détection humaine, aucune fusion automatique',
  read('src/app/pages/admin/admin.component.html').includes('Possible duplicates') &&
  read('src/app/pages/admin/admin.component.ts').includes('possibleDuplicateGroups') &&
  read('src/app/pages/admin/admin.component.ts').includes('Keep separate') === false &&
  read('src/app/pages/admin/admin.component.html').includes('Keep separate (reviewed)'));
check('Notes réelles seulement : aucun demoRating/demoReviews',
  !read('src/app/pages/all-recipes/all-recipes.component.ts').includes('demoRating') &&
  !read('src/app/pages/all-recipes/all-recipes.component.ts').includes('demoReviews') &&
  read('src/app/services/users/users.service.ts').includes('!c.demo && c.score > 0'));
check('Mes recettes : petit catalogue visuel, édition en mode Gérer',
  read('src/app/pages/my-profile/my-profile.component.html').includes('my-recipe__visual') &&
  read('src/app/pages/my-profile/my-profile.component.html').includes('manageRecipes') &&
  read('src/app/pages/my-profile/my-profile.component.html').includes('*ngIf="manageRecipes"') &&
  read('src/app/pages/my-profile/my-profile.component.scss').includes('my-recipe__badge'));

check('Vidéos : carte profil avant formulaire, compteur cohérent, fiche sans doublon auteur', (()=>{const mp=read('src/app/pages/my-profile/my-profile.component.html');const sr=read('src/app/pages/single-recipe/single-recipe.component.html');return mp.indexOf('profile-summary')<mp.indexOf('id="modifier-profil"')&&communityTs.includes('Number(data?.total ?? 0) - this.peopleHidden')&&communityTs.includes('isPublicProfile')&&!communityTs.includes('pendingOwn')&&(sr.match(/recipe_author--name/g)||[]).length===1;})());
check('Profil public propre : recettes et boutons compte visibles', (()=>{const pr=read('src/app/pages/profile/profile.component.html');return pr.includes('<div class="profile_grid">')&&pr.indexOf('account-dashboard')<pr.indexOf('profile_recipes');})());
check('Démo séparée des stats réelles Communauté',
  read('src/app/pages/community/community.component.html').includes('realMemberCount') &&
  read('src/app/pages/community/community.component.html').includes('example profiles (demo)'));
check('Favoris mobile : swipe horizontal recette à recette',
  !read('src/app/component/recipes-display/recipes-display.component.ts').includes("closest('.favourites-layout')) return") &&
  /app-favorites \.favourites-layout \.allrecipes_container > \.infinite-scroll\s*\{[^}]*scroll-snap-type:\s*x mandatory/.test(styles) &&
  /app-favorites app-card-recipes \.card_link \{ touch-action: pan-y/.test(styles));
check('Catalogue : version membre approuvée représentante, refresh à l’entrée',
  read('src/app/services/recipes/recipes.service.ts').includes('representative') &&
  read('src/app/pages/all-recipes/all-recipes.component.ts').includes('refreshAll()') &&
  read('src/app/pages/admin/admin.component.ts').includes('upsertApiRecipe(r.recipe)'));
check('Header mobile : sélecteur réel sans classe .header fantôme',
  !read('src/styles/_iphone-safari-fixes.scss').includes('header.header') &&
  read('src/styles/_iphone-safari-fixes.scss').includes('header:not(.header--home) .nav-bell'));
check('Bandeau flash borné (pas plein écran vert)',
  /\.flash-message/.test(styles) && /max-width:\s*min\(520px/.test(styles));

const appTs = read('src/app/app.component.ts');
check('Retour arrière géré (historique interne)',
  /navigation-history|navigateByUrl|goBack|history/i.test(appTs) ||
  exists('src/app/services/navigation-history'));
check('Menus ⋯ discussions/messages présents',
  /more-horizontal|MoreHorizontal|⋯|\.\.\./.test(
    fs.readdirSync(path.join(root, 'src/app/pages/community'))
      .map((f) => { try { return read('src/app/pages/community/' + f); } catch { return ''; } })
      .join('\n')));

const index = read('src/index.html');
check('SEO : canonical chef-compass.fr',
  index.includes('https://chef-compass.fr/'));
check('Marque Chefs’ Compass dans le titre', /Chefs’ Compass|Chefs' Compass/.test(index));

(async () => {
  if (process.env.CC_SMOKE_LIVE === '1') {
    const site = process.env.CC_SMOKE_URL || 'https://chef-compass.fr/';
    const api = process.env.CC_SMOKE_API || 'https://chefcompass-api-upc4.onrender.com';
    try {
      const r = await fetch(site, { redirect: 'follow' });
      check('Site en ligne répond 200 (' + site + ')', r.status === 200);
      const html = await r.text();
      check('Site en ligne : marque Chefs’ Compass',
        /Chefs’ Compass|Chefs' Compass/.test(html));
    } catch (e) { check('Site en ligne joignable : ' + e.message, false); }
    try {
      const r = await fetch(api + '/health');
      const data = await r.json();
      check('API en ligne : health OK', r.status === 200 && data.ok === true);
      check('API en ligne : recettes présentes', data.recipes > 0);
      console.log('    (health : ' + data.recipes + ' recettes, ' +
        (data.persistence || '?') + ')');
    } catch (e) { check('API en ligne joignable : ' + e.message, false); }
  } else {
    console.log('  (contrôle en ligne sauté : CC_SMOKE_LIVE=1 pour l’activer)');
  }
  console.log('\nRésultat smoke UI : ' + ok + '/' + total + ' contrôles OK');
  if (ok !== total) process.exit(1);
})();
