// Tests unitaires du validateur commentaires : node backend/comment-quality.test.js
'use strict';
const assert = require('assert');
const { validateCommentContent } = require('./comment-quality');

const accepted = [
  'Très bon !', 'Délicieux', 'Muy rico', 'Great recipe', 'Bien',
  'Merci pour la recette !', 'Super !', 'Bravo chef !', "C'est top !",
  '¡Qué rico!', 'No me gusta mucho', "Je n'aime pas trop",
  'Pas mal du tout', "J'adore, 10/10 !", 'Mmm, excellent !!',
  'So good!!!', 'Yummy 😋', 'Recette culinaire con pollo, a bite of cake !',
  'Je mets 200 g de farine et 3 œufs, parfait.',
  'Hahaha, le chef a mis trop de piment !',
];
for (const text of accepted) {
  assert.strictEqual(validateCommentContent(text).ok, true, 'accepté : ' + text);
}

const refused = [
  ['rerererereerersgdfggddfgdfgdfgdgdfg', 'gibberish'],
  ['asdfghjkl', 'gibberish'],
  ['qwertyuiop', 'gibberish'],
  ['bcdfghjklmnp', 'no-words'],
  ['abababababababab', 'gibberish'],
  ['aaaaaaa', 'repeated'],
  ['bon bon bon bon bon', 'repeated'],
  ['!!!!!!', 'no-words'],
  ['12345678', 'no-words'],
  ['😋😋😋😋😋', 'no-words'],
  ['Visite www.spam-example.com vite', 'link'],
  ['Regarde https://example.com/promo', 'link'],
  ['Écris-moi à promo@example.com', 'contact'],
  ['Appelle le 06 12 34 56 78', 'contact'],
  ['Gagne de l’argent facilement', 'spam'],
  ['Free money, click here', 'spam'],
];
for (const [text, reason] of refused) {
  const result = validateCommentContent(text);
  assert.strictEqual(result.ok, false, 'refusé : ' + text);
  assert.strictEqual(result.reason, reason, 'raison pour : ' + text);
}

console.log('comment-quality : ' + accepted.length + ' acceptés, ' + refused.length + ' refusés, OK');
