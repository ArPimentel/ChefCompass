import { FormControl } from '@angular/forms';
import { integerBetween, plausibleQuantityValidator, ingredientNameValidator, strictAmountValidator, ingredientUnitValidator } from './recipe-limits.validators';

describe('limites réalistes recette', () => {
  it('préparation 0-480, cuisson 0-1440, portions 1-50, entiers seulement', () => {
    expect(integerBetween(0, 480)(new FormControl(480))).toBeNull();
    expect(integerBetween(0, 480)(new FormControl(481))).not.toBeNull();
    expect(integerBetween(0, 1440)(new FormControl(1440))).toBeNull();
    expect(integerBetween(0, 1440)(new FormControl(1441))).not.toBeNull();
    expect(integerBetween(1, 50)(new FormControl(50))).toBeNull();
    expect(integerBetween(1, 50)(new FormControl(0))).not.toBeNull();
    expect(integerBetween(1, 50)(new FormControl(51))).not.toBeNull();
    expect(integerBetween(0, 480)(new FormControl(12.5))).not.toBeNull();
    expect(integerBetween(0, 480)(new FormControl(''))).toBeNull();
  });

  it('quantité stricte : nombre > 0 + unité de la liste, plausible', () => {
    for (const ok of ['200 g', '1,5 kg', '1/2 tasse', '2 cups', '1 pincée', '2 cuillères à soupe']) {
      expect(plausibleQuantityValidator(new FormControl(ok))).withContext(ok).toBeNull();
    }
    for (const bad of ['5788', '999 kg', '200 parsecs', '0 g', '-5 g', 'abc', '1 000 000 g',
      'une pincée', '200', '2 gousses', '2-3 g', '200g']) {
      expect(plausibleQuantityValidator(new FormControl(bad))).withContext(bad).not.toBeNull();
    }
  });

  it('nom seul : quantité/unité intégrée refusée dans les deux sens', () => {
    for (const ok of ['Viande', 'Farine de maïs', "Huile d'olive"]) {
      expect(ingredientNameValidator(new FormControl(ok))).withContext(ok).toBeNull();
    }
    for (const bad of ['Viande 200g', '200 g viande', 'Viande 200', '200 viande', 'Viande g', 'g viande']) {
      expect(ingredientNameValidator(new FormControl(bad))).withContext(bad).not.toBeNull();
    }
  });

  it('quantité et unité séparées : nombre seul, unité de la liste', () => {
    for (const ok of ['200', '1,5', '1/2']) {
      expect(strictAmountValidator(new FormControl(ok))).withContext(ok).toBeNull();
    }
    for (const bad of ['200g', '0', '-5', 'abc', 'une pincée']) {
      expect(strictAmountValidator(new FormControl(bad))).withContext(bad).not.toBeNull();
    }
    expect(ingredientUnitValidator(new FormControl('g'))).toBeNull();
    expect(ingredientUnitValidator(new FormControl('pinch'))).toBeNull();
    expect(ingredientUnitValidator(new FormControl('gousse'))).not.toBeNull();
    expect(ingredientUnitValidator(new FormControl(''))).toBeNull(); // required gère le vide
  });
});
