/* Autocomplétion simple, partagée par toutes les barres de recherche :
   dès les premières lettres, proposer les mots complets (liste du
   navigateur) ; Entrée complète avec la première suggestion qui
   commence par le texte tapé, accents ignorés. */

export function uniqueSuggestions(values: string[]): string[] {
  return [...new Set(values.map((value) => (value || '').trim()).filter(Boolean))];
}

function plain(value: string): string {
  return (value || '').toLowerCase().normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '').trim();
}

/* Première suggestion qui commence par le texte tapé (ou dont un mot
   commence par lui, ex. « pim » -> « Arturo Pimentel »). */
export function firstCompletion(typed: string, suggestions: string[]): string {
  const wanted = plain(typed);
  if (!wanted) return typed;
  const found = suggestions.find((suggestion) => {
    const candidate = plain(suggestion);
    return candidate.startsWith(wanted)
      || candidate.split(/\s+/).some((word) => word.startsWith(wanted));
  });
  return found || typed;
}
