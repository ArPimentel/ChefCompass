import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { CommunityComponent } from './community.component';
import { SharedModule } from '../../shared/shared.module';

/** Route lazy : communauté et conversations (même composant, data
 *  conversationsPage) ne pèsent plus sur le bundle initial. */
@NgModule({
  declarations: [CommunityComponent],
  imports: [CommonModule, FormsModule, SharedModule, RouterModule.forChild([{ path: '', component: CommunityComponent }])],
})
export class CommunityModule {}
