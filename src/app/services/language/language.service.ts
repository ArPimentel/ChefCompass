import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import * as countriesList from 'countries-list';

export type Lang = 'fr' | 'en';
const KEY = 'chefcompass-lang';

const FR: Record<string, string> = {
  'Public demo — recipes are local demo data; favourites, comments & added recipes stay in your browser. Login / delete need the back-end.':
    'Démo publique — les recettes sont des données locales de démo ; favoris, commentaires et recettes ajoutées restent dans ton navigateur. La connexion et la suppression demandent le back-end.',
  'Global flavours from your kitchen': 'Les saveurs du monde depuis ta cuisine',
  'Dishes,ingredients...': 'Plats, ingrédients…', 'Dishes...': 'Plats…',
  'Filters': 'Filtres', 'Recipe filters': 'Filtres des recettes', 'Close filters': 'Fermer les filtres',
  'countries': 'Pays', 'allergens': 'Allergènes', 'diets': 'Régimes', 'pays': 'Pays',
  'Clear all': 'Tout effacer', 'Apply filters': 'Appliquer les filtres',
  'Logout': 'Se déconnecter', 'Login': 'Se connecter', 'Community': 'Communauté',
  'Favourites': 'Favoris', 'Favorites': 'Favoris', 'Add Recipes': 'Ajouter', 'All Recipes': 'Recettes',
  'Welcome to Chef\'s Compass': 'Bienvenue sur Chef\'s Compass',
  'Here We Go!': 'C\'est parti !',
  'About': 'À propos', 'About The': 'À propos de', 'Team': 'Équipe', 'Our': 'Notre',
  'Web Developer': 'Développeur web', 'Web application': 'Application web',
  'Chef’s Compass is a recipe finding app for you, the user. It helps you find a recipe based on your hunger-tackling desires and any ingredients stocked in your kitchen. Not sure how to use them effectively? Let Chef’s Compass show you the way.':
    'Chef’s Compass t’aide à trouver une recette selon tes envies et les ingrédients que tu as dans ta cuisine. Tu ne sais pas comment les utiliser au mieux ? Laisse Chef’s Compass te montrer le chemin.',
  'Page not found': 'Page introuvable', 'Return Home': 'Retour à l’accueil',
  '© 2023 Chef\'s Compass. All rights reserved': '© 2023 Chef’s Compass. Tous droits réservés',
  'Github': 'GitHub', 'Linkedin': 'LinkedIn',
  'Demo profile': 'Profil démo',
  'Demo profile — example author, not a real member yet': 'Profil démo — auteur d’exemple, pas encore un vrai membre',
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
  'Please add at least one ingredient.': 'Ajoute au moins un ingrédient.',
  'One step at a time, in order. Example: Mix the flour with warm water.': 'Une étape à la fois, dans l’ordre. Exemple : Mélange la farine avec de l’eau tiède.',
  'What do you do in this step?': 'Que fais-tu dans cette étape ?', '＋ Add a step': '＋ Ajouter une étape',
  'Remove step': 'Retirer l’étape', 'Please write at least one step.': 'Écris au moins une étape.',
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
  'Send this recipe — to who?': 'Envoyer cette recette — à qui ?', 'The recipe': 'La recette',
  'View the recipe': 'Voir la recette', 'View the author\'s profile': 'Voir le profil de l’auteur',
  'Step 1 — Choose the person': 'Étape 1 — Choisis la personne',
  'who will receive this recipe. Nothing is sent until you choose someone and confirm.':
    'qui recevra cette recette. Rien n’est envoyé tant que tu n’as pas choisi quelqu’un et confirmé.',
  '← Choose someone else': '← Choisir quelqu’un d’autre', 'Send to someone else': 'Envoyer à quelqu’un d’autre',
  // Connexion / modales
  'Email': 'E-mail', 'Password': 'Mot de passe', 'Confirm': 'Confirmer', 'Close': 'Fermer', 'Close login': 'Fermer la connexion',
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
};

const DESCRIPTIONS_FR: Record<string, string> = {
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

@Injectable({ providedIn: 'root' })
export class LanguageService {
  lang$ = new BehaviorSubject<Lang>(this.initial());
  get lang(): Lang { return this.lang$.value; }

  private initial(): Lang {
    try {
      const saved = localStorage.getItem(KEY);
      if (saved === 'fr' || saved === 'en') return saved;
    } catch {}
    return (navigator.language || '').toLowerCase().startsWith('fr') ? 'fr' : 'en';
  }

  set(lang: Lang): void {
    try { localStorage.setItem(KEY, lang); } catch {}
    document.documentElement.lang = lang;
    this.lang$.next(lang);
  }

  /** Traduit un libellé anglais vers le français si la langue active est FR. */
  t(text: string | null | undefined): string {
    if (text == null) return '';
    const s = String(text);
    if (this.lang !== 'fr') return s;
    const trimmed = s.trim().replace(/\s+/g, ' ');
    if (FR[trimmed]) return FR[trimmed];
    if (DESCRIPTIONS_FR[trimmed]) return DESCRIPTIONS_FR[trimmed];
    const country = this.countryFr(trimmed);
    if (country) return country;
    return this.patterns(s);
  }

  private countryFr(name: string): string | null {
    const entry = Object.entries((countriesList as any).countries || {})
      .find(([, c]: any) => c.name === name);
    if (!entry) return null;
    try {
      return new Intl.DisplayNames(['fr'], { type: 'region' }).of(entry[0]) || null;
    } catch { return null; }
  }

  private patterns(s: string): string {
    let out = s
      .replace(/(\d+)\s*minutes?\b/gi, '$1 min')
      .replace(/(\d+)\s*hours?\b/gi, '$1 h')
      .replace(/\(no cooking required\)/gi, '(sans cuisson)')
      .replace(/\bOnline\b/g, 'En ligne')
      .replace(/\bOffline\b/g, 'Hors ligne')
      .replace(/Demo profile/g, 'Profil démo')
      .replace(/shared recipes/g, 'recettes partagées')
      .replace(/shared recipe\b/g, 'recette partagée')
      .replace(/(\d+) recipes?\b/g, '$1 recettes')
      .replace(/Request sent/g, 'Demande envoyée')
      .replace(/waiting for approval/g, 'en attente d’approbation')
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
      .replace(/ · with (.+)$/, ' · avec $1')
      .replace(/ · you$/, ' · toi');
    return out;
  }
}
