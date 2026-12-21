import { Injectable } from '@angular/core';
import { Observable, of } from 'rxjs';
import { allCountries } from '../countries';
/** Démo publique : listes locales, ajout désactivé (nécessite le back-end). */
@Injectable({ providedIn: 'root' })
export class AddRecipesServicesService {
  getMultipleQuery(): Observable<any[]> {
    const countries = allCountries();
    const allergens = ['Dairy','Egg','Gluten'].map((allergenName, i) => ({ id: i + 1, allergenName }));
    const diets = ['pescatarian','vegan','vegetarian'].map((dietName, i) => ({ id: i + 1, dietName }));
    const categories = ['Appetizers','Breakfasts','Desserts','MainDishes','SideDishes'].map((categoryName, id) => ({ id, categoryName }));
    return of([countries, allergens, diets, categories]);
  }
  async createRecipe(_recipeFormValue: any): Promise<boolean> { return false; }
}
