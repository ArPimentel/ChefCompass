import { Injectable } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { Recipe } from '../../models/recipe/recipe.model';

/**
 * SEO dynamique par page : titre, description, canonique, Open Graph et
 * données structurées schema.org Recipe (résultats enrichis Google).
 * Domaine canonique unique : chef-compass.fr.
 * Aucune note inventée : aggregateRating n'est émis que si de vrais avis existent.
 */
export const SITE_URL = 'https://chef-compass.fr';

@Injectable({ providedIn: 'root' })
export class SeoService {
  constructor(private title: Title, private meta: Meta) {}

  /** Page générique (accueil, recettes, communauté…). */
  setPage(opts: { title: string; description: string; path: string; image?: string; type?: string; noindex?: boolean }): void {
    const url = SITE_URL + opts.path;
    const image = opts.image || `${SITE_URL}/assets/banners/hero-accueil.webp`;
    this.title.setTitle(opts.title);
    this.setRobots(opts.noindex === true);
    this.meta.updateTag({ name: 'description', content: opts.description });
    this.meta.updateTag({ property: 'og:title', content: opts.title });
    this.meta.updateTag({ property: 'og:description', content: opts.description });
    this.meta.updateTag({ property: 'og:url', content: url });
    this.meta.updateTag({ property: 'og:image', content: image });
    this.meta.updateTag({ name: 'twitter:title', content: opts.title });
    this.meta.updateTag({ name: 'twitter:description', content: opts.description });
    this.meta.updateTag({ name: 'twitter:image', content: image });
    this.meta.updateTag({ property: 'og:type', content: opts.type || 'website' });
    this.setCanonical(url);
    this.setHreflang(url);
    this.setJsonLd('chefcompass-page-jsonld', null);
  }

  /** Page privée (discussions) : noindex. Page publique : index, follow. */
  setRobots(noindex: boolean): void {
    this.meta.updateTag({ name: 'robots', content: noindex ? 'noindex, nofollow' : 'index, follow' });
  }

  /** Fiche recette : schema.org/Recipe complet depuis les vraies données. */
  setRecipe(recipe: Recipe, displayName: string, description: string, lang: string, rating?: { value: number; count: number }): void {
    const path = `/recipes/${encodeURIComponent(recipe.recipeSlug || recipe.recipeName)}`;
    const image = recipe.imageUrl
      ? (recipe.imageUrl.startsWith('http') ? recipe.imageUrl : `${SITE_URL}/${recipe.imageUrl.replace(/^\//, '')}`)
      : `${SITE_URL}/assets/banners/hero-accueil.webp`;
    this.setPage({
      title: `${displayName} — Recette | Chefs’ Compass`,
      description: description || displayName,
      path,
      image,
      type: 'article',
    });
    const validDate = (d?: string) => (d && !Number.isNaN(Date.parse(d)) ? new Date(d).toISOString() : undefined);
    const iso = (min: number) => (min > 0 ? `PT${Math.floor(min / 60) ? Math.floor(min / 60) + 'H' : ''}${min % 60 ? (min % 60) + 'M' : ''}` : undefined);
    const jsonLd: Record<string, unknown> = {
      '@context': 'https://schema.org',
      '@type': 'Recipe',
      name: displayName,
      description: description || displayName,
      image: [image],
      url: SITE_URL + path,
      inLanguage: lang,
      author: { '@type': 'Person', name: recipe.author || 'Chefs’ Compass' },
      prepTime: iso(recipe.prepTime),
      cookTime: iso(recipe.cookTime),
      totalTime: iso((recipe.prepTime || 0) + (recipe.cookTime || 0)),
      recipeYield: recipe.servings ? `${recipe.servings} portions` : undefined,
      recipeCategory: recipe.category?.categoryName || undefined,
      recipeCuisine: recipe.country?.countryName || undefined,
      recipeIngredient: (recipe.ingredientRecipes || []).map(
        (i) => `${i.quantity || ''} ${i.ingredient?.ingredientName || ''}`.trim()
      ).filter(Boolean),
      recipeInstructions: (recipe.steps || []).map((s, i) => ({
        '@type': 'HowToStep',
        position: i + 1,
        name: s.stepDescription.slice(0, 80),
        text: s.stepDescription,
        url: `${SITE_URL}${path}#etape-${i + 1}`,
      })).filter((s) => s.text),
      keywords: [recipe.category?.categoryName, recipe.country?.countryName,
        ...(recipe.ingredientRecipes || []).slice(0, 6).map((i) => i.ingredient?.ingredientName)]
        .filter(Boolean).join(', ') || undefined,
      datePublished: validDate(recipe.createdAt),
      dateModified: validDate(recipe.updatedAt || recipe.createdAt),
      // Note réelle uniquement : avis serveur comptés, jamais les exemples.
      aggregateRating: rating && rating.count > 0 && rating.value > 0 ? {
        '@type': 'AggregateRating',
        ratingValue: Math.round(rating.value * 10) / 10,
        ratingCount: rating.count,
        bestRating: 5,
        worstRating: 1,
      } : undefined,
    };
    Object.keys(jsonLd).forEach((k) => jsonLd[k] === undefined && delete jsonLd[k]);
    this.setJsonLd('chefcompass-page-jsonld', jsonLd);
  }

  private setHreflang(url: string): void {
    for (const lang of ['fr', 'en', 'es', 'x-default']) {
      let link = document.querySelector<HTMLLinkElement>(`link[rel="alternate"][hreflang="${lang}"]`);
      if (!link) { link = document.createElement('link'); link.rel = 'alternate'; link.hreflang = lang; document.head.appendChild(link); }
      link.href = lang === 'x-default' ? url : `${url}${url.includes('?') ? '&' : '?'}lang=${lang}`;
    }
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
