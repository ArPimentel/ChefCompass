import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { SingleRecipeComponent } from './pages/single-recipe/single-recipe.component';
import { AboutComponent } from './pages/about/about.component';
import { PrivacyComponent } from './pages/privacy/privacy.component';
import { HomepageComponent } from './pages/homepage/homepage.component';
import { AllRecipesComponent } from './pages/all-recipes/all-recipes.component';
import { FavoritesComponent } from './pages/favorites/favorites.component';
import { RecipeFormComponent } from './pages/recipe-form/recipe-form.component';
import { NotfoundComponent } from './pages/notfound/notfound.component';
import { ContactComponent } from './pages/contact/contact.component';
import { BetaComponent } from './pages/beta/beta.component';

export const routes: Routes = [
  { path: '', component: HomepageComponent },
  { path: 'recipes', component: AllRecipesComponent },
  { path: 'recipes/:name', component: SingleRecipeComponent },
  { path: 'favourites/:name', component: SingleRecipeComponent },
  { path: 'about', component: AboutComponent },
  { path: 'confidentialite', component: PrivacyComponent },
  { path: 'privacy', component: PrivacyComponent },
  { path: 'contact', component: ContactComponent },
  { path: 'beta', component: BetaComponent },
  { path: 'community', loadChildren: () => import('./pages/community/community.module').then((m) => m.CommunityModule) },
  { path: 'conversations', loadChildren: () => import('./pages/community/community.module').then((m) => m.CommunityModule), data: { conversationsPage: true } },
  { path: 'profile/:name', loadChildren: () => import('./pages/profile/profile.module').then((m) => m.ProfileModule) },
  { path: 'favourites', component: FavoritesComponent },
  { path: 'add-recipe', component: RecipeFormComponent },
  { path: 'securite', loadChildren: () => import('./pages/my-profile/security.module').then((m) => m.SecurityModule) },
  { path: 'mon-profil', loadChildren: () => import('./pages/my-profile/my-profile.module').then((m) => m.MyProfileModule) },
  { path: 'confirmation-suppression', loadChildren: () => import('./pages/deletion-confirm/deletion-confirm.module').then((m) => m.DeletionConfirmModule) },
  { path: 'logout', redirectTo: '/', pathMatch: 'full' },
  { path: '**', component: NotfoundComponent },
];

@NgModule({
  imports: [RouterModule.forRoot(routes, { scrollPositionRestoration: 'enabled', anchorScrolling: 'enabled' })],
  exports: [RouterModule],
})
export class AppRoutingModule {}
