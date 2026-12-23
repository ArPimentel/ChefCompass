import { Injectable } from '@angular/core';
import { environment } from '../../../environments/environment';

// Branchement réel prêt : useBackend=false => aucun appel, fallback démo honnête côté écrans.
@Injectable({ providedIn: 'root' })
export class ApiService {
  readonly enabled = !!(environment as any).useBackend && !!environment.apiBaseUrl;
  private async request(path: string, options: RequestInit = {}): Promise<any> {
    if (!this.enabled) throw new Error('backend-disabled');
    const token = localStorage.getItem('chefcompass-token');
    const res = await fetch(environment.apiBaseUrl.replace(/\/$/, '') + path, { ...options, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}), ...(options.headers || {}) } });
    if (!res.ok) throw new Error('api-' + res.status);
    return res.status === 204 ? null : res.json();
  }
  register(body: any) { return this.request('/auth/register', { method: 'POST', body: JSON.stringify(body) }); }
  login(body: any) { return this.request('/auth/login', { method: 'POST', body: JSON.stringify(body) }); }
  google(idToken: string) { return this.request('/auth/google', { method: 'POST', body: JSON.stringify({ idToken }) }); }
  resendVerification(email: string) { return this.request('/auth/resend-verification', { method: 'POST', body: JSON.stringify({ email }) }); }
  health() { return this.request('/health'); }
  recipes() { return this.request('/recipes'); }
  createRecipe(body: any) { return this.request('/recipes', { method: 'POST', body: JSON.stringify(body) }); }
  updateRecipe(id: string, body: any) { return this.request('/recipes/' + id, { method: 'PUT', body: JSON.stringify(body) }); }
  deleteRecipe(id: string) { return this.request('/recipes/' + id, { method: 'DELETE' }); }
  favorites() { return this.request('/favorites'); }
  addFavorite(id: string) { return this.request('/favorites', { method: 'POST', body: JSON.stringify({ recipeId: id }) }); }
  removeFavorite(id: string) { return this.request('/favorites/' + id, { method: 'DELETE' }); }
  reviews(recipeId: string) { return this.request('/recipes/' + recipeId + '/reviews'); }
  addReview(recipeId: string, body: any) { return this.request('/recipes/' + recipeId + '/reviews', { method: 'POST', body: JSON.stringify(body) }); }
  profile() { return this.request('/profile'); }
  updateProfile(body: any) { return this.request('/profile', { method: 'PUT', body: JSON.stringify(body) }); }
  conversations() { return this.request('/conversations'); }
  requestConversation(userId: string) { return this.request('/conversations/requests', { method: 'POST', body: JSON.stringify({ userId }) }); }
  deleteReview(id: string) { return this.request('/reviews/' + id, { method: 'DELETE' }); }
  friends() { return this.request('/friends'); }
  deleteFriend(userId: string) { return this.request('/friends/' + userId, { method: 'DELETE' }); }
  shareRecipe(userId: string, recipeId: string) { return this.request('/conversations/share-recipe', { method: 'POST', body: JSON.stringify({ userId, recipeId }) }); }
  communityProfiles() { return this.request('/community/profiles'); }
  moderationImage(image: string, recipeId?: string) { return this.request('/moderation/image', { method: 'POST', body: JSON.stringify({ image, recipeId }) }); }
  myRecipes() { return this.request('/recipes/mine'); }
  get hasToken(): boolean { try { return !!localStorage.getItem('chefcompass-token'); } catch { return false; } }
}
