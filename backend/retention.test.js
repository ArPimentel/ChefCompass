'use strict';

const assert = require('assert');
const { addMonths, anonymizeHistoryEntry, cleanupRetention } = require('./retention');

const DAY = 24 * 60 * 60 * 1000;
const start = Date.parse('2026-01-15T12:00:00.000Z');
const iso = (time) => new Date(time).toISOString();

function entryAt(days) {
  return {
    id: 'request-1:user-1',
    requestId: 'request-1',
    userId: 'user-1',
    name: 'Charlotte Exemple',
    email: 'charlotte@example.com',
    emailHash: 'hash-identifiant',
    photo: 'photo.jpg',
    bio: 'Bio personnelle',
    reason: 'Faux profil',
    requestedBy: 'admin-1',
    requestedAt: iso(start),
    deletedAt: iso(start),
    status: 'deleted',
    audit: [
      { action: 'requested', by: 'admin-1', at: iso(start) },
      { action: 'deleted', by: 'admin-1', at: iso(start) },
    ],
    ageDays: days,
  };
}

for (const days of [29, 30, 31]) {
  const state = { deletionHistory: [entryAt(days)], deletionRequests: [] };
  const result = cleanupRetention(state, start + days * DAY);
  const entry = state.deletionHistory[0];
  if (days < 30) {
    assert.strictEqual(result.anonymized, 0);
    assert.strictEqual(entry.email, 'charlotte@example.com');
  } else {
    assert.strictEqual(result.anonymized, 1);
    assert.strictEqual(entry.name, 'Profil supprimé');
    assert.strictEqual(entry.email, null);
    assert.strictEqual(entry.photo, null);
    assert.strictEqual(entry.bio, null);
    assert.strictEqual(entry.reason, 'Faux profil');
    assert.strictEqual(entry.actorRole, 'admin');
    assert.ok(!JSON.stringify(entry).includes('charlotte@example.com'));
    assert.ok(!JSON.stringify(entry).includes('user-1'));
    assert.ok(!JSON.stringify(entry).includes('admin-1'));
    assert.ok(entry.audit.every((item) => item.byRole === 'admin' || item.byRole === 'system'));
    const again = cleanupRetention(state, start + days * DAY);
    assert.strictEqual(again.changed, false, 'nettoyage idempotent');
  }
}

// Bouton admin immédiat : même logique, journal sans identité.
const manual = entryAt(0);
assert.strictEqual(anonymizeHistoryEntry(manual, start, 'admin'), true);
assert.strictEqual(manual.name, 'Profil supprimé');
assert.strictEqual(manual.anonymizedAt, iso(start));
assert.ok(manual.audit.some((item) => item.action === 'anonymized' && item.byRole === 'admin'));
assert.strictEqual(anonymizeHistoryEntry(manual, start + DAY, 'admin'), false);

// 6 mois calendaires : encore présent la veille, purgé le jour limite.
const sixMonths = addMonths(start, 6);
assert.strictEqual(iso(sixMonths), '2026-07-15T12:00:00.000Z');
let state = { deletionHistory: [entryAt(0)], deletionRequests: [] };
cleanupRetention(state, sixMonths - 1);
assert.strictEqual(state.deletionHistory.length, 1);
cleanupRetention(state, sixMonths);
assert.strictEqual(state.deletionHistory.length, 0);

// Fin de mois : 31 août + 6 mois = 28 février, pas 3 mars.
assert.strictEqual(iso(addMonths(Date.parse('2026-08-31T00:00:00.000Z'), 6)), '2027-02-28T00:00:00.000Z');

// Demande associée : jeton et instantané personnel retirés à 30 jours,
// demande purgée à 6 mois. Un compte actif n'est pas dans cet état.
state = {
  deletionHistory: [],
  deletionRequests: [{
    id: 'request-1',
    tokenHash: 'secret-hash',
    idempotencyKey: 'cle-client',
    requestedBy: 'admin-1',
    createdAt: iso(start),
    usedAt: iso(start),
    status: 'confirmed',
    reason: 'Faux profil',
    items: [{ type: 'user', id: 'user-1', label: 'profil Charlotte (charlotte@example.com)', targetEmail: 'charlotte@example.com', targetName: 'Charlotte Exemple' }],
    audit: [{ action: 'confirmed', by: 'admin-1', at: iso(start) }],
  }],
};
cleanupRetention(state, start + 30 * DAY);
assert.strictEqual(state.deletionRequests[0].tokenHash, null);
assert.strictEqual(state.deletionRequests[0].items[0].id, null);
assert.strictEqual(state.deletionRequests[0].items[0].label, 'Profil supprimé');
assert.ok(!JSON.stringify(state.deletionRequests[0]).includes('charlotte@example.com'));
cleanupRetention(state, sixMonths);
assert.strictEqual(state.deletionRequests.length, 0);

console.log('retention.test.js OK');
