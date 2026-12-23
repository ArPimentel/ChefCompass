// Génère src/sitemap.xml depuis les recettes de référence (50) + pages publiques.
// Usage : node tools/generate-sitemap.mjs   (à relancer quand les recettes changent)
// Domaine canonique unique : chef-compass-lille.web.app (0 €, Firebase Spark).
import { readFileSync, writeFileSync } from 'node:fs';

const BASE = 'https://chef-compass-lille.web.app';
const recipes = JSON.parse(readFileSync(new URL('../src/assets/data/recipes.json', import.meta.url), 'utf8'));
const today = new Date().toISOString().slice(0, 10);

// Slug = recipe_name tel quel (c'est la route /recipes/:name utilisée par l'app).
const seen = new Set();
const urls = [
  { loc: '/', priority: '1.0', changefreq: 'weekly' },
  { loc: '/recipes', priority: '0.9', changefreq: 'weekly' },
  { loc: '/community', priority: '0.8', changefreq: 'weekly' },
  { loc: '/about', priority: '0.6', changefreq: 'monthly' },
];
for (const r of recipes) {
  const slug = encodeURIComponent(String(r.recipe_name || '').trim());
  if (!slug || seen.has(slug.toLowerCase())) continue;
  seen.add(slug.toLowerCase());
  urls.push({ loc: `/recipes/${slug}`, priority: '0.8', changefreq: 'monthly' });
}

const alternates = (loc) =>
  ['fr', 'en', 'es']
    .map((l) => `    <xhtml:link rel="alternate" hreflang="${l}" href="${BASE}${loc}?lang=${l}"/>`)
    .join('\n') +
  `\n    <xhtml:link rel="alternate" hreflang="x-default" href="${BASE}${loc}"/>`;

const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urls.map((u) => `  <url>\n    <loc>${BASE}${u.loc}</loc>\n${alternates(u.loc)}\n    <lastmod>${today}</lastmod>\n    <changefreq>${u.changefreq}</changefreq>\n    <priority>${u.priority}</priority>\n  </url>`).join('\n')}
</urlset>
`;
writeFileSync(new URL('../src/sitemap.xml', import.meta.url), xml);
console.log(`sitemap.xml : ${urls.length} URLs (${seen.size} recettes)`);
