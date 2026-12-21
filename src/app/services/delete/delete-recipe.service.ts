import { Injectable } from '@angular/core';
import { Observable, of } from 'rxjs';
/** Démo publique : suppression désactivée, nécessite le back-end. */
@Injectable({ providedIn: 'root' })
export class DeleteRecipeService {
  deleteById(_id: number): Observable<null> { return of(null); }
}
