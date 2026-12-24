# Notifications : son site ouvert, push site fermé

## Implémenté (site ouvert)
- Son Chefs’ Compass court généré dans le navigateur (WebAudio, deux notes), aucun fichier audio.
- Joué quand une nouvelle notification arrive pendant que le site est ouvert (contrôle toutes les 45 s), seulement si la catégorie n'est pas en sourdine.
- Réglages dans la cloche → Filtrer : activer/couper le son, volume. Préférences persistées côté serveur (`POST /notifications/preferences`), avec les catégories en sourdine.
- Permission navigateur : bouton « Autoriser les notifications du navigateur ». Si accordée et onglet en arrière-plan, une notification système s'affiche pour la nouvelle notification.
- Limite navigateur : le son ne peut démarrer qu'après une interaction de l'utilisateur sur la page (règle autoplay). Un clic sur la cloche débloque l'audio.

## Site fermé : limite honnête
- Sans push, rien ne sonne quand le site est fermé : le navigateur ne fait pas tourner le site.
- Push gratuit possible : Web Push + VAPID (clés gratuites, service worker PWA déjà présent). À implémenter : abonnement push par appareil, stockage serveur, envoi depuis le backend à chaque notification, gestion des abonnements expirés.
- Même avec Web Push, le son joué site fermé est celui du système d'exploitation / navigateur : **le son Chefs’ Compass personnalisé n'est pas garanti** (Android/Chrome peuvent imposer le son par défaut, iOS exige la PWA installée sur l'écran d'accueil).
- Décision à prendre avant implémentation push : générer les clés VAPID et les stocker en variables d'environnement Render (jamais dans Git).
