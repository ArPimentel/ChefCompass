import { ShareService } from 'src/app/services/share/share.service';
import { Component, OnDestroy, OnInit } from '@angular/core';
import { ActivatedRoute, ParamMap, Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { RecipesService, recipeAuthor, authorInitials, authorColor, isDemoProfileName, recipeVersions, optimizedRecipeImage, recipeImageFallback } from 'src/app/services/recipes/recipes.service';
import { ConverterRecipesService } from 'src/app/services/converter/converter-recipes.service';
import { faStar, faTrashCan } from '@fortawesome/free-regular-svg-icons';
import { faStar as faStarSolid, faPlusMinus, faStarHalfAlt } from '@fortawesome/free-solid-svg-icons';
import { UsersService } from 'src/app/services/users/users.service';
import { Recipe } from 'src/app/models/recipe/recipe.model';
import { LanguageService } from '../../services/language/language.service';
import { OverlayScrollHandle, OverlayScrollService } from '../../services/overlay-scroll/overlay-scroll.service';
import { AuthUserService } from '../../services/auth-user/auth-user.service';
import { LoginModalService } from '../../services/login-modal/login-modal.service';
import { SeoService } from '../../services/seo/seo.service';
import { ApiService } from '../../services/api/api.service';
@Component({ selector: 'app-single-recipe', templateUrl: './single-recipe.component.html', styleUrls: ['./single-recipe.component.scss'] })
export class SingleRecipeComponent implements OnInit, OnDestroy {
  recipe!: Recipe; otherVersions: Recipe[] = []; routeSubscription!: Subscription; private recipesSubscription: Subscription | null = null; private countedRecipeOpenKey = ''; commentText = ''; isLoading = true;
  confirmDelete = false;
  // Traduction recette membre : original affiché par défaut, jamais écrasé.
  translated: any = null; translating = false; translationMessage = ''; translationReported = false;
  serverComments: any[] = []; commentsLoading = false; commentBusy = false; commentError = '';
  reportedComments = new Set<string>();
  servingsChoice = 0; checkedIngredients = new Set<number>(); shareMessage = '';
  get baseServings(): number { return Math.max(1, Number(this.recipe?.servings) || 4); }
  get servings(): number { return this.servingsChoice || this.baseServings; }
  get checkedCount(): number { return this.checkedIngredients.size; }
  /** Prix lisible dans la langue choisie : 5,50 € ou €5.50. */
  money(value: number | undefined): string { return new Intl.NumberFormat(this.language.lang, { style: 'currency', currency: 'EUR' }).format(Number(value) || 0); }
  get totalPrice(): number { return (Number(this.recipe?.price) || 0) / this.baseServings * this.servings; }
  changeServings(delta: number): void { this.servingsChoice = Math.min(48, Math.max(1, this.servings + delta)); }
  toggleIngredient(i: number, checked: boolean): void {
    checked ? this.checkedIngredients.add(i) : this.checkedIngredients.delete(i);
    this.saveCheckedIngredients();
  }
  resetIngredientChecks(): void { this.checkedIngredients.clear(); this.saveCheckedIngredients(); }
  /* Cases ingrédients conservées localement après navigation,
     par recette (slug), jamais envoyées au serveur. */
  private checkedKey(): string { return 'chefcompass-checked-ingredients:' + (this.recipe?.recipeSlug || this.recipe?.id || ''); }
  private saveCheckedIngredients(): void {
    try { localStorage.setItem(this.checkedKey(), JSON.stringify([...this.checkedIngredients])); } catch { /* mémoire seulement */ }
  }
  private restoreCheckedIngredients(): void {
    this.checkedIngredients = new Set();
    try {
      const raw = JSON.parse(localStorage.getItem(this.checkedKey()) || '[]');
      if (Array.isArray(raw)) raw.forEach((i) => {
        if (Number.isInteger(i) && i >= 0 && i < this.recipe.ingredientRecipes.length) this.checkedIngredients.add(i);
      });
    } catch { /* stockage illisible : aucune case cochée */ }
  }
  /** Partage externe (WhatsApp, Instagram, SMS…) : Web Share du téléphone,
      sinon copie du texte + lien dans le presse-papiers. */
  /* Lien partagé : portions choisies + ancre pile sur le carré
     ingrédients, pour retomber exactement au bon endroit. */
  private recipeUrl(): string {
    const slug = this.recipe?.recipeSlug || '';
    return 'https://chef-compass.fr/recipes/' + encodeURIComponent(slug)
      + '?portions=' + this.servings + '#ingredients';
  }
  private ingredientsText(): string {
    return this.recipe.ingredientRecipes.map((_, i) => '- ' + this.displayIngredient(i)).join('\n');
  }
  /* Partage externe réel desktop + mobile : Web Share si présent,
     sinon copie presse-papiers (API puis repli textarea), sinon lien
     affiché à copier à la main. Retour visible dans tous les cas :
     le message s'affiche près du bouton ingrédients, pas seulement
     en haut de la fiche (cause du « ça ne fonctionne pas » desktop). */
  private async shareText(title: string, text: string): Promise<void> {
    const url = this.recipeUrl();
    const full = text + '\n\n' + url;
    const nav = navigator as any;
    if (nav.share && (!nav.canShare || nav.canShare({ title, text, url }))) {
      try {
        await nav.share({ title, text, url });
        this.shareMessage = 'Shared! Thank you.';
        void this.api.trackAudience('recipe_shared', { subjectId: String(this.recipe.apiId || this.recipe.id), source: 'external' });
        return;
      } catch (e: any) {
        if (e?.name === 'AbortError') { this.shareMessage = 'Sharing cancelled.'; return; }
        /* partage natif en échec : on tombe sur la copie ci-dessous */
      }
    }
    try {
      await navigator.clipboard.writeText(full);
      this.shareMessage = 'Copied! Paste it wherever you like.';
      void this.api.trackAudience('recipe_shared', { subjectId: String(this.recipe.apiId || this.recipe.id), source: 'copy' });
      return;
    } catch { /* repli textarea ci-dessous */ }
    try {
      const area = document.createElement('textarea');
      area.value = full;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed'; area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      const ok = document.execCommand('copy');
      area.remove();
      if (!ok) throw new Error('copy-failed');
      this.shareMessage = 'Copied! Paste it wherever you like.';
    } catch {
      this.shareMessage = this.language.t('Copy failed. Here is the link:') + ' ' + url;
    }
  }
  async shareExternally(): Promise<void> {
    if (!this.auth.isLoggedIn()) return;
    this.shareMessage = '';
    const steps = this.recipe.steps.map((_, i) => (i + 1) + '. ' + this.displayStep(i)).join('\n');
    const text = this.displayTitle + ' — Chefs’ Compass\n\n'
      + this.language.t('Ingredients') + ' (' + this.servings + ' ' + this.language.t('servings') + ')\n'
      + this.ingredientsText() + '\n\n' + this.language.t('Steps') + '\n' + steps;
    await this.shareText(this.displayTitle, text);
  }
  async shareShoppingList(): Promise<void> {
    if (!this.auth.isLoggedIn()) return;
    this.shareMessage = '';
    const text = this.language.t('Shopping list') + ' — ' + this.displayTitle
      + ' (' + this.servings + ' ' + this.language.t('servings') + ')\n' + this.ingredientsText();
    await this.shareText(this.language.t('Shopping list'), text);
  }
  /** Quantités libres : seuls les nombres reconnus sont mis à l'échelle,
      « au goût » / garniture restent tels quels. */
  scaleQuantity(quantity: string): string {
    const ratio = this.servings / this.baseServings;
    if (!quantity || ratio === 1) return quantity;
    const fmt = (n: number) => { const v = Math.round(n * ratio * 100) / 100; const t = String(v); return this.language.lang === 'en' ? t : t.replace('.', ','); };
    const num = (t: string) => { const f = t.trim().match(/^(\d+)\s+(\d+)\/(\d+)$/); if (f) return Number(f[1]) + Number(f[2]) / Number(f[3]); const g = t.trim().match(/^(\d+)\/(\d+)$/); if (g) return Number(g[1]) / Number(g[2]); return Number(t.replace(',', '.')); };
    const m = quantity.trim().match(/^(\d+(?:[.,]\d+)?(?:\s+\d+\/\d+)?|\d+\/\d+)(?:\s*[-–]\s*(\d+(?:[.,]\d+)?|\d+\/\d+))?\s*(.*)$/);
    if (!m) return quantity;
    return fmt(num(m[1])) + (m[2] ? '–' + fmt(num(m[2])) : '') + (m[3] ? ' ' + m[3] : '');
  }
  editingCommentId = ''; editText = ''; editRating = 0; editBusy = false;
  get isMemberRecipe(): boolean { return !!(this.recipe as any)?.ownerId; }
  get displayTitle(): string {
    if (this.translated?.title) return this.translated.title;
    const name = this.converter.getFormattedRecipeName(this.recipe.recipeName);
    return this.isMemberRecipe ? name : this.language.t(name);
  }
  get displayDescription(): string {
    if (this.translated?.description) return this.translated.description;
    return this.isMemberRecipe ? this.recipe.description : this.language.t(this.recipe.description);
  }
  displayIngredient(i: number): string {
    if (this.translated?.ingredients?.[i]) {
      const t = String(this.translated.ingredients[i]); const sep = t.lastIndexOf(':');
      return sep > 0 ? t.slice(0, sep + 1) + ' ' + this.scaleQuantity(t.slice(sep + 1).trim()) : t;
    }
    const ing = this.recipe.ingredientRecipes[i];
    if (this.isMemberRecipe) return ing.ingredient.ingredientName + ' : ' + this.scaleQuantity(ing.quantity);
    const scaled = this.scaleQuantity(ing.quantity);
    const unit = scaled.replace(/^[\d.,\s/–-]+/, '').trim();
    const qty = scaled === ing.quantity ? this.language.t(ing.quantity)
      : scaled.slice(0, scaled.length - unit.length).trim() + (unit ? ' ' + this.language.t(unit) : '');
    const name = this.language.t(ing.ingredient.ingredientName).replace(/ounces/gi, this.language.t('ounces')).replace(/cooled/gi, this.language.t('cooled')); return name + ' : ' + qty.replace(/ounces/gi, this.language.t('ounces')).replace(/cups/gi, this.language.t('cups'));
  }
  displayStep(i: number): string {
    if (this.translated?.steps?.[i]) return this.translated.steps[i];
    const text = this.recipe.steps[i].stepDescription;
    return this.isMemberRecipe ? text : this.language.t(text);
  }
  async translateRecipe(): Promise<void> {
    if (this.translating) return;
    if (this.translated) { this.translated = null; this.translationMessage = ''; return; }
    this.translating = true; this.translationMessage = '';
    try {
      this.translated = await this.api.translateRecipe(String(this.recipe.id), this.language.lang);
    } catch (e: any) {
      this.translationMessage = e?.status === 501
        ? 'Automatic translation is not available yet. The recipe stays in its original language.'
        : 'Translation failed. The recipe stays in its original language.';
    } finally { this.translating = false; }
  }
  async reportTranslation(): Promise<void> {
    try {
      await this.api.reportTranslation(String(this.recipe.id), this.language.lang);
      this.translationReported = true;
    } catch { this.translationMessage = 'Translation failed. The recipe stays in its original language.'; }
  }
  private confirmOverlay: OverlayScrollHandle | null = null; rating = 0; tempRating = 0; isCommentTooShort = false;
  faStar = faStar; faStarSolid = faStarSolid; faPlusMinus = faPlusMinus; faTrash = faTrashCan; faStarHalf = faStarHalfAlt;
  constructor(public language: LanguageService, private recipesService: RecipesService, private route: ActivatedRoute, public converter: ConverterRecipesService, public userService: UsersService, private router: Router, private overlayScroll: OverlayScrollService, public share: ShareService, public auth: AuthUserService, private loginModal: LoginModalService, private seo: SeoService, private api: ApiService) {}
  ngOnInit(): void {
    this.routeSubscription = this.route.paramMap.subscribe((params: ParamMap) => {
      const name = params.get('name');
      if (!name) { this.router.navigate(['/recipes']); return; }
      this.recipesSubscription?.unsubscribe();
      this.recipesSubscription = this.recipesService.getAllRecipes().subscribe((all) => {
        const wanted = name.toLowerCase();
        const recipeId = this.route.snapshot.queryParamMap.get('recipeId');
        const recipe = (recipeId ? all.find((r) => String(r.id) === recipeId) : undefined)
          || all.find((r) => r.recipeSlug.toLowerCase() === wanted)
          || all.find((r) => r.recipeName.toLowerCase() === wanted);
        if (recipe) {
          this.recipe = recipe; this.rating = recipe.ratingSummary?.myRating || 0; this.tempRating = this.rating;
          const portions = Number(this.route.snapshot.queryParamMap.get('portions') || 0);
          this.servingsChoice = portions >= 1 && portions <= 48 ? Math.round(portions) : 0;
          this.restoreCheckedIngredients(); this.shareMessage = '';
          if (this.route.snapshot.fragment === 'ingredients' || portions) {
            const goIngredients = () => document.getElementById('ingredients')?.scrollIntoView({ block: 'start', behavior: 'instant' as ScrollBehavior }); setTimeout(goIngredients, 120); setTimeout(goIngredients, 450);
          } this.isLoading = false; this.translated = null; this.translationMessage = ''; this.translationReported = false;
          // Un plat, plusieurs versions : les autres auteurs du même plat.
          this.otherVersions = recipeVersions(recipe, all).filter((v) => v.id !== recipe.id);
          // Le cache recettes peut réémettre pendant l'affichage :
          // une seule ouverture comptée pour cette fiche affichée.
          const openKey = name.toLowerCase() + ':' + String(recipe.apiId || recipe.id);
          if (this.countedRecipeOpenKey !== openKey) {
            this.countedRecipeOpenKey = openKey;
            void this.api.trackAudience('recipe_opened', { subjectId: String(recipe.apiId || recipe.id) });
          }
          this.seo.setRecipe(recipe, this.language.t(this.converter.getFormattedRecipeName(recipe.recipeName)), this.language.t(recipe.description), this.language.lang);
          void this.loadServerComments();
        } else this.router.navigate(['/recipes']);
      });
    });
  }
  ngOnDestroy(): void { this.routeSubscription?.unsubscribe(); this.recipesSubscription?.unsubscribe(); this.confirmOverlay?.release(false); }
  imageSrc(recipe: Recipe): string { return optimizedRecipeImage(recipe?.imageUrl, 1000); }
  /** Éditer/supprimer : connecté ET propriétaire, jamais en invité.
   *  Une recette locale d'un autre compte (ownerId différent) reste
   *  en lecture seule, cohérente avec la navigation de session. */
  get isUserCreateRecipe(): boolean {
    if (!this.recipe || !this.auth.isLoggedIn()) return false;
    if (!this.recipesService.isLocalRecipe(this.recipe.id)) return false;
    const ownerId = (this.recipe as any).ownerId;
    return !ownerId || String(ownerId) === String(this.auth.currentUser?.id || '');
  }
  onImageError(event: Event): void { recipeImageFallback(event); }
  get authorName(): string { return this.recipe ? recipeAuthor(this.recipe) : ''; }
  get authorInitials(): string { return authorInitials(this.authorName); }
  get isDemoAuthor(): boolean { return isDemoProfileName(this.authorName); }
  get authorColor(): string { return authorColor(this.authorName); }
  /** Garde l'onglet d'origine : détail depuis Favoris reste dans Favoris. */
  get versionBase(): string { return this.router.url.startsWith('/favourites') ? '/favourites' : '/recipes'; }
  versionAuthor(v: Recipe): string { return recipeAuthor(v); }
  versionInitials(v: Recipe): string { return authorInitials(recipeAuthor(v)); }
  versionColor(v: Recipe): string { return authorColor(recipeAuthor(v)); }
  versionIsDemo(v: Recipe): boolean { return isDemoProfileName(recipeAuthor(v)); }
  versionRating(v: Recipe): number { return v.ratingSummary?.average || 0; }
  get ratingBars(): { star: number; count: number; pct: number }[] { const d = this.recipe?.ratingSummary?.distribution || {}; const total = this.recipe?.ratingSummary?.count || 0; return [5,4,3,2,1].map((star) => ({ star, count: d[star] || 0, pct: total ? Math.round(((d[star] || 0) / total) * 100) : 0 })); }
  setTempRating(rating: number, event: any): void { const rect = (event.currentTarget as HTMLElement).getBoundingClientRect(); this.tempRating = event.clientX - rect.left > rect.width / 3 ? rating : rating - 0.5; }
  resetTempRating(): void { this.tempRating = this.rating; }
  setRating(rating: number, event: any): void { const rect = (event.currentTarget as HTMLElement).getBoundingClientRect(); this.rating = event.clientX - rect.left > rect.width / 3 ? rating : rating - 0.5; this.tempRating = this.rating; void this.saveRating(); }
  async deleteRating(): Promise<void> {
    if (!this.recipe?.apiId || !this.rating) return;
    if (!this.confirmDeleteRating) { this.confirmDeleteRating = true; return; }
    try { const r = await this.api.deleteOwnRating(String(this.recipe.apiId));
      this.rating = 0; this.tempRating = 0; this.confirmDeleteRating = false; this.commentError = ''; this.serverComments = this.serverComments.map((c) => this.isOwnServerComment(c) ? { ...c, rating: 0, score: 0 } : c);
      if (r?.ratingSummary) this.recipe = { ...this.recipe, ratingSummary: r.ratingSummary };
    } catch { this.commentError = 'The rating was not deleted. Please try again.'; this.confirmDeleteRating = false; }
  }
  async saveRating(): Promise<void> { if (!this.recipe?.apiId || !this.rating) return; try { const r = await this.api.rateRecipe(String(this.recipe.apiId), this.rating); if (r?.ratingSummary) this.recipe = { ...this.recipe, ratingSummary: r.ratingSummary }; } catch { /* note gardée pour le commentaire */ } }
  getStarType(i: number): any { return this.tempRating >= i ? this.faStarSolid : this.tempRating >= i - 0.5 ? this.faStarHalf : this.faStar; }
  getStarTypeForComment(i: number, score: number): any { return score >= i ? this.faStarSolid : score >= i - 0.5 ? this.faStarHalf : this.faStar; }
  get commenterName(): string {
    const u = this.auth.currentUser;
    return [u?.firstName, u?.lastName].filter(Boolean).join(' ').trim() || this.auth.getUserFirstName() || 'You';
  }
  get commenterInitials(): string { return authorInitials(this.commenterName); }
  get commenterColor(): string { return authorColor(this.commenterName); }
  openLogin(mode: 'login' | 'signup', event: Event): void {
    this.loginModal.open({ mode }, event.currentTarget as HTMLElement);
  }
  get displayComments(): any[] {
    if (this.recipe.apiId) return this.serverComments;
    return this.userService.getCommentsByRecipeId(this.recipe.id);
  }
  async loadServerComments(): Promise<void> {
    if (!this.recipe?.apiId) { this.serverComments = []; return; }
    this.commentsLoading = true; this.commentError = '';
    try {
      const list = await this.api.comments(String(this.recipe.apiId));
      this.serverComments = (Array.isArray(list) ? list : []).map((c: any) => ({
        ...c, recipeId: this.recipe.id, content: c.content || c.comment || '',
        score: Number(c.score ?? c.rating) || 0, date: c.date || c.createdAt || '', updatedAt: c.updatedAt || c.editedAt || '',
        author: c.authorName || 'Approved member', server: true,
      }));
      const scored = this.serverComments.filter((c: any) => c.score > 0);
      if (scored.length) {
        const value = scored.reduce((s: number, c: any) => s + c.score, 0) / scored.length;
        this.seo.setRecipe(this.recipe, this.language.t(this.converter.getFormattedRecipeName(this.recipe.recipeName)), this.language.t(this.recipe.description), this.language.lang, { value, count: scored.length });
      }
    } catch {
      this.commentError = 'Comments could not be loaded. Please try again.';
    } finally { this.commentsLoading = false; }
  }
  get isAdmin(): boolean { return this.api.isAdmin; }
  startEditComment(comment: any): void {
    this.editingCommentId = String(comment.id);
    this.editText = comment.content || '';
    this.editRating = Number(comment.score) || 0;
  }
  cancelEditComment(): void { this.editingCommentId = ''; }
  async saveEditComment(comment: any): Promise<void> {
    if (this.editBusy || this.editText.trim().length < 2) return;
    try { if (!window.confirm(this.language.t('Are you sure you want to save these changes?'))) return; } catch { return; }
    this.editBusy = true;
    try {
      const updated = this.isAdmin
        ? await this.api.adminUpdateReview(String(comment.id), { rating: this.editRating, content: this.editText.trim() })
        : await this.api.updateOwnComment(String(comment.id), this.editText.trim());
      this.serverComments = this.serverComments.map((c) => String(c.id) === String(comment.id)
        ? { ...c, content: updated.content || this.editText.trim(), score: this.isAdmin ? (Number(updated.rating ?? this.editRating) || 0) : c.score, updatedAt: updated.updatedAt || updated.editedAt || new Date().toISOString() } : c);
      if (this.isAdmin && this.recipe.apiId) void this.loadServerComments();
      this.editingCommentId = '';
    } catch (e: any) {
      this.commentError = e?.code === 'comment-invalid-content'
        ? 'Your comment was not published: it looks like spam or off-topic text. Please write a real comment about this recipe.'
        : 'The comment was not changed. Please try again.';
    }
    finally { this.editBusy = false; }
  }
  isOwnServerComment(comment: any): boolean {
    return !!comment?.server && !!comment.userId && String(comment.userId) === String(this.api.currentUser?.id || '');
  }
  confirmBlockCommentId = ''; confirmDeleteCommentId = ''; confirmDeleteRating = false;
  async blockCommentAuthor(comment: any): Promise<void> {
    if (!comment?.userId) return;
    try {
      await this.api.blockUser(String(comment.userId));
      this.serverComments = this.serverComments.filter((c) => String(c.userId) !== String(comment.userId));
      this.confirmBlockCommentId = ''; this.confirmDeleteCommentId = ''; this.confirmDeleteRating = false;
    } catch { this.commentError = 'This member was not blocked. Please try again.'; }
  }
  async reportComment(comment: any): Promise<void> {
    if (!comment?.id || this.reportedComments.has(String(comment.id))) return;
    try {
      await this.api.reportComment(String(comment.id));
      this.reportedComments.add(String(comment.id));
    } catch { this.commentError = 'The report was not sent. Please try again.'; }
  }
  async deleteServerComment(comment: any): Promise<void> {
    if (!comment?.id || (!this.isOwnServerComment(comment) && !this.isAdmin)) return;
    if (this.confirmDeleteCommentId !== String(comment.id)) { this.confirmDeleteCommentId = String(comment.id); return; }
    try {
      const out = await this.api.deleteComment(String(comment.id));
      if (out?.deleted) {
        this.serverComments = this.serverComments.filter((c) => String(c.id) !== String(comment.id));
        if (out.ratingSummary) this.recipe = { ...this.recipe, ratingSummary: out.ratingSummary };
        this.commentError = ''; this.confirmDeleteCommentId = '';
      } else this.commentError = 'Deletion requested: check the admin email to confirm. Nothing is deleted yet.';
    } catch { this.commentError = 'The comment was not deleted. Please try again.'; }
  }
  async addComment(recipeId: number, comment: string): Promise<void> {
    if (!this.auth.isLoggedIn() || this.commentBusy) return;
    if (comment.trim().length < 5) { this.isCommentTooShort = true; return; }
    this.commentError = '';
    if (this.recipe.apiId) {
      this.commentBusy = true;
      try {
        const created = await this.api.addComment(String(this.recipe.apiId), {
          content: comment.trim(), rating: this.rating || undefined,
        });
        this.serverComments = [...this.serverComments, {
          ...created, recipeId, content: created.content || created.comment || comment.trim(),
          score: Number(created.score ?? created.rating) || 0, date: created.date || created.createdAt || '',
          author: created.authorName || this.commenterName, server: true,
        }];
      } catch (e: any) {
        this.commentError = e?.code === 'comment-invalid-content'
          ? 'Your comment was not published: it looks like spam or off-topic text. Please write a real comment about this recipe.'
          : e?.code === 'comment-language-blocked'
          ? (e.body?.sanction === 'banned' ? 'Your comment was not published: rude language. Your account is suspended for 7 days.'
            : e.body?.sanction === 'muted' ? 'Your comment was not published: rude language. Your comments are now blocked for 24 hours.'
            : 'Your comment was not published: rude language. This is a warning: next time, comments will be blocked for 24 hours.')
          : e?.code === 'comment-muted' ? 'Your comments are blocked for 24 hours after rude language. Nothing was published.'
          : e?.status === 403
          ? 'Your profile is awaiting approval: comments unlock after approval. Nothing was published.'
          : 'Your comment was not published. Please try again.';
        return;
      } finally { this.commentBusy = false; }
    } else {
      this.userService.addComment(recipeId, comment.trim(), this.rating);
    }
    this.commentText = ''; this.isCommentTooShort = false;
  }
  askDelete(): void {
    this.confirmOverlay = this.overlayScroll.acquire();
    this.confirmDelete = true;
  }
  cancelDelete(): void {
    this.confirmDelete = false;
    this.confirmOverlay?.release(true);
    this.confirmOverlay = null;
  }
  /** Supprimer : seulement ta recette locale, après confirmation claire. */
  deleteMine(): void {
    this.confirmOverlay?.release(false);
    this.confirmOverlay = null;
    if (!this.isUserCreateRecipe) return;
    const name = this.authorName;
    if (this.recipesService.deleteLocalRecipe(this.recipe.id)) this.userService.forgetRecipe(this.recipe.id);
    try { sessionStorage.setItem('chefcompass-flash', 'Your recipe has been deleted.'); } catch {}
    this.router.navigate(['/profile', name]);
  }
}
