import { Injectable } from '@angular/core';
import { Observable, of } from 'rxjs';
import { allCountries } from '../countries';
/** Démo publique : listes locales dérivées de recipes.json, sans back-end. */
@Injectable({ providedIn: 'root' })
export class SearchService {
  getMultipleSearch(): Observable<any[]> {
    const countries = allCountries();
    const allergens = ['Dairy','Egg','Gluten'].map((allergenName, i) => ({ id: i + 1, allergenName }));
    const diets = ['pescatarian','vegan','vegetarian'].map((dietName, i) => ({ id: i + 1, dietName }));
    return of([countries, allergens, diets]);
  }
}
