// Ajouter desktop/ultrawide : bannière, étapes et formulaire centrés
// sur la même colonne, nav regroupée, aucun débordement (1440/1920/2560).
'use strict';
const { test, expect } = require('@playwright/test');

test('ajouter desktop : colonne centrée, étapes visibles, nav alignée', async ({ page }) => {
  const vp = page.viewportSize();
  test.skip(!vp || vp.width < 641, 'desktop seulement');
  await page.addInitScript(() => localStorage.setItem('chefcompass-token', 'jeton-test'));
  for (const width of [641, 768, 900, 960, 1024, 1280, 1440, 1920, 2560]) {
    await page.setViewportSize({ width, height: width === 2560 ? 1080 : 900 });
    await page.goto('/add-recipe');
    await expect(page.locator('app-recipe-form .recipe-progress button')).toHaveCount(4);
    await page.waitForTimeout(300);
    const m = await page.evaluate(() => {
      const r = (s) => { const e = document.querySelector(s); if (!e) return null;
        const b = e.getBoundingClientRect();
        return { left: b.left, right: b.right, width: b.width }; };
      const steps = [...document.querySelectorAll('app-recipe-form .recipe-progress button')]
        .map((e) => { const b = e.getBoundingClientRect(); return { left: b.left, right: b.right }; });
      const tabs = [...document.querySelectorAll('app-navbar header .links_menu .nav-tab')]
        .filter((e) => e.getBoundingClientRect().width > 0)
        .map((e) => { const b = e.getBoundingClientRect(); return { left: b.left, right: b.right }; });
      return { vw: document.documentElement.clientWidth,
        scrollW: document.documentElement.scrollWidth,
        banner: r('app-recipe-form .page-banner--ajouter'),
        form: r('app-recipe-form .form-container'),
        progress: r('app-recipe-form .recipe-progress'), steps, tabs };
    });
    expect(m.scrollW, `${width}px sans débordement horizontal`).toBeLessThanOrEqual(m.vw + 1);
    for (const [nom, boite] of [['bannière', m.banner], ['formulaire', m.form], ['étapes', m.progress]]) {
      expect(boite, `${width}px ${nom} présent`).toBeTruthy();
      expect(Math.abs(boite.left - (m.vw - boite.right)), `${width}px ${nom} centré`).toBeLessThanOrEqual(12); // scrollbar
      expect(boite.right, `${width}px ${nom} non coupé`).toBeLessThanOrEqual(m.vw + 1);
    }
    expect(Math.abs(m.banner.left - m.form.left), `${width}px bannière/formulaire alignés`).toBeLessThanOrEqual(2);
    expect(Math.abs(m.banner.right - m.form.right), `${width}px bannière/formulaire même largeur`).toBeLessThanOrEqual(2);
    for (const step of m.steps) {
      expect(step.left).toBeGreaterThanOrEqual(m.progress.left - 1);
      expect(step.right).toBeLessThanOrEqual(m.progress.right + 1);
    }
    for (let i = 1; i < m.tabs.length; i++) {
      expect(m.tabs[i].left - m.tabs[i - 1].right, `${width}px nav regroupée, pas de trou`).toBeLessThanOrEqual(24);
    }
  }
});

test('header desktop toutes sections : aucun chevauchement nav/recherche/actions', async ({ page }) => {
  const vp = page.viewportSize();
  test.skip(!vp || vp.width < 641, 'desktop seulement');
  for (const width of [641, 768, 900, 960, 1024, 1280, 1440, 1920, 2560]) {
    await page.setViewportSize({ width, height: width === 2560 ? 1080 : 900 });
    for (const route of ['/recipes', '/add-recipe', '/community', '/mon-profil']) {
      await page.goto(route);
      await page.waitForTimeout(300);
      const m = await page.evaluate(() => {
        const boxes = (sel) => [...document.querySelectorAll(sel)]
          .map((e) => { const b = e.getBoundingClientRect();
            return { left: b.left, right: b.right, top: b.top, bottom: b.bottom, width: b.width }; })
          .filter((b) => b.width > 0);
        return { vw: document.documentElement.clientWidth,
          scrollW: document.documentElement.scrollWidth,
          tabs: boxes('app-navbar header .links_menu .nav-tab'),
          search: boxes('app-navbar header .search .search-bar')[0] || null,
          actions: boxes('app-navbar header .nav-fav, app-navbar header .nav-theme, app-navbar header .nav-bell, app-navbar header .nav-lang'),
          linksTop: (document.querySelector('app-navbar header .links_menu')?.getBoundingClientRect().top ?? 999) };
      });
      expect(m.scrollW, `${width}px ${route} sans débordement`).toBeLessThanOrEqual(m.vw + 1);
      expect(m.linksTop, `${width}px ${route} nav en haut, pas nav basse mobile`).toBeLessThan(80);
      const sorted = [...m.tabs].sort((a, b) => a.left - b.left);
      for (let i = 1; i < sorted.length; i++) {
        expect(sorted[i].left, `${width}px ${route} onglets sans chevauchement`).toBeGreaterThanOrEqual(sorted[i - 1].right - 1);
        expect(sorted[i].left - sorted[i - 1].right, `${width}px ${route} nav regroupée`).toBeLessThanOrEqual(24);
      }
      if (m.search && sorted.length) {
        expect(m.search.left, `${width}px ${route} recherche après Se connecter/nav`)
          .toBeGreaterThanOrEqual(sorted[sorted.length - 1].right - 1);
      }
      const right = [...(m.search ? [m.search] : []), ...m.actions].sort((a, b) => a.left - b.left);
      for (let i = 1; i < right.length; i++) {
        expect(right[i].left, `${width}px ${route} recherche/actions sans chevauchement`)
          .toBeGreaterThanOrEqual(right[i - 1].right - 1);
      }
    }
  }
});
