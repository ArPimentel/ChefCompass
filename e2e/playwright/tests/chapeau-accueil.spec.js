'use strict';
const fs = require('fs');
const path = require('path');
const { test, expect } = require('@playwright/test');

// Chapeau blanc de l'accueil : arrêt 2 s plus tôt qu'avant
// (6800 ms -> 4800 ms), descente douce de 1000 ms, position finale
// inchangée, aucun rebond ni boucle.
test('timing chapeau : début 3800 ms, durée 1000 ms, fin 4800 ms', () => {
  const source = fs.readFileSync(path.resolve(
    __dirname, '..', '..', '..',
    'src/app/component/logo-and-greeting/logo-and-greeting.component.ts',
  ), 'utf8');
  const value = (name) => Number(source.match(new RegExp(name + ' = (\\d+)'))[1]);
  const start = value('HAT_DESCENT_START_MS');
  const duration = value('HAT_DESCENT_DURATION_MS');
  expect(start).toBe(3800);
  expect(duration).toBe(1000);
  expect(start + duration).toBe(4800);
  expect(6800 - (start + duration)).toBe(2000);
  expect(source).toContain("easing: 'easeInOutSine'");
  expect(source).toContain('}, HAT_DESCENT_START_MS);');
});

async function mesurerChapeau(page) {
  return page.evaluate(async () => {
    const hat = document.querySelectorAll('.path3')[2];
    const svg = hat.closest('svg');
    const debut = performance.now();
    const echantillons = [];
    while (performance.now() - debut < 7000) {
      const b = hat.getBoundingClientRect();
      const s = svg.getBoundingClientRect();
      echantillons.push({
        t: performance.now() - debut,
        x: b.x, y: b.y, width: b.width, height: b.height,
        svgX: s.x, svgY: s.y, svgWidth: s.width, svgHeight: s.height,
        transform: hat.style.transform,
      });
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    return {
      echantillons,
      debordement: document.documentElement.scrollWidth >
        document.documentElement.clientWidth + 1,
    };
  });
}

for (const theme of ['clair', 'sombre']) {
  test(`chapeau accueil ${theme} : descente puis arrêt stable`, async ({ page }) => {
    await page.addInitScript((dark) => {
      localStorage.setItem('chefcompass-dark', dark ? '1' : '0');
    }, theme === 'sombre');
    await page.goto('/');
    await expect(page.locator('.path3')).toHaveCount(3);
    await expect(page.locator('body')).toHaveClass(
      theme === 'sombre' ? /dark-mode/ : /^(?!.*dark-mode).*$/,
    );

    const { echantillons, debordement } = await mesurerChapeau(page);
    expect(debordement).toBeFalsy();

    const premier = echantillons[0];
    const mouvement = echantillons.find((e) =>
      Math.abs(e.y - premier.y) > 0.5 || Math.abs(e.x - premier.x) > 0.5);
    expect(mouvement, 'le chapeau descend').toBeTruthy();

    const final = echantillons[echantillons.length - 1];
    const arret = echantillons.find((e) => e.t > mouvement.t &&
      Math.abs(e.x - final.x) < 0.1 && Math.abs(e.y - final.y) < 0.1);
    expect(arret, 'le chapeau atteint sa position finale').toBeTruthy();
    // Marge pour le chargement local ; avant le correctif, l'arrêt
    // arrivait environ 2 s plus tard et dépassait cette borne.
    expect(arret.t).toBeLessThan(6200);
    expect(arret.t - mouvement.t).toBeGreaterThan(600);
    expect(arret.t - mouvement.t).toBeLessThan(1600);

    // Position finale inchangée et aucune boucle après l'arrêt.
    for (const e of echantillons.filter((x) => x.t >= arret.t)) {
      expect(Math.abs(e.x - final.x)).toBeLessThan(0.1);
      expect(Math.abs(e.y - final.y)).toBeLessThan(0.1);
    }
    expect(final.transform).toContain('rotate(-10deg)');
    expect(Math.abs(final.svgWidth - premier.svgWidth)).toBeLessThan(0.1);
    expect(Math.abs(final.svgHeight - premier.svgHeight)).toBeLessThan(0.1);
  });
}

test('chapeau accueil : prefers-reduced-motion, position finale immédiate', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const hat = page.locator('.path3').nth(2);
  await expect(hat).toBeAttached();
  const avant = await hat.evaluate((e) => {
    const b = e.getBoundingClientRect();
    return { x: b.x, y: b.y, transform: e.style.transform };
  });
  expect(avant.transform).toBe('translate(-5px, 5px) rotate(-10deg)');
  await page.waitForTimeout(700);
  const apres = await hat.evaluate((e) => {
    const b = e.getBoundingClientRect();
    return { x: b.x, y: b.y, transform: e.style.transform };
  });
  expect(apres).toEqual(avant);
});
