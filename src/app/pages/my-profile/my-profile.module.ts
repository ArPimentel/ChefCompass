import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { MyProfileComponent } from './my-profile.component';
import { SharedModule } from '../../shared/shared.module';

/** Route lazy : mon profil (appareils, confidentialité) hors bundle initial. */
@NgModule({
  declarations: [MyProfileComponent],
  imports: [CommonModule, FormsModule, SharedModule, RouterModule.forChild([{ path: '', component: MyProfileComponent }])],
})
export class MyProfileModule {}
