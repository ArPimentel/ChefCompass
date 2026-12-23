// Traduction des recettes membres — provider gratuit configurable par env.
// TRANSLATION_URL : endpoint HTTP qui reçoit { texts, targetLang, sourceLang }
// et répond { translations: [...] } (même longueur/ordre) ou { translatedText }
// pour un seul texte. TRANSLATION_API_KEY optionnelle (Bearer).
// Sans provider configuré : aucun faux succès, l'API répond 501 honnête et
// la recette reste affichée dans sa langue originale, jamais écrasée.
async function translateTexts(texts, targetLang, sourceLang = 'auto', env = process.env) {
  const url = env.TRANSLATION_URL;
  if (!url) return { ok: false, configured: false, error: 'translation-not-configured' };
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(env.TRANSLATION_API_KEY ? { Authorization: 'Bearer ' + env.TRANSLATION_API_KEY } : {}),
      },
      body: JSON.stringify({ texts, targetLang, sourceLang }),
      signal: AbortSignal.timeout ? AbortSignal.timeout(20000) : undefined,
    });
    if (!res.ok) return { ok: false, configured: true, error: 'translation-provider-error', status: res.status };
    const data = await res.json().catch(() => null);
    const out = Array.isArray(data?.translations) ? data.translations
      : typeof data?.translatedText === 'string' ? [data.translatedText] : null;
    if (!out || out.length !== texts.length || out.some((x) => typeof x !== 'string')) {
      return { ok: false, configured: true, error: 'translation-provider-invalid' };
    }
    return { ok: true, configured: true, translations: out };
  } catch {
    return { ok: false, configured: true, error: 'translation-provider-unreachable' };
  }
}

module.exports = { translateTexts };
