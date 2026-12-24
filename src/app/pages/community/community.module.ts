import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { LucideAngularModule, User, Search, Bell, BellOff, MoreHorizontal, Ban, AlertTriangle, Lock, ChevronRight, ChevronDown, Image, Link, Utensils } from 'lucide-angular';
import { CommunityComponent } from './community.component';
import { SharedModule } from '../../shared/shared.module';

/** Route lazy : communauté et conversations (même composant, data
 *  conversationsPage) ne pèsent plus sur le bundle initial. */
@NgModule({
  declarations: [CommunityComponent],
  imports: [CommonModule, FormsModule, SharedModule, LucideAngularModule.pick({ User, Search, Bell, BellOff, MoreHorizontal, Ban, AlertTriangle, Lock, ChevronRight, ChevronDown, Image, Link, Utensils }), RouterModule.forChild([{ path: '', component: CommunityComponent }])],
})
export class CommunityModule {}
