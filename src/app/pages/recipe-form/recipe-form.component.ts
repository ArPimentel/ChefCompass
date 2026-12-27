import { AfterViewChecked, Component, ElementRef, HostListener, OnDestroy, OnInit } from '@angular/core';
import { Subscription } from 'rxjs';
import { Router, ActivatedRoute } from '@angular/router';
import { FormArray, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { RecipesService } from 'src/app/services/recipes/recipes.service';
import { Recipe } from 'src/app/models/recipe/recipe.model';
import { Allergen } from '../../models/recipe/allergen.model';
import { Diet } from '../../models/recipe/diet.model';
import { Country } from '../../models/recipe/country.model';
import { Category } from '../../models/recipe/category.model';
import { AddRecipesServicesService } from '../../services/add-recipes/add-recipes-services.service';
import { LanguageService } from 'src/app/services/language/language.service';
import { ApiError, ApiService } from 'src/app/services/api/api.service';
import { minArrayLength } from './validators/min-array-length.validators';import { culinaryTitleValidator, culinaryIngredientValidator, culinaryStepValidator } from './validators/culinary.validators';
import { RECIPE_LIMITS, integerBetween, plausibleQuantityValidator, ingredientNameValidator, strictAmountValidator, ingredientUnitValidator, INGREDIENT_UNITS } from './validators/recipe-limits.validators';

export const DEFAULT_RECIPE_IMAGE = 'assets/chefcompass-logo.svg';

function realText(min:number){return(c:any)=>{const v=String(c.value||"").trim();if(!v)return null;const letters=(v.match(/\p{L}/gu)||[]).length;const digits=(v.match(/[0-9]/g)||[]).length;if(letters<min)return{realText:true};if(digits&&letters<digits*2)return{realText:true};const compact=v.toLowerCase().replace(/[^\p{L}]/gu,"");if(/(..)\1\1/u.test(compact))return{realText:true};if(/(.)\1{3,}/u.test(compact))return{realText:true};const words=v.toLowerCase().split(/[^\p{L}]+/u).filter(Boolean);for(const w of words){const plain=w.normalize("NFD").replace(/[\u0300-\u036f]/g,"");if(plain.length>=7&&!/[aeiouy]/.test(plain))return{realText:true};if(plain.length>=8&&(plain.match(/[aeiouy]/g)||[]).length/plain.length<0.18)return{realText:true};}return null;};}
@Component({selector: 'app-recipe-form', templateUrl: './recipe-form.component.html', styleUrls: ['./recipe-form.component.scss']})
export class RecipeFormComponent implements OnInit, AfterViewChecked, OnDestroy {
  isFormSubmitted = false;
  recipeForm!: FormGroup;
  countries: Country[] = []; allergensData: Allergen[] = []; dietsData: Diet[] = []; categories: Category[] = [];
  budgetOptions: string[] = ['Low', 'Medium', 'High'];
  readonly units: string[] = [...INGREDIENT_UNITS];
  photoPreview = '';
  photoName = '';
  photoError = ''; submitting = false; private photoRequestId = 0;
  dragOver = false;
  successMessage = '';
  ingredientLineError = '';
  stepLineError = '';
  authorKnown = false;
  currentStep = 1; // parcours en 4 étapes, données conservées dans le FormGroup + brouillon
  readonly recipeStepLabels = ['Photo of your dish','About your recipe','Ingredients','Steps'];
  private swipeStart:{x:number;y:number;target:HTMLElement|null}|null=null;
  /* Arturo 2026-12-24 : toute la carte d'étape est zone de swipe,
     champs compris. Seuls les contrôles dont le geste horizontal a
     un sens propre sont protégés : boutons/liens, select, curseurs
     range, cases/radio/fichier. Un tap ou un petit déplacement dans
     un champ reste une saisie normale ; seul un swipe latéral franc
     (>=64px, nettement horizontal) change d'étape. */
  onFormTouchStart(e:TouchEvent):void{ const t=e.target as HTMLElement; if(t.closest('button,a,select,summary,[data-no-swipe],input[type="range"],input[type="checkbox"],input[type="radio"],input[type="file"]')){this.swipeStart=null;return;} const c=e.changedTouches[0]; this.swipeStart=c?{x:c.clientX,y:c.clientY,target:t}:null; }
  onFormTouchEnd(e:TouchEvent):void{ if(!this.swipeStart) return; const c=e.changedTouches[0]; const dx=c.clientX-this.swipeStart.x, dy=c.clientY-this.swipeStart.y; const target=this.swipeStart.target; this.swipeStart=null; if(Math.abs(dx)<64||Math.abs(dy)>Math.abs(dx)*0.55) return; if(target && (target.tagName==='INPUT'||target.tagName==='TEXTAREA')) target.blur(); if(dx<0) this.nextStep(); else this.previousStep(); }
  onFormTouchCancel():void{ this.swipeStart=null; }
  // Navigation libre (Arturo 2026-12-24) : clic, swipe et Suivant
  // changent d'étape sans blocage silencieux, même champs vides.
  // Validation complète seulement à l'envoi final (focus + message).
  goToStep(step:number):void{ if(step<1||step>4) return; if(step>this.currentStep){ for(let s=this.currentStep;s<step;s++){ if(!this.canLeaveStep(s)){ this.currentStep=s; return; } } } this.currentStep=step; this.flushDraft(); this.host.nativeElement.querySelector('.recipe-progress')?.scrollIntoView({behavior:'smooth',block:'start'}); }
  nextStep():void{ this.goToStep(this.currentStep+1); }
  previousStep():void{ this.goToStep(this.currentStep-1); }
  canLeaveStep(step:number):boolean{ if(step===1) return true; const fields=step===2?['names','author','categories','country','description','prepTime','cookTime','servings']:[]; fields.forEach(k=>this.recipeForm.get(k)?.markAsTouched()); if(step===2) return fields.every(k=>!this.recipeForm.get(k)?.invalid); if(step===3){ // Lignes entièrement vides ajoutées par erreur : retirées, elles ne bloquent plus l'étape 3.
      for(let i=this.ingredients.length-1;i>0;i--){ const r=this.ingredients.at(i); if(!String(r.get('ingredient')?.value||'').trim() && !String(r.get('amount')?.value||'').trim()) this.ingredients.removeAt(i); }
      if(!this.ingredients.invalid && !this.duplicateIngredient){ this.ingredientLineError=''; return true; }
      this.ingredients.markAllAsTouched();
      const bad=this.ingredients.controls.findIndex(r=>r.invalid);
      this.ingredientLineError=this.duplicateIngredient?'This ingredient is already listed twice. Merge the lines or change the name.':'Complete this ingredient and its quantity before adding another one.';
      if(bad>=0){ const field=this.ingredients.at(bad).get('ingredient')?.invalid?'ingredient':'amount'; this.focusField(`[data-ingredient-index="${bad}"] [data-field="${field}"]`); }
      return false; } return true; }
  countryQuery = '';
  countrySuggestions: Country[] = [];
  showCountrySuggestions = false;
  editing: Recipe | null = null;
  editingApiId: string | null = null; // recette serveur (Mes recettes), PUT /recipes/:id
  // Brouillon local (nouvelle recette seulement) : auto-sauvegardé sur
  // l'appareil, restauré au retour sur la page, effacé après publication.
  draftRestored = false;
  draftSaved = false;
  draftPhotoDropped = false;
  private static readonly DRAFT_KEY = 'chefcompass-add-recipe-draft-v1';
  private draftTimer: any = null;
  private draftSub: Subscription | null = null;
  private draftEnabled = false;
  get steps(): FormArray { return this.recipeForm.get('steps') as FormArray; }
  get ingredients(): FormArray { return this.recipeForm.get('ingredients') as FormArray; }
  get allergens(): FormArray { return this.recipeForm.get('allergens') as FormArray; }
  get diets(): FormArray { return this.recipeForm.get('diets') as FormArray; }

  constructor(private router: Router, private route: ActivatedRoute, public recipeService: RecipesService, private formBuilder: FormBuilder, private addRecipeService: AddRecipesServicesService, private host: ElementRef<HTMLElement>, private language: LanguageService, private api: ApiService) {
    this.recipeForm = this.formBuilder.group({
      names: ['', [Validators.required, Validators.minLength(RECIPE_LIMITS.titleMin), Validators.maxLength(RECIPE_LIMITS.titleMax), realText(3), culinaryTitleValidator]],
      author: ['', [Validators.required, Validators.minLength(RECIPE_LIMITS.authorMin), Validators.maxLength(RECIPE_LIMITS.authorMax), realText(2)]],
      categories: ['', Validators.required], country: ['', Validators.required],
      prepTime: ['', [integerBetween(0, RECIPE_LIMITS.prepMinutesMax)]], cookTime: ['', [integerBetween(0, RECIPE_LIMITS.cookMinutesMax)]], servings: [4, [Validators.required, integerBetween(RECIPE_LIMITS.servingsMin, RECIPE_LIMITS.servingsMax)]], budget: [''],
      allergens: this.formBuilder.array([]), diets: this.formBuilder.array([]),
      description: ['', [Validators.required, Validators.minLength(RECIPE_LIMITS.descriptionMin), Validators.maxLength(RECIPE_LIMITS.descriptionMax), realText(15)]],
      ingredients: this.formBuilder.array([this.ingredientGroup()], minArrayLength(1)),
      steps: this.formBuilder.array([this.stepControl()], minArrayLength(1)),
      picture: [''],
      pictureUrl: [''],
    });
  }
  ngOnInit(): void {
    // Prénom Community déjà connu : pré-rempli, sinon demandé dans le formulaire.
    const known = (localStorage.getItem('chefcompass-chat-name') || '').trim();
    if (known) { this.authorKnown = true; this.recipeForm.patchValue({ author: known }); }
    this.addRecipeService.getMultipleQuery().subscribe(([country, allergen, diet, categories]) => {
      this.countries = country; this.allergensData = allergen; this.dietsData = diet; this.categories = categories;
      if (this.editing) { this.prefillAllergensDiets(this.editing); this.syncCountryQuery(); }
    });
    // Mode Modifier : ta recette locale, ou ta recette serveur (Mes recettes).
    // Jamais celle de quelqu'un d'autre : /recipes/mine ne renvoie que les tiennes.
    const editParam = this.route.snapshot.queryParamMap.get('edit') || '';
    if (!editParam) { this.draftEnabled = true; this.restoreDraft(); this.watchDraft(); }
    const editId = Number(editParam);
    if (editId && this.recipeService.isLocalRecipe(editId)) {
      this.recipeService.getAllRecipes().subscribe((all) => {
        const found = all.find((r) => r.id === editId);
        if (found && !this.editing) { this.editing = found; this.prefill(found); }
      });
    } else if (editParam && this.api.enabled && this.api.hasToken) {
      this.api.myRecipes().then((list) => {
        const found = (Array.isArray(list) ? list : []).find((r: any) => String(r.id) === editParam);
        if (found && !this.editing) { this.editingApiId = editParam; this.editing = this.fromApiRecipe(found); this.prefill(this.editing); }
        else if (!found) this.photoError = 'This recipe is not yours, so it cannot be edited here.';
      }).catch(() => { this.photoError = 'Your recipe could not be loaded. Please try again.'; });
    }
  }

  // ---- Brouillon local ----
  private draftHasContent(v: any): boolean {
    const text = [v.names, v.categories, v.country, v.description, v.picture, v.pictureUrl, v.budget]
      .some((x) => String(x || '').trim());
    const rows = (v.ingredients || []).some((i: any) => String(i?.ingredient || '').trim() || String(i?.amount || '').trim())
      || (v.steps || []).some((x: string) => String(x || '').trim());
    const extra = (v.allergens || []).length || (v.diets || []).length
      || Number(v.prepTime) || Number(v.cookTime) || (v.servings && Number(v.servings) !== 4);
    return !!(text || rows || extra);
  }
  private watchDraft(): void {
    this.draftSub = this.recipeForm.valueChanges.subscribe(() => {
      clearTimeout(this.draftTimer);
      this.draftTimer = setTimeout(() => this.saveDraft(), 600);
    });
  }
  @HostListener('window:beforeunload')
  flushDraft(): void { if (this.draftEnabled) this.saveDraft(); }
  ngOnDestroy(): void {
    // Quitter la page (autre onglet du site) ne perd rien : sauvegarde immédiate.
    if (this.draftEnabled) this.saveDraft();
    clearTimeout(this.draftTimer);
    this.draftSub?.unsubscribe();
  }
  private saveDraft(): void {
    if (!this.draftEnabled || this.successMessage) return;
    const v = this.recipeForm.getRawValue();
    try {
      if (!this.draftHasContent(v)) { localStorage.removeItem(RecipeFormComponent.DRAFT_KEY); this.draftSaved = false; return; }
      const draft = { savedAt: Date.now(), form: v, photoName: this.photoName, countryQuery: this.countryQuery };
      try {
        localStorage.setItem(RecipeFormComponent.DRAFT_KEY, JSON.stringify(draft));
        this.draftPhotoDropped = false;
      } catch {
        // Photo trop lourde pour le stockage local : on garde tout le reste.
        draft.form = { ...v, picture: String(v.picture || '').startsWith('data:') ? '' : v.picture };
        localStorage.setItem(RecipeFormComponent.DRAFT_KEY, JSON.stringify(draft));
        this.draftPhotoDropped = true;
      }
      this.draftSaved = true;
    } catch { /* stockage indisponible : le formulaire reste utilisable */ }
  }
  private restoreDraft(): void {
    let draft: any = null;
    try { draft = JSON.parse(localStorage.getItem(RecipeFormComponent.DRAFT_KEY) || 'null'); } catch { draft = null; }
    const v = draft?.form;
    if (!v || !this.draftHasContent(v)) return;
    this.recipeForm.patchValue({
      names: v.names || '', author: v.author || this.recipeForm.get('author')?.value || '',
      categories: v.categories || '', country: v.country || '',
      prepTime: v.prepTime ?? '', cookTime: v.cookTime ?? '',
      servings: v.servings || 4, budget: v.budget || '',
      description: v.description || '', picture: v.picture || '', pictureUrl: v.pictureUrl || '',
    }, { emitEvent: false });
    while (this.ingredients.length) this.ingredients.removeAt(0, { emitEvent: false });
    (Array.isArray(v.ingredients) && v.ingredients.length ? v.ingredients : [{}]).forEach((i: any) => {
      const group = this.ingredientGroup();
      group.patchValue({ ingredient: i?.ingredient || '', amount: i?.amount || '', unit: i?.unit || 'g' }, { emitEvent: false });
      this.ingredients.push(group, { emitEvent: false });
    });
    while (this.steps.length) this.steps.removeAt(0, { emitEvent: false });
    (Array.isArray(v.steps) && v.steps.length ? v.steps : ['']).forEach((x: string) =>
      this.steps.push(this.stepControl(x || ''), { emitEvent: false }));
    while (this.allergens.length) this.allergens.removeAt(0, { emitEvent: false });
    (v.allergens || []).forEach((id: number) => this.allergens.push(this.formBuilder.control(id), { emitEvent: false }));
    while (this.diets.length) this.diets.removeAt(0, { emitEvent: false });
    (v.diets || []).forEach((id: number) => this.diets.push(this.formBuilder.control(id), { emitEvent: false }));
    if (v.picture) { this.photoPreview = v.picture; this.photoName = draft.photoName || ''; }
    this.countryQuery = draft.countryQuery || (v.country ? this.language.t(v.country) : '');
    this.draftRestored = true;
    this.draftSaved = true;
  }
  clearDraft(): void {
    try { localStorage.removeItem(RecipeFormComponent.DRAFT_KEY); } catch {}
    const author = this.recipeForm.get('author')?.value || '';
    this.recipeForm.reset({
      names: '', author, categories: '', country: '', prepTime: '', cookTime: '',
      servings: 4, budget: '', description: '', picture: '', pictureUrl: '',
    }, { emitEvent: false });
    while (this.ingredients.length) this.ingredients.removeAt(0, { emitEvent: false });
    this.ingredients.push(this.ingredientGroup(), { emitEvent: false });
    while (this.steps.length) this.steps.removeAt(0, { emitEvent: false });
    this.steps.push(this.stepControl(), { emitEvent: false });
    while (this.allergens.length) this.allergens.removeAt(0, { emitEvent: false });
    while (this.diets.length) this.diets.removeAt(0, { emitEvent: false });
    this.photoPreview = ''; this.photoName = ''; this.photoError = '';
    this.countryQuery = ''; this.countrySuggestions = []; this.showCountrySuggestions = false;
    this.ingredientLineError = ''; this.stepLineError = ''; this.isFormSubmitted = false;
    this.draftRestored = false; this.draftSaved = false; this.draftPhotoDropped = false;
  }
  private deleteDraftAfterPublish(): void {
    this.draftEnabled = false;
    clearTimeout(this.draftTimer);
    try { localStorage.removeItem(RecipeFormComponent.DRAFT_KEY); } catch {}
    this.draftRestored = false; this.draftSaved = false;
  }
  ngAfterViewChecked(): void {
    // Hauteur ajustée au texte déjà présent (mode Modifier, lignes ajoutées).
    this.host.nativeElement.querySelectorAll<HTMLTextAreaElement>('textarea.auto-grow').forEach((el) => this.resize(el));
  }
  autoGrow(event: Event): void { this.resize(event.target as HTMLTextAreaElement); }
  private resize(el: HTMLTextAreaElement): void {
    el.style.height = 'auto';
    el.style.height = Math.max(48, el.scrollHeight) + 'px';
  }
  private fromApiRecipe(r: any): Recipe {
    const splitIngredient = (line: any) => {
      const text = String(line?.ingredient?.ingredientName ? line.ingredient.ingredientName + ': ' + (line.quantity || '') : line || '');
      const at = text.indexOf(':');
      return at > 0
        ? { ingredient: { id: 0, ingredientName: text.slice(0, at).trim() }, quantity: text.slice(at + 1).trim() }
        : { ingredient: { id: 0, ingredientName: text.trim() }, quantity: '' };
    };
    const names = (list: any, key: string) => (Array.isArray(list) ? list : []).map((x: any) => typeof x === 'string' ? { id: 0, [key]: x } : x);
    return {
      id: r.id, recipeName: r.recipe_name || r.recipeName || '', recipeSlug: r.recipeSlug || r.recipe_name || r.recipeName || '',
      category: { id: 0, categoryName: r.recipe_type || r.category?.categoryName || r.category || '' },
      country: { id: 0, countryName: r.country_of_origin || r.country?.countryName || r.country || '' },
      prepTime: parseInt(r.prep_time ?? r.prepTime, 10) || 0, cookTime: parseInt(r.cook_time ?? r.cookTime, 10) || 0,
      servings: r.servings || 4, price: r.price || r.budget || '',
      imageUrl: r.picture || r.imgUrl || r.imageUrl || '', description: r.description || '', author: r.author || '',
      allergens: names(r.allergens, 'allergenName'), diets: names(r.diet || r.diets, 'dietName'),
      steps: (Array.isArray(r.steps) ? r.steps : []).map((x: any, i: number) => ({ id: i, stepDescription: String(x?.stepDescription || x || '') })),
      ingredientRecipes: (Array.isArray(r.ingredients) ? r.ingredients : r.ingredientRecipes || []).map(splitIngredient),
    } as any;
  }
  private prefill(r: Recipe): void {
    this.recipeForm.patchValue({
      names: r.recipeName, author: r.author || '', categories: r.category?.categoryName || '',
      country: r.country?.countryName || '', prepTime: r.prepTime || '', cookTime: r.cookTime || '',
      budget: r.price || '', servings: (r as any).servings || 4, description: r.description || '',
      picture: r.imageUrl && !r.imageUrl.includes('chefcompass-logo') ? r.imageUrl : '',
    });
    if (r.imageUrl && !r.imageUrl.includes('chefcompass-logo')) this.photoPreview = r.imageUrl;
    while (this.ingredients.length) this.ingredients.removeAt(0);
    (r.ingredientRecipes || []).forEach((i) => this.ingredients.push(this.ingredientGroup(i.ingredient.ingredientName, i.quantity || '')));
    if (!this.ingredients.length) this.ingredients.push(this.ingredientGroup());
    while (this.steps.length) this.steps.removeAt(0);
    (r.steps || []).forEach((st) => this.steps.push(this.stepControl(st.stepDescription)));
    if (!this.steps.length) this.steps.push(this.stepControl());
    this.prefillAllergensDiets(r);
    this.syncCountryQuery();
  }
  private prefillAllergensDiets(r: Recipe): void {
    while (this.allergens.length) this.allergens.removeAt(0);
    (r.allergens || []).forEach((a) => {
      const found = this.allergensData.find((x) => x.allergenName.toLowerCase() === a.allergenName.toLowerCase());
      if (found) this.allergens.push(this.formBuilder.control(found.id));
    });
    while (this.diets.length) this.diets.removeAt(0);
    (r.diets || []).forEach((d) => {
      const found = this.dietsData.find((x) => x.dietName.toLowerCase() === d.dietName.toLowerCase());
      if (found) this.diets.push(this.formBuilder.control(found.id));
    });
  }
  private static readonly UNIT_ALIASES: Record<string, string> = {
    g: 'g', gramo: 'g', gramos: 'g', gramme: 'g', grammes: 'g',
    kg: 'kg', kilo: 'kg', kilos: 'kg', kilogramme: 'kg', kilogrammes: 'kg',
    ml: 'ml', l: 'l', litre: 'l', litres: 'l', litro: 'l', litros: 'l',
    cup: 'cup', cups: 'cup', tasse: 'cup', tasses: 'cup', taza: 'cup', tazas: 'cup',
    tbsp: 'tablespoon', tablespoon: 'tablespoon', tablespoons: 'tablespoon',
    'cuillere a soupe': 'tablespoon', 'cuilleres a soupe': 'tablespoon', cucharada: 'tablespoon', cucharadas: 'tablespoon',
    piece: 'piece', pieces: 'piece', pieza: 'piece', piezas: 'piece',
    pinch: 'pinch', pinches: 'pinch', pincee: 'pinch', pincees: 'pinch', pizca: 'pinch', pizcas: 'pinch',
  };
  /** « 200 g », « 1,5 kg », « 2 tazas », « 1/2 cup » → nombre + unité de la liste. */
  private parseQuantity(text: string): { amount: string; unit: string } {
    const clean = String(text || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const m = clean.match(/^(\d+(?:[.,]\d+)?(?:\s*\/\s*\d+)?)\s+([a-z ]+?)\.?$/);
    if (!m) return { amount: '', unit: 'g' };
    const unit = RecipeFormComponent.UNIT_ALIASES[m[2].trim()];
    return unit ? { amount: m[1].replace(/\s+/g, ''), unit } : { amount: '', unit: 'g' };
  }
  private unitLabel(unit: string, amount: string): string {
    const n = amount.includes('/') ? Number(amount.split('/')[0]) / Number(amount.split('/')[1]) : Number(amount.replace(',', '.'));
    const plural: Record<string, string> = { cup: 'cups', tablespoon: 'tablespoons', piece: 'pieces', pinch: 'pinches' };
    return this.language.t(n > 1 && plural[unit] ? plural[unit] : unit);
  }
  private ingredientGroup(name = '', quantity = ''): FormGroup {
    const parsed = this.parseQuantity(quantity);
    const group = this.formBuilder.group({
      ingredient: [name, [Validators.required, Validators.maxLength(RECIPE_LIMITS.ingredientMax), realText(2), culinaryIngredientValidator, ingredientNameValidator]],
      amount: [parsed.amount, [Validators.required, strictAmountValidator]],
      unit: [parsed.unit, [Validators.required, ingredientUnitValidator]],
    });
    // Quantité plausible selon l'unité choisie (5 000 g oui, 5 000 kg non).
    group.setValidators((g: any) => {
      const amount = String(g.get('amount')?.value || '').trim();
      if (!amount) return null;
      return plausibleQuantityValidator({ value: amount + ' ' + (g.get('unit')?.value || 'g') } as any)
        ? { plausibleQuantity: true } : null;
    });
    return group;
  }
  private stepControl(value = '') {
    return this.formBuilder.control(value, [Validators.required, Validators.minLength(RECIPE_LIMITS.stepMin), Validators.maxLength(RECIPE_LIMITS.stepMax), realText(8), culinaryStepValidator]);
  }
  /**
   * Une nouvelle ligne ne s'ajoute que si toutes les lignes présentes
   * sont complètes : sinon on montre le message sous la section et on
   * place le focus sur le premier champ vide, sans créer de ligne vide.
   */
  /** Même ingrédient : 2 lignes maximum (ex. pâte + garniture), la 3e est bloquée. */
  private normalizeIngredientName(name: string): string {
    return String(name || '').trim().toLowerCase().normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').replace(/[.,;:]+$/, '');
  }
  /** Premier ingrédient présent plus de 2 fois (accents/casse ignorés), sinon null. */
  get duplicateIngredient(): { name: string; indexes: number[] } | null {
    if (!this.recipeForm) return null;
    const groups = new Map<string, { name: string; indexes: number[] }>();
    this.ingredients.controls.forEach((row, index) => {
      const raw = String(row.get('ingredient')?.value || '').trim();
      const key = this.normalizeIngredientName(raw);
      if (!key) return;
      const group = groups.get(key) || { name: raw, indexes: [] };
      group.indexes.push(index); groups.set(key, group);
    });
    for (const group of groups.values()) if (group.indexes.length > 2) return group;
    return null;
  }
  /** Fusion proposée dès qu'un ingrédient apparaît au moins 2 fois. */
  get hasDuplicateIngredients(): boolean {
    if (!this.recipeForm) return false;
    const seen = new Set<string>();
    for (const row of this.ingredients.controls) {
      const key = this.normalizeIngredientName(String(row.get('ingredient')?.value || ''));
      if (!key) continue;
      if (seen.has(key)) return true;
      seen.add(key);
    }
    return false;
  }
  /**
   * Fusionne les lignes du même ingrédient quand les unités sont compatibles :
   * g/kg additionnés en g (ou kg si >= 1 kg), ml/l en ml (ou l), même unité
   * additionnée. Les unités incompatibles (ex. kg et l) restent séparées.
   */
  mergeDuplicateIngredients(): void {
    const dimension = (unit: string) => unit === 'g' || unit === 'kg' ? 'mass'
      : unit === 'ml' || unit === 'l' ? 'volume' : unit;
    const toBase = (amount: number, unit: string) => unit === 'kg' || unit === 'l' ? amount * 1000 : amount;
    const parseAmount = (raw: string) => raw.includes('/')
      ? Number(raw.split('/')[0]) / Number(raw.split('/')[1]) : Number(raw.replace(',', '.'));
    const format = (n: number) => String(Math.round(n * 1000) / 1000).replace('.', ',');
    const groups = new Map<string, number[]>();
    this.ingredients.controls.forEach((row, index) => {
      const key = this.normalizeIngredientName(String(row.get('ingredient')?.value || ''));
      if (!key) return;
      groups.set(key, [...(groups.get(key) || []), index]);
    });
    const toRemove: number[] = [];
    groups.forEach((indexes) => {
      if (indexes.length < 2) return;
      const byDimension = new Map<string, number[]>();
      indexes.forEach((index) => {
        const unit = String(this.ingredients.at(index).get('unit')?.value || 'g');
        const dim = dimension(unit);
        byDimension.set(dim, [...(byDimension.get(dim) || []), index]);
      });
      byDimension.forEach((rows, dim) => {
        if (rows.length < 2) return;
        let total = 0;
        rows.forEach((index) => {
          const row = this.ingredients.at(index);
          total += toBase(parseAmount(String(row.get('amount')?.value || '0')) || 0, String(row.get('unit')?.value || 'g'));
        });
        const first = this.ingredients.at(rows[0]);
        if (dim === 'mass' || dim === 'volume') {
          const big = dim === 'mass' ? 'kg' : 'l'; const small = dim === 'mass' ? 'g' : 'ml';
          if (total >= 1000) first.patchValue({ amount: format(total / 1000), unit: big });
          else first.patchValue({ amount: format(total), unit: small });
        } else {
          first.patchValue({ amount: format(total) });
        }
        toRemove.push(...rows.slice(1));
      });
    });
    toRemove.sort((a, b) => b - a).forEach((index) => { if (index > 0) this.ingredients.removeAt(index); });
    if (!this.duplicateIngredient) this.ingredientLineError = '';
  }
  addIngredient(): void {
    if (this.duplicateIngredient) {
      this.ingredientLineError = 'This ingredient is already listed twice. Merge the lines or change the name.';
      this.focusField(`[data-ingredient-index="${this.duplicateIngredient.indexes[2]}"] [data-field="ingredient"]`);
      return;
    }
    const incomplete = this.ingredients.controls.findIndex((row) => row.invalid);
    if (incomplete >= 0) {
      this.ingredientLineError = 'Complete this ingredient and its quantity before adding another one.';
      this.ingredients.at(incomplete).markAllAsTouched();
      const field = this.ingredients.at(incomplete).get('ingredient')?.invalid ? 'ingredient' : 'amount';
      this.focusField(`[data-ingredient-index="${incomplete}"] [data-field="${field}"]`);
      return;
    }
    if (this.ingredients.length >= RECIPE_LIMITS.ingredientsMax) {
      this.ingredientLineError = 'Maximum 50 ingredients.';
      return;
    }
    this.ingredientLineError = '';
    this.ingredients.push(this.ingredientGroup());
    this.focusField(`[data-ingredient-index="${this.ingredients.length - 1}"] [data-field="ingredient"]`);
  }
  removeIngredient(index: number): void {
    // La première ligne reste toujours : seules les lignes ajoutées se suppriment.
    if (index > 0) this.ingredients.removeAt(index);
  }
  addStep(): void {
    const incomplete = this.steps.controls.findIndex((step) => step.invalid);
    if (incomplete >= 0) {
      this.stepLineError = 'Write this step before adding another one.';
      this.steps.at(incomplete).markAsTouched();
      this.focusField(`[data-step-index="${incomplete}"] textarea`);
      return;
    }
    if (this.steps.length >= RECIPE_LIMITS.stepsMax) {
      this.stepLineError = 'Maximum 50 steps.';
      return;
    }
    this.stepLineError = '';
    this.steps.push(this.stepControl());
    this.focusField(`[data-step-index="${this.steps.length - 1}"] textarea`);
  }
  removeStep(index: number): void {
    if (index > 0) this.steps.removeAt(index);
  }
  private focusField(selector: string): void {
    setTimeout(() => { const el=this.host.nativeElement.querySelector<HTMLElement>(selector); el?.scrollIntoView({behavior:'smooth',block:'center'}); el?.focus({ preventScroll: true }); }, 80);
  }

  private normalizeSearch(value: string): string {
    return String(value || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  }
  private syncCountryQuery(): void {
    const value = this.recipeForm.get('country')?.value || '';
    this.countryQuery = value ? this.language.t(value) : '';
  }
  /** Pays : taper les lettres, suggestions FR/EN/ES sans accents, max 8. */
  onCountryInput(event: Event): void {
    this.countryQuery = (event.target as HTMLInputElement).value;
    const q = this.normalizeSearch(this.countryQuery);
    const exact = this.countries.find((c) =>
      this.normalizeSearch(c.countryName || '') === q || this.normalizeSearch(this.language.t(c.countryName || '')) === q);
    this.recipeForm.patchValue({ country: exact ? exact.countryName : '' });
    this.countrySuggestions = !q ? [] : this.countries.filter((c) =>
      this.normalizeSearch(c.countryName || '').includes(q)
      || this.normalizeSearch(this.language.t(c.countryName || '')).includes(q)).slice(0, 8);
    this.showCountrySuggestions = this.countrySuggestions.length > 0 && !exact;
  }
  selectCountry(country: Country): void {
    this.recipeForm.patchValue({ country: country.countryName });
    this.countryQuery = this.language.t(country.countryName || '');
    this.showCountrySuggestions = false;
    this.countrySuggestions = [];
  }
  onCountryBlur(): void { setTimeout(() => { this.showCountrySuggestions = false; }, 150); }
  addAllergen(id: number): void { if (id && !this.allergens.value.includes(id)) this.allergens.push(this.formBuilder.control(id)); }
  removeAllergen(index: number): void { this.allergens.removeAt(index); }
  addDiet(id: number): void { if (id && !this.diets.value.includes(id)) this.diets.push(this.formBuilder.control(id)); }
  removeDiet(index: number): void { this.diets.removeAt(index); }
  allergenName(id: number): string { return this.allergensData.find((a) => a.id === id)?.allergenName || ''; }
  dietName(id: number): string { return this.dietsData.find((d) => d.id === id)?.dietName || ''; }

  /** Fichier venu de l'appareil photo ou de la galerie (app-photo-picker). */
  onPhotoFile(file: File): void { this.readPhoto(file); }
  onDrop(event: DragEvent): void {
    event.preventDefault(); this.dragOver = false;
    const file = event.dataTransfer?.files?.[0];
    if (file) this.readPhoto(file);
  }
  onDragOver(event: DragEvent): void { event.preventDefault(); this.dragOver = true; }
  onDragLeave(): void { this.dragOver = false; }
  removePhoto(): void { this.photoRequestId++;
    this.photoPreview = ''; this.photoName = ''; this.photoError = '';
    this.recipeForm.patchValue({ picture: '' });
  }
  usePhotoUrl(): void {
    const url = String(this.recipeForm.get('pictureUrl')?.value || '').trim();
    if (!url) return;
    if (!/^https:\/\/.+/i.test(url)) { this.photoError = 'This link does not look like a web address. Check it and try again.'; return; }
    this.photoError = ''; this.photoName = 'Photo from link'; this.photoPreview = url;
    this.recipeForm.patchValue({ picture: url });
  }
  private photoMsg(key: string): string {
    const lang = (this.language.lang || 'fr') as 'fr' | 'en' | 'es';
    const dict: Record<string, Record<string, string>> = {
      type: { fr: 'Photo refusée : JPG, PNG, WebP ou HEIC acceptés.', en: 'Photo refused: JPG, PNG, WebP or HEIC accepted.', es: 'Foto rechazada: se aceptan JPG, PNG, WebP o HEIC.' },
      size: { fr: 'Photo refusée : 20 Mo maximum avant compression.', en: 'Photo refused: 20 MB maximum before compression.', es: 'Foto rechazada: máximo 20 MB antes de comprimir.' },
      small: { fr: 'Photo refusée : trop petite, 200×200 pixels minimum.', en: 'Photo refused: too small, 200×200 pixels minimum.', es: 'Foto rechazada: demasiado pequeña, mínimo 200×200 píxeles.' },
      unreadable: { fr: 'Photo illisible, essaie-en une autre.', en: 'Unreadable photo, try another one.', es: 'Foto ilegible, prueba otra.' },
      moderation: { fr: 'Photos de plats uniquement. Elle sera vérifiée avant publication.', en: 'Dish photos only. It will be reviewed before publishing.', es: 'Solo fotos de platos. Se revisará antes de publicar.' },
    };
    return dict[key]?.[lang] || dict[key]?.['fr'] || key;
  }
  private readPhoto(file: File): void { const requestId = ++this.photoRequestId;
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'].includes(file.type)) { this.photoError = this.photoMsg('type'); return; }
    if (file.size > 20 * 1024 * 1024) { this.photoError = this.photoMsg('size'); return; }
    const reader = new FileReader();
    reader.onload = () => { if (requestId !== this.photoRequestId) return;
      const img = new Image();
      img.onload = () => { if (requestId !== this.photoRequestId) return;
        if (img.width < 200 || img.height < 200) { this.photoError = this.photoMsg('small'); return; }
        // Redimensionne/compresse avant localStorage pour ne pas le saturer.
        const max = 900;
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale); canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) { this.photoError = 'Sorry, this photo could not be read. Try another one.'; return; }
        ctx.fillStyle = '#fff8ee'; ctx.fillRect(0, 0, canvas.width, canvas.height); ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        this.photoError = this.photoMsg('moderation'); this.photoName = file.name; this.photoPreview = dataUrl;
        this.recipeForm.patchValue({ picture: dataUrl });
      };
      img.onerror = () => { this.photoError = this.photoMsg('unreadable'); };
      img.src = String(reader.result);
    };
    reader.onerror = () => { this.photoError = this.photoMsg('unreadable'); };
    reader.readAsDataURL(file);
  }

  get missingFields(): string[] {
    const labels: Record<string,string> = { names:'Recipe name', author:'Your first name', categories:'Type of dish', country:'Country', description:'Description', prepTime:'Preparation time', cookTime:'Cooking time', servings:'Servings' };
    const out = Object.keys(labels).filter((k)=>this.recipeForm.get(k)?.invalid).map((k)=>labels[k]);
    if (this.ingredients.invalid || this.duplicateIngredient) out.push('Ingredients');
    if (this.steps.invalid) out.push('Steps');
    return out;
  }
  private focusFirstInvalid(): void { const orderAll=['names','author','categories','country','description','prepTime','cookTime','servings']; if(orderAll.some(k=>this.recipeForm.get(k)?.invalid)) this.currentStep=2; else if(this.ingredients.invalid||this.duplicateIngredient) this.currentStep=3; else if(this.steps.invalid) this.currentStep=4;
    const order = ['names','author','categories','country','description','prepTime','cookTime','servings'];
    const field = order.find((k)=>this.recipeForm.get(k)?.invalid);
    if (field) { this.focusField('#'+field); return; }
    if (this.duplicateIngredient) { this.focusField(`[data-ingredient-index="${this.duplicateIngredient.indexes[2]}"] [data-field="ingredient"]`); return; }
    const ing = this.ingredients.controls.findIndex((r)=>r.invalid);
    if (ing>=0) { const f=this.ingredients.at(ing).get('ingredient')?.invalid?'ingredient':'amount'; this.focusField(`[data-ingredient-index="${ing}"] [data-field="${f}"]`); return; }
    const step = this.steps.controls.findIndex((r)=>r.invalid);
    if (step>=0) this.focusField(`[data-step-index="${step}"] textarea`);
  }
  async onSubmit(): Promise<void> {
    if (this.submitting) return; this.successMessage=''; this.submitting = true;
    try { await this.submitOnce(); } finally { /* navigation différée : garder verrouillé jusqu'au départ, sauf erreur */ if (!this.successMessage) this.submitting = false; }
  }
  private async submitOnce(): Promise<void> {
    this.isFormSubmitted = true;
    // Lignes entièrement vides ajoutées en trop : retirées à l'envoi,
    // elles ne bloquent pas. Toute ligne commencée reste validée.
    for(let i=this.ingredients.length-1;i>0;i--){ const r=this.ingredients.at(i); if(!String(r.get('ingredient')?.value||'').trim() && !String(r.get('amount')?.value||'').trim()) this.ingredients.removeAt(i); }
    for(let i=this.steps.length-1;i>0;i--){ if(!String(this.steps.at(i).value||'').trim()) this.steps.removeAt(i); }
    this.ingredientLineError=''; this.stepLineError='';
    if (this.recipeForm.invalid || this.duplicateIngredient) {
      this.recipeForm.markAllAsTouched();
      if (this.duplicateIngredient) this.ingredientLineError = 'This ingredient is already listed twice. Merge the lines or change the name.';
      this.focusFirstInvalid();
      return;
    }
    const v = this.recipeForm.value;
    const name = String(v.names || 'Recipe').trim();
    const author = String(v.author || '').trim().slice(0, 30);
    if (author) localStorage.setItem('chefcompass-chat-name', author);
    const recipeData = {
        id: this.editing ? this.editing.id : Date.now(), recipeName: name,
        recipeSlug: this.editing ? this.editing.recipeSlug : name,
        category: { id: 0, categoryName: v.categories || 'MainDishes' },
        country: { id: 0, countryName: v.country || '' },
        prepTime: Number(v.prepTime) || 0, cookTime: Number(v.cookTime) || 0, servings: Number(v.servings) || 4,
        price: v.budget || '', imageUrl: v.picture || DEFAULT_RECIPE_IMAGE, description: v.description || '', author,
        allergens: (v.allergens || []).map((id: number) => ({ id, allergenName: this.allergenName(id) })),
        diets: (v.diets || []).map((id: number) => ({ id, dietName: this.dietName(id) })),
        steps: (v.steps || []).filter((x: string) => x.trim()).map((x: string, i: number) => ({ id: i, stepDescription: x.trim() })),
        ingredientRecipes: (v.ingredients || []).filter((x: any) => x.ingredient.trim()).map((x: any, i: number) => ({ ingredient: { id: i, ingredientName: x.ingredient.trim() }, quantity: String(x.amount || '').trim() + ' ' + this.unitLabel(x.unit || 'g', String(x.amount || '')) })),
      } as any;
    // Modifier ta recette serveur : PUT réel, aucun repli local trompeur.
    if (this.editingApiId) {
      try {
        const updated = await this.api.updateRecipe(this.editingApiId, {
          recipe_name: name, recipeName: name, recipeSlug: name,
          recipe_type: v.categories || 'MainDishes', country_of_origin: v.country || '',
          prep_time: Number(v.prepTime) || 0, cook_time: Number(v.cookTime) || 0,
          price: v.budget || '', budget: v.budget || '', servings: Number(v.servings) || 4,
          description: v.description || '', author,
          imgUrl: v.picture || '', picture: v.picture || '',
          allergens: recipeData.allergens.map((a: any) => a.allergenName),
          diet: recipeData.diets.map((d: any) => d.dietName),
          ingredients: recipeData.ingredientRecipes.map((i: any) => i.ingredient.ingredientName + ': ' + i.quantity),
          steps: recipeData.steps.map((step: any) => step.stepDescription),
        });
        this.recipeService.upsertApiRecipe(updated);
        void this.recipeService.refreshAll();
        this.successMessage = updated?.moderationStatus === 'pending'
          ? `✓ "${name}" is updated and waiting for photo approval before publishing again. Opening your recipes…`
          : `✓ "${name}" is updated. Opening your recipes…`;
        try { sessionStorage.setItem('chefcompass-flash', this.successMessage); } catch {}
        setTimeout(() => this.router.navigate(['/mon-profil'], { fragment: 'mes-recettes' }), 1400);
      } catch (e) {
        const err = e as ApiError;
        this.photoError = err?.status === 403
          ? 'You can only edit your own recipes. Nothing was saved.'
          : 'Your changes were not saved. Please try again.';
      }
      return;
    }
    // Connecté (nouvelle recette) : envoi API réel. La recette n'est
    // publique qu'après modération de la photo ; on l'annonce tel quel.
    if (!this.editing && this.api.enabled && this.api.hasToken) {
      try {
        const created = await this.api.createRecipe({
          recipe_name: name, recipeName: name, recipeSlug: name,
          recipe_type: v.categories || 'MainDishes',
          country_of_origin: v.country || '',
          prep_time: Number(v.prepTime) || 0, cook_time: Number(v.cookTime) || 0,
          price: v.budget || '', budget: v.budget || '', servings: Number(v.servings) || 4,
          description: v.description || '', author,
          imgUrl: v.picture || '', picture: v.picture || '',
          allergens: recipeData.allergens.map((a: any) => a.allergenName),
          diet: recipeData.diets.map((d: any) => d.dietName),
          ingredients: recipeData.ingredientRecipes.map((i: any) => i.ingredient.ingredientName + ': ' + i.quantity),
          steps: recipeData.steps.map((step: any) => step.stepDescription),
        });
        this.deleteDraftAfterPublish();
        this.recipeService.upsertApiRecipe(created);
        void this.recipeService.refreshAll();
        this.successMessage = created?.moderationStatus === 'approved'
          ? `✓ "${name}" is published. Opening your recipes…`
          : `✓ "${name}" was received and is waiting for photo approval before publishing. Opening your recipes…`;
        try { sessionStorage.setItem('chefcompass-flash', this.successMessage); } catch {}
        setTimeout(() => this.router.navigate(['/mon-profil'], { fragment: 'mes-recettes' }), 1400);
        return;
      } catch (e) {
        const err = e as ApiError;
        if (err?.status === 403) {
          this.photoError = 'Your profile is awaiting administrator approval: publishing unlocks after approval. Nothing was published.';
          return;
        }
        if (!err?.unreachable) {
          this.photoError = 'Your recipe was not published. Check the photo and try again.';
          return;
        }
        // API injoignable : fallback local étiqueté démo ci-dessous.
      }
    }
    try {
      if (this.editing) this.recipeService.updateLocalRecipe(recipeData);
      else this.recipeService.addLocalRecipe(recipeData);
    } catch {
      this.photoError = 'There is not enough space on this device. Remove the photo or choose a smaller one.';
      return;
    }
    if (!this.editing) this.deleteDraftAfterPublish();
    this.successMessage = this.editing
      ? `✓ "${name}" is updated on this device. Opening your recipe…`
      : this.api.hasToken
        ? `✓ "${name}" is saved on this device only because the connection failed. Opening your recipe…`
        : `✓ "${name}" is saved on this device. Opening your recipe…`;
    const slug = this.editing ? this.editing.recipeSlug : name;
    setTimeout(() => this.router.navigate(['/recipes', slug]), 1400);
  }
  onCancel(): void {
    // Annuler ramène à la page d'où l'on venait, sinon à l'accueil,
    // avec un message clair pour savoir où l'on se trouve.
    let target = '/';
    try {
      const before = sessionStorage.getItem('chefcompass-before-add') || '';
      if (before.startsWith('/') && before !== '/add-recipe') target = before;
    } catch { /* accueil par défaut */ }
    const page = target === '/' ? 'Home'
      : target.startsWith('/community') ? 'Community'
      : target.startsWith('/favourites') ? 'Favourites'
      : target.startsWith('/profile/') ? 'the profile page'
      : target.startsWith('/recipes/') ? 'the recipe page'
      : 'All Recipes';
    try { sessionStorage.setItem('chefcompass-flash', `Add cancelled — you are back on ${page}.`); } catch {}
    this.router.navigateByUrl(target);
  }
  isFieldInvalid(fieldName: string): boolean { const f = this.recipeForm.get(fieldName); return f ? f.invalid && (f.dirty || f.touched || this.isFormSubmitted) : false; }
}
