import { NgModule } from '@angular/core';
import { BrowserModule } from '@angular/platform-browser';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { AdminAppComponent } from './admin-app.component';

/**
 * Deuxième app Angular du même dépôt. Elle réutilise telle quelle la
 * page admin existante (src/app/pages/admin) et la même API Render.
 * Le site public (src/) n'est pas modifié.
 */
@NgModule({
  declarations: [AdminAppComponent],
  imports: [
    BrowserModule,
    CommonModule,
    FormsModule,
    NoopAnimationsModule,
    RouterModule.forRoot([
      { path: '', loadChildren: () => import('../../../../src/app/pages/admin/admin.module').then((m) => m.AdminModule) },
      { path: '**', redirectTo: '' },
    ]),
  ],
  bootstrap: [AdminAppComponent],
})
export class AdminAppModule {}
