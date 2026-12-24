import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { TranslatePipe } from '../pipes/translate.pipe';
import { BackButtonComponent } from '../component/back-button/back-button.component';

/** Partagé entre le module racine et les routes lazy (Admin, suppression). */
@NgModule({
  declarations: [TranslatePipe, BackButtonComponent],
  imports: [CommonModule],
  exports: [TranslatePipe, BackButtonComponent],
})
export class SharedModule {}
