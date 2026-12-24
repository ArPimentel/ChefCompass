import { Location } from '@angular/common';
import { Router } from '@angular/router';
import { NavigationHistoryService } from '../../services/navigation-history/navigation-history.service';
import { BackButtonComponent } from './back-button.component';

describe('BackButtonComponent', () => {
  it('suit l’historique du navigateur quand une page précédente existe', () => {
    const back = jasmine.createSpy('back');
    const navigate = jasmine.createSpy('navigate'); const navigateByUrl = jasmine.createSpy('navigateByUrl');
    const cmp = new BackButtonComponent(
      { back } as unknown as Location,
      { navigate, navigateByUrl } as unknown as Router,
      { consumePrevious: () => '/mon-profil' } as unknown as NavigationHistoryService,
    );
    cmp.goBack();
    expect(back).not.toHaveBeenCalled();
    expect(navigateByUrl).toHaveBeenCalledWith('/mon-profil');
  });

  it('retombe sur l’Accueil sans page précédente (lien direct)', () => {
    const back = jasmine.createSpy('back');
    const navigate = jasmine.createSpy('navigate');
    const cmp = new BackButtonComponent(
      { back } as unknown as Location,
      { navigate } as unknown as Router,
      { consumePrevious: () => null } as unknown as NavigationHistoryService,
    );
    cmp.goBack();
    expect(back).not.toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith(['/']);
  });
});
