// Filtre langage grossier des commentaires — FR / EN / ES, côté serveur.
// Simple et prudent : on compare des mots entiers (jamais un bout de mot),
// donc « culinaire », « con pollo » (espagnol : avec du poulet) ou
// « a bite » (anglais : une bouchée) ne sont jamais bloqués.
// Variantes gérées : accents, majuscules, lettres répétées (meeerde),
// leet (m3rde), ponctuation entre lettres (m.e.r.d.e) et lettres
// séparées par des espaces (m e r d e).

const LEET = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', '$': 's' };

function normalize(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[013457@$]/g, (c) => LEET[c] || c);
}
const collapse = (word) => word.replace(/(.)\1+/g, '$1');

// Mots grossiers / insultes (forme sans accents, mot entier seulement).
const WORDS = [
  // Français
  'merde', 'merdes', 'putain', 'pute', 'putes', 'salope', 'salopes', 'connard', 'connards',
  'connasse', 'conne', 'encule', 'encules', 'enculer', 'nique', 'niquer', 'batard', 'batards',
  'bordel', 'foutre', 'abruti', 'abrutie', 'cretin', 'cretine', 'imbecile', 'idiot', 'idiote',
  'debile', 'gogol', 'tarlouze', 'pede', 'pouffiasse', 'grognasse',
  'chier', 'chiant', 'chiante', 'emmerde', 'emmerdeur', 'couille', 'couilles', 'branleur',
  'branleuse', 'salaud', 'salauds', 'ordure', 'pourriture', 'raclure', 'enfoire', 'enfoires',
  // English
  'fuck', 'fucks', 'fucked', 'fucker', 'fucking', 'motherfucker', 'shit', 'shits', 'bullshit',
  'bitch', 'bitches', 'bastard', 'bastards', 'asshole', 'assholes', 'dickhead', 'whore',
  'whores', 'slut', 'sluts', 'cunt', 'wanker', 'douchebag', 'scumbag', 'moron',
  'dumbass', 'jackass',
  // Español
  'mierda', 'mierdas', 'puta', 'putas', 'puto', 'putos', 'joder', 'jodete', 'cabron',
  'cabrones', 'cabrona', 'gilipollas', 'idiota', 'idiotas', 'imbecil', 'estupido',
  'estupida', 'zorra', 'zorras', 'perra', 'perras', 'culo', 'carajo', 'cojones',
  'pendejo', 'pendeja', 'chingar', 'chingada', 'chingado', 'verga', 'culero', 'culera',
  'mamon', 'mamona', 'hijoputa', 'hijoputas', 'capullo',
];
// Grave : injures racistes/homophobes et menaces. Ban direct.
const SEVERE_WORDS = [
  'negre', 'negres', 'bougnoule', 'bougnoules', 'chinetoque', 'youpin', 'youpins',
  'nigger', 'niggers', 'nigga', 'niggas', 'faggot', 'faggots',
  'maricon', 'maricones', 'sudaca', 'sudacas', 'negrata', 'negratas',
];
const SEVERE_PHRASES = [
  // Menaces / incitation au suicide
  'je vais te tuer', 'je vais vous tuer', 'je vais te violer', 'tue toi', 'suicide toi',
  'mort aux', 'sale arabe', 'sale juif', 'sale noir', 'sale blanc', 'sale negre',
  'kill yourself', 'kys', 'i will kill you', 'i ll kill you', 'rape you', 'go die',
  'te voy a matar', 'os voy a matar', 'matate', 'suicidate', 'te voy a violar',
  'moro de mierda', 'negro de mierda', 'judio de mierda',
];

const WORD_SET = new Set(WORDS.map(collapse));
const SEVERE_SET = new Set(SEVERE_WORDS.map(collapse));

// Tous les « mots » à tester dans un texte : mots entiers, mots collés
// par ponctuation (m.e.r.d.e) et suites de lettres séparées (m e r d e).
function candidateWords(text) {
  const clean = normalize(text);
  const tokens = clean.split(/[^a-z]+/).filter(Boolean);
  const out = new Set(tokens);
  for (const chunk of clean.split(/\s+/)) {
    const joined = chunk.replace(/[^a-z]/g, '');
    if (joined && joined !== chunk) out.add(joined);
  }
  let run = '';
  for (const token of tokens) {
    if (token.length === 1) { run += token; if (run.length > 2) out.add(run); }
    else run = '';
  }
  return { tokens, words: [...out] };
}

// Retourne { blocked, severe } — severe = ban direct.
function checkCommentLanguage(text) {
  const raw = String(text || '').toLowerCase();
  // « coño » garde son ñ : sans lui, « cono » = cornet de glace, jamais bloqué.
  if (/\bcoño\b/.test(raw)) return { blocked: true, severe: false };
  const { tokens, words } = candidateWords(text);
  const joinedTokens = ' ' + tokens.join(' ') + ' ';
  for (const phrase of SEVERE_PHRASES) {
    if (joinedTokens.includes(' ' + phrase + ' ')) return { blocked: true, severe: true };
  }
  let blocked = false;
  for (const word of words) {
    const flat = collapse(word);
    if (SEVERE_SET.has(flat)) return { blocked: true, severe: true };
    if (WORD_SET.has(flat)) blocked = true;
  }
  return { blocked, severe: false };
}

module.exports = { checkCommentLanguage };
