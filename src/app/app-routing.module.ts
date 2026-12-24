import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { SingleRecipeComponent } from './pages/single-recipe/single-recipe.component';
import { AboutComponent } from './pages/about/about.component';
import { HomepageComponent } from './pages/homepage/homepage.component';
import { AllRecipesComponent } from './pages/all-recipes/all-recipes.component';
import { FavoritesComponent } from './pages/favorites/favorites.component';
import { RecipeFormComponent } from './pages/recipe-form/recipe-form.component';
import { NotfoundComponent } from './pages/notfound/notfound.component';
import { CommunityComponent } from './pages/community/community.component';
import { ProfileComponent } from './pages/profile/profile.component';
import { AdminComponent } from './pages/admin/admin.component';
import { MyProfileComponent } from './pages/my-profile/my-profile.component';
import { DeletionConfirmComponent } from './pages/deletion-confirm/deletion-confirm.component';

const routes: Routes = [
  { path: '', component: HomepageComponent },
  { path: 'recipes', component: AllRecipesComponent },
  { path: 'recipes/:name', component: SingleRecipeComponent },
  { path: 'favourites/:name', component: SingleRecipeComponent },
  { path: 'about', component: AboutComponent },
  { path: 'community', component: CommunityComponent },
  { path: 'conversations', component: CommunityComponent, data: { conversationsPage: true } },
  { path: 'profile/:name', component: ProfileComponent },
  { path: 'favourites', component: FavoritesComponent },
  { path: 'add-recipe', component: RecipeFormComponent },
  { path: 'mon-profil', component: MyProfileComponent },
  { path: 'admin', component: AdminComponent },
  { path: 'confirmation-suppression', component: DeletionConfirmComponent },
  { path: 'logout', redirectTo: '/', pathMatch: 'full' },
  { path: '**', component: NotfoundComponent },
];

@NgModule({
  imports: [RouterModule.forRoot(routes, { scrollPositionRestoration: 'enabled', anchorScrolling: 'enabled' })],
  exports: [RouterModule],
})
export class AppRoutingModule {}
