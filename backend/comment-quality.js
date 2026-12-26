// Validateur qualité des commentaires — 0 €, aucune API externe.
// But : refuser le manifestement hors sujet (gibberish, spam, liens,
// coordonnées, répétitions), sans bloquer les avis courts légitimes
// FR / EN / ES (« Très bon ! », « Muy rico », « Great recipe »).
// Limite honnête : sans IA, on ne prouve pas qu'une phrase bien écrite
// parle d'autre chose que la recette ; ce cas reste au signalement
// des membres et à la modération admin déjà en place.
// Les insultes sont gérées séparément par profanity.js (sanctions).

const VOWELS = 'aeiouy';

function normalize(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/ñ/g, 'n');
}

// Phrases de spam évidentes (comparées sans accents, mots entiers).
const SPAM_PHRASES = [
  'gagne de l argent', 'argent facile', 'pret rapide', 'clique ici',
  'free money', 'make money fast', 'click here', 'earn money',
  'dinero gratis', 'gana dinero', 'haz clic aqui',
  'casino en ligne', 'online casino', 'casino online',
  'viagra', 'crypto giveaway', 'bitcoin giveaway',
];

// Suites de clavier (AZERTY + QWERTY), dans les deux sens.
const KEYBOARD_ROWS = [
  'azertyuiop', 'qsdfghjklm', 'wxcvbn',
  'qwertyuiop', 'asdfghjkl', 'zxcvbnm',
];

function hasKeyboardMash(token) {
  if (token.length < 6) return false;
  for (const row of KEYBOARD_ROWS) {
    const reversed = row.split('').reverse().join('');
    for (let i = 0; i + 6 <= token.length; i++) {
      const piece = token.slice(i, i + 6);
      if (row.includes(piece) || reversed.includes(piece)) return true;
    }
  }
  return false;
}

// Mot formé d'un petit motif répété : rererere, abababab, lolololo.
function hasRepeatedPattern(token) {
  if (token.length < 12) return false;
  for (let size = 1; size <= 4; size++) {
    const pattern = token.slice(0, size);
    const repeated = pattern.repeat(Math.ceil(token.length / size)).slice(0, token.length);
    if (repeated === token) return true;
  }
  return false;
}

function longestConsonantRun(token) {
  let best = 0; let run = 0;
  for (const ch of token) {
    run = VOWELS.includes(ch) ? 0 : run + 1;
    if (run > best) best = run;
  }
  return best;
}

// Retourne { ok: true } ou { ok: false, reason } avec reason parmi
// 'link', 'contact', 'spam', 'repeated', 'gibberish', 'no-words'.
function validateCommentContent(text) {
  const raw = String(text || '').trim();
  const clean = normalize(raw);
  const tokens = clean.split(/[^a-z]+/).filter(Boolean);
  const letters = tokens.join('');

  // Liens et coordonnées : jamais nécessaires dans un avis recette.
  if (/[^\s@]+@[^\s@]+\.[^\s@]+/.test(raw)) return { ok: false, reason: 'contact' };
  if (/(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|fr|net|org|io|co|es|info|xyz|top|click)\b)/.test(clean)) {
    return { ok: false, reason: 'link' };
  }
  const digits = raw.replace(/\D/g, '');
  if (/(\+\d[\d\s.-]{7,}\d|\b0[1-9](?:[\s.-]?\d{2}){4}\b)/.test(raw) && digits.length >= 9) {
    return { ok: false, reason: 'contact' };
  }

  const joinedTokens = ' ' + tokens.join(' ') + ' ';
  for (const phrase of SPAM_PHRASES) {
    if (joinedTokens.includes(' ' + phrase + ' ')) return { ok: false, reason: 'spam' };
  }

  // Aucun mot réel : ponctuation, chiffres ou emoji seuls, ou aucun
  // mot avec une voyelle (« bcdfg », « !!!!! », « 12345 »).
  const realWord = tokens.some((t) => t.length >= 2 && [...t].some((c) => VOWELS.includes(c)));
  if (!realWord) return { ok: false, reason: 'no-words' };

  // Même caractère répété très longtemps : aaaaaaa, !!!!!!!, mmmmmmm.
  if (/(.)\1{6,}/.test(clean)) return { ok: false, reason: 'repeated' };

  // Même mot répété en boucle : « bon bon bon bon ».
  const counts = new Map();
  for (const t of tokens) counts.set(t, (counts.get(t) || 0) + 1);
  const mostRepeated = Math.max(...counts.values());
  if (mostRepeated >= 6 || (mostRepeated >= 4 && mostRepeated / tokens.length >= 0.6)) {
    return { ok: false, reason: 'repeated' };
  }

  // Texte long avec presque aucune variété de lettres : ababababab…
  if (letters.length >= 24 && new Set(letters).size <= 3) {
    return { ok: false, reason: 'gibberish' };
  }

  for (const token of tokens) {
    if (hasKeyboardMash(token)) return { ok: false, reason: 'gibberish' };
    if (hasRepeatedPattern(token)) return { ok: false, reason: 'gibberish' };
    // Longue suite sans voyelle : bcdfghjklm. Les vrais mots FR/EN/ES
    // n'alignent pas 7 consonnes de suite.
    if (token.length >= 8 && longestConsonantRun(token) >= 7) {
      return { ok: false, reason: 'gibberish' };
    }
    // Un seul « mot » très long sans espace, voyelles anormales.
    if (tokens.length === 1 && token.length >= 24) {
      const vowelRatio = [...token].filter((c) => VOWELS.includes(c)).length / token.length;
      if (vowelRatio < 0.15 || vowelRatio > 0.7) return { ok: false, reason: 'gibberish' };
    }
  }

  return { ok: true };
}

module.exports = { validateCommentContent };
