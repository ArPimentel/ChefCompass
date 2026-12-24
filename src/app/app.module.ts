// Module racine : déclare les écrans (pages/), les composants
// réutilisables (component/) et branche l'intercepteur d'authentification.
// La logique métier vit dans services/, pas ici.
import { NgModule, RendererFactory2 } from '@angular/core';
import { BrowserModule, ɵDomRendererFactory2 } from '@angular/platform-browser';
import { HttpClientModule, HTTP_INTERCEPTORS } from '@angular/common/http';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { MatDialogModule } from '@angular/material/dialog';
import { LucideAngularModule, Utensils, ChefHat, Star, Plus, User, Users, Home, Bell, Shield, MessageCircle, UserPlus, MessageSquare, SlidersHorizontal, BellOff } from 'lucide-angular';
import { CommonModule } from '@angular/common';
import { MatInputModule } from '@angular/material/input';
import { BsModalService } from 'ngx-bootstrap/modal';
import { AppRoutingModule } from './app-routing.module';
import { AppComponent } from './app.component';
import { NavbarComponent } from './component/navbar/navbar.component';
import { HomepageComponent } from './pages/homepage/homepage.component';
import { SingleRecipeComponent } from './pages/single-recipe/single-recipe.component';
import { AboutComponent } from './pages/about/about.component';
import { FooterComponent } from './component/footer/footer.component';
import { CardRecipesComponent } from './component/card-recipes/card-recipes.component';
import { AllRecipesComponent } from './pages/all-recipes/all-recipes.component';
import { FavoritesComponent } from './pages/favorites/favorites.component';
import { RecipesdisplayComponent } from './component/recipes-display/recipes-display.component';
import { RecipeFormComponent } from './pages/recipe-form/recipe-form.component';
import { SuccessModalComponent } from './component/success-modal/success-modal.component';
import { ErrorModalComponent } from './component/error-modal/error-modal.component';
import { LoginModalComponent } from './component/login-modal/login-modal.component';
import { WarningModalComponent } from './component/warning-modal/warning-modal.component';
import { NotfoundComponent } from './pages/notfound/notfound.component';
import { CommunityComponent } from './pages/community/community.component';
import { ProfileComponent } from './pages/profile/profile.component';
import { AdminComponent } from './pages/admin/admin.component';
import { MyProfileComponent } from './pages/my-profile/my-profile.component';
import { DeletionConfirmComponent } from './pages/deletion-confirm/deletion-confirm.component';
import { TokenService } from './services/token/token.service';
import { AuthInterceptor } from './services/auth-interceptor.service';
import { LogoAndGreetingComponent } from './component/logo-and-greeting/logo-and-greeting.component';
import { TranslatePipe } from './pipes/translate.pipe';
import { CardBounceDirective } from './directives/card-bounce.directive';
import { CardSwipeDirective } from './directives/card-swipe.directive';
import { OverlayRestoreDirective } from './directives/overlay-restore.directive';
import { ClearFieldDirective } from './directives/clear-field.directive';
import { ShareSheetComponent } from './component/share-sheet/share-sheet.component';
import { LanguageSwitcherComponent } from './component/language-switcher/language-switcher.component';
import { PhotoPickerComponent } from './component/photo-picker/photo-picker.component';
import { NotificationsBellComponent } from './component/notifications-bell/notifications-bell.component';
import { BackButtonComponent } from './component/back-button/back-button.component';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';

@NgModule({
  declarations: [
    AppComponent,
    NavbarComponent,
    HomepageComponent,
    SingleRecipeComponent,
    AboutComponent,
    FooterComponent,
    CardRecipesComponent,
    AllRecipesComponent,
    FavoritesComponent,
    RecipesdisplayComponent,
    RecipeFormComponent,
    ErrorModalComponent,
    SuccessModalComponent,
    LoginModalComponent,
    WarningModalComponent,
    NotfoundComponent,
    CommunityComponent,
    ProfileComponent, AdminComponent, MyProfileComponent,
    DeletionConfirmComponent,
    LogoAndGreetingComponent,
    TranslatePipe,
    LanguageSwitcherComponent,
    CardBounceDirective,
    CardSwipeDirective,
    OverlayRestoreDirective,
    ClearFieldDirective,
    ShareSheetComponent,
    PhotoPickerComponent,
    NotificationsBellComponent,
    BackButtonComponent,
  ],
  imports: [
    BrowserModule,
    AppRoutingModule,
    HttpClientModule,
    FontAwesomeModule,
    FormsModule,
    ReactiveFormsModule,
    MatDialogModule,
    LucideAngularModule.pick({ Utensils, ChefHat, Star, Plus, User, Users, Home, Bell, Shield, MessageCircle, UserPlus, MessageSquare, SlidersHorizontal, BellOff }),
    CommonModule,
    MatInputModule,
    NoopAnimationsModule,
  ],
  providers: [
    { provide: HTTP_INTERCEPTORS, useClass: AuthInterceptor, multi: true },
    BsModalService,
    { provide: RendererFactory2, useClass: ɵDomRendererFactory2 },
    TokenService,
  ],

  bootstrap: [AppComponent],
})
export class AppModule {}
