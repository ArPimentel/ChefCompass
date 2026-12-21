import { Component, ElementRef, OnInit, ViewChild } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { RecipesService } from 'src/app/services/recipies/recipes.service';
import { UsersService, DemoComment } from 'src/app/services/users/users.service';
import { ConverterRecipesService } from 'src/app/services/converter/converter-recipes.service';
import { Recipe } from 'src/app/models/modelRecipe/recipe.model';

export interface ChatMessage {
  id: number; author: string; text: string; date: string;
  recipeSlug?: string; recipeName?: string; imageUrl?: string; system?: boolean;
}

/**
 * Page Community (démo publique, sans back-end) :
 * - chat communautaire local : messages en bulles stockés dans ce
 *   navigateur (localStorage), partage de recettes en cartes cliquables ;
 *   le vrai chat multi-utilisateurs viendra avec le back-end ;
 * - les recettes partagées = les 49 recettes de la démo + les recettes
 *   ajoutées par l'utilisateur, stockées dans ce navigateur ;
 * - les commentaires sont ceux du mécanisme localStorage existant
 *   (UsersService), par recette ;
 * - aucun faux membre, aucun faux chiffre : les compteurs affichés sont
 *   calculés depuis les vraies données locales.
 */
@Component({
  selector: 'app-community',
  templateUrl: './community.component.html',
  styleUrls: ['./community.component.scss'],
})
export class CommunityComponent implements OnInit {
  recipes: Recipe[] = [];
  filter = '';
  isLoading = true;
  commentDrafts: Record<number, string> = {};
  commentErrors: Record<number, string> = {};
  openComments: Record<number, boolean> = {};
  tab: 'chat' | 'recipes' = 'chat';
  messages: ChatMessage[] = [];
  draft = '';
  username = '';
  usernameDraft = '';
  editingName = false;
  showSharePicker = false;
  pendingRecipe: Recipe | null = null;
  private pendingShareSlug = '';
  @ViewChild('chatThread') chatThread?: ElementRef<HTMLDivElement>;

  constructor(
    private recipesService: RecipesService,
    public userService: UsersService,
    public converter: ConverterRecipesService,
    private route: ActivatedRoute
  ) {}

  ngOnInit(): void {
    this.username = localStorage.getItem('chefcompass-chat-name') || '';
    this.usernameDraft = this.username;
    try { this.messages = JSON.parse(localStorage.getItem('chefcompass-chat-messages') || '[]'); } catch { this.messages = []; }
    this.pendingShareSlug = this.route.snapshot.queryParamMap.get('share') || '';
    this.recipesService.getAllRecipes().subscribe((all) => {
      // Les recettes ajoutées depuis ce navigateur d'abord (id = Date.now()).
      this.recipes = [...all].sort((a, b) => Number(this.isLocal(b)) - Number(this.isLocal(a)));
      this.isLoading = false;
      if (this.pendingShareSlug) {
        this.pendingRecipe = this.recipes.find((r) => r.recipeSlug === this.pendingShareSlug) || null;
      }
      this.scrollChat();
    });
  }

  get shareableRecipes(): Recipe[] {
    return this.recipes.filter((r) => this.isLocal(r) || this.userService.isActive(r.id));
  }

  saveUsername(): void {
    const name = this.usernameDraft.trim().slice(0, 30);
    if (!name) return;
    this.username = name;
    localStorage.setItem('chefcompass-chat-name', name);
    this.editingName = false;
  }

  pickRecipe(recipe: Recipe): void {
    this.pendingRecipe = recipe;
    this.showSharePicker = false;
  }

  sendMessage(): void {
    const text = this.draft.trim();
    if (!this.username) { this.editingName = true; return; }
    if (!text && !this.pendingRecipe) return;
    const msg: ChatMessage = {
      id: Date.now(), author: this.username, text, date: new Date().toISOString(),
      ...(this.pendingRecipe ? {
        recipeSlug: this.pendingRecipe.recipeSlug,
        recipeName: this.converter.getFormattedRecipeName(this.pendingRecipe.recipeName),
        imageUrl: this.pendingRecipe.imageUrl || 'assets/LOGO1.png',
      } : {}),
    };
    this.messages = [...this.messages, msg].slice(-200);
    try { localStorage.setItem('chefcompass-chat-messages', JSON.stringify(this.messages)); } catch { /* mémoire seulement */ }
    this.draft = '';
    this.pendingRecipe = null;
    this.scrollChat();
  }

  private scrollChat(): void {
    setTimeout(() => { const el = this.chatThread?.nativeElement; if (el) el.scrollTop = el.scrollHeight; }, 50);
  }


  isLocal(recipe: Recipe): boolean {
    return recipe.id > 1_000_000_000_000 || this.userService.isCreateRecipe(recipe.id);
  }

  authorOf(recipe: Recipe): string {
    const author = (recipe as any).author;
    if (author) return String(author);
    return this.isLocal(recipe) ? 'You — shared from this browser' : 'Community';
  }

  get visibleRecipes(): Recipe[] {
    const q = this.filter.trim().toLowerCase();
    if (!q) return this.recipes;
    return this.recipes.filter((r) =>
      [r.recipeName.replace(/-/g, ' '), r.description, r.country?.countryName || '', this.authorOf(r)]
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }

  get localCount(): number {
    return this.recipes.filter((r) => this.isLocal(r)).length;
  }

  get countryCount(): number {
    return new Set(this.recipes.map((r) => r.country?.countryName).filter(Boolean)).size;
  }

  get commentCount(): number {
    return this.recipes.reduce((sum, r) => sum + this.userService.getCommentsByRecipeId(r.id).length, 0);
  }

  commentsOf(recipe: Recipe): DemoComment[] {
    return this.userService.getLatestCommentsByRecipeId(recipe.id, 5);
  }

  toggleComments(recipe: Recipe): void {
    this.openComments[recipe.id] = !this.openComments[recipe.id];
  }

  addComment(recipe: Recipe): void {
    const text = (this.commentDrafts[recipe.id] || '').trim();
    if (text.length < 5) {
      this.commentErrors[recipe.id] = 'Comment must be at least 5 characters.';
      return;
    }
    this.userService.addComment(recipe.id, text, 0);
    this.commentDrafts[recipe.id] = '';
    this.commentErrors[recipe.id] = '';
    this.openComments[recipe.id] = true;
  }
}
