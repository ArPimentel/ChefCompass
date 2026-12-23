import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import * as countriesList from 'countries-list';

export type Lang = 'fr' | 'en' | 'es';
const KEY = 'chefcompass-lang';

const FR: Record<string, string> = { 'You can explore profiles and recipes as a guest. To chat, log in, then send a connection request that': 'Explore les profils et les recettes en invité. Pour discuter, connecte-toi, puis envoie une demande de connexion que', 'must approve.': 'devra approuver.', 'Approximate cost': 'Coût approximatif', 'serving': 'portion', 'Demo profiles — connection requests are simulated in this browser.': 'Profils de démo — les demandes de connexion sont simulées dans ce navigateur.', 'servings': 'portions', 'Our Community': 'Notre communauté', 'Continue without account': 'Continuer sans compte', 'Conversations and requests': 'Conversations et demandes', 'Edit profile': 'Modifier le profil', 'Explore profiles and recipes as a guest. To chat, log in, then send a connection request that must be approved.': 'Explore les profils et les recettes en invité. Pour discuter, connecte-toi, puis envoie une demande de connexion qui devra être approuvée.', 'Log in to chat with': 'Connecte-toi pour discuter avec', 'My recipes': 'Mes recettes', 'Notifications': 'Notifications', 'Overview': "Vue d'ensemble", 'Remove step': "Supprimer l'étape", 'Settings and security': 'Paramètres et sécurité', 'Show or hide password': 'Afficher ou masquer le mot de passe',  'Log in to unlock conversations': 'Connecte-toi pour débloquer les conversations', 'Explore profiles freely. To chat, sign in and wait for the person to approve your connection request.': 'Explore les profils librement. Pour discuter, connecte-toi et attends que la personne approuve ta demande de connexion.', 'Log in': 'Se connecter', 'No favourites yet': 'Pas encore de favoris', 'Discover recipes and keep the plates you love here.': 'Découvre des recettes et garde ici les plats que tu aimes.', 'Discover recipes': 'Découvrir des recettes', 'No favorites yet': 'Pas encore de favoris', 'No recipe matches these filters': 'Aucune recette ne correspond à ces filtres', 'Try removing one filter or clearing them all to see more recipes.': 'Essaie de retirer un filtre ou de tout effacer pour voir plus de recettes.', 'Clear all filters': 'Tout effacer', 'See all recipes': 'Voir toutes les recettes',
  'Please enter a real recipe title.': 'Veuillez saisir un vrai titre de recette.',
  'The craft of great cooking, shared': 'Le savoir-faire des grandes tables, en partage',
  'For passionate cooks who love technique, seasonality and generous plates.': 'Pour les passionnés qui aiment la technique, la saison et les assiettes généreuses.',
  'Your favourite plates, kept with care': 'Vos plats préférés, conservés avec soin',
  'A personal collection shaped by taste, memory and craft.': 'Une collection personnelle, entre goût, mémoire et savoir-faire.',
  'Plate it like a chef': 'Dressez comme un chef',
  'Share a recipe with precision, pride and a love of detail.': 'Partagez une recette avec précision, fierté et amour du détail.',
  'Your kitchen, your signature': 'Votre cuisine, votre signature',
  'A profile for cooks who keep learning, tasting and refining.': 'Un profil pour les cuisiniers qui apprennent, goûtent et affinent.',
  'Cooking with intention': 'Cuisiner avec intention',
  'ChefCompass celebrates craft, curiosity and the joy of the table.': 'ChefCompass célèbre le savoir-faire, la curiosité et la joie de la table.',
  'A plate worth remembering': 'Une assiette qui reste en mémoire',
  'Technique, balance and flavour in every detail.': 'Technique, équilibre et saveur dans chaque détail.',
  'Create account': 'Créer un compte', 'Create my account': 'Créer mon compte',
  'First name': 'Prénom', 'New here? Create account': 'Nouveau ici ? Créer un compte',
  'Already have an account? Login': 'Déjà un compte ? Se connecter',
  'Demo account: your profile stays in this browser only, no real account yet. Your password is not stored.':
    'Compte démo : ton profil reste dans ce navigateur seulement, pas encore de vrai compte. Ton mot de passe n’est pas stocké.',
  '✓ Account created — your local demo profile is ready.': '✓ Compte créé — ton profil local de démo est prêt.',
  'Please fill in your first name, email and password.': 'Remplis ton prénom, ton e-mail et ton mot de passe.',
  'Public demo — recipes are local demo data; favourites, comments & added recipes stay in your browser. Login / delete need the back-end.':
    'Démo publique — les recettes sont des données locales de démo ; favoris, commentaires et recettes ajoutées restent dans ton navigateur. La connexion et la suppression demandent le back-end.',
  'Global flavours from your kitchen': 'Les saveurs du monde depuis ta cuisine',
  'Dishes, ingredients...': 'Plats, ingrédients…', 'Dishes...': 'Plats…',
  'Filters': 'Filtres', 'Recipe filters': 'Filtres des recettes', 'Close filters': 'Fermer les filtres',
  'countries': 'Pays', 'allergens': 'Allergènes', 'diets': 'Régimes', 'pays': 'Pays',
  'Clear all': 'Tout effacer', 'Apply filters': 'Appliquer les filtres',
  'Maximum time': 'Temps maximum', 'Up to 15 min': 'Jusqu’à 15 min', 'Up to 30 min': 'Jusqu’à 30 min',
  'Up to 1 hour': 'Jusqu’à 1 heure', 'Up to 2 hours': 'Jusqu’à 2 heures', 'Up to': 'Jusqu’à',
  'Difficulty (estimated)': 'Difficulté (estimée)', 'Easy': 'Facile', 'Hard': 'Difficile',
  'Maximum budget': 'Budget maximum', 'Up to €10': 'Jusqu’à 10 €', 'Up to €20': 'Jusqu’à 20 €', 'Up to €30': 'Jusqu’à 30 €',
  'Main ingredient': 'Ingrédient principal', 'Chicken': 'Poulet', 'Beef': 'Bœuf', 'Eggs': 'Œufs',
  'Chocolate': 'Chocolat', 'Potatoes': 'Pommes de terre', 'Spinach': 'Épinards', 'Salmon': 'Saumon',
  'Shrimp': 'Crevettes', 'Cheese': 'Fromage', 'Tomatoes': 'Tomates', 'Mussels': 'Moules', 'Corn': 'Maïs',
  'easy': 'facile', 'medium': 'moyenne', 'hard': 'difficile',
  'Logout': 'Se déconnecter', 'Login': 'Se connecter', 'Home': 'Accueil', 'Community': 'Communauté',
  'Favourites': 'Favoris', 'Favorites': 'Favoris', 'Add Recipes': 'Ajouter', 'All Recipes': 'Recettes', 'Add': 'Ajouter', 'Show more': 'Voir plus', 'Back to top': 'Retour en haut',
  'What are you craving today?': 'Aujourd’hui, tu as envie de quoi ?',
  'Everything': 'Tout', 'Savoury': 'Salé', 'Sweet': 'Doux', 'Spicy': 'Épicé', 'Fresh': 'Frais',
  'Welcome to Chef\'s Compass': 'Bienvenue sur Chef\'s Compass',
  'Here We Go!': 'C\'est parti !',
  'About': 'À propos', 'About The': 'À propos de', 'Team': 'Équipe', 'Our': 'Notre',
  'Web Developer': 'Développeur web', 'Web application': 'Application web',
  'Chef’s Compass is a recipe finding app for you, the user. It helps you find a recipe based on your hunger-tackling desires and any ingredients stocked in your kitchen. Not sure how to use them effectively? Let Chef’s Compass show you the way.':
    'Chef’s Compass t’aide à trouver une recette selon tes envies et les ingrédients que tu as dans ta cuisine. Tu ne sais pas comment les utiliser au mieux ? Laisse Chef’s Compass te montrer le chemin.',
  'Page not found': 'Page introuvable', 'Return Home': 'Retour à l’accueil',
  '© 2023–2026 Chef\'s Compass. All rights reserved': '© 2023–2026 Chef’s Compass. Tous droits réservés',
  'Github': 'GitHub', 'Linkedin': 'LinkedIn',
  'Demo profile': 'Profil démo',
  'Demo profile — example author, not a real member yet': 'Profil démo — auteur d’exemple, pas encore un vrai membre',
  'versions': 'versions', 'version': 'version', 'Demo version': 'Version démo',
  'My profile': 'Mon profil', 'Complete my profile': 'Compléter mon profil', 'Profile photo': 'Photo de profil', 'Bio': 'Bio', 'Specialties': 'Spécialités', 'Save profile': 'Enregistrer mon profil', 'Photo pending moderation, current photo stays visible': 'Photo en attente de modération, votre photo actuelle reste visible', 'Profile saved': 'Profil enregistré', 'Edit my profile': 'Modifier mon profil',
  'My name': 'Mon nom', 'My specialty': 'Ma spécialité', 'My photo': 'Ma photo',
  'Example: Venezuelan home cooking': 'Exemple : cuisine familiale vénézuélienne',
  '✓ Save my profile': '✓ Enregistrer mon profil', '✓ Profile saved in this browser.': '✓ Profil enregistré dans ce navigateur.',
  'Demo: this is your local profile in this browser, not a real account yet. Real accounts will come with the back-end.':
    'Démo : c’est ton profil local dans ce navigateur, pas encore un vrai compte. Les vrais comptes arriveront avec le back-end.',
  'My favourite recipes': 'Mes recettes favorites',
  'No favourites yet — tap the star on a recipe to add it here.': 'Pas encore de favori — touche l’étoile d’une recette pour l’ajouter ici.',
  'Connection requests I sent': 'Demandes de connexion envoyées',
  'No connection request sent yet.': 'Aucune demande de connexion envoyée pour l’instant.',
  'My shared recipes': 'Mes recettes partagées',
  '✏️ Edit': '✏️ Modifier', '🗑 Delete': '🗑 Supprimer',
  '✏️ Edit my recipe': '✏️ Modifier ma recette', '🗑 Delete my recipe': '🗑 Supprimer ma recette',
  'Edit my recipe': 'Modifier ma recette', '✓ Save my changes': '✓ Enregistrer mes modifications',
  'Delete this recipe everywhere? It will disappear from the list, Community, your profile and favourites. This cannot be undone.':
    'Supprimer cette recette partout ? Elle disparaîtra de la liste, de la Communauté, de ton profil et de tes favoris. C’est définitif.',
  'Yes, delete my recipe': 'Oui, supprimer ma recette', 'Keep my recipe': 'Garder ma recette',
  'Your recipe was deleted everywhere in this browser.': 'Ta recette a été supprimée partout dans ce navigateur.',

  'Other versions of this dish': 'Autres versions de ce plat',
  'See this version →': 'Voir cette version →',
  'One dish, several versions — each version belongs to its author. The favourite star saves the exact version you choose.':
    'Un plat, plusieurs versions — chaque version appartient à son auteur. L’étoile favori enregistre la version exacte que tu choisis.',
  'by': 'par', 'Add to favourites': 'Ajouter aux favoris', 'Remove from favourites': 'Retirer des favoris',
  'You haven\'t added any recipes to your favorites.': 'Tu n’as pas encore ajouté de recette à tes favoris.',
  'Budget': 'Budget', 'Country:': 'Pays :', 'Cook Time:': 'Cuisson :', 'Total Time:': 'Temps total :',
  'Ingredients': 'Ingrédients', 'Steps': 'Étapes', 'Recipe by': 'Recette de',
  'Shared from this browser': 'Partagée depuis ce navigateur', 'shared from this browser': 'partagée depuis ce navigateur',
  'See profile & recipes →': 'Voir le profil et les recettes →', 'See profile & recipes': 'Voir le profil et les recettes',
  'Recipe author profile': 'Profil de l’auteur de la recette', 'Recipe author': 'Auteur de la recette',
  'Send this recipe to someone →': 'Envoyer cette recette à quelqu’un →',
  'Comments': 'Commentaires', 'comments in this browser': 'commentaires dans ce navigateur',
  'Write a comment...': 'Écrire un commentaire…', 'Post': 'Publier',
  'Your comment must be at least 5 characters long.': 'Ton commentaire doit faire au moins 5 caractères.',
  'No comments yet — demo comments stay in your browser.': 'Pas encore de commentaire — les commentaires de démo restent dans ton navigateur.',
  'No comment in this browser yet. Tell the cook what you thought!': 'Pas encore de commentaire dans ce navigateur. Dis au cuisinier ce que tu en as pensé !',
  'Comment must be at least 5 characters.': 'Le commentaire doit faire au moins 5 caractères.',
  // Formulaire ajout
  'Add your recipe': 'Ajoute ta recette', 'Share your recipe': 'Partage ta recette',
  'Four easy steps · only * fields are required': 'Quatre étapes faciles · seuls les champs * sont obligatoires',
  'About your recipe': 'À propos de ta recette', 'Tell us about it *': 'Parle-nous-en *',
  'Your first name — your local profile, created once *': 'Ton prénom — ton profil local, créé une seule fois *',
  'Signed by your profile:': 'Signée par ton profil :', 'Example: Arturo': 'Exemple : Arturo',
  'Recipe name *': 'Nom de la recette *', 'Example: Arepas with cheese': 'Exemple : Arepas au fromage',
  'Please give your recipe a name (at least 3 letters).': 'Donne un nom à ta recette (au moins 3 lettres).',
  'Please add your first name so your recipe is signed.': 'Ajoute ton prénom pour signer ta recette.',
  'Example: A family recipe from Venezuela, crispy outside and soft inside. Perfect for breakfast.':
    'Exemple : Une recette de famille du Venezuela, croustillante dehors et moelleuse dedans. Parfaite au petit-déjeuner.',
  'Please write a short description (at least 20 characters).': 'Écris une courte description (au moins 20 caractères).',
  'Type of dish *': 'Type de plat *', 'Choose…': 'Choisir…', 'Please choose a type of dish.': 'Choisis un type de plat.',
  'Country *': 'Pays *', 'Please choose a country.': 'Choisis un pays.',
  'Preparation (minutes)': 'Préparation (minutes)', 'Cooking (minutes)': 'Cuisson (minutes)',
  'Photo of your dish': 'Photo de ton plat', 'Tap here to choose a photo': 'Touche ici pour choisir une photo',
  'or drag and drop it here': 'ou glisse-la et dépose-la ici', 'Change photo': 'Changer la photo', 'Remove': 'Retirer',
  'Optional — without a photo, we show the ChefCompass logo.': 'Facultatif — sans photo, on montre le logo ChefCompass.',
  'Or paste a photo link instead': 'Ou colle plutôt un lien de photo', 'Use this link': 'Utiliser ce lien',
  'Your recipe photo': 'La photo de ta recette', 'Recipe Image': 'Image de la recette',
  'One ingredient per line. Example: Corn flour — 2 cups.': 'Un ingrédient par ligne. Exemple : Farine de maïs — 2 tasses.',
  'Ingredient, e.g. Corn flour': 'Ingrédient, ex. Farine de maïs', 'Quantity, e.g. 2 cups': 'Quantité, ex. 2 tasses',
  '＋ Add an ingredient': '＋ Ajouter un ingrédient', 'Remove ingredient': 'Retirer l’ingrédient',
"Please add at least one ingredient with a real name and a plausible quantity (for example 200 g or a pinch).": "Ajoute au moins un ingrédient au nom réel avec une quantité plausible (par exemple 200 g ou une pincée).",
  'One step at a time, in order. Example: Mix the flour with warm water.': 'Une étape à la fois, dans l’ordre. Exemple : Mélange la farine avec de l’eau tiède.',
  'What do you do in this step?': 'Que fais-tu dans cette étape ?', '＋ Add a step': '＋ Ajouter une étape',
"Please write at least one real step, in full words (at least 10 characters).": "Écris au moins une vraie étape, en toutes lettres (10 caractères minimum).",
  'Allergens (optional)': 'Allergènes (facultatif)', 'Add an allergen…': 'Ajouter un allergène…',
  'Diets (optional)': 'Régimes (facultatif)', 'Add a diet…': 'Ajouter un régime…',
  'Cancel': 'Annuler', '✓ Add my recipe': '✓ Ajouter ma recette', 'Recipe actions': 'Actions de la recette',
  'Demo — your recipe is saved in this browser. You will find it with the search bar and on the Community page.':
    'Démo — ta recette est enregistrée dans ce navigateur. Tu la retrouveras avec la recherche et sur la page Communauté.',
  'That file is not a photo. Please choose an image (JPG or PNG).': 'Ce fichier n’est pas une photo. Choisis une image (JPG ou PNG).',
  'Sorry, this photo could not be read. Try another one.': 'Désolé, cette photo n’a pas pu être lue. Essaie-en une autre.',
  'This link does not look like a web address. Check it and try again.': 'Ce lien ne ressemble pas à une adresse web. Vérifie-le et réessaie.',
  'Photo from link': 'Photo depuis le lien',
  // Catégories / allergènes / régimes / spécialités
  'Appetizers': 'Entrées', 'appetizers': 'entrées', 'Breakfasts': 'Petits-déjeuners', 'breakfasts': 'petits-déjeuners',
  'Desserts': 'Desserts', 'desserts': 'desserts', 'MainDishes': 'Plats principaux', 'mainDishes': 'plats principaux',
  'MainDish': 'Plat principal', 'Main Dish': 'Plat principal', 'SideDishes': 'Accompagnements',
  'Side dishes': 'Accompagnements', 'side dishes': 'accompagnements', 'SideDish': 'Accompagnement', 'Side-Dish': 'Accompagnement',
  'Breakfast': 'Petit-déjeuner', 'Dessert': 'Dessert', 'Appetizer': 'Entrée',
  'Dairy': 'Produits laitiers', 'Egg': 'Œuf', 'Gluten': 'Gluten',
  'pescatarian': 'pescétarien', 'vegan': 'végan', 'vegetarian': 'végétarien',
  'Italian kitchen': 'Cuisine italienne', 'French & Belgian classics': 'Classiques français et belges',
  'Desserts & baking': 'Desserts et pâtisserie', 'Fresh sides & salads': 'Accompagnements frais et salades',
  'World flavours': 'Saveurs du monde', 'Appetizers & sharing': 'Entrées à partager',
  'Various': 'Divers', 'Unknown': 'Inconnu', 'You': 'Toi', 'Your recipes from this browser': 'Tes recettes de ce navigateur',
  'Recipe creator': 'Créateur de la recette', 'Recipe': 'Recette', 'Recipes': 'Recettes',
  'High': 'Élevé', 'Medium': 'Moyen', 'Low': 'Faible', 'Undefined': 'Non défini',
  // Community / profil / conversation
  'Meet the people behind the recipes, connect with them, and discover what the community is cooking.':
    'Rencontre les personnes derrière les recettes, connecte-toi avec elles et découvre ce que la communauté cuisine.',
  'Demo mode — there is no back-end yet: the recipe authors below are example « Demo profiles » so you can see how profiles and connection requests will work. The green/grey presence dot (Online/Offline) is also a demo example — no real member is connected yet. They are not real members yet; connection requests are simulated in this browser, and real accounts, approval and private conversation will come with the back-end.':
    'Mode démo — il n’y a pas encore de back-end : les auteurs ci-dessous sont des « profils démo » d’exemple pour montrer comment les profils et les demandes de connexion fonctionneront. Le point vert/gris de présence (en ligne/hors ligne) est aussi un exemple de démo — aucun vrai membre n’est encore connecté. Les demandes de connexion sont simulées dans ce navigateur ; les vrais comptes, l’approbation et la conversation privée arriveront avec le back-end.',
  'Conversation': 'Conversation', 'People & recipes': 'Personnes et recettes', 'Community sections': 'Sections de la communauté',
  'A conversation is addressed to a person from the community. Here are all the profiles — the dot shows presence:':
    'Une conversation s’adresse à une personne de la communauté. Voici tous les profils — le point montre la présence :',
  'Online': 'En ligne', 'Offline': 'Hors ligne', '· demo presence': '· présence démo',
  'Offline (demo example, no real member is connected yet). Open a profile, send a connection request, and once they approve, you can talk and send recipes.':
    'Hors ligne (exemple de démo, aucun vrai membre n’est encore connecté). Ouvre un profil, envoie une demande de connexion, et une fois approuvée, vous pourrez parler et vous envoyer des recettes.',
  '— demo presence example, no real member is connected yet; real status will come with accounts and the back-end.':
    '— exemple de présence de démo, aucun vrai membre n’est encore connecté ; le vrai statut arrivera avec les comptes et le back-end.',
  'People in the community': 'Les personnes de la communauté', 'shared recipes': 'recettes partagées',
  'Filter community recipes': 'Filtrer les recettes de la communauté',
  'Filter community recipes, countries...': 'Filtrer les recettes, les pays…',
  'No community recipe matches your filter yet.': 'Aucune recette de la communauté ne correspond encore à ton filtre.',
  'Cooked something worth sharing?': 'Tu as cuisiné quelque chose qui vaut le partage ?',
  'Add your recipe and it will appear here, in this browser, right away.':
    'Ajoute ta recette et elle apparaîtra ici, dans ce navigateur, tout de suite.',
  'Be the first to share one': 'Sois le premier à en partager une',
  'See their recipes': 'Voir ses recettes', 'Cancel request': 'Annuler la demande', 'Cancel this request': 'Annuler cette demande',
  'This is you — recipes shared from this browser': 'C’est toi — recettes partagées depuis ce navigateur',
  'This is your own profile. Conversations here are with other community members, from their profile.':
    'C’est ton propre profil. Les conversations se font avec les autres membres de la communauté, depuis leur profil.',
  '★ Add any of these recipes to your list freely — no connection needed.':
    '★ Ajoute librement ces recettes à ta liste — aucune connexion nécessaire.',
  'Available after connection approval': 'Disponible après approbation de la connexion',
  'Message (available after connection approval)': 'Message (disponible après approbation de la connexion)',
  'Send a recipe (available after approval)': 'Envoyer une recette (disponible après approbation)',
  'Send': 'Envoyer', 'Open the conversation preview (demo)': 'Ouvrir l’aperçu de la conversation (démo)',
  'Demo: this request is simulated and saved only in this browser. Real approval and private conversation will come with the back-end and user accounts.':
    'Démo : cette demande est simulée et enregistrée seulement dans ce navigateur. La vraie approbation et la conversation privée arriveront avec le back-end et les comptes utilisateurs.',
  'Demo: saved only in this browser, you can cancel it below. Real sending will come with accounts and the back-end.':
    'Démo : enregistré seulement dans ce navigateur, tu peux annuler ci-dessous. Le vrai envoi arrivera avec les comptes et le back-end.',
  'Demo: these are example profiles and sending is simulated in this browser. Real sending will come with accounts and the back-end.':
    'Démo : ce sont des profils d’exemple et l’envoi est simulé dans ce navigateur. Le vrai envoi arrivera avec les comptes et le back-end.',
  'Recipe attached:': 'Recette jointe :',
  // Envoi recette
  'Send this recipe — to who?': 'Envoyer cette recette — à qui ?',
  'Your friends': 'Tes amis', 'Search a person…': 'Rechercher une personne…',
  'No person found.': 'Aucune personne trouvée.', 'Back': 'Retour', 'Done': 'Terminé',
  'Send the request with this recipe': 'Envoyer la demande avec cette recette',
  'Choose someone else': 'Choisir quelqu’un d’autre',
  'Request saved in this browser for': 'Demande enregistrée dans ce navigateur pour',
  'Demo: the request is simulated in this browser. Nothing is really sent yet — real sending will come with accounts and the back-end.': 'Démo : la demande est simulée dans ce navigateur. Rien n’est vraiment envoyé pour l’instant — le vrai envoi viendra avec les comptes et le back-end.',
  'Demo: simulated here only — nothing has really been sent yet.': 'Démo : simulé ici seulement — rien n’a vraiment été envoyé pour l’instant.',
 'The recipe': 'La recette',
  'View the recipe': 'Voir la recette', 'View the author\'s profile': 'Voir le profil de l’auteur',
  'Step 1 — Choose the person': 'Étape 1 — Choisis la personne',
  'who will receive this recipe. Nothing is sent until you choose someone and confirm.':
    'qui recevra cette recette. Rien n’est envoyé tant que tu n’as pas choisi quelqu’un et confirmé.',
  '← Choose someone else': '← Choisir quelqu’un d’autre', 'Send to someone else': 'Envoyer à quelqu’un d’autre',
  // Connexion / modales
  'Email': 'E-mail', 'Password': 'Mot de passe', 'Show password': 'Afficher le mot de passe', 'Hide password': 'Masquer le mot de passe', 'Confirm': 'Confirmer', 'Close': 'Fermer', 'Close login': 'Fermer la connexion',
  'Continuer sans se connecter': 'Continuer sans se connecter', 'Continue without logging in': 'Continuer sans se connecter',
  'Demo — login requires the back-end.': 'Démo — la connexion demande le back-end.',
  'Demo — deleting a recipe requires the back-end, nothing was deleted.': 'Démo — supprimer une recette demande le back-end, rien n’a été supprimé.',
  'Demo — deleting a recipe requires the back-end.': 'Démo — supprimer une recette demande le back-end.',
  'Démo — nécessite le back-end': 'Démo — nécessite le back-end',
  'Error': 'Erreur', 'Warning': 'Attention', 'Operation successful': 'Opération réussie',
  'Your form has been submitted successfully!': 'Ton formulaire a bien été envoyé !',
  'Comments (': 'Commentaires (', 'In my list': 'Dans ma liste', 'Add to my list': 'Ajouter à ma liste',
  'Demo — login requires the back-end. Favourites and comments work locally in your browser.': 'Démo — la connexion demande le back-end. Les favoris et commentaires fonctionnent localement dans ton navigateur.',
  'Your browser storage is full. Remove the photo or choose a smaller one, then try again.': 'Le stockage de ton navigateur est plein. Retire la photo ou choisis-en une plus petite, puis réessaie.',
  'Connect with': 'Se connecter avec', 'Message': 'Message à', 'Step 2 — Send to': 'Étape 2 — Envoyer à',
  'Request sent — waiting for': 'Demande envoyée — en attente de', 'to approve.': 'pour approbation.',
  'Connection request sent — waiting for': 'Demande de connexion envoyée — en attente de',
  '✓ Request sent to': '✓ Demande envoyée à', '— waiting for approval.': '— en attente d’approbation.',
  'No recipe from': 'Pas encore de recette de', 'in this browser yet.': 'dans ce navigateur.',
  'Hello, Chef!': 'Bonjour, Chef !', 'Welcome to Chef\'s Compass. Explore flavors and inspiration at your fingertips': 'Bienvenue sur Chef’s Compass. Explore les saveurs et l’inspiration du bout des doigts',
  '🔒 To talk with': '🔒 Pour parler avec',
  'and send them recipes, first send a connection request from their profile. They approve it, then the conversation opens.': 'et lui envoyer des recettes, envoie d’abord une demande de connexion depuis son profil. Il ou elle approuve, puis la conversation s’ouvre.',
  'Go to': 'Aller sur le profil de', "'s profile to connect": 'pour se connecter',
  'Demo preview: this request is simulated in this browser. The real approval and private conversation will come with the back-end and user accounts. Nothing has been sent to': 'Aperçu démo : cette demande est simulée dans ce navigateur. La vraie approbation et la conversation privée arriveront avec le back-end et les comptes utilisateurs. Rien n’a encore été envoyé à',
  'yet.': 'pour l’instant.',
  'Demo: simulated in this browser only — nothing has really been sent to': 'Démo : simulé dans ce navigateur seulement — rien n’a vraiment été envoyé à',
  'yet. Real approval and conversation will come with accounts and the back-end.': 'pour l’instant. La vraie approbation et la conversation arriveront avec les comptes et le back-end.',
  'If': 'Si', 'approves, your conversation opens and the recipe is sent in the thread.': 'approuve, votre conversation s’ouvre et la recette est envoyée dans le fil.',
  'refuses, nothing is sent.': 'refuse, rien n’est envoyé.',
  'approves, this recipe will be sent in your conversation. If': 'approuve, cette recette sera envoyée dans votre conversation. Si',
  'You already sent': 'Tu as déjà envoyé à', 'a connection request. This will attach the recipe to that request.': 'une demande de connexion. La recette sera jointe à cette demande.',
  'Recipe attached to your request to': 'Recette jointe à ta demande à',
  'receives your connection request, with this recipe attached.': 'reçoit ta demande de connexion, avec cette recette jointe.',
  'is attached. If': 'est jointe. Si',
  'approves, the conversation opens and the recipe goes into the thread. If they refuse, nothing is sent.': 'approuve, la conversation s’ouvre et la recette part dans le fil. En cas de refus, rien n’est envoyé.',
  '— it will be sent in your conversation if': '— elle sera envoyée dans votre conversation si',
  'approves; if they refuse, nothing is sent.': 'approuve ; en cas de refus, rien n’est envoyé.',
  '🔒 Private conversation and sending recipes unlock only after': '🔒 La conversation privée et l’envoi de recettes se débloquent seulement après l’approbation de',
  'approves your connection request.': 'de ta demande de connexion.',
  'Online,': 'En ligne,', 'recipe': 'recette', '· saved in this browser': '· enregistré dans ce navigateur',
  '— example author of the demo, not a real member yet. Real accounts will come with the back-end.': '— auteur d’exemple de la démo, pas encore un vrai membre. Les vrais comptes arriveront avec le back-end.',
  'Your rating and comment will be signed by your local profile.': 'Ta note et ton commentaire seront signés par ton profil local.',
  'Demo profile — example comment, not a real member yet': 'Profil démo — commentaire d’exemple, pas encore un vrai membre',
  'Your local profile · saved in this browser': 'Ton profil local · enregistré dans ce navigateur',
  'Rating': 'Note',
  'Example comment: I tried this recipe and loved the flavours!': 'Commentaire d’exemple : j’ai essayé cette recette et j’ai adoré les saveurs !',
  'Example comment: clear steps, I will make it again this weekend.': 'Commentaire d’exemple : étapes claires, je la referai ce week-end.',
  'waiting for approval': 'en attente d’approbation',
  'Waiting for approval…': 'En attente d’approbation…',
  'Connect first, then write here…': 'Connecte-toi d’abord, puis écris ici…',
  'Search recipes': 'Rechercher des recettes',
  'Previous recipes': 'Recettes précédentes', 'Next recipes': 'Recettes suivantes',
  'Settings': 'Réglages', 'Dark mode': 'Mode sombre', 'Light mode': 'Mode clair', 'Share recipe': 'Partager la recette', 'Country': 'Pays',
  'Remove from my list': 'Retirer de ma liste',
  'Send this recipe to someone': 'Envoyer cette recette à quelqu’un',
  'Create an account or log in to send your connection request. Your request is saved and you will come back to this profile after logging in. Chat opens only after': 'Crée un compte ou connecte-toi pour envoyer ta demande de connexion. Ta demande est enregistrée et tu reviendras sur ce profil après connexion. La discussion s’ouvre seulement après que',
  'approves.': 'l’approuve.',
};

// Messages du branchement API (compte, communauté, admin, favoris) FR/ES.
const FR_API: Record<string, string> = {
  "Recipes loaded from the ChefCompass API (approved only). Demo profiles stay labelled; comments stay in your browser.": "Recettes chargées depuis l’API ChefCompass (approuvées seulement). Les profils démo restent étiquetés ; les commentaires restent dans ton navigateur.",
  "API unreachable — demo fallback: recipes are local demo data; favourites, comments & added recipes stay in your browser.": "API injoignable — fallback démo : les recettes sont des données locales de démo ; favoris, commentaires et recettes ajoutées restent dans ton navigateur.",
  "Loading recipes…": "Chargement des recettes…",
  "Approved profiles from the API are shown first. Demo profiles stay labelled and their requests are simulated in this browser.": "Les profils approuvés de l’API sont affichés en premier. Les profils démo restent étiquetés et leurs demandes sont simulées dans ce navigateur.",
  "No approved profile yet on the API. Demo profiles below are labelled examples; their requests are simulated in this browser.": "Aucun profil approuvé pour l’instant sur l’API. Les profils démo ci-dessous sont des exemples étiquetés ; leurs demandes sont simulées dans ce navigateur.",
  "API unreachable — demo fallback: demo profiles, connection requests simulated in this browser.": "API injoignable — fallback démo : profils démo, demandes de connexion simulées dans ce navigateur.",
  "Loading approved profiles…": "Chargement des profils approuvés…",
  "Approved profile": "Profil approuvé",
  "Approved member": "Membre approuvé",
  "Profile awaiting approval": "Profil en attente de validation",
  "Your profile is awaiting approval: conversation requests are blocked until an administrator approves it. Nothing was sent.": "Ton profil est en attente de validation : les demandes de conversation sont bloquées jusqu’à l’approbation par l’administrateur. Rien n’a été envoyé.",
  "The API did not answer: nothing was sent. Try again.": "L’API n’a pas répondu : rien n’a été envoyé. Réessaie.",
  "The API did not answer: the request was not cancelled. Try again.": "L’API n’a pas répondu : la demande n’a pas été annulée. Réessaie.",
  "The API did not answer: the request was not changed. Try again.": "L’API n’a pas répondu : la demande n’a pas été modifiée. Réessaie.",
  "Requests waiting for your approval": "Demandes en attente de ton approbation",
  "Approve": "Valider",
  "Refuse": "Refuser",
  "Approved profiles receive a real request through the API. Demo profiles are labelled examples: sending to them is simulated in this browser.": "Les profils approuvés reçoivent une vraie demande via l’API. Les profils démo sont des exemples étiquetés : l’envoi vers eux est simulé dans ce navigateur.",
  "Real request through the API: it is sent only if the API confirms it.": "Vraie demande via l’API : elle n’est envoyée que si l’API la confirme.",
  "Sent through the API and waiting for approval. You can cancel it below.": "Envoyée via l’API, en attente d’approbation. Tu peux l’annuler ci-dessous.",
  "Demo: saved only in this browser, you can cancel it below.": "Démo : enregistrée dans ce navigateur seulement, tu peux l’annuler ci-dessous.",
  "Demo: simulated in this browser only — nothing has really been sent to": "Démo : simulé dans ce navigateur seulement — rien n’a vraiment été envoyé à",
  "yet.": "pour l’instant.",
  "Request approved by": "Demande approuvée par",
  "Private messaging is not available yet in the API: no message can be sent here for now.": "La messagerie privée n’est pas encore disponible dans l’API : aucun message ne peut être envoyé ici pour l’instant.",
  "Demo preview: this request is simulated in this browser. Nothing has been sent to": "Aperçu démo : cette demande est simulée dans ce navigateur. Rien n’a été envoyé à",
  "Real request sent through the API. The conversation opens after approval; private messaging is not available yet in the API.": "Vraie demande envoyée via l’API. La conversation s’ouvre après approbation ; la messagerie privée n’est pas encore disponible dans l’API.",
  "— example author of the demo, not a real member.": "— auteur d’exemple de la démo, pas un vrai membre.",
  "Your profile is awaiting administrator approval: it is not visible in the community yet.": "Ton profil est en attente de validation par l’administrateur : il n’est pas encore visible dans la communauté.",
  "Approved profile — visible in the community.": "Profil approuvé — visible dans la communauté.",
  "Demo: this is your local profile in this browser, not a real account yet.": "Démo : c’est ton profil local dans ce navigateur, pas encore un vrai compte.",
  "— demo presence example.": "— présence d’exemple démo.",
  "Real request through the API. Private messaging is not available yet in the API.": "Vraie demande via l’API. La messagerie privée n’est pas encore disponible dans l’API.",
  "Demo: this request is simulated and saved only in this browser. Nothing has really been sent.": "Démo : cette demande est simulée et enregistrée dans ce navigateur seulement. Rien n’a vraiment été envoyé.",
  "Open the conversation": "Ouvrir la conversation",
  "Real requests sent through the API": "Vraies demandes envoyées via l’API",
  "approved": "approuvée",
  "Log in with an approved profile to send a real request. Nothing was sent.": "Connecte-toi avec un profil approuvé pour envoyer une vraie demande. Rien n’a été envoyé.",
  "Demo: the request is simulated in this browser. Nothing is really sent.": "Démo : la demande est simulée dans ce navigateur. Rien n’est vraiment envoyé.",
  "Request sent through the API to": "Demande envoyée via l’API à",
  "Demo: simulated here only — nothing has really been sent.": "Démo : simulé ici seulement — rien n’a vraiment été envoyé.",
  "ChefCompass moderation": "Modération ChefCompass",
  "Admin: profiles, photos and roles. Moderator: photos and content only.": "Admin : profils, photos et rôles. Modérateur : photos et contenu seulement.",
  "Admin token (if not signed in as admin)": "Token admin (si pas connecté admin)",
  "Load the queue": "Charger la file",
  "Loading…": "Chargement…",
  "API unreachable: the moderation queue could not be loaded. Nothing was changed.": "API injoignable : la file de modération n’a pas pu être chargée. Rien n’a été modifié.",
  "Access refused: sign in with an approved admin/moderator account, or enter the admin token.": "Accès refusé : connecte-toi avec un compte admin/modérateur approuvé, ou saisis le token admin.",
  "API unreachable: the action was not applied. Try again.": "API injoignable : l’action n’a pas été appliquée. Réessaie.",
  "The API refused this action. Nothing was changed.": "L’API a refusé cette action. Rien n’a été modifié.",
  "Profile approved.": "Profil validé.",
  "Profile rejected.": "Profil refusé.",
  "Image approved.": "Photo validée.",
  "Image rejected.": "Photo refusée.",
  "Role updated.": "Rôle mis à jour.",
  "Your role:": "Ton rôle :",
  "Admin": "Admin",
  "Moderator": "Modérateur",
  "Profiles awaiting approval": "Profils en attente de validation",
  "No profile awaiting approval.": "Aucun profil en attente de validation.",
  "Photos awaiting moderation": "Photos en attente de modération",
  "No photo awaiting moderation.": "Aucune photo en attente de modération.",
  "Profile photo": "Photo de profil",
  "Recipe photo": "Photo de recette",
  "Roles": "Rôles",
  "Role": "Rôle",
  "User": "Utilisateur",
  "Apply": "Appliquer",
  "Sign in to complete your profile. Nothing is simulated here.": "Connecte-toi pour compléter ton profil. Rien n’est simulé ici.",
  "Your session is no longer valid: sign in again.": "Ta session n’est plus valable : reconnecte-toi.",
  "API unreachable: your profile could not be loaded. Try again.": "API injoignable : ton profil n’a pas pu être chargé. Réessaie.",
  "Photo refused: JPG, PNG or WebP, 5 MB maximum.": "Photo refusée : JPG, PNG ou WebP, 5 Mo maximum.",
  "Unreadable photo, try another one.": "Photo illisible, essaie-en une autre.",
  "Your profile is awaiting administrator approval: editing unlocks after approval. Nothing was saved.": "Ton profil est en attente de validation par l’administrateur : l’édition se débloque après validation. Rien n’a été enregistré.",
  "Photo refused by the server: JPG, PNG or WebP, 200×200 minimum, 5 MB maximum. Nothing was saved.": "Photo refusée par le serveur : JPG, PNG ou WebP, 200×200 minimum, 5 Mo maximum. Rien n’a été enregistré.",
  "API unreachable: your profile was not saved. Try again.": "API injoignable : ton profil n’a pas été enregistré. Réessaie.",
  "Try again": "Réessayer",
  "Last name": "Nom",
  "Saving…": "Enregistrement…",
  "Your profile is awaiting administrator approval: it is not visible in the community yet, and editing unlocks after approval.": "Ton profil est en attente de validation par l’administrateur : il n’est pas encore visible dans la communauté, et l’édition se débloque après validation.",
  "Your profile was rejected by the administrator.": "Ton profil a été refusé par l’administrateur.",
  "Favourites synced with your account.": "Favoris synchronisés avec ton compte.",
  "Syncing favourites…": "Synchronisation des favoris…",
  "API unreachable: favourites are kept in this browser only for now.": "API injoignable : les favoris restent dans ce navigateur seulement pour l’instant.",
  "Favourites kept in this browser. Sign in to sync them with your account.": "Favoris gardés dans ce navigateur. Connecte-toi pour les synchroniser avec ton compte.",
  "Continue": "Continuer",
  "Your profile is awaiting administrator approval: publishing unlocks after approval. Nothing was published.": "Ton profil est en attente de validation par l’administrateur : la publication se débloque après validation. Rien n’a été publié.",
  "The API refused this recipe. Nothing was published; check the photo and try again.": "L’API a refusé cette recette. Rien n’a été publié ; vérifie la photo et réessaie."
};
const ES_API: Record<string, string> = {
  "Recipes loaded from the ChefCompass API (approved only). Demo profiles stay labelled; comments stay in your browser.": "Recetas cargadas desde la API de ChefCompass (solo aprobadas). Los perfiles demo siguen etiquetados; los comentarios se quedan en tu navegador.",
  "API unreachable — demo fallback: recipes are local demo data; favourites, comments & added recipes stay in your browser.": "API no disponible — alternativa demo: las recetas son datos locales de demostración; favoritos, comentarios y recetas añadidas se quedan en tu navegador.",
  "Loading recipes…": "Cargando recetas…",
  "Approved profiles from the API are shown first. Demo profiles stay labelled and their requests are simulated in this browser.": "Los perfiles aprobados de la API se muestran primero. Los perfiles demo siguen etiquetados y sus solicitudes se simulan en este navegador.",
  "No approved profile yet on the API. Demo profiles below are labelled examples; their requests are simulated in this browser.": "Aún no hay perfiles aprobados en la API. Los perfiles demo de abajo son ejemplos etiquetados; sus solicitudes se simulan en este navegador.",
  "API unreachable — demo fallback: demo profiles, connection requests simulated in this browser.": "API no disponible — alternativa demo: perfiles demo, solicitudes de conexión simuladas en este navegador.",
  "Loading approved profiles…": "Cargando perfiles aprobados…",
  "Approved profile": "Perfil aprobado",
  "Approved member": "Miembro aprobado",
  "Profile awaiting approval": "Perfil en espera de validación",
  "Your profile is awaiting approval: conversation requests are blocked until an administrator approves it. Nothing was sent.": "Tu perfil está en espera de validación: las solicitudes de conversación están bloqueadas hasta que un administrador lo apruebe. No se envió nada.",
  "The API did not answer: nothing was sent. Try again.": "La API no respondió: no se envió nada. Inténtalo de nuevo.",
  "The API did not answer: the request was not cancelled. Try again.": "La API no respondió: la solicitud no se canceló. Inténtalo de nuevo.",
  "The API did not answer: the request was not changed. Try again.": "La API no respondió: la solicitud no se modificó. Inténtalo de nuevo.",
  "Requests waiting for your approval": "Solicitudes en espera de tu aprobación",
  "Approve": "Aprobar",
  "Refuse": "Rechazar",
  "Approved profiles receive a real request through the API. Demo profiles are labelled examples: sending to them is simulated in this browser.": "Los perfiles aprobados reciben una solicitud real a través de la API. Los perfiles demo son ejemplos etiquetados: enviarles algo se simula en este navegador.",
  "Real request through the API: it is sent only if the API confirms it.": "Solicitud real a través de la API: solo se envía si la API la confirma.",
  "Sent through the API and waiting for approval. You can cancel it below.": "Enviada a través de la API, esperando aprobación. Puedes cancelarla abajo.",
  "Demo: saved only in this browser, you can cancel it below.": "Demo: guardada solo en este navegador, puedes cancelarla abajo.",
  "Demo: simulated in this browser only — nothing has really been sent to": "Demo: simulado solo en este navegador — en realidad no se ha enviado nada a",
  "yet.": "todavía.",
  "Request approved by": "Solicitud aprobada por",
  "Private messaging is not available yet in the API: no message can be sent here for now.": "La mensajería privada aún no está disponible en la API: por ahora no se puede enviar ningún mensaje aquí.",
  "Demo preview: this request is simulated in this browser. Nothing has been sent to": "Vista previa demo: esta solicitud se simula en este navegador. No se ha enviado nada a",
  "Real request sent through the API. The conversation opens after approval; private messaging is not available yet in the API.": "Solicitud real enviada a través de la API. La conversación se abre tras la aprobación; la mensajería privada aún no está disponible en la API.",
  "— example author of the demo, not a real member.": "— autor de ejemplo de la demo, no es un miembro real.",
  "Your profile is awaiting administrator approval: it is not visible in the community yet.": "Tu perfil está en espera de validación del administrador: aún no es visible en la comunidad.",
  "Approved profile — visible in the community.": "Perfil aprobado — visible en la comunidad.",
  "Demo: this is your local profile in this browser, not a real account yet.": "Demo: este es tu perfil local en este navegador, aún no es una cuenta real.",
  "— demo presence example.": "— presencia de ejemplo demo.",
  "Real request through the API. Private messaging is not available yet in the API.": "Solicitud real a través de la API. La mensajería privada aún no está disponible en la API.",
  "Demo: this request is simulated and saved only in this browser. Nothing has really been sent.": "Demo: esta solicitud se simula y se guarda solo en este navegador. En realidad no se ha enviado nada.",
  "Open the conversation": "Abrir la conversación",
  "Real requests sent through the API": "Solicitudes reales enviadas a través de la API",
  "approved": "aprobada",
  "Log in with an approved profile to send a real request. Nothing was sent.": "Inicia sesión con un perfil aprobado para enviar una solicitud real. No se envió nada.",
  "Demo: the request is simulated in this browser. Nothing is really sent.": "Demo: la solicitud se simula en este navegador. En realidad no se envía nada.",
  "Request sent through the API to": "Solicitud enviada a través de la API a",
  "Demo: simulated here only — nothing has really been sent.": "Demo: simulado aquí solamente — en realidad no se ha enviado nada.",
  "ChefCompass moderation": "Moderación de ChefCompass",
  "Admin: profiles, photos and roles. Moderator: photos and content only.": "Admin: perfiles, fotos y roles. Moderador: solo fotos y contenido.",
  "Admin token (if not signed in as admin)": "Token de admin (si no has iniciado sesión como admin)",
  "Load the queue": "Cargar la cola",
  "Loading…": "Cargando…",
  "API unreachable: the moderation queue could not be loaded. Nothing was changed.": "API no disponible: la cola de moderación no pudo cargarse. No se modificó nada.",
  "Access refused: sign in with an approved admin/moderator account, or enter the admin token.": "Acceso rechazado: inicia sesión con una cuenta admin/moderador aprobada o introduce el token de admin.",
  "API unreachable: the action was not applied. Try again.": "API no disponible: la acción no se aplicó. Inténtalo de nuevo.",
  "The API refused this action. Nothing was changed.": "La API rechazó esta acción. No se modificó nada.",
  "Profile approved.": "Perfil aprobado.",
  "Profile rejected.": "Perfil rechazado.",
  "Image approved.": "Foto aprobada.",
  "Image rejected.": "Foto rechazada.",
  "Role updated.": "Rol actualizado.",
  "Your role:": "Tu rol:",
  "Admin": "Admin",
  "Moderator": "Moderador",
  "Profiles awaiting approval": "Perfiles en espera de validación",
  "No profile awaiting approval.": "Ningún perfil en espera de validación.",
  "Photos awaiting moderation": "Fotos en espera de moderación",
  "No photo awaiting moderation.": "Ninguna foto en espera de moderación.",
  "Profile photo": "Foto de perfil",
  "Recipe photo": "Foto de receta",
  "Roles": "Roles",
  "Role": "Rol",
  "User": "Usuario",
  "Apply": "Aplicar",
  "Sign in to complete your profile. Nothing is simulated here.": "Inicia sesión para completar tu perfil. Aquí no se simula nada.",
  "Your session is no longer valid: sign in again.": "Tu sesión ya no es válida: inicia sesión de nuevo.",
  "API unreachable: your profile could not be loaded. Try again.": "API no disponible: tu perfil no pudo cargarse. Inténtalo de nuevo.",
  "Photo refused: JPG, PNG or WebP, 5 MB maximum.": "Foto rechazada: JPG, PNG o WebP, máximo 5 MB.",
  "Unreadable photo, try another one.": "Foto ilegible, prueba otra.",
  "Your profile is awaiting administrator approval: editing unlocks after approval. Nothing was saved.": "Tu perfil está en espera de validación del administrador: la edición se desbloquea tras la validación. No se guardó nada.",
  "Photo refused by the server: JPG, PNG or WebP, 200×200 minimum, 5 MB maximum. Nothing was saved.": "Foto rechazada por el servidor: JPG, PNG o WebP, mínimo 200×200, máximo 5 MB. No se guardó nada.",
  "API unreachable: your profile was not saved. Try again.": "API no disponible: tu perfil no se guardó. Inténtalo de nuevo.",
  "Try again": "Intentar de nuevo",
  "Last name": "Apellido",
  "Saving…": "Guardando…",
  "Your profile is awaiting administrator approval: it is not visible in the community yet, and editing unlocks after approval.": "Tu perfil está en espera de validación del administrador: aún no es visible en la comunidad y la edición se desbloquea tras la validación.",
  "Your profile was rejected by the administrator.": "Tu perfil fue rechazado por el administrador.",
  "Favourites synced with your account.": "Favoritos sincronizados con tu cuenta.",
  "Syncing favourites…": "Sincronizando favoritos…",
  "API unreachable: favourites are kept in this browser only for now.": "API no disponible: los favoritos se quedan en este navegador por ahora.",
  "Favourites kept in this browser. Sign in to sync them with your account.": "Favoritos guardados en este navegador. Inicia sesión para sincronizarlos con tu cuenta.",
  "Continue": "Continuar",
  "Your profile is awaiting administrator approval: publishing unlocks after approval. Nothing was published.": "Tu perfil está en espera de validación del administrador: la publicación se desbloquea tras la validación. No se publicó nada.",
  "The API refused this recipe. Nothing was published; check the photo and try again.": "La API rechazó esta receta. No se publicó nada; revisa la foto e inténtalo de nuevo."
};

const DESCRIPTIONS_FR: Record<string, string> = {
  'Golden Venezuelan corn cakes, crisp outside and soft inside, split open and filled with reina pepiada, cheese or perico.': 'Galettes de maïs vénézuéliennes dorées, croustillantes dehors et moelleuses dedans, ouvertes et garnies de reina pepiada, fromage ou perico.',
  'Indulgent and moist chocolate cake, perfect for chocoholics and special occasions.': 'Gâteau au chocolat fondant et moelleux, parfait pour les chocoholics et les grandes occasions.',
  'Luscious Italian dessert with layers of coffee-soaked ladyfingers and creamy mascarpone cheese, dusted with cocoa.': 'Délicieux dessert italien en couches de biscuits imbibés de café et de mascarpone crémeux, saupoudré de cacao.',
  'Hearty Italian pasta dish with rich tomato sauce, ground beef, and aromatic herbs.': 'Plat de pâtes italien généreux, sauce tomate riche, bœuf haché et herbes aromatiques.',
  'Creamy avocado dip with fresh lime juice, red onion, tomato, cilantro, and jalapeño pepper.': 'Dip d’avocat crémeux au citron vert, oignon rouge, tomate, coriandre et piment jalapeño.',
  'Quick and healthy dish with tender chicken, crisp vegetables, and a savory stir-fry sauce.': 'Plat rapide et sain au poulet tendre, légumes croquants et sauce sautée savoureuse.',
  'Light and fluffy scrambled eggs, perfect for a quick and satisfying breakfast.': 'Œufs brouillés légers et moelleux, parfaits pour un petit-déjeuner rapide et rassasiant.',
  'Classic dessert with a buttery crust and sweet and tangy apple filling, perfect for special occasions.': 'Dessert classique à la pâte beurrée et garniture de pommes douce et acidulée, parfait pour les grandes occasions.',
  'Fiery stir-fry dish with chicken, Thai basil leaves, chili peppers, and a blend of savory sauces.': 'Plat sauté relevé au poulet, basilic thaï, piments et mélange de sauces savoureuses.',
  'Creamy mashed potatoes infused with aromatic garlic, creating a flavorful side dish.': 'Purée de pommes de terre crémeuse parfumée à l’ail, un accompagnement plein de goût.',
  'Soft and moist vanilla-flavored cupcakes crowned with creamy frosting, perfect for special occasions.': 'Cupcakes moelleux à la vanille surmontés d’un glaçage crémeux, parfaits pour les grandes occasions.',
  'Comforting dish of tender beef strips, mushrooms, and onions cooked in a creamy sauce, ideal for special occasions.': 'Plat réconfortant de bœuf tendre, champignons et oignons en sauce crémeuse, idéal pour les grandes occasions.',
  'Refreshing skewers featuring fresh mozzarella, cherry tomatoes, and basil leaves, drizzled with balsamic glaze.': 'Brochettes fraîches de mozzarella, tomates cerises et basilic, arrosées d’un filet balsamique.',
  'Fluffy and golden breakfast staples, perfect for a leisurely morning meal.': 'Classique moelleux et doré du petit-déjeuner, parfait pour un matin tranquille.',
  'Breaded chicken cutlets topped with marinara sauce, melted cheese, and served with spaghetti.': 'Escalopes de poulet panées, sauce marinara et fromage fondu, servies avec des spaghettis.',
  'Irresistible homemade cookies loaded with chunks of rich chocolate for chocoholics and special occasions.': 'Cookies maison irrésistibles pleins de morceaux de chocolat, pour les chocoholics et les grandes occasions.',
  'Crispy and flavorful roasted Brussels sprouts seasoned with olive oil, garlic, and a touch of salt.': 'Choux de Bruxelles rôtis croustillants et savoureux, huile d’olive, ail et une touche de sel.',
  'Traditional Japanese rolls made with vinegared rice, fresh seafood or vegetables, and wrapped in seaweed.': 'Rouleaux japonais traditionnels au riz vinaigré, fruits de mer frais ou légumes, enveloppés d’algue.',
  'Classic Belgian dish of steamed mussels served with crispy golden fries.': 'Plat belge classique de moules cuites à la vapeur, servies avec des frites dorées et croustillantes.',
  'Tender veal stew cooked in a creamy white sauce with vegetables, herbs, and aromatic spices.': 'Blanquette de veau tendre en sauce blanche crémeuse, légumes, herbes et épices aromatiques.',
  'Delightful dessert with layers of sponge cake and fresh strawberries, topped with a creamy filling.': 'Délicieux dessert en couches de génoise et fraises fraîches, garniture crémeuse.',
  'Delicious button mushrooms stuffed with a flavorful mixture of spinach, feta cheese, and bread crumbs.': 'Délicieux champignons farcis d’un mélange savoureux d’épinards, feta et chapelure.',
  'Delicious toasted baguette slices topped with fresh tomatoes, basil, and a drizzle of olive oil.': 'Délicieuses tranches de baguette grillées, tomates fraîches, basilic et filet d’huile d’olive.',
  'Individual-sized quiches filled with a medley of vegetables and savory custard, baked to perfection.': 'Quiches individuelles garnies de légumes variés et d’appareil savoureux, cuites à la perfection.',
  'Delicate canapés with creamy herbed cheese and smoked salmon, perfect for elegant occasions.': 'Canapés délicats au fromage crémeux aux herbes et saumon fumé, parfaits pour les occasions élégantes.',
  'Juicy and flavorful grilled shrimp skewers marinated in a zesty lemon garlic sauce.': 'Brochettes de crevettes grillées juteuses et savoureuses, marinées au citron et à l’ail.',
  'Silky smooth vanilla custard with a caramelized sugar crust, a classic French dessert.': 'Crème vanillée soyeuse sous une croûte de sucre caramélisé, un classique français.',
  'Decadent individual chocolate cakes with a warm and gooey chocolate center, a true chocolate lover\'s delight.': 'Gâteaux au chocolat individuels au cœur chaud et fondant, un vrai plaisir pour les amateurs de chocolat.',
  'Layered dessert of coffee-soaked ladyfingers and creamy mascarpone cheese, dusted with cocoa powder.': 'Dessert en couches de biscuits imbibés de café et mascarpone crémeux, saupoudré de cacao.',
  'Airy and smooth chocolate mousse with a velvety texture, a delightful treat for chocolate enthusiasts.': 'Mousse au chocolat aérienne et douce, texture veloutée, un délice pour les amateurs de chocolat.',
  'Fresh mussels cooked in a delicious garlic and white wine sauce, a classic dish from French cuisine.': 'Moules fraîches cuites dans une délicieuse sauce à l’ail et au vin blanc, un classique français.',
  'Layers of lasagna sheets filled with a savory mixture of spinach, ricotta cheese, and tomato sauce, topped with melted mozzarella cheese.': 'Couches de lasagnes garnies d’épinards, ricotta et sauce tomate, gratinées à la mozzarella.',
  'Tender chicken pieces marinated in aromatic spices, cooked in a creamy tomato-based sauce, and served with soft and fluffy naan bread.': 'Morceaux de poulet tendres marinés aux épices aromatiques, sauce tomate crémeuse, servis avec un pain naan moelleux.',
  'Creamy and rich risotto cooked with a variety of fresh seafood, resulting in a luxurious and satisfying dish.': 'Risotto crémeux et riche aux fruits de mer frais variés, un plat luxueux et rassasiant.',
  'Bell peppers filled with a savory mixture of rice, ground meat, and tomato sauce, topped with melted cheese and baked to perfection.': 'Poivrons farcis d’un mélange savoureux de riz, viande hachée et sauce tomate, gratinés au fromage.',
  'A thick and creamy smoothie made with mixed berries, banana, spinach, and Greek yogurt, topped with delicious and wholesome toppings.': 'Smoothie épais et crémeux aux fruits rouges, banane, épinards et yaourt grec, garni de bonnes choses.',
  'A delicious and nutritious breakfast bowl consisting of creamy Greek yogurt, a variety of fresh fruits, crunchy granola, and optional sweet drizzle.': 'Bol de petit-déjeuner délicieux et nutritif : yaourt grec crémeux, fruits frais variés, granola croquant et filet sucré facultatif.',
  'Thin and delicate crepes filled with a selection of fresh fruits, topped with whipped cream and a dusting of powdered sugar, creating a delightful breakfast delicacy.': 'Crêpes fines et délicates garnies de fruits frais, chantilly et sucre glace, un délice au petit-déjeuner.',
  'Light and fluffy scrambled eggs cooked to perfection, offering a simple yet delicious breakfast option that can be customized with various toppings.': 'Œufs brouillés légers et moelleux cuits à la perfection, un petit-déjeuner simple et délicieux à personnaliser.',
  'A vibrant and healthy smoothie packed with spinach, fruits, and hydrating coconut water or almond milk, offering a refreshing way to start your day.': 'Smoothie vif et sain aux épinards, fruits et eau de coco ou lait d’amande, une façon fraîche de commencer la journée.',
  'A classic breakfast combination of a toasted bagel spread with cream cheese, topped with smoked salmon, red onion, capers, and fresh dill, creating a flavorful and filling meal.': 'Classique du petit-déjeuner : bagel toasté au fromage frais, saumon fumé, oignon rouge, câpres et aneth frais.',
  'A protein-packed breakfast bowl of cooked quinoa mixed with a variety of dried fruits and nuts, offering a delightful combination of flavors, textures, and nutrients.': 'Bol de petit-déjeuner riche en protéines : quinoa cuit, fruits secs et noix variés, plein de saveurs et de textures.',
  'A colorful medley of assorted vegetables sautéed with garlic, olive oil, and seasonings, creating a quick and tasty side dish that complements any main course.': 'Mélange coloré de légumes variés sautés à l’ail, huile d’olive et assaisonnements, accompagnement rapide et savoureux.',
  'A creamy and cheesy corn dish made with fresh corn kernels, melted cheddar cheese, and a touch of herbs, delivering a delightful side to complement any meal.': 'Maïs crémeux au fromage, grains frais, cheddar fondu et touche d’herbes, un accompagnement délicieux.',
  'A vibrant salad featuring fresh baby spinach leaves, cherry tomatoes, red onion, feta cheese, and toasted almonds, dressed with a tangy balsamic vinaigrette for a burst of flavors and textures.': 'Salade vive de jeunes pousses d’épinards, tomates cerises, oignon rouge, feta et amandes grillées, vinaigrette balsamique acidulée.',
  'Crispy and golden potato pancakes made from grated potatoes, onion, and seasonings, creating a delicious and satisfying side dish that pairs well with various main courses.': 'Galettes de pommes de terre croustillantes et dorées, pommes de terre râpées, oignon et assaisonnements.',
  'Fresh green beans tossed with olive oil and seasonings, then roasted to perfection in the oven, resulting in tender yet slightly crisp green beans with a delightful savory flavor.': 'Haricots verts frais à l’huile d’olive et assaisonnements, rôtis au four, tendres et légèrement croquants.',
  'A classic cornbread made with a combination of yellow cornmeal, all-purpose flour, milk, and butter, resulting in a moist and flavorful side that pairs perfectly with various meals.': 'Pain de maïs classique à la semoule de maïs jaune, farine, lait et beurre, moelleux et savoureux.',
  'Thin strips of bacon baked in the oven until crispy, offering a savory and irresistible side dish or a versatile ingredient to enhance various recipes.': 'Fines tranches de bacon cuites au four jusqu’à être croustillantes, accompagnement savoureux ou ingrédient polyvalent.',
  'A refreshing and chilled soup made with ripe tomatoes, cucumber, red bell pepper, and a hint of garlic, offering a burst of summer flavors and a cool respite on hot days.': 'Soupe froide et fraîche de tomates mûres, concombre, poivron rouge et pointe d’ail, saveurs d’été.',
};

const ES: Record<string, string> = { 'You can explore profiles and recipes as a guest. To chat, log in, then send a connection request that': 'Explora perfiles y recetas como invitado. Para conversar, inicia sesión y envía una solicitud de conexión que', 'must approve.': 'deberá aprobar.', 'Approximate cost': 'Coste aproximado', 'serving': 'ración', 'Demo profiles — connection requests are simulated in this browser.': 'Perfiles de demostración: las solicitudes de conexión se simulan en este navegador.', 'servings': 'raciones', 'Our Community': 'Nuestra comunidad', 'Log in to unlock conversations': 'Inicia sesión para desbloquear las conversaciones', 'Explore profiles and recipes as a guest. To chat, log in, then send a connection request that must be approved.': 'Explora perfiles y recetas como invitado. Para conversar, inicia sesión y envía una solicitud de conexión que deberá ser aprobada.', 'Back': 'Volver', 'Continue without account': 'Continuar sin cuenta', 'Conversations and requests': 'Conversaciones y solicitudes', 'Demo: simulated here only — nothing has really been sent yet.': 'Demo: simulado aquí, aún no se ha enviado nada de verdad.', 'Demo: the request is simulated in this browser. Nothing is really sent yet — real sending will come with accounts and the back-end.': 'Demo: la solicitud se simula en este navegador. Aún no se envía nada de verdad; el envío real llegará con las cuentas y el back-end.', 'Done': 'Listo', 'Edit profile': 'Editar perfil', 'Log in to chat with': 'Inicia sesión para conversar con', 'My recipes': 'Mis recetas', 'No person found.': 'No se encontró a nadie.', 'Notifications': 'Notificaciones', 'Overview': 'Resumen', 'Request saved in this browser for': 'Solicitud guardada en este navegador para', 'Search a person…': 'Buscar a una persona…', 'Send the request with this recipe': 'Enviar la solicitud con esta receta', 'Settings and security': 'Ajustes y seguridad', 'Show or hide password': 'Mostrar u ocultar la contraseña', 'Your friends': 'Tus amigos',  'No recipe matches these filters': 'Ninguna receta coincide con estos filtros', 'Try removing one filter or clearing them all to see more recipes.': 'Prueba a quitar un filtro o borrarlos todos para ver más recetas.', 'Clear all filters': 'Borrar todo', 'See all recipes': 'Ver todas las recetas',
  'Please enter a real recipe title.': 'Introduce un título de receta real.',
  'No favourites yet': 'Aún no tienes favoritos',
  'Discover recipes and keep the plates you love here.': 'Descubre recetas y guarda aquí los platos que te gustan.',
  'Discover recipes': 'Descubrir recetas',
  'The craft of great cooking, shared': 'El saber hacer de la gran cocina, compartido',
  'For passionate cooks who love technique, seasonality and generous plates.': 'Para apasionados de la técnica, la temporada y los platos generosos.',
  'Your favourite plates, kept with care': 'Tus platos favoritos, guardados con esmero',
  'A personal collection shaped by taste, memory and craft.': 'Una colección personal de gusto, memoria y oficio.',
  'Plate it like a chef': 'Emplata como un chef',
  'Share a recipe with precision, pride and a love of detail.': 'Comparte una receta con precisión, orgullo y amor al detalle.',
  'Your kitchen, your signature': 'Tu cocina, tu firma',
  'A profile for cooks who keep learning, tasting and refining.': 'Un perfil para cocineros que aprenden, prueban y perfeccionan.',
  'Cooking with intention': 'Cocinar con intención',
  'ChefCompass celebrates craft, curiosity and the joy of the table.': 'ChefCompass celebra el oficio, la curiosidad y la alegría de la mesa.',
  'A plate worth remembering': 'Un plato para recordar',
  'Technique, balance and flavour in every detail.': 'Técnica, equilibrio y sabor en cada detalle.',
  "Create account": "Crear una cuenta", "Create my account": "Crear mi cuenta",
  "First name": "Nombre", "New here? Create account": "¿Nuevo aquí? Crear una cuenta",
  "Already have an account? Login": "¿Ya tienes una cuenta? Iniciar sesión",
  "Demo account: your profile stays in this browser only, no real account yet. Your password is not stored.":
    "Cuenta demo: tu perfil se queda solo en este navegador, aún no es una cuenta real. Tu contraseña no se guarda.",
  "✓ Account created — your local demo profile is ready.": "✓ Cuenta creada — tu perfil local de demostración está listo.",
  "Please fill in your first name, email and password.": "Completa tu nombre, tu correo y tu contraseña.",
  "Public demo — recipes are local demo data; favourites, comments & added recipes stay in your browser. Login / delete need the back-end.": "Demo pública — las recetas son datos locales de demostración; favoritos, comentarios y recetas añadidas se quedan en tu navegador. Iniciar sesión y eliminar necesitan el back-end.",
  "Global flavours from your kitchen": "Los sabores del mundo desde tu cocina",
  "Dishes, ingredients...": "Platos, ingredientes…",
  "Dishes...": "Platos…",
  "Filters": "Filtros",
  "Recipe filters": "Filtros de recetas",
  "Close filters": "Cerrar los filtros",
  "countries": "Países",
  "allergens": "Alérgenos",
  "diets": "Dietas",
  "pays": "Países",
  "Clear all": "Borrar todo",
  "Apply filters": "Aplicar los filtros",
  "Maximum time": "Tiempo máximo", "Up to 15 min": "Hasta 15 min", "Up to 30 min": "Hasta 30 min",
  "Up to 1 hour": "Hasta 1 hora", "Up to 2 hours": "Hasta 2 horas", "Up to": "Hasta",
  "Difficulty (estimated)": "Dificultad (estimada)", "Easy": "Fácil", "Hard": "Difícil",
  "Maximum budget": "Presupuesto máximo", "Up to €10": "Hasta 10 €", "Up to €20": "Hasta 20 €", "Up to €30": "Hasta 30 €",
  "Main ingredient": "Ingrediente principal", "Chicken": "Pollo", "Beef": "Ternera", "Eggs": "Huevos",
  "Chocolate": "Chocolate", "Potatoes": "Patatas", "Spinach": "Espinacas", "Salmon": "Salmón",
  "Shrimp": "Gambas", "Cheese": "Queso", "Tomatoes": "Tomates", "Mussels": "Mejillones", "Corn": "Maíz",
  "easy": "fácil", "medium": "media", "hard": "difícil",
  "Logout": "Cerrar sesión",
  "Login": "Iniciar sesión",
  "Home": "Inicio",
  "Community": "Comunidad",
  "Favourites": "Favoritos",
  "Favorites": "Favoritos",
  "Add Recipes": "Añadir",
  "All Recipes": "Recetas",
  "Add": "Añadir", "Show more": "Ver más", "Back to top": "Volver arriba",
  "What are you craving today?": "¿Qué te apetece hoy?", "Everything": "Todo", "Savoury": "Salado", "Sweet": "Dulce", "Spicy": "Picante", "Fresh": "Fresco",
  "Welcome to Chef's Compass": "Bienvenido a Chef's Compass",
  "Here We Go!": "¡Vamos!",
  "About": "Acerca de",
  "About The": "Acerca del",
  "Team": "Equipo",
  "Our": "Nuestro",
  "Web Developer": "Desarrollador web",
  "Web application": "Aplicación web",
  "Chef’s Compass is a recipe finding app for you, the user. It helps you find a recipe based on your hunger-tackling desires and any ingredients stocked in your kitchen. Not sure how to use them effectively? Let Chef’s Compass show you the way.": "Chef’s Compass te ayuda a encontrar una receta según tus antojos y los ingredientes que tienes en tu cocina. ¿No sabes cómo usarlos bien? Deja que Chef’s Compass te muestre el camino.",
  "Page not found": "Página no encontrada",
  "Return Home": "Volver al inicio",
  "© 2023–2026 Chef's Compass. All rights reserved": "© 2023–2026 Chef’s Compass. Todos los derechos reservados",
  "Github": "GitHub",
  "Linkedin": "LinkedIn",
  "Demo profile": "Perfil demo",
  "Demo profile — example author, not a real member yet": "Perfil demo — autor de ejemplo, aún no es un miembro real",
  "versions": "versiones", "version": "versión", "Demo version": "Versión demo",
  "My profile": "Mi perfil", "Complete my profile": "Completar mi perfil", "Profile photo": "Foto de perfil", "Bio": "Bio", "Specialties": "Especialidades", "Save profile": "Guardar mi perfil", "Photo pending moderation, current photo stays visible": "Foto pendiente de moderación, tu foto actual sigue visible", "Profile saved": "Perfil guardado", "Edit my profile": "Editar mi perfil",
  "My name": "Mi nombre", "My specialty": "Mi especialidad", "My photo": "Mi foto",
  "Example: Venezuelan home cooking": "Ejemplo: cocina casera venezolana",
  "✓ Save my profile": "✓ Guardar mi perfil", "✓ Profile saved in this browser.": "✓ Perfil guardado en este navegador.",
  "Demo: this is your local profile in this browser, not a real account yet. Real accounts will come with the back-end.":
    "Demo: es tu perfil local en este navegador, aún no es una cuenta real. Las cuentas reales llegarán con el back-end.",
  "My favourite recipes": "Mis recetas favoritas",
  "No favourites yet — tap the star on a recipe to add it here.": "Aún no hay favoritos — toca la estrella de una receta para añadirla aquí.",
  "Connection requests I sent": "Solicitudes de conexión enviadas",
  "No connection request sent yet.": "Aún no has enviado ninguna solicitud de conexión.",
  "My shared recipes": "Mis recetas compartidas",
  "✏️ Edit": "✏️ Editar", "🗑 Delete": "🗑 Eliminar",
  "✏️ Edit my recipe": "✏️ Editar mi receta", "🗑 Delete my recipe": "🗑 Eliminar mi receta",
  "Edit my recipe": "Editar mi receta", "✓ Save my changes": "✓ Guardar mis cambios",
  "Delete this recipe everywhere? It will disappear from the list, Community, your profile and favourites. This cannot be undone.":
    "¿Eliminar esta receta en todas partes? Desaparecerá de la lista, la Comunidad, tu perfil y tus favoritos. No se puede deshacer.",
  "Yes, delete my recipe": "Sí, eliminar mi receta", "Keep my recipe": "Conservar mi receta",
  "Your recipe was deleted everywhere in this browser.": "Tu receta se eliminó en todas partes en este navegador.",

  "Other versions of this dish": "Otras versiones de este plato",
  "See this version →": "Ver esta versión →",
  "One dish, several versions — each version belongs to its author. The favourite star saves the exact version you choose.":
    "Un plato, varias versiones — cada versión pertenece a su autor. La estrella de favorito guarda la versión exacta que eliges.",
  "by": "por",
  "Add to favourites": "Añadir a favoritos",
  "Remove from favourites": "Quitar de favoritos",
  "You haven't added any recipes to your favorites.": "Aún no has añadido ninguna receta a tus favoritos.",
  "Budget": "Presupuesto",
  "Country:": "País:",
  "Cook Time:": "Cocción:",
  "Total Time:": "Tiempo total:",
  "Ingredients": "Ingredientes",
  "Steps": "Pasos",
  "Recipe by": "Receta de",
  "Shared from this browser": "Compartida desde este navegador",
  "shared from this browser": "compartida desde este navegador",
  "See profile & recipes →": "Ver el perfil y las recetas →",
  "See profile & recipes": "Ver el perfil y las recetas",
  "Recipe author profile": "Perfil del autor de la receta",
  "Recipe author": "Autor de la receta",
  "Send this recipe to someone →": "Enviar esta receta a alguien →",
  "Comments": "Comentarios",
  "comments in this browser": "comentarios en este navegador",
  "Write a comment...": "Escribir un comentario…",
  "Post": "Publicar",
  "Your comment must be at least 5 characters long.": "Tu comentario debe tener al menos 5 caracteres.",
  "No comments yet — demo comments stay in your browser.": "Aún no hay comentarios — los comentarios de la demo se quedan en tu navegador.",
  "No comment in this browser yet. Tell the cook what you thought!": "Aún no hay comentarios en este navegador. ¡Dile al cocinero qué te pareció!",
  "Comment must be at least 5 characters.": "El comentario debe tener al menos 5 caracteres.",
  "Add your recipe": "Añade tu receta",
  "Share your recipe": "Comparte tu receta",
  "Four easy steps · only * fields are required": "Cuatro pasos fáciles · solo los campos * son obligatorios",
  "About your recipe": "Sobre tu receta",
  "Tell us about it *": "Cuéntanos *",
  "Your first name — your local profile, created once *": "Tu nombre — tu perfil local, creado una sola vez *",
  "Signed by your profile:": "Firmada por tu perfil:",
  "Example: Arturo": "Ejemplo: Arturo",
  "Recipe name *": "Nombre de la receta *",
  "Example: Arepas with cheese": "Ejemplo: Arepas con queso",
  "Please give your recipe a name (at least 3 letters).": "Ponle un nombre a tu receta (al menos 3 letras).",
  "Please add your first name so your recipe is signed.": "Añade tu nombre para firmar tu receta.",
  "Example: A family recipe from Venezuela, crispy outside and soft inside. Perfect for breakfast.": "Ejemplo: Una receta familiar de Venezuela, crujiente por fuera y suave por dentro. Perfecta para el desayuno.",
  "Please write a short description (at least 20 characters).": "Escribe una descripción corta (al menos 20 caracteres).",
  "Type of dish *": "Tipo de plato *",
  "Choose…": "Elegir…",
  "Please choose a type of dish.": "Elige un tipo de plato.",
  "Country *": "País *",
  "Please choose a country.": "Elige un país.",
  "Preparation (minutes)": "Preparación (minutos)",
  "Cooking (minutes)": "Cocción (minutos)",
  "Photo of your dish": "Foto de tu plato",
  "Tap here to choose a photo": "Toca aquí para elegir una foto",
  "or drag and drop it here": "o arrástrala y suéltala aquí",
  "Change photo": "Cambiar la foto",
  "Remove": "Quitar",
  "Optional — without a photo, we show the ChefCompass logo.": "Opcional — sin foto, mostramos el logo de ChefCompass.",
  "Or paste a photo link instead": "O pega un enlace de foto",
  "Use this link": "Usar este enlace",
  "Your recipe photo": "La foto de tu receta",
  "Recipe Image": "Imagen de la receta",
  "One ingredient per line. Example: Corn flour — 2 cups.": "Un ingrediente por línea. Ejemplo: Harina de maíz — 2 tazas.",
  "Ingredient, e.g. Corn flour": "Ingrediente, ej. Harina de maíz",
  "Quantity, e.g. 2 cups": "Cantidad, ej. 2 tazas",
  "＋ Add an ingredient": "＋ Añadir un ingrediente",
  "Remove ingredient": "Quitar el ingrediente",
"Please add at least one ingredient with a real name and a plausible quantity (for example 200 g or a pinch).": "Añade al menos un ingrediente con un nombre real y una cantidad plausible (por ejemplo 200 g o una pizca).",
  "One step at a time, in order. Example: Mix the flour with warm water.": "Un paso a la vez, en orden. Ejemplo: Mezcla la harina con agua tibia.",
  "What do you do in this step?": "¿Qué haces en este paso?",
  "＋ Add a step": "＋ Añadir un paso",
  "Remove step": "Quitar el paso",
"Please write at least one real step, in full words (at least 10 characters).": "Escribe al menos un paso real, con palabras completas (mínimo 10 caracteres).",
  "Allergens (optional)": "Alérgenos (opcional)",
  "Add an allergen…": "Añadir un alérgeno…",
  "Diets (optional)": "Dietas (opcional)",
  "Add a diet…": "Añadir una dieta…",
  "Cancel": "Cancelar",
  "✓ Add my recipe": "✓ Añadir mi receta",
  "Recipe actions": "Acciones de la receta",
  "Demo — your recipe is saved in this browser. You will find it with the search bar and on the Community page.": "Demo — tu receta se guarda en este navegador. La encontrarás con el buscador y en la página Comunidad.",
  "That file is not a photo. Please choose an image (JPG or PNG).": "Ese archivo no es una foto. Elige una imagen (JPG o PNG).",
  "Sorry, this photo could not be read. Try another one.": "Lo sentimos, no se pudo leer esta foto. Prueba con otra.",
  "This link does not look like a web address. Check it and try again.": "Este enlace no parece una dirección web. Revísalo e inténtalo de nuevo.",
  "Photo from link": "Foto desde el enlace",
  "Appetizers": "Entrantes",
  "appetizers": "entrantes",
  "Breakfasts": "Desayunos",
  "breakfasts": "desayunos",
  "Desserts": "Postres",
  "desserts": "postres",
  "MainDishes": "Platos principales",
  "mainDishes": "platos principales",
  "MainDish": "Plato principal",
  "Main Dish": "Plato principal",
  "SideDishes": "Acompañamientos",
  "Side dishes": "Acompañamientos",
  "side dishes": "acompañamientos",
  "SideDish": "Acompañamiento",
  "Side-Dish": "Acompañamiento",
  "Breakfast": "Desayuno",
  "Dessert": "Postre",
  "Appetizer": "Entrante",
  "Dairy": "Lácteos",
  "Egg": "Huevo",
  "Gluten": "Gluten",
  "pescatarian": "pescetariano",
  "vegan": "vegano",
  "vegetarian": "vegetariano",
  "Italian kitchen": "Cocina italiana",
  "French & Belgian classics": "Clásicos franceses y belgas",
  "Desserts & baking": "Postres y repostería",
  "Fresh sides & salads": "Acompañamientos frescos y ensaladas",
  "World flavours": "Sabores del mundo",
  "Appetizers & sharing": "Entrantes para compartir",
  "Various": "Varios",
  "Unknown": "Desconocido",
  "You": "Tú",
  "Your recipes from this browser": "Tus recetas de este navegador",
  "Recipe creator": "Creador de la receta",
  "Recipe": "Receta",
  "Recipes": "Recetas",
  "High": "Alto",
  "Medium": "Medio",
  "Low": "Bajo",
  "Undefined": "Sin definir",
  "Meet the people behind the recipes, connect with them, and discover what the community is cooking.": "Conoce a las personas detrás de las recetas, conéctate con ellas y descubre qué cocina la comunidad.",
  "Demo mode — there is no back-end yet: the recipe authors below are example « Demo profiles » so you can see how profiles and connection requests will work. The green/grey presence dot (Online/Offline) is also a demo example — no real member is connected yet. They are not real members yet; connection requests are simulated in this browser, and real accounts, approval and private conversation will come with the back-end.": "Modo demo — aún no hay back-end: los autores de abajo son «perfiles demo» de ejemplo para mostrar cómo funcionarán los perfiles y las solicitudes de conexión. El punto verde/gris de presencia (en línea/desconectado) también es un ejemplo de la demo — ningún miembro real está conectado todavía. Las solicitudes de conexión se simulan en este navegador; las cuentas reales, la aprobación y la conversación privada llegarán con el back-end.",
  "Conversation": "Conversación",
  "People & recipes": "Personas y recetas",
  "Community sections": "Secciones de la comunidad",
  "A conversation is addressed to a person from the community. Here are all the profiles — the dot shows presence:": "Una conversación se dirige a una persona de la comunidad. Aquí están todos los perfiles — el punto muestra la presencia:",
  "Online": "En línea",
  "Offline": "Desconectado",
  "· demo presence": "· presencia demo",
  "Offline (demo example, no real member is connected yet). Open a profile, send a connection request, and once they approve, you can talk and send recipes.": "Desconectado (ejemplo de la demo, ningún miembro real está conectado todavía). Abre un perfil, envía una solicitud de conexión y, cuando la apruebe, podrán hablar y enviarse recetas.",
  "— demo presence example, no real member is connected yet; real status will come with accounts and the back-end.": "— ejemplo de presencia de la demo, ningún miembro real está conectado todavía; el estado real llegará con las cuentas y el back-end.",
  "People in the community": "Las personas de la comunidad",
  "shared recipes": "recetas compartidas",
  "Filter community recipes": "Filtrar las recetas de la comunidad",
  "Filter community recipes, countries...": "Filtrar las recetas, los países…",
  "No community recipe matches your filter yet.": "Ninguna receta de la comunidad coincide aún con tu filtro.",
  "Cooked something worth sharing?": "¿Cocinaste algo que vale la pena compartir?",
  "Add your recipe and it will appear here, in this browser, right away.": "Añade tu receta y aparecerá aquí, en este navegador, enseguida.",
  "Be the first to share one": "Sé el primero en compartir una",
  "See their recipes": "Ver sus recetas",
  "Cancel request": "Cancelar la solicitud",
  "Cancel this request": "Cancelar esta solicitud",
  "This is you — recipes shared from this browser": "Eres tú — recetas compartidas desde este navegador",
  "This is your own profile. Conversations here are with other community members, from their profile.": "Este es tu propio perfil. Las conversaciones son con otros miembros de la comunidad, desde su perfil.",
  "★ Add any of these recipes to your list freely — no connection needed.": "★ Añade libremente estas recetas a tu lista — no necesitas conexión.",
  "Available after connection approval": "Disponible tras la aprobación de la conexión",
  "Message (available after connection approval)": "Mensaje (disponible tras la aprobación de la conexión)",
  "Send a recipe (available after approval)": "Enviar una receta (disponible tras la aprobación)",
  "Send": "Enviar",
  "Open the conversation preview (demo)": "Abrir la vista previa de la conversación (demo)",
  "Demo: this request is simulated and saved only in this browser. Real approval and private conversation will come with the back-end and user accounts.": "Demo: esta solicitud se simula y se guarda solo en este navegador. La aprobación real y la conversación privada llegarán con el back-end y las cuentas de usuario.",
  "Demo: saved only in this browser, you can cancel it below. Real sending will come with accounts and the back-end.": "Demo: guardado solo en este navegador, puedes cancelarlo abajo. El envío real llegará con las cuentas y el back-end.",
  "Demo: these are example profiles and sending is simulated in this browser. Real sending will come with accounts and the back-end.": "Demo: son perfiles de ejemplo y el envío se simula en este navegador. El envío real llegará con las cuentas y el back-end.",
  "Recipe attached:": "Receta adjunta:",
  "Send this recipe — to who?": "Enviar esta receta — ¿a quién?",
  "The recipe": "La receta",
  "View the recipe": "Ver la receta",
  "View the author's profile": "Ver el perfil del autor",
  "Step 1 — Choose the person": "Paso 1 — Elige a la persona",
  "who will receive this recipe. Nothing is sent until you choose someone and confirm.": "que recibirá esta receta. No se envía nada hasta que elijas a alguien y confirmes.",
  "← Choose someone else": "← Elegir a otra persona",
  "Send to someone else": "Enviar a otra persona",
  "Email": "Correo",
  "Password": "Contraseña", "Show password": "Mostrar la contraseña", "Hide password": "Ocultar la contraseña",
  "Confirm": "Confirmar",
  "Close": "Cerrar",
  "Close login": "Cerrar el inicio de sesión",
  "Continuer sans se connecter": "Continuar sin iniciar sesión",
  "Continue without logging in": "Continuar sin iniciar sesión",
  "Demo — login requires the back-end.": "Demo — iniciar sesión necesita el back-end.",
  "Demo — deleting a recipe requires the back-end, nothing was deleted.": "Demo — eliminar una receta necesita el back-end, no se eliminó nada.",
  "Demo — deleting a recipe requires the back-end.": "Demo — eliminar una receta necesita el back-end.",
  "Démo — nécessite le back-end": "Demo — necesita el back-end",
  "Error": "Error",
  "Warning": "Atención",
  "Operation successful": "Operación exitosa",
  "Your form has been submitted successfully!": "¡Tu formulario se envió correctamente!",
  "Comments (": "Comentarios (",
  "In my list": "En mi lista",
  "Add to my list": "Añadir a mi lista",
  "Demo — login requires the back-end. Favourites and comments work locally in your browser.": "Demo — iniciar sesión necesita el back-end. Los favoritos y comentarios funcionan localmente en tu navegador.",
  "Your browser storage is full. Remove the photo or choose a smaller one, then try again.": "El almacenamiento de tu navegador está lleno. Quita la foto o elige una más pequeña e inténtalo de nuevo.",
  "Connect with": "Conectarse con",
  "Message": "Mensaje a",
  "Step 2 — Send to": "Paso 2 — Enviar a",
  "Request sent — waiting for": "Solicitud enviada — esperando a",
  "to approve.": "para que apruebe.",
  "Connection request sent — waiting for": "Solicitud de conexión enviada — esperando a",
  "✓ Request sent to": "✓ Solicitud enviada a",
  "— waiting for approval.": "— esperando aprobación.",
  "No recipe from": "Aún no hay recetas de",
  "in this browser yet.": "en este navegador.",
  "Hello, Chef!": "¡Hola, Chef!",
  "Welcome to Chef's Compass. Explore flavors and inspiration at your fingertips": "Bienvenido a Chef’s Compass. Explora sabores e inspiración al alcance de tu mano",
  "🔒 To talk with": "🔒 Para hablar con",
  "and send them recipes, first send a connection request from their profile. They approve it, then the conversation opens.": "y enviarle recetas, primero envía una solicitud de conexión desde su perfil. La aprueba y luego se abre la conversación.",
  "Go to": "Ir al perfil de",
  "Demo preview: this request is simulated in this browser. The real approval and private conversation will come with the back-end and user accounts. Nothing has been sent to": "Vista previa demo: esta solicitud se simula en este navegador. La aprobación real y la conversación privada llegarán con el back-end y las cuentas de usuario. Aún no se ha enviado nada a",
  "yet.": "todavía.",
  "Demo: simulated in this browser only — nothing has really been sent to": "Demo: simulado solo en este navegador — en realidad no se ha enviado nada a",
  "yet. Real approval and conversation will come with accounts and the back-end.": "todavía. La aprobación real y la conversación llegarán con las cuentas y el back-end.",
  "If": "Si",
  "approves, your conversation opens and the recipe is sent in the thread.": "aprueba, se abre su conversación y la receta se envía en el hilo.",
  "refuses, nothing is sent.": "rechaza, no se envía nada.",
  "approves, this recipe will be sent in your conversation. If": "aprueba, esta receta se enviará en su conversación. Si",
  "You already sent": "Ya enviaste a",
  "a connection request. This will attach the recipe to that request.": "una solicitud de conexión. La receta se adjuntará a esa solicitud.",
  "Recipe attached to your request to": "Receta adjunta a tu solicitud a",
  "receives your connection request, with this recipe attached.": "recibe tu solicitud de conexión, con esta receta adjunta.",
  "is attached. If": "está adjunta. Si",
  "approves, the conversation opens and the recipe goes into the thread. If they refuse, nothing is sent.": "aprueba, se abre la conversación y la receta va al hilo. Si rechaza, no se envía nada.",
  "— it will be sent in your conversation if": "— se enviará en su conversación si",
  "approves; if they refuse, nothing is sent.": "aprueba; si rechaza, no se envía nada.",
  "🔒 Private conversation and sending recipes unlock only after": "🔒 La conversación privada y el envío de recetas se desbloquean solo después de que",
  "approves your connection request.": "apruebe tu solicitud de conexión.",
  "Online,": "En línea,",
  "recipe": "receta",
  "· saved in this browser": "· guardado en este navegador",
  "— example author of the demo, not a real member yet. Real accounts will come with the back-end.": "— autor de ejemplo de la demo, aún no es un miembro real. Las cuentas reales llegarán con el back-end.",
  "Your rating and comment will be signed by your local profile.": "Tu valoración y tu comentario irán firmados por tu perfil local.",
  "Demo profile — example comment, not a real member yet": "Perfil demo — comentario de ejemplo, aún no es un miembro real",
  "Your local profile · saved in this browser": "Tu perfil local · guardado en este navegador",
  "Rating": "Valoración",
  "Example comment: I tried this recipe and loved the flavours!": "Comentario de ejemplo: probé esta receta y me encantaron los sabores.",
  "Example comment: clear steps, I will make it again this weekend.": "Comentario de ejemplo: pasos claros, la haré de nuevo este fin de semana.",
  "waiting for approval": "esperando aprobación",
  "Waiting for approval…": "Esperando aprobación…",
  "Connect first, then write here…": "Conéctate primero y luego escribe aquí…",
  "Search recipes": "Buscar recetas",
  "Previous recipes": "Recetas anteriores", "Next recipes": "Recetas siguientes",
  "Settings": "Ajustes", "Dark mode": "Modo oscuro", "Light mode": "Modo claro", "Share recipe": "Compartir la receta", "Country": "País",
  "Remove from my list": "Quitar de mi lista",
  "'s profile to connect": "para conectarse",
  'Choose someone else': 'Elegir a otra persona',
  'Send this recipe to someone': 'Enviar esta receta a alguien',
  'Create an account or log in to send your connection request. Your request is saved and you will come back to this profile after logging in. Chat opens only after': 'Crea una cuenta o inicia sesión para enviar tu solicitud de conexión. Tu solicitud se guarda y volverás a este perfil tras iniciar sesión. El chat se abre solo después de que',
  'approves.': 'la apruebe.',
};

const DESCRIPTIONS_ES: Record<string, string> = {
  "Golden Venezuelan corn cakes, crisp outside and soft inside, split open and filled with reina pepiada, cheese or perico.": "Arepas venezolanas doradas, crujientes por fuera y suaves por dentro, abiertas y rellenas con reina pepiada, queso o perico.",
  "Indulgent and moist chocolate cake, perfect for chocoholics and special occasions.": "Pastel de chocolate jugoso y húmedo, perfecto para los amantes del chocolate y las ocasiones especiales.",
  "Luscious Italian dessert with layers of coffee-soaked ladyfingers and creamy mascarpone cheese, dusted with cocoa.": "Delicioso postre italiano con capas de bizcochos empapados en café y mascarpone cremoso, espolvoreado con cacao.",
  "Hearty Italian pasta dish with rich tomato sauce, ground beef, and aromatic herbs.": "Plato italiano contundente de pasta con rica salsa de tomate, carne molida y hierbas aromáticas.",
  "Creamy avocado dip with fresh lime juice, red onion, tomato, cilantro, and jalapeño pepper.": "Dip cremoso de aguacate con jugo de lima, cebolla morada, tomate, cilantro y jalapeño.",
  "Quick and healthy dish with tender chicken, crisp vegetables, and a savory stir-fry sauce.": "Plato rápido y saludable con pollo tierno, verduras crujientes y una sabrosa salsa salteada.",
  "Light and fluffy scrambled eggs, perfect for a quick and satisfying breakfast.": "Huevos revueltos ligeros y esponjosos, perfectos para un desayuno rápido y satisfactorio.",
  "Classic dessert with a buttery crust and sweet and tangy apple filling, perfect for special occasions.": "Postre clásico con masa mantecosa y relleno de manzana dulce y ácido, perfecto para ocasiones especiales.",
  "Fiery stir-fry dish with chicken, Thai basil leaves, chili peppers, and a blend of savory sauces.": "Salteado picante con pollo, albahaca tailandesa, chiles y una mezcla de salsas sabrosas.",
  "Creamy mashed potatoes infused with aromatic garlic, creating a flavorful side dish.": "Puré de papas cremoso con ajo aromático, un acompañamiento lleno de sabor.",
  "Soft and moist vanilla-flavored cupcakes crowned with creamy frosting, perfect for special occasions.": "Cupcakes suaves y húmedos de vainilla con glaseado cremoso, perfectos para ocasiones especiales.",
  "Comforting dish of tender beef strips, mushrooms, and onions cooked in a creamy sauce, ideal for special occasions.": "Plato reconfortante de tiras de res tiernas, champiñones y cebolla en salsa cremosa, ideal para ocasiones especiales.",
  "Refreshing skewers featuring fresh mozzarella, cherry tomatoes, and basil leaves, drizzled with balsamic glaze.": "Brochetas frescas de mozzarella, tomates cherry y albahaca, con un toque de glaseado balsámico.",
  "Fluffy and golden breakfast staples, perfect for a leisurely morning meal.": "Clásicos esponjosos y dorados del desayuno, perfectos para una mañana tranquila.",
  "Breaded chicken cutlets topped with marinara sauce, melted cheese, and served with spaghetti.": "Milanesas de pollo con salsa marinara y queso derretido, servidas con espaguetis.",
  "Irresistible homemade cookies loaded with chunks of rich chocolate for chocoholics and special occasions.": "Galletas caseras irresistibles llenas de trozos de chocolate, para los amantes del chocolate y las ocasiones especiales.",
  "Crispy and flavorful roasted Brussels sprouts seasoned with olive oil, garlic, and a touch of salt.": "Coles de Bruselas asadas, crujientes y sabrosas, con aceite de oliva, ajo y un toque de sal.",
  "Traditional Japanese rolls made with vinegared rice, fresh seafood or vegetables, and wrapped in seaweed.": "Rollos japoneses tradicionales con arroz avinagrado, mariscos frescos o verduras, envueltos en alga.",
  "Classic Belgian dish of steamed mussels served with crispy golden fries.": "Plato belga clásico de mejillones al vapor servidos con papas fritas doradas y crujientes.",
  "Tender veal stew cooked in a creamy white sauce with vegetables, herbs, and aromatic spices.": "Guiso tierno de ternera en salsa blanca cremosa con verduras, hierbas y especias aromáticas.",
  "Delightful dessert with layers of sponge cake and fresh strawberries, topped with a creamy filling.": "Delicioso postre con capas de bizcocho y fresas frescas, con relleno cremoso.",
  "Delicious button mushrooms stuffed with a flavorful mixture of spinach, feta cheese, and bread crumbs.": "Deliciosos champiñones rellenos con una sabrosa mezcla de espinacas, queso feta y pan rallado.",
  "Delicious toasted baguette slices topped with fresh tomatoes, basil, and a drizzle of olive oil.": "Deliciosas rebanadas de baguette tostada con tomates frescos, albahaca y un chorrito de aceite de oliva.",
  "Individual-sized quiches filled with a medley of vegetables and savory custard, baked to perfection.": "Quiches individuales rellenas de verduras variadas y crema salada, horneadas a la perfección.",
  "Delicate canapés with creamy herbed cheese and smoked salmon, perfect for elegant occasions.": "Canapés delicados con queso cremoso a las hierbas y salmón ahumado, perfectos para ocasiones elegantes.",
  "Juicy and flavorful grilled shrimp skewers marinated in a zesty lemon garlic sauce.": "Brochetas de camarones a la parrilla, jugosas y sabrosas, marinadas en salsa de limón y ajo.",
  "Silky smooth vanilla custard with a caramelized sugar crust, a classic French dessert.": "Crema de vainilla sedosa con costra de azúcar caramelizado, un clásico francés.",
  "Decadent individual chocolate cakes with a warm and gooey chocolate center, a true chocolate lover's delight.": "Pastelitos individuales de chocolate con centro caliente y fundente, una delicia para los amantes del chocolate.",
  "Layered dessert of coffee-soaked ladyfingers and creamy mascarpone cheese, dusted with cocoa powder.": "Postre en capas de bizcochos empapados en café y mascarpone cremoso, espolvoreado con cacao.",
  "Airy and smooth chocolate mousse with a velvety texture, a delightful treat for chocolate enthusiasts.": "Mousse de chocolate aireada y suave, de textura aterciopelada, una delicia para los amantes del chocolate.",
  "Fresh mussels cooked in a delicious garlic and white wine sauce, a classic dish from French cuisine.": "Mejillones frescos en una deliciosa salsa de ajo y vino blanco, un clásico de la cocina francesa.",
  "Layers of lasagna sheets filled with a savory mixture of spinach, ricotta cheese, and tomato sauce, topped with melted mozzarella cheese.": "Capas de lasaña rellenas de espinacas, ricotta y salsa de tomate, gratinadas con mozzarella.",
  "Tender chicken pieces marinated in aromatic spices, cooked in a creamy tomato-based sauce, and served with soft and fluffy naan bread.": "Trozos tiernos de pollo marinados en especias aromáticas, en salsa cremosa de tomate, servidos con pan naan suave y esponjoso.",
  "Creamy and rich risotto cooked with a variety of fresh seafood, resulting in a luxurious and satisfying dish.": "Risotto cremoso y rico con mariscos frescos variados, un plato lujoso y satisfactorio.",
  "Bell peppers filled with a savory mixture of rice, ground meat, and tomato sauce, topped with melted cheese and baked to perfection.": "Pimientos rellenos con una sabrosa mezcla de arroz, carne molida y salsa de tomate, gratinados con queso.",
  "A thick and creamy smoothie made with mixed berries, banana, spinach, and Greek yogurt, topped with delicious and wholesome toppings.": "Batido espeso y cremoso de frutos rojos, cambur, espinacas y yogur griego, con coberturas deliciosas y saludables.",
  "A delicious and nutritious breakfast bowl consisting of creamy Greek yogurt, a variety of fresh fruits, crunchy granola, and optional sweet drizzle.": "Bol de desayuno delicioso y nutritivo: yogur griego cremoso, frutas frescas variadas, granola crujiente y un toque dulce opcional.",
  "Thin and delicate crepes filled with a selection of fresh fruits, topped with whipped cream and a dusting of powdered sugar, creating a delightful breakfast delicacy.": "Crepes finas y delicadas rellenas de frutas frescas, con crema batida y azúcar glas, una delicia para el desayuno.",
  "Light and fluffy scrambled eggs cooked to perfection, offering a simple yet delicious breakfast option that can be customized with various toppings.": "Huevos revueltos ligeros y esponjosos cocinados a la perfección, un desayuno sencillo y delicioso que puedes personalizar.",
  "A vibrant and healthy smoothie packed with spinach, fruits, and hydrating coconut water or almond milk, offering a refreshing way to start your day.": "Batido vibrante y saludable con espinacas, frutas y agua de coco o leche de almendras, una forma refrescante de empezar el día.",
  "A classic breakfast combination of a toasted bagel spread with cream cheese, topped with smoked salmon, red onion, capers, and fresh dill, creating a flavorful and filling meal.": "Clásico del desayuno: bagel tostado con queso crema, salmón ahumado, cebolla morada, alcaparras y eneldo fresco.",
  "A protein-packed breakfast bowl of cooked quinoa mixed with a variety of dried fruits and nuts, offering a delightful combination of flavors, textures, and nutrients.": "Bol de desayuno rico en proteínas: quinoa cocida con frutas secas y nueces variadas, lleno de sabores y texturas.",
  "A colorful medley of assorted vegetables sautéed with garlic, olive oil, and seasonings, creating a quick and tasty side dish that complements any main course.": "Mezcla colorida de verduras variadas salteadas con ajo, aceite de oliva y condimentos, un acompañamiento rápido y sabroso.",
  "A creamy and cheesy corn dish made with fresh corn kernels, melted cheddar cheese, and a touch of herbs, delivering a delightful side to complement any meal.": "Maíz cremoso con queso, granos frescos, cheddar derretido y un toque de hierbas, un acompañamiento delicioso.",
  "A vibrant salad featuring fresh baby spinach leaves, cherry tomatoes, red onion, feta cheese, and toasted almonds, dressed with a tangy balsamic vinaigrette for a burst of flavors and textures.": "Ensalada vibrante de espinacas tiernas, tomates cherry, cebolla morada, queso feta y almendras tostadas, con vinagreta balsámica.",
  "Crispy and golden potato pancakes made from grated potatoes, onion, and seasonings, creating a delicious and satisfying side dish that pairs well with various main courses.": "Tortitas de papa crujientes y doradas, con papa rallada, cebolla y condimentos.",
  "Fresh green beans tossed with olive oil and seasonings, then roasted to perfection in the oven, resulting in tender yet slightly crisp green beans with a delightful savory flavor.": "Vainitas frescas con aceite de oliva y condimentos, asadas al horno, tiernas y ligeramente crujientes.",
  "A classic cornbread made with a combination of yellow cornmeal, all-purpose flour, milk, and butter, resulting in a moist and flavorful side that pairs perfectly with various meals.": "Pan de maíz clásico con harina de maíz amarilla, harina de trigo, leche y mantequilla, húmedo y sabroso.",
  "Thin strips of bacon baked in the oven until crispy, offering a savory and irresistible side dish or a versatile ingredient to enhance various recipes.": "Tiras finas de tocineta horneadas hasta quedar crujientes, un acompañamiento sabroso o ingrediente versátil.",
  "A refreshing and chilled soup made with ripe tomatoes, cucumber, red bell pepper, and a hint of garlic, offering a burst of summer flavors and a cool respite on hot days.": "Sopa fría y refrescante de tomates maduros, pepino, pimiento rojo y un toque de ajo, sabores de verano.",
};

@Injectable({ providedIn: 'root' })
export class LanguageService {
  lang$ = new BehaviorSubject<Lang>(this.initial());
  constructor() { try { document.documentElement.lang = this.lang; document.documentElement.setAttribute('translate','no'); } catch {} }
  get lang(): Lang { return this.lang$.value; }

  private initial(): Lang {
    try { const q = new URLSearchParams(location.search).get('lang'); if (q === 'fr' || q === 'en' || q === 'es') return q; } catch {}
    try {
      const saved = localStorage.getItem(KEY);
      if (saved === 'fr' || saved === 'en' || saved === 'es') return saved;
    } catch {}
    const nav = (navigator.language || '').toLowerCase();
    if (nav.startsWith('fr')) return 'fr';
    if (nav.startsWith('es')) return 'es';
    return 'en';
  }

  set(lang: Lang): void {
    try { localStorage.setItem(KEY, lang); } catch {}
    document.documentElement.lang = lang;
    this.lang$.next(lang);
  }

  /** Traduit un libellé anglais vers la langue active (FR/ES) ; EN = tel quel. */
  t(text: string | null | undefined): string {
    if (text == null) return '';
    const s = String(text);
    if (this.lang === 'en') return s;
    const dict = this.lang === 'es' ? { ...ES, ...ES_API } : { ...FR, ...FR_API };
    const descriptions = this.lang === 'es' ? DESCRIPTIONS_ES : DESCRIPTIONS_FR;
    const trimmed = s.trim().replace(/\s+/g, ' ');
    if (dict[trimmed]) return dict[trimmed];
    if (descriptions[trimmed]) return descriptions[trimmed];
    const country = this.countryName(trimmed);
    if (country) return country;
    return this.lang === 'es' ? this.patternsEs(s) : this.patterns(s);
  }

  /** Date dans la langue active (commentaires), ex. 21 déc. 2026 / Dec 21, 2026 / 21 dic 2026. */
  formatDate(value: string | null | undefined): string {
    if (!value) return '';
    const d = new Date(value);
    if (isNaN(d.getTime())) return String(value);
    try { return new Intl.DateTimeFormat(this.lang, { dateStyle: 'medium' }).format(d); }
    catch { return d.toLocaleDateString(); }
  }

  private countryName(name: string): string | null {
    const entry = Object.entries((countriesList as any).countries || {})
      .find(([, c]: any) => c.name === name);
    if (!entry) return null;
    try {
      return new Intl.DisplayNames([this.lang], { type: 'region' }).of(entry[0]) || null;
    } catch { return null; }
  }

  private patterns(s: string): string {
    let out = s
      .replace(/(\d+)\s*minutes?\b/gi, '$1 min')
      .replace(/(\d+)\s*hours?\b/gi, '$1 h')
      .replace(/\(no cooking required\)/gi, '(sans cuisson)')
      .replace(/\bOnline\b/g, 'En ligne')
      .replace(/\bOffline\b/g, 'Hors ligne')
      .replace(/Demo version example — same dish, (.+?)'s version\./g, 'Version démo d’exemple — même plat, la version de $1.')
      .replace(/Demo profile/g, 'Profil démo')
      .replace(/shared recipes/g, 'recettes partagées')
      .replace(/shared recipe\b/g, 'recette partagée')
      .replace(/(\d+) recipes?\b/g, '$1 recettes')
      .replace(/Request sent/g, 'Demande envoyée')
      .replace(/waiting for approval/g, 'en attente d’approbation')
      .replace(/, request sent/g, ', demande envoyée')
      .replace(/^Send this recipe to (.+), (Online|Offline)$/, (_m, n, st) => 'Envoyer cette recette à ' + n + ', ' + (st === 'Online' ? 'en ligne' : 'hors ligne'))
      .replace(/^(.+), (Online|Offline)(, demande envoyée)?$/, (_m, n, st, r) => n + ', ' + (st === 'Online' ? 'en ligne' : 'hors ligne') + (r || ''))
      .replace(/^Comment on (.+)$/, 'Commenter $1')
      .replace(/^Add to my list: (.+)$/, 'Ajouter à ma liste : $1')
      .replace(/^Remove from my list: (.+)$/, 'Retirer de ma liste : $1')
      .replace(/Recipe attached/g, 'Recette jointe')
      .replace(/with ([A-ZÀ-Ÿ][\wÀ-ÿ' -]*)$/, 'avec $1');
    // Phrases dynamiques fréquentes avec nom de profil
    out = out
      .replace(/^Connect with (.+)$/, 'Se connecter avec $1')
      .replace(/^Message (.+)$/, 'Message à $1')
      .replace(/^Go to (.+)'s profile to connect$/, 'Aller sur le profil de $1 pour se connecter')
      .replace(/^Connection request sent — waiting for (.+) to approve\.$/, 'Demande de connexion envoyée — en attente de l’approbation de $1.')
      .replace(/^Request sent — waiting for (.+) to approve\.$/, 'Demande envoyée — en attente de l’approbation de $1.')
      .replace(/^✓ Request sent to (.+) — waiting for approval\.$/, '✓ Demande envoyée à $1 — en attente d’approbation.')
      .replace(/^Step 2 — Send to (.+)\.$/, 'Étape 2 — Envoyer à $1.')
      .replace(/^Send connection request to (.+) with this recipe$/, 'Envoyer la demande de connexion à $1 avec cette recette')
      .replace(/^(.+) receives your connection request, with this recipe attached\.$/, '$1 reçoit ta demande de connexion, avec cette recette jointe.')
      .replace(/^If (.+) approves, your conversation opens and the recipe is sent in the thread\.$/, 'Si $1 approuve, votre conversation s’ouvre et la recette est envoyée dans le fil.')
      .replace(/^If (.+) refuses, nothing is sent\.$/, 'Si $1 refuse, rien n’est envoyé.')
      .replace(/^If (.+) approves, this recipe will be sent in your conversation\. If (.+) refuses, nothing is sent\.$/, 'Si $1 approuve, cette recette sera envoyée dans votre conversation. Si $2 refuse, rien n’est envoyé.')
      .replace(/^You already sent (.+) a connection request\. This will attach the recipe to that request\.$/, 'Tu as déjà envoyé une demande de connexion à $1. La recette sera jointe à cette demande.')
      .replace(/^Recipe attached to your request to (.+):$/, 'Recette jointe à ta demande à $1 :')
      .replace(/^🔒 Private conversation and sending recipes unlock only after (.+) approves your connection request\.$/, '🔒 La conversation privée et l’envoi de recettes se débloquent seulement après l’approbation de ta demande par $1.')
      .replace(/^🔒 To talk with (.+)$/, '🔒 Pour parler avec $1')
      .replace(/^Demo preview: this request is simulated in this browser\. The real approval and private conversation will come with the back-end and user accounts\. Nothing has been sent to (.+) yet\.$/, 'Aperçu démo : cette demande est simulée dans ce navigateur. La vraie approbation et la conversation privée arriveront avec le back-end et les comptes utilisateurs. Rien n’a encore été envoyé à $1.')
      .replace(/^Demo: simulated in this browser only — nothing has really been sent to (.+) yet\. Real approval and conversation will come with accounts and the back-end\.$/, 'Démo : simulé dans ce navigateur seulement — rien n’a vraiment été envoyé à $1 pour l’instant. La vraie approbation et la conversation arriveront avec les comptes et le back-end.')
      .replace(/^No recipe from (.+) in this browser yet\.$/, 'Pas encore de recette de $1 dans ce navigateur.')
      .replace(/^(.+) — example author of the demo, not a real member yet\. Real accounts will come with the back-end\.$/, '$1 — auteur d’exemple de la démo, pas encore un vrai membre. Les vrais comptes arriveront avec le back-end.')
      .replace(/^Hello, Chef! (.+) Welcome to Chef's Compass\. Explore flavors and inspiration at your fingertips$/, 'Bonjour, Chef ! $1 Bienvenue sur Chef’s Compass. Explore les saveurs et l’inspiration du bout des doigts')
      .replace(/^Comments \((\d+)\)$/, 'Commentaires ($1)')
      .replace(/^Country: (.+)$/, (_m, c) => 'Pays : ' + this.t(c))
      .replace(/^by (.+)$/, 'par $1')
      .replace(/^Attach this recipe to my request to (.+)$/, 'Joindre cette recette à ma demande à $1')
      .replace(/^✓ "(.+)" is saved in this browser\. Opening your recipe…$/, '✓ « $1 » est enregistrée dans ce navigateur. Ouverture de ta recette…')
      .replace(/^✓ "(.+)" is updated in this browser\. Opening your recipe…$/, '✓ « $1 » est modifiée dans ce navigateur. Ouverture de ta recette…')
      .replace(/ · with (.+)$/, ' · avec $1')
      .replace(/^Add cancelled — you are back on Home\.$/, 'Ajout annulé, tu es de retour sur l’Accueil.')
      .replace(/^Add cancelled — you are back on Community\.$/, 'Ajout annulé, tu es de retour sur la Communauté.')
      .replace(/^Add cancelled — you are back on Favourites\.$/, 'Ajout annulé, tu es de retour sur les Favoris.')
      .replace(/^Add cancelled — you are back on All Recipes\.$/, 'Ajout annulé, tu es de retour sur Toutes les recettes.')
      .replace(/^Add cancelled — you are back on the profile page\.$/, 'Ajout annulé, tu es de retour sur le profil.')
      .replace(/^Add cancelled — you are back on the recipe page\.$/, 'Ajout annulé, tu es de retour sur la recette.')
      .replace(/^✓ "(.+)" is published through the API\. Opening the community…$/, '✓ « $1 » est publiée via l’API. Ouverture de la communauté…')
      .replace(/^✓ "(.+)" was sent to the API and is awaiting photo moderation before publishing\.$/, '✓ « $1 » a été envoyée à l’API et attend la modération de la photo avant publication.')
      .replace(/^✓ "(.+)" is saved in this browser only \(demo fallback, API unreachable\)\. Opening your recipe…$/, '✓ « $1 » est enregistrée dans ce navigateur seulement (fallback démo, API injoignable). Ouverture de ta recette…')
      .replace(/ · you$/, ' · toi');
    return out;
  }

  private patternsEs(s: string): string {
    let out = s
      .replace(/(\d+)\s*minutes?\b/gi, '$1 min')
      .replace(/(\d+)\s*hours?\b/gi, '$1 h')
      .replace(/\(no cooking required\)/gi, '(sin cocción)')
      .replace(/\bOnline\b/g, 'En línea')
      .replace(/\bOffline\b/g, 'Desconectado')
      .replace(/Demo version example — same dish, (.+?)'s version\./g, 'Versión demo de ejemplo — mismo plato, la versión de $1.')
      .replace(/Demo profile/g, 'Perfil demo')
      .replace(/shared recipes/g, 'recetas compartidas')
      .replace(/shared recipe\b/g, 'receta compartida')
      .replace(/(\d+) recipes?\b/g, '$1 recetas')
      .replace(/Request sent/g, 'Solicitud enviada')
      .replace(/waiting for approval/g, 'esperando aprobación')
      .replace(/, request sent/g, ', solicitud enviada')
      .replace(/^Send this recipe to (.+), (Online|Offline)$/, (_m, n, st) => 'Enviar esta receta a ' + n + ', ' + (st === 'Online' ? 'en línea' : 'desconectado'))
      .replace(/^(.+), (Online|Offline)(, solicitud enviada)?$/, (_m, n, st, r) => n + ', ' + (st === 'Online' ? 'en línea' : 'desconectado') + (r || ''))
      .replace(/^Comment on (.+)$/, 'Comentar $1')
      .replace(/^Add to my list: (.+)$/, 'Añadir a mi lista: $1')
      .replace(/^Remove from my list: (.+)$/, 'Quitar de mi lista: $1')
      .replace(/Recipe attached/g, 'Receta adjunta')
      .replace(/with ([A-ZÀ-Ÿ][\wÀ-ÿ' -]*)$/, 'con $1');
    out = out
      .replace(/^Connect with (.+)$/, 'Conectarse con $1')
      .replace(/^Message (.+)$/, 'Mensaje a $1')
      .replace(/^Go to (.+)'s profile to connect$/, 'Ir al perfil de $1 para conectarse')
      .replace(/^Connection request sent — waiting for (.+) to approve\.$/, 'Solicitud de conexión enviada — esperando que $1 apruebe.')
      .replace(/^Request sent — waiting for (.+) to approve\.$/, 'Solicitud enviada — esperando que $1 apruebe.')
      .replace(/^✓ Request sent to (.+) — waiting for approval\.$/, '✓ Solicitud enviada a $1 — esperando aprobación.')
      .replace(/^Step 2 — Send to (.+)\.$/, 'Paso 2 — Enviar a $1.')
      .replace(/^Send connection request to (.+) with this recipe$/, 'Enviar la solicitud de conexión a $1 con esta receta')
      .replace(/^(.+) receives your connection request, with this recipe attached\.$/, '$1 recibe tu solicitud de conexión, con esta receta adjunta.')
      .replace(/^If (.+) approves, your conversation opens and the recipe is sent in the thread\.$/, 'Si $1 aprueba, se abre su conversación y la receta se envía en el hilo.')
      .replace(/^If (.+) refuses, nothing is sent\.$/, 'Si $1 rechaza, no se envía nada.')
      .replace(/^If (.+) approves, this recipe will be sent in your conversation\. If (.+) refuses, nothing is sent\.$/, 'Si $1 aprueba, esta receta se enviará en su conversación. Si $2 rechaza, no se envía nada.')
      .replace(/^You already sent (.+) a connection request\. This will attach the recipe to that request\.$/, 'Ya enviaste una solicitud de conexión a $1. La receta se adjuntará a esa solicitud.')
      .replace(/^Recipe attached to your request to (.+):$/, 'Receta adjunta a tu solicitud a $1:')
      .replace(/^🔒 Private conversation and sending recipes unlock only after (.+) approves your connection request\.$/, '🔒 La conversación privada y el envío de recetas se desbloquean solo después de que $1 apruebe tu solicitud de conexión.')
      .replace(/^🔒 To talk with (.+)$/, '🔒 Para hablar con $1')
      .replace(/^Demo preview: this request is simulated in this browser\. The real approval and private conversation will come with the back-end and user accounts\. Nothing has been sent to (.+) yet\.$/, 'Vista previa demo: esta solicitud se simula en este navegador. La aprobación real y la conversación privada llegarán con el back-end y las cuentas de usuario. Aún no se ha enviado nada a $1.')
      .replace(/^Demo: simulated in this browser only — nothing has really been sent to (.+) yet\. Real approval and conversation will come with accounts and the back-end\.$/, 'Demo: simulado solo en este navegador — en realidad no se ha enviado nada a $1 todavía. La aprobación real y la conversación llegarán con las cuentas y el back-end.')
      .replace(/^No recipe from (.+) in this browser yet\.$/, 'Aún no hay recetas de $1 en este navegador.')
      .replace(/^(.+) — example author of the demo, not a real member yet\. Real accounts will come with the back-end\.$/, '$1 — autor de ejemplo de la demo, aún no es un miembro real. Las cuentas reales llegarán con el back-end.')
      .replace(/^Hello, Chef! (.+) Welcome to Chef's Compass\. Explore flavors and inspiration at your fingertips$/, '¡Hola, Chef! $1 Bienvenido a Chef’s Compass. Explora sabores e inspiración al alcance de tu mano')
      .replace(/^Comments \((\d+)\)$/, 'Comentarios ($1)')
      .replace(/^Country: (.+)$/, (_m, c) => 'País: ' + this.t(c))
      .replace(/^by (.+)$/, 'por $1')
      .replace(/^Attach this recipe to my request to (.+)$/, 'Adjuntar esta receta a mi solicitud a $1')
      .replace(/^✓ "(.+)" is saved in this browser\. Opening your recipe…$/, '✓ «$1» se guardó en este navegador. Abriendo tu receta…')
      .replace(/^✓ "(.+)" is updated in this browser\. Opening your recipe…$/, '✓ «$1» se actualizó en este navegador. Abriendo tu receta…')
      .replace(/ · with (.+)$/, ' · con $1')
      .replace(/^Add cancelled — you are back on Home\.$/, 'Añadido cancelado, estás de vuelta en Inicio.')
      .replace(/^Add cancelled — you are back on Community\.$/, 'Añadido cancelado, estás de vuelta en la Comunidad.')
      .replace(/^Add cancelled — you are back on Favourites\.$/, 'Añadido cancelado, estás de vuelta en Favoritos.')
      .replace(/^Add cancelled — you are back on All Recipes\.$/, 'Añadido cancelado, estás de vuelta en Todas las recetas.')
      .replace(/^Add cancelled — you are back on the profile page\.$/, 'Añadido cancelado, estás de vuelta en el perfil.')
      .replace(/^Add cancelled — you are back on the recipe page\.$/, 'Añadido cancelado, estás de vuelta en la receta.')
      .replace(/^✓ "(.+)" is published through the API\. Opening the community…$/, '✓ «$1» se publicó a través de la API. Abriendo la comunidad…')
      .replace(/^✓ "(.+)" was sent to the API and is awaiting photo moderation before publishing\.$/, '✓ «$1» se envió a la API y espera la moderación de la foto antes de publicarse.')
      .replace(/^✓ "(.+)" is saved in this browser only \(demo fallback, API unreachable\)\. Opening your recipe…$/, '✓ «$1» se guardó solo en este navegador (alternativa demo, API no disponible). Abriendo tu receta…')
      .replace(/ · you$/, ' · tú');
    return out;
  }
}
