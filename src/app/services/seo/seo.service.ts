import { Injectable } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { Recipe } from '../../models/modelRecipe/recipe.model';

/**
 * SEO dynamique par page : titre, description, canonique, Open Graph et
 * données structurées schema.org Recipe (résultats enrichis Google).
 * Domaine canonique unique : chef-compass-lille.web.app.
 * Aucune note inventée : aggregateRating n'est émis que si de vrais avis existent.
 */
export const SITE_URL = 'https://chef-compass-lille.web.app';

@Injectable({ providedIn: 'root' })
export class SeoService {
  constructor(private title: Title, private meta: Meta) {}

  /** Page générique (accueil, recettes, communauté…). */
  setPage(opts: { title: string; description: string; path: string; image?: string }): void {
    const url = SITE_URL + opts.path;
    const image = opts.image || `${SITE_URL}/assets/banners/hero-accueil.webp`;
    this.title.setTitle(opts.title);
    this.meta.updateTag({ name: 'description', content: opts.description });
    this.meta.updateTag({ property: 'og:title', content: opts.title });
    this.meta.updateTag({ property: 'og:description', content: opts.description });
    this.meta.updateTag({ property: 'og:url', content: url });
    this.meta.updateTag({ property: 'og:image', content: image });
    this.meta.updateTag({ name: 'twitter:title', content: opts.title });
    this.meta.updateTag({ name: 'twitter:description', content: opts.description });
    this.meta.updateTag({ name: 'twitter:image', content: image });
    this.setCanonical(url);
    this.setJsonLd('chefcompass-page-jsonld', null);
  }

  /** Fiche recette : schema.org/Recipe complet depuis les vraies données. */
  setRecipe(recipe: Recipe, displayName: string, description: string, lang: string): void {
    const path = `/recipes/${encodeURIComponent(recipe.recipeSlug || recipe.recipeName)}`;
    const image = recipe.imageUrl
      ? (recipe.imageUrl.startsWith('http') ? recipe.imageUrl : `${SITE_URL}/${recipe.imageUrl.replace(/^\//, '')}`)
      : `${SITE_URL}/assets/banners/hero-accueil.webp`;
    this.setPage({
      title: `${displayName} — Recette | ChefCompass`,
      description: description || displayName,
      path,
      image,
    });
    const iso = (min: number) => (min > 0 ? `PT${Math.floor(min / 60) ? Math.floor(min / 60) + 'H' : ''}${min % 60 ? (min % 60) + 'M' : ''}` : undefined);
    const jsonLd: Record<string, unknown> = {
      '@context': 'https://schema.org',
      '@type': 'Recipe',
      name: displayName,
      description: description || displayName,
      image: [image],
      url: SITE_URL + path,
      inLanguage: lang,
      author: { '@type': 'Person', name: recipe.author || 'ChefCompass' },
      prepTime: iso(recipe.prepTime),
      cookTime: iso(recipe.cookTime),
      totalTime: iso((recipe.prepTime || 0) + (recipe.cookTime || 0)),
      recipeYield: recipe.servings ? `${recipe.servings} portions` : undefined,
      recipeCategory: recipe.category?.categoryName || undefined,
      recipeCuisine: recipe.country?.countryName || undefined,
      recipeIngredient: (recipe.ingredientRecipes || []).map(
        (i) => `${i.quantity || ''} ${i.ingredient?.ingredientName || ''}`.trim()
      ).filter(Boolean),
      recipeInstructions: (recipe.steps || []).map((s) => ({
        '@type': 'HowToStep',
        text: s.stepDescription,
      })),
    };
    Object.keys(jsonLd).forEach((k) => jsonLd[k] === undefined && delete jsonLd[k]);
    this.setJsonLd('chefcompass-page-jsonld', jsonLd);
  }

  private setCanonical(url: string): void {
    let link = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!link) {
      link = document.createElement('link');
      link.rel = 'canonical';
      document.head.appendChild(link);
    }
    link.href = url;
  }

  private setJsonLd(id: string, data: Record<string, unknown> | null): void {
    document.getElementById(id)?.remove();
    if (!data) return;
    const script = document.createElement('script');
    script.type = 'application/ld+json';
    script.id = id;
    script.textContent = JSON.stringify(data);
    document.head.appendChild(script);
  }
}
