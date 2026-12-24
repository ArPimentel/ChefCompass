import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import { ProfileComponent } from './profile.component';
import { SharedModule } from '../../shared/shared.module';

/** Route lazy : profil membre hors bundle initial. */
@NgModule({
  declarations: [ProfileComponent],
  imports: [CommonModule, FontAwesomeModule, SharedModule, RouterModule.forChild([{ path: '', component: ProfileComponent }])],
})
export class ProfileModule {}
