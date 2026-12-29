import { platformBrowserDynamic } from '@angular/platform-browser-dynamic';

import { AppModule } from './app/app.module';

function signalAppReady(): void {
  // Deux frames : le premier écran Angular est peint sous l'écran de
  // lancement avant son fondu de sortie.
  requestAnimationFrame(() => requestAnimationFrame(() => {
    window.dispatchEvent(new Event('chefcompass-ready'));
  }));
}

platformBrowserDynamic()
  .bootstrapModule(AppModule)
  .then(signalAppReady)
  .catch((err) => {
    signalAppReady();
    // eslint-disable-next-line no-console
    console.error(err);
  });

// PWA : service worker (installable, hors-ligne léger). Jamais en localhost dev.
if ('serviceWorker' in navigator && location.hostname !== 'localhost') {
  window.addEventListener('load', () => {
    // Mise à jour forcée : un ancien bundle en cache (ex. mobile resté
    // sur une ancienne version) est remplacé dès le chargement suivant.
    const hadController = Boolean(navigator.serviceWorker.controller);
    let reloading = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (hadController && !reloading) { reloading = true; window.location.reload(); }
    });
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' })
      .then((registration) => {
        void registration.update();
        // Fenêtre/PWA laissée ouverte pendant un déploiement : sans
        // ce contrôle, l'ancien bundle reste actif indéfiniment
        // (navigation SPA, aucun rechargement). On revérifie au
        // retour sur l'onglet et toutes les 5 minutes ; le nouveau
        // service worker prend la main et controllerchange recharge.
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') void registration.update();
        });
        window.setInterval(() => { void registration.update(); }, 5 * 60 * 1000);
      })
      .catch(() => { /* PWA optionnelle */ });
  });
}
