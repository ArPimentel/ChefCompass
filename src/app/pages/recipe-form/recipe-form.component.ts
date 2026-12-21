import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { FormArray, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { RecipesService } from 'src/app/services/recipies/recipes.service';
import { Allergen } from '../../models/modelRecipe/Allergen.model';
import { Diet } from '../../models/modelRecipe/Diet.model';
import { Country } from '../../models/modelRecipe/Country.model';
import { Category } from '../../models/modelRecipe/Category.model';
import { AddRecipesServicesService } from '../../services/AddRecipes/add-recipes-services.service';
import { minArrayLength } from './Validators/minArrayLength.validators';

export const DEFAULT_RECIPE_IMAGE = 'assets/LOGO1.png';

@Component({ selector: 'app-recipe-form', templateUrl: './recipe-form.component.html', styleUrls: ['./recipe-form.component.scss'] })
export class RecipeFormComponent implements OnInit {
  isFormSubmitted = false;
  recipeForm!: FormGroup;
  countries: Country[] = []; allergensData: Allergen[] = []; dietsData: Diet[] = []; categories: Category[] = [];
  budgetOptions: string[] = ['Low', 'Medium', 'High'];
  photoPreview = '';
  photoName = '';
  photoError = '';
  dragOver = false;
  successMessage = '';
  authorKnown = false;
  get steps(): FormArray { return this.recipeForm.get('steps') as FormArray; }
  get ingredients(): FormArray { return this.recipeForm.get('ingredients') as FormArray; }
  get allergens(): FormArray { return this.recipeForm.get('allergens') as FormArray; }
  get diets(): FormArray { return this.recipeForm.get('diets') as FormArray; }

  constructor(private router: Router, public recipeService: RecipesService, private formBuilder: FormBuilder, private addRecipeService: AddRecipesServicesService) {
    this.recipeForm = this.formBuilder.group({
      names: ['', [Validators.required, Validators.minLength(3)]],
      author: ['', [Validators.required, Validators.minLength(2)]],
      categories: ['', Validators.required], country: ['', Validators.required],
      prepTime: [''], cookTime: [''], budget: [''],
      allergens: this.formBuilder.array([]), diets: this.formBuilder.array([]),
      description: ['', [Validators.required, Validators.minLength(20)]],
      ingredients: this.formBuilder.array([this.ingredientGroup()], minArrayLength(1)),
      steps: this.formBuilder.array([this.formBuilder.control('', Validators.required)], minArrayLength(1)),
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
    });
  }
  private ingredientGroup(): FormGroup {
    return this.formBuilder.group({ ingredient: ['', Validators.required], quantity: [''] });
  }
  addIngredient(): void { this.ingredients.push(this.ingredientGroup()); }
  removeIngredient(index: number): void { if (this.ingredients.length > 1) this.ingredients.removeAt(index); }
  addStep(): void { this.steps.push(this.formBuilder.control('', Validators.required)); }
  removeStep(index: number): void { if (this.steps.length > 1) this.steps.removeAt(index); }
  addAllergen(id: number): void { if (id && !this.allergens.value.includes(id)) this.allergens.push(this.formBuilder.control(id)); }
  removeAllergen(index: number): void { this.allergens.removeAt(index); }
  addDiet(id: number): void { if (id && !this.diets.value.includes(id)) this.diets.push(this.formBuilder.control(id)); }
  removeDiet(index: number): void { this.diets.removeAt(index); }
  allergenName(id: number): string { return this.allergensData.find((a) => a.id === id)?.allergenName || ''; }
  dietName(id: number): string { return this.dietsData.find((d) => d.id === id)?.dietName || ''; }

  onPhotoSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files[0]) this.readPhoto(input.files[0]);
    input.value = '';
  }
  onDrop(event: DragEvent): void {
    event.preventDefault(); this.dragOver = false;
    const file = event.dataTransfer?.files?.[0];
    if (file) this.readPhoto(file);
  }
  onDragOver(event: DragEvent): void { event.preventDefault(); this.dragOver = true; }
  onDragLeave(): void { this.dragOver = false; }
  removePhoto(): void {
    this.photoPreview = ''; this.photoName = ''; this.photoError = '';
    this.recipeForm.patchValue({ picture: '' });
  }
  usePhotoUrl(): void {
    const url = String(this.recipeForm.get('pictureUrl')?.value || '').trim();
    if (!url) return;
    if (!/^https?:\/\/.+/i.test(url)) { this.photoError = 'This link does not look like a web address. Check it and try again.'; return; }
    this.photoError = ''; this.photoName = 'Photo from link'; this.photoPreview = url;
    this.recipeForm.patchValue({ picture: url });
  }
  private readPhoto(file: File): void {
    if (!file.type.startsWith('image/')) { this.photoError = 'That file is not a photo. Please choose an image (JPG or PNG).'; return; }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        // Redimensionne/compresse avant localStorage pour ne pas le saturer.
        const max = 900;
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale); canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) { this.photoError = 'Sorry, this photo could not be read. Try another one.'; return; }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        this.photoError = ''; this.photoName = file.name; this.photoPreview = dataUrl;
        this.recipeForm.patchValue({ picture: dataUrl });
      };
      img.onerror = () => { this.photoError = 'Sorry, this photo could not be read. Try another one.'; };
      img.src = String(reader.result);
    };
    reader.onerror = () => { this.photoError = 'Sorry, this photo could not be read. Try another one.'; };
    reader.readAsDataURL(file);
  }

  async onSubmit(): Promise<void> {
    this.isFormSubmitted = true;
    // Nettoie les lignes vides avant validation.
    for (let i = this.ingredients.length - 1; i > 0; i--) {
      if (!String(this.ingredients.at(i).value.ingredient || '').trim()) this.ingredients.removeAt(i);
    }
    for (let i = this.steps.length - 1; i > 0; i--) {
      if (!String(this.steps.at(i).value || '').trim()) this.steps.removeAt(i);
    }
    if (this.recipeForm.invalid) {
      this.recipeForm.markAllAsTouched();
      setTimeout(() => document.querySelector('.form_error')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50);
      return;
    }
    const v = this.recipeForm.value;
    const name = String(v.names || 'Recipe').trim();
    const author = String(v.author || '').trim().slice(0, 30);
    if (author) localStorage.setItem('chefcompass-chat-name', author);
    try {
      this.recipeService.addLocalRecipe({
        id: Date.now(), recipeName: name, recipeSlug: name,
        category: { id: 0, categoryName: v.categories || 'MainDishes' },
        country: { id: 0, countryName: v.country || '' },
        prepTime: Number(v.prepTime) || 0, cookTime: Number(v.cookTime) || 0,
        price: v.budget || '', imageUrl: v.picture || DEFAULT_RECIPE_IMAGE, description: v.description || '', author,
        allergens: (v.allergens || []).map((id: number) => ({ id, allergenName: this.allergenName(id) })),
        diets: (v.diets || []).map((id: number) => ({ id, dietName: this.dietName(id) })),
        steps: (v.steps || []).filter((x: string) => x.trim()).map((x: string, i: number) => ({ id: i, stepDescription: x.trim() })),
        ingredientRecipes: (v.ingredients || []).filter((x: any) => x.ingredient.trim()).map((x: any, i: number) => ({ ingredient: { id: i, ingredientName: x.ingredient.trim() }, quantity: x.quantity || '' })),
      } as any);
    } catch {
      this.photoError = 'Your browser storage is full. Remove the photo or choose a smaller one, then try again.';
      return;
    }
    this.successMessage = `✓ "${name}" is saved in this browser. Opening your recipe…`;
    setTimeout(() => this.router.navigate(['/recipes', name]), 1400);
  }
  onCancel(): void { this.router.navigate(['/recipes']); }
  isFieldInvalid(fieldName: string): boolean { const f = this.recipeForm.get(fieldName); return f ? f.invalid && (f.dirty || f.touched || this.isFormSubmitted) : false; }
}
