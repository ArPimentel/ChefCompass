import { platformBrowserDynamic } from '@angular/platform-browser-dynamic';
import { AdminAppModule } from './app/admin-app.module';

// App admin séparée (chefcompass.fr) : pas de service worker, pas de PWA.
platformBrowserDynamic().bootstrapModule(AdminAppModule).catch((err) => console.error(err));
