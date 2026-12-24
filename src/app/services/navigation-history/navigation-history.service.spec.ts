import { NavigationEnd, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { NavigationHistoryService } from './navigation-history.service';

describe('NavigationHistoryService', () => {
  it('retour possible seulement après une navigation interne', () => {
    const events = new Subject<any>();
    const svc = new NavigationHistoryService({ events } as unknown as Router);
    events.next(new NavigationEnd(1, '/mon-profil', '/mon-profil'));
    expect(svc.canGoBack).toBeFalse();
    events.next(new NavigationEnd(2, '/favourites', '/favourites'));
    expect(svc.canGoBack).toBeTrue();
    events.next(new NavigationEnd(3, '/mon-profil', '/mon-profil'));
    expect(svc.canGoBack).toBeFalse();
  });
});
