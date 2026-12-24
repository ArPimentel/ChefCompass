import { Component, OnInit, OnDestroy } from '@angular/core';
import { UsersService } from 'src/app/services/users/users.service';
import { Subscription } from 'rxjs';
import { Recipes } from 'src/app/models/recipe/recipes.model';

@Component({
  selector: 'app-favorites',
  templateUrl: './favorites.component.html',
  styleUrls: ['./favorites.component.scss'],
})
export class FavoritesComponent implements OnInit, OnDestroy {
  favoriteRecipes!: Recipes;
  searchQuery = '';
  get filteredFavorites(): Recipes {
    const r:any=this.favoriteRecipes; if(!r) return r;
    const q=this.searchQuery.trim().toLowerCase(); if(!q) return r;
    const out:any={};
    for(const k of ['appetizers','breakfasts','mainDishes','sideDishes','desserts','drinks']) out[k]=(r[k]||[]).filter((x:any)=>JSON.stringify(x).toLowerCase().includes(q));
    return out;
  }
  syncState: 'local' | 'syncing' | 'synced' | 'error' = 'local';
  get hasFavorites(): boolean {
    const r: any = this.favoriteRecipes;
    if (!r) return false;
    return ['appetizers','breakfasts','mainDishes','sideDishes','desserts','drinks']
      .some((k) => Array.isArray(r[k]) && r[k].length > 0);
  }
  private favoriteUpdateSubscription!: Subscription;

  constructor(private userService: UsersService) {}

  ngOnInit(): void {
    this.userService.favoriteSync$.subscribe((state) => { this.syncState = state; });
    void this.userService.syncFavoritesFromApi();
    this.loadFavoriteRecipes();
    this.favoriteUpdateSubscription = this.userService.favoriteUpdate$.subscribe(() => {
      this.loadFavoriteRecipes();
    });
  }

  ngOnDestroy(): void {
    this.favoriteUpdateSubscription.unsubscribe();
  }

  loadFavoriteRecipes(): void {
    this.userService
      .loadFavoriteRecipes()
      .then(() => {
        this.favoriteRecipes = this.userService.getFavoriteRecipes();
      })
      .catch((error) => {
        console.error('Error loading favorite recipes:', error);
      });
  }
}
