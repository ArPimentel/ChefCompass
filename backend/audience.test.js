const assert = require('assert');
const { isAutomatedUserAgent, isLocalOrigin, makeEvent, summarize } = require('./audience');
const now = Date.parse('2026-12-27T12:00:00Z');
const events = [
  makeEvent('registration', { id: '1', actorId: 'u1', manualCity: 'Lille' }, new Date(now)),
  makeEvent('recipe_opened', { id: '2', actorId: 'u1', subjectId: 'r1' }, new Date(now - 40 * 86400000)),
  makeEvent('partner_click', { id: '3', partnerId: 'shop-1', action: 'directions' }, new Date(now)),
  makeEvent('partner_qr_scan', { id: '4', partnerId: 'shop-1' }, new Date(now)),
  makeEvent('unknown', { id: '5' }, new Date(now)),
].filter(Boolean);
const summary = summarize(events, now);
assert.strictEqual(summary.total.registration, 1);
assert.strictEqual(summary.periods[30].recipe_opened, 0);
assert.strictEqual(summary.periods[60].recipe_opened, 1);
assert.strictEqual(summary.partners[0].hidden, true);
assert.strictEqual(summary.partners[0].periods[30].partner_click, 1);
assert.deepStrictEqual(summary.manualCities, [{ city: 'Lille', events: 1 }]);
assert.strictEqual(JSON.stringify(summary).includes('latitude'), false);
assert.strictEqual(isAutomatedUserAgent('Mozilla/5.0 HeadlessChrome/120'), true);
assert.strictEqual(isAutomatedUserAgent('Googlebot/2.1'), true);
assert.strictEqual(isAutomatedUserAgent('Mozilla/5.0 (Linux; Android 14; CUBOT NOTE 50) Chrome/120 Mobile'), false);
assert.strictEqual(isLocalOrigin('http://127.0.0.1:8899'), true);
assert.strictEqual(isLocalOrigin('https://chef-compass.fr'), false);
console.log('audience.test.js OK');
