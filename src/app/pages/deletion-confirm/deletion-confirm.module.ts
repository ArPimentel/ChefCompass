import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { DeletionConfirmComponent } from './deletion-confirm.component';
import { SharedModule } from '../../shared/shared.module';

/** Route lazy : confirmation de suppression niveau 2, hors bundle initial. */
@NgModule({
  declarations: [DeletionConfirmComponent],
  imports: [CommonModule, FormsModule, SharedModule, RouterModule.forChild([{ path: '', component: DeletionConfirmComponent }])],
})
export class DeletionConfirmModule {}
