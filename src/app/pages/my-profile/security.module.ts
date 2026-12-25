import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { SecurityComponent } from './security.component';
import { SharedModule } from '../../shared/shared.module';
@NgModule({ declarations: [SecurityComponent], imports: [CommonModule, FormsModule, SharedModule, RouterModule.forChild([{ path: '', component: SecurityComponent }])] })
export class SecurityModule {}
