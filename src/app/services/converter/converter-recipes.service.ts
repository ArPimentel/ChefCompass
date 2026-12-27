import { Injectable } from '@angular/core';
@Injectable({ providedIn: 'root' })
export class ConverterRecipesService {
  calculateTotalTime(recipe: any): string {
    const prep = typeof recipe.prepTime === 'number' ? recipe.prepTime : this.extractTimeInMinutes(String(recipe.prep_time || '0'));
    const cook = typeof recipe.cookTime === 'number' ? recipe.cookTime : this.extractTimeInMinutes(String(recipe.cook_time || '0'));
    return this.timeString(prep + cook);
  }
  timeString(time: number): string {
    if (!time || time < 60) return (time || 0) + ' min';
    return Math.floor(time / 60) + 'h ' + (time % 60) + ' min';
  }
  extractTimeInMinutes(timeString: string): number {
    const h = timeString.match(/(\d+)\s*(h|hour)/); const m = timeString.match(/(\d+)\s*(min|minute)/);
    if (h || m) return (h ? parseInt(h[1], 10) * 60 : 0) + (m ? parseInt(m[1], 10) : 0);
    const first = timeString.match(/\d+/); return first ? parseInt(first[0], 10) : 0;
  }
  getPriceSymbol(price: number): string { return price <= 15 ? '€' : price <= 25 ? '€€' : price <= 35 ? '€€€' : '€€€€'; }
  getFormattedRecipeName(recipe: string): string {
    const clean = (recipe || '').replace(/-/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
    if (!clean) return '';
    if (clean === 'beef troganoff') return 'Beef Stroganoff';
    // Phrase normale : « Gâteau au chocolat », jamais chaque mot capitalisé.
    return clean.charAt(0).toUpperCase() + clean.slice(1);
  }
}
