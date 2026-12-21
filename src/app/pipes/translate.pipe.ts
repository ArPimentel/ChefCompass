import { Pipe, PipeTransform } from '@angular/core';
import { LanguageService } from '../services/language/language.service';

/** {{ 'All Recipes' | tr }} — impure pour réagir au changement de langue. */
@Pipe({ name: 'tr', pure: false })
export class TranslatePipe implements PipeTransform {
  constructor(private language: LanguageService) {}
  transform(value: string | null | undefined): string {
    return this.language.t(value);
  }
}
