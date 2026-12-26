import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { TranslatePipe } from '../pipes/translate.pipe';
import { BackButtonComponent } from '../component/back-button/back-button.component';
import { CardBounceDirective } from '../directives/card-bounce.directive';
import { CardSwipeDirective } from '../directives/card-swipe.directive';
import { OverlayRestoreDirective } from '../directives/overlay-restore.directive';
import { ClearFieldDirective } from '../directives/clear-field.directive';
import { PhotoPickerComponent } from '../component/photo-picker/photo-picker.component';
import { FilterSelectComponent } from '../component/filter-select/filter-select.component';

/** Partagé entre le module racine et les routes lazy (Admin, suppression,
 *  communauté/conversations, profil, mon profil) : pipe de traduction,
 *  bouton retour, directives cartes/champs et sélecteur photo. */
const SHARED = [
  TranslatePipe,
  BackButtonComponent,
  CardBounceDirective,
  CardSwipeDirective,
  OverlayRestoreDirective,
  ClearFieldDirective,
  PhotoPickerComponent,
  FilterSelectComponent,
];

@NgModule({
  declarations: SHARED,
  imports: [CommonModule],
  exports: SHARED,
})
export class SharedModule {}
