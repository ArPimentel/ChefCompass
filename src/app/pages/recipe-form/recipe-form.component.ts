import { Component, OnDestroy, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { FormArray, FormBuilder, FormGroup, Validators } from '@angular/forms';
import * as countries from 'countries-list';
import { Subject } from 'rxjs';
import { RecipesService } from 'src/app/services/recipies/recipes.service';
import { ErrorModalComponent } from 'src/app/component/error-modal/error-modal.component';
import { Allergen } from '../../models/modelRecipe/Allergen.model';
import { Diet } from '../../models/modelRecipe/Diet.model';
import { Country } from '../../models/modelRecipe/Country.model';
import { Category } from '../../models/modelRecipe/Category.model';
import { AddRecipesServicesService } from '../../services/AddRecipes/add-recipes-services.service';
import { imgValidator } from './Validators/img.Validators';
import { minArrayLength } from './Validators/minArrayLength.validators';
import { forbiddenCharactersValidator } from './Validators/Characters.validators';
@Component({ selector: 'app-recipe-form', templateUrl: './recipe-form.component.html', styleUrls: ['./recipe-form.component.scss'] })
export class RecipeFormComponent implements OnInit, OnDestroy {
  isFormSubmitted = false; errorMessage = ''; recipeForm!: FormGroup;
  errorSubject = new Subject<string>();
  countries!: Country[]; allergensData!: Allergen[]; allergensList: number[] = [];
  dietsData!: Diet[]; dietsList: number[] = []; categories!: Category[];
  newIngredientValue = ''; newQuantityValue = '';
  countriesList: any[] = Object.values((countries as any).countries || {});
  dishOptions: string[] = ['Dish', 'Dessert', 'Starter', 'Aperitif'];
  budgetOptions: string[] = ['Low', 'Medium', 'High'];
  get steps(): FormArray { return this.recipeForm.get('steps') as FormArray; }
  get ingredients(): FormArray { return this.recipeForm.get('ingredients') as FormArray; }
  get allergens(): FormArray { return this.recipeForm.get('allergens') as FormArray; }
  get diets(): FormArray { return this.recipeForm.get('diets') as FormArray; }
  constructor(private router: Router, private dialog: MatDialog, public recipeService: RecipesService, private formBuilder: FormBuilder, private addRecipeService: AddRecipesServicesService) {
    this.recipeForm = this.formBuilder.group({
      names: ['', [Validators.required, Validators.minLength(3), forbiddenCharactersValidator(/[\#$%&()*+,./:;<=>?@\[\\\]^_`{|}~]/)]],
      categories: ['', Validators.required], country: ['', Validators.required],
      prepTime: [''], cookTime: [''], budget: [''],
      allergens: this.formBuilder.array([]), diets: this.formBuilder.array([]),
      description: ['', [Validators.required, Validators.minLength(50)]],
      ingredients: this.formBuilder.array([], minArrayLength(3)),
      steps: this.formBuilder.array([], minArrayLength(3)),
      picture: ['', [Validators.required, imgValidator]],
    });
  }
  ngOnInit(): void {
    this.addRecipeService.getMultipleQuery().subscribe(([country, allergen, diet, categories]) => {
      this.countries = country; this.allergensData = allergen; this.dietsData = diet; this.categories = categories;
    });
  }
  ngOnDestroy(): void { this.errorSubject.unsubscribe(); }
  addStep(step: string): void { if (step.trim()) this.steps.push(this.formBuilder.control(step, Validators.required)); }
  removeStep(index: number): void { this.steps.removeAt(index); }
  addIngredient(ingredient: string, quantity: string): void {
    if (!ingredient.trim()) return;
    this.ingredients.push(this.formBuilder.group({ ingredient: [ingredient, Validators.required], quantity: [quantity, Validators.required] }));
    this.newIngredientValue = ''; this.newQuantityValue = '';
  }
  removeIngredient(index: number): void { this.ingredients.removeAt(index); }
  addAllergen(allergenId: number): void { if (!this.allergens.value.includes(allergenId)) this.allergens.push(this.formBuilder.control(allergenId)); }
  removeAllergen(index: number): void { this.allergens.removeAt(index); }
  addDiet(dietId: number): void { if (!this.diets.value.includes(dietId)) this.diets.push(this.formBuilder.control(dietId)); }
  removeDiet(index: number): void { this.diets.removeAt(index); }
  async onSubmit(): Promise<void> {
    this.isFormSubmitted = true;
    if (this.recipeForm.invalid) { this.markFormGroupTouched(this.recipeForm); return; }
    const v = this.recipeForm.value;
    const name = String(v.names || 'Recette').trim();
    this.recipeService.addLocalRecipe({
      id: Date.now(), recipeName: name, recipeSlug: name,
      category: { id: 0, categoryName: v.categories || 'MainDishes' },
      country: { id: 0, countryName: v.country || '' },
      prepTime: Number(v.prepTime) || 0, cookTime: Number(v.cookTime) || 0,
      price: v.budget || '', imageUrl: v.picture || '', description: v.description || '',
      allergens: [], diets: [],
      steps: (v.steps || []).map((x: string, i: number) => ({ id: i, stepDescription: x })),
      ingredientRecipes: (v.ingredients || []).map((x: any, i: number) => ({ ingredient: { id: i, ingredientName: x.ingredient }, quantity: x.quantity })),
    } as any);
    const dialogRef = this.dialog.open(ErrorModalComponent);
    dialogRef.componentInstance.setMessage('Demo — recipe saved in this browser. You can find it with the search bar.');
    this.isFormSubmitted = false;
    this.router.navigate(['/recipes']);
  }
  onCancel(): void { this.recipeForm.reset(); }
  onFileChange(_event: any): void {}
  isFieldInvalid(fieldName: string): boolean { const f = this.recipeForm.get(fieldName); return f ? f.invalid && (f.dirty || f.touched || this.isFormSubmitted) : false; }
  openErrorModal(): void { this.recipeService.openModal(); }
  private markFormGroupTouched(formGroup: FormGroup): void {
    Object.values(formGroup.controls).forEach((control) => {
      if (control instanceof FormGroup) this.markFormGroupTouched(control); else control.markAsTouched();
    });
  }
}
