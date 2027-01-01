import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { AdminComponent } from './admin.component';
import { AdminShopsComponent } from './admin-shops/admin-shops.component';
import { SharedModule } from '../../shared/shared.module';

/** Route lazy : l'Admin (modération) ne pèse plus sur le bundle initial. */
@NgModule({
  declarations: [AdminComponent, AdminShopsComponent],
  imports: [CommonModule, FormsModule, SharedModule, RouterModule.forChild([{ path: '', component: AdminComponent }])],
})
export class AdminModule {}
