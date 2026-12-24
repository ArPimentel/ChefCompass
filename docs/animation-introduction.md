# Chefs’ Compass — Animation d’introduction

## Résumé simple

L’animation d’introduction de Chefs’ Compass utilise **Anime.js** avec un **SVG**.

Le logo et les lettres sont dessinés en SVG. Chaque lettre est un chemin SVG. Anime.js anime ensuite le contour de ces chemins pour donner l’impression que les lettres se dessinent progressivement à l’écran.

## Comment ça fonctionne

1. Le texte ou le logo est créé en SVG.
2. Chaque lettre reçoit une classe CSS, par exemple `.path`, `.path_s`, `.path2` ou `.path3`.
3. Dans Angular, le composant lance l’animation après son affichage avec `ngAfterViewInit()`.
4. Anime.js sélectionne les chemins SVG.
5. Anime.js anime `strokeDashoffset` pour révéler le trait petit à petit.
6. Un délai entre chaque lettre crée l’effet d’apparition progressive.
7. À la fin de l’animation, l’utilisateur est redirigé vers la page des recettes.

## Exemple simplifié

```ts
anime({
  targets: document.querySelectorAll('.path'),
  strokeDashoffset: [anime.setDashoffset, 0],
  easing: 'easeInOutSine',
  duration: 5000,
  delay: (el, i) => i * 200
});
```

## Technologies utilisées

- Angular
- TypeScript
- SVG
- Anime.js
- SCSS
