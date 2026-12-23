/**
 * Tous les pays + valeurs présentes dans les données démo, générés via
 * Intl.DisplayNames : aucune librairie pays dans le bundle initial.
 * Le nom stocké est le nom anglais, traduit à l'affichage par
 * LanguageService (même table Intl, donc toujours reconnu).
 */
export function allCountries(): { id: number; countryName: string }[] {
  const names = new Set<string>(['Various', 'Unknown']);
  try {
    const en = new Intl.DisplayNames(['en'], { type: 'region' });
    for (let a = 65; a < 91; a++) for (let b = 65; b < 91; b++) {
      const code = String.fromCharCode(a, b);
      if (code === 'UN' || code === 'EU' || code === 'ZZ') continue;
      try {
        const label = en.of(code);
        if (label && label !== code && !/unknown/i.test(label)) names.add(label);
      } catch { /* code non attribué */ }
    }
  } catch { /* DisplayNames indisponible : liste minimale honnête */ }
  return [...names]
    .sort((a, b) => a.localeCompare(b))
    .map((countryName, id) => ({ id, countryName }));
}
