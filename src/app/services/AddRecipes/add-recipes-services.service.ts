import { Injectable } from '@angular/core';
import { Observable, of } from 'rxjs';
/** Démo publique : listes locales, ajout désactivé (nécessite le back-end). */
@Injectable({ providedIn: 'root' })
export class AddRecipesServicesService {
  getMultipleQuery(): Observable<any[]> {
    const countries = ['Belgium','China','France','Greece','India','Italy','Japan','Mexico','Russia','Thailand','United States','Various'].map((countryName, id) => ({ id, countryName }));
    const allergens = ['Dairy','Egg','Gluten'].map((allergenName, id) => ({ id, allergenName }));
    const diets = ['pescatarian','vegan','vegetarian'].map((dietName, id) => ({ id, dietName }));
    const categories = ['Appetizers','Breakfasts','Desserts','MainDishes','SideDishes'].map((categoryName, id) => ({ id, categoryName }));
    return of([countries, allergens, diets, categories]);
  }
  async createRecipe(_recipeFormValue: any): Promise<boolean> { return false; }
}
