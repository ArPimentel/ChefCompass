import * as countriesList from 'countries-list';

/** Tous les pays (250) + valeurs présentes dans les données démo. */
export function allCountries(): { id: number; countryName: string }[] {
  const names = Object.values((countriesList as any).countries || {})
    .map((c: any) => c.name as string)
    .concat(['Various', 'Unknown'])
    .sort((a, b) => a.localeCompare(b));
  return [...new Set(names)].map((countryName, id) => ({ id, countryName }));
}
