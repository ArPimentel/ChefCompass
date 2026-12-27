const { test, expect } = require('@playwright/test');

// Écran de lancement premium : présent dès le HTML (avant Angular),
// brun profond dans les deux thèmes, puis retiré quand l'app est prête.
async function holdMainBundle(page) {
  await page.route('**/main*.js', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 10000));
    await route.continue();
  });
}

for (const [lang, tagline, loading] of [
  ['fr', 'Explorez · Cuisinez · Partagez', 'Chargement...'],
  ['en', 'Explore · Cook · Share', 'Loading...'],
  ['es', 'Explora · Cocina · Comparte', 'Cargando...'],
]) {
  test(`lancement premium ${lang}`, async ({ page }) => {
    await holdMainBundle(page);
    await page.goto(`/?lang=${lang}`, { waitUntil: 'commit' });

    const launch = page.locator('#cc-launch');
    await expect(launch).toBeVisible();
    await expect(launch).toHaveAttribute('role', 'status');
    await expect(launch.locator('.cc-launch__name')).toHaveText('Chefs’ Compass');
    await expect(launch.locator('#cc-launch-tagline')).toHaveText(tagline);
    await expect(launch.locator('#cc-launch-loading')).toHaveText(loading);
    await expect(launch.locator('.cc-launch__logo')).toHaveAttribute('aria-hidden', 'true');
    await expect(launch.locator('a, button, input, [tabindex]')).toHaveCount(0);

    const geometry = await launch.evaluate((el) => {
      const box = el.getBoundingClientRect();
      const logo = el.querySelector('.cc-launch__logo').getBoundingClientRect();
      return {
        background: getComputedStyle(el).backgroundColor,
        nameColor: getComputedStyle(el.querySelector('.cc-launch__name')).color,
        taglineColor: getComputedStyle(el.querySelector('.cc-launch__tagline')).color,
        width: box.width,
        viewportWidth: window.innerWidth,
        viewportHeight: window.innerHeight,
        logoWidth: logo.width,
        logoCenterX: logo.left + logo.width / 2,
        logoCenterY: logo.top + logo.height / 2,
        logoInside: logo.left >= 0 && logo.right <= window.innerWidth,
        noHorizontalOverflow: document.documentElement.scrollWidth <= window.innerWidth,
      };
    });
    expect(geometry.background).toBe('rgb(43, 19, 13)');
    expect(geometry.nameColor).toBe('rgb(255, 248, 241)');
    expect(geometry.taglineColor).toBe('rgb(247, 196, 137)');
    expect(geometry.width).toBe(geometry.viewportWidth);
    expect(Math.abs(geometry.logoCenterX - geometry.viewportWidth / 2)).toBeLessThanOrEqual(1);
    expect(Math.abs(geometry.logoCenterY - geometry.viewportHeight * 0.44)).toBeLessThanOrEqual(4);
    expect(geometry.logoWidth).toBeGreaterThanOrEqual(112);
    expect(geometry.logoWidth).toBeLessThanOrEqual(168);
    expect(geometry.logoInside).toBe(true);
    expect(geometry.noHorizontalOverflow).toBe(true);

    await page.waitForTimeout(250);
    await page.evaluate(() => window.dispatchEvent(new Event('chefcompass-ready')));
    await expect(launch).toHaveCount(0, { timeout: 10000 });
    await expect(page.locator('app-root')).not.toHaveAttribute('aria-hidden', 'true');
    await expect(page.locator('body')).toBeVisible();
  });
}

for (const dark of ['0', '1']) {
  test(`lancement brun thème ${dark === '1' ? 'sombre' : 'clair'}`, async ({ page }) => {
    await page.addInitScript((value) => localStorage.setItem('chefcompass-dark', value), dark);
    await holdMainBundle(page);
    await page.goto('/?lang=fr', { waitUntil: 'commit' });
    const launch = page.locator('#cc-launch');
    await expect(launch).toBeVisible();
    await expect.poll(() => launch.evaluate((el) => getComputedStyle(el).backgroundColor))
      .toBe('rgb(43, 19, 13)');
    await page.waitForTimeout(250);
    await page.evaluate(() => window.dispatchEvent(new Event('chefcompass-ready')));
    await expect(launch).toHaveCount(0, { timeout: 10000 });
  });
}

test('lancement lisible au moins 1,8 seconde', async ({ page }) => {
  await page.addInitScript(() => {
    window.__ccLaunchSeenAt = 0;
    window.__ccLaunchRemovedAt = 0;
    const observer = new MutationObserver(() => {
      const launch = document.getElementById('cc-launch');
      if (launch && !window.__ccLaunchSeenAt) window.__ccLaunchSeenAt = performance.now();
      if (!launch && window.__ccLaunchSeenAt && !window.__ccLaunchRemovedAt) {
        window.__ccLaunchRemovedAt = performance.now();
        observer.disconnect();
      }
    });
    observer.observe(document, { childList: true, subtree: true });
  });
  await page.goto('/?lang=fr', { waitUntil: 'commit' });
  const launch = page.locator('#cc-launch');
  await expect(launch).toBeVisible();
  await expect(launch).toHaveCount(0, { timeout: 15000 });
  const timing = await page.evaluate(() => ({
    seenAt: window.__ccLaunchSeenAt,
    removedAt: window.__ccLaunchRemovedAt,
  }));
  expect(timing.seenAt).toBeGreaterThan(0);
  expect(timing.removedAt - timing.seenAt).toBeGreaterThanOrEqual(1700);
});

test('lancement sans animation si mouvement réduit', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await holdMainBundle(page);
  const started = Date.now();
  await page.goto('/?lang=fr', { waitUntil: 'commit' });
  const launch = page.locator('#cc-launch');
  await expect(launch).toBeVisible();
  const animations = await launch.evaluate((el) => [
    getComputedStyle(el.querySelector('.cc-launch__logo')).animationName,
    getComputedStyle(el.querySelector('.cc-launch__name')).animationName,
    getComputedStyle(el.querySelector('.cc-launch__bar'), '::before').animationName,
  ]);
  expect(animations).toEqual(['none', 'none', 'none']);
  const readyAt = Date.now();
  await page.waitForTimeout(250);
  await page.evaluate(() => window.dispatchEvent(new Event('chefcompass-ready')));
  await expect(launch).toHaveCount(0, { timeout: 10000 });
  expect(Date.now() - readyAt).toBeLessThan(500);
  expect(started).toBeGreaterThan(0);
});
