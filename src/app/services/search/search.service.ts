import { Injectable } from '@angular/core';
import { Observable, of } from 'rxjs';
/** Démo publique : listes locales dérivées de recipes.json, sans back-end. */
@Injectable({ providedIn: 'root' })
export class SearchService {
  getMultipleSearch(): Observable<any[]> {
    const countries = ['Belgium','China','France','Greece','India','Italy','Japan','Mexico','Russia','Thailand','United States','Various'].map((countryName, id) => ({ id, countryName }));
    const allergens = ['Dairy','Egg','Gluten'].map((allergenName, id) => ({ id, allergenName }));
    const diets = ['pescatarian','vegan','vegetarian'].map((dietName, id) => ({ id, dietName }));
    return of([countries, allergens, diets]);
  }
}
