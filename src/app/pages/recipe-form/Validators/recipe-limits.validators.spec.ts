import { FormControl } from '@angular/forms';
import { integerBetween, plausibleQuantityValidator } from './recipe-limits.validators';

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

  it('quantités plausibles selon unité', () => {
    for (const ok of ['200 g', '1,5 kg', '1/2 tasse', '2 cups', 'una pizca', 'une pincée', '2-3 gousses', '3']) {
      expect(plausibleQuantityValidator(new FormControl(ok))).withContext(ok).toBeNull();
    }
    for (const bad of ['5788', '999 kg', '200 parsecs', '0 g', '-5 g', 'abc', '1 000 000 g']) {
      expect(plausibleQuantityValidator(new FormControl(bad))).withContext(bad).not.toBeNull();
    }
  });
});
