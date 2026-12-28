const { test, expect } = require('@playwright/test');

// Écrou paramètres identique toutes sections (Android, iPhone,
// ordinateur) : langues FR/EN/ES + mode clair/sombre dans le menu,
// plus de bouton thème séparé dans le header, cloche intacte.
const routes = ['/', '/recipes', '/community', '/mon-profil'];

for (const route of routes) {
  test(`écrou paramètres ${route}`, async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('chefcompass-lang', 'fr');
      localStorage.setItem('chefcompass-dark', '0');
    });
    await page.goto(route);
    await expect(page.locator('#cc-launch')).toHaveCount(0, { timeout: 15000 });

    const gear = page.locator('header .settings-trigger').first();
    await expect(gear).toBeVisible({ timeout: 15000 });
    await expect(gear).toHaveAttribute('aria-label', 'Réglages');
    const box = await gear.boundingBox();
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
    // Aucun bouton thème séparé, cloche toujours là.
    await expect(page.locator('header .nav-theme')).toHaveCount(0);
    // Cloche intacte (masquée seulement sur l'accueil immersif mobile, comme avant).
    const vp = page.viewportSize();
    if (route !== '/' || (vp && vp.width >= 769)) {
      await expect(page.locator('header .nav-bell')).toBeVisible();
    }

    // Header mobile raccourci : étoile à côté de la cloche,
    // hauteur réduite (recherche Recettes en ligne 2 seulement).
    if (vp && vp.width <= 900 && route !== '/') {
      const fav = await page.locator('header .nav-fav').boundingBox();
      const bell = await page.locator('header .nav-bell').boundingBox();
      const head = await page.locator('header').first().boundingBox();
      expect(fav && bell && head).toBeTruthy();
      expect(Math.abs(fav.y - bell.y)).toBeLessThanOrEqual(2);
      expect(fav.x + fav.width).toBeLessThanOrEqual(bell.x + 1);
      expect(head.height).toBeLessThanOrEqual(route === '/recipes' ? 112 : 62);
    }

    await gear.click();
    const menu = page.locator('.settings-menu');
    await expect(menu).toBeVisible();
    await expect(menu).toContainText('Français (FR)');
    await expect(menu).toContainText('English (EN)');
    await expect(menu).toContainText('Español (ES)');
    await expect(menu).toContainText('Mode sombre');

    // Thème : bascule sombre sans fermer le menu, puis retour clair.
    await menu.locator('.settings-theme').click();
    await expect(page.locator('body.dark-mode')).toHaveCount(1);
    await expect(menu).toContainText('Mode clair');
    await menu.locator('.settings-theme').click();
    await expect(page.locator('body.dark-mode')).toHaveCount(0);

    // Langue : ES appliquée, menu fermé, écrou toujours présent.
    await menu.locator('button', { hasText: 'Español (ES)' }).click();
    await expect(menu).toHaveCount(0);
    await expect(gear).toHaveAttribute('aria-label', 'Ajustes');
    expect(await page.evaluate(() => localStorage.getItem('chefcompass-lang'))).toBe('es');
  });
}
