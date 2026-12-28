const assert = require('assert');
const { makeEvent, summarize, isExcludedUser, markExcluded } = require('./audience');
const { isAutomatedUserAgent, isLocalOrigin, classifyAudienceClient, createAudienceGuard } = require('./audience');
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
assert.strictEqual(isExcludedUser({ role: 'admin' }), true);
assert.strictEqual(isExcludedUser({ role: 'user', isTestProfile: true }), true);
assert.strictEqual(isExcludedUser({ role: 'user' }), false);
const mixed = [
  makeEvent('registration', { id: '10', actorId: 'real' }, new Date(now)),
  makeEvent('registration', { id: '11', actorId: 'test' }, new Date(now)),
  makeEvent('recipe_opened', { id: '12', actorId: 'real', subjectId: 'test-recipe' }, new Date(now)),
  makeEvent('message_sent', { id: '13', actorId: 'real', subjectId: 'real-conversation' }, new Date(now)),
];
assert.strictEqual(markExcluded(mixed, 'test', ['test-recipe']), 2);
const filtered = summarize(mixed, now, ['admin'], ['admin-recipe']);
assert.strictEqual(filtered.total.registration, 1);
assert.strictEqual(filtered.total.recipe_opened, 0);
assert.strictEqual(filtered.total.message_sent, 1);
assert.strictEqual(summarize(mixed, now, ['real']).total.message_sent, 0);
assert.strictEqual(isAutomatedUserAgent('Mozilla/5.0 HeadlessChrome/120'), true);
assert.strictEqual(isAutomatedUserAgent('Googlebot/2.1'), true);
assert.strictEqual(isAutomatedUserAgent('Mozilla/5.0 (Linux; Android 14; CUBOT NOTE 50) Chrome/120 Mobile'), false);
assert.strictEqual(isLocalOrigin('http://127.0.0.1:8899'), true);
assert.strictEqual(isLocalOrigin('https://chef-compass.fr'), false);
console.log('audience.test.js OK');
// Indicateurs : actions significatives seulement, membres distincts.
const day = 86400000;
const indicatorEvents = [
  makeEvent('registration', { actorId: 'new1' }, new Date(now - 2 * day)),
  makeEvent('registration', { actorId: 'new1' }, new Date(now - day)),
  makeEvent('profile_approved', { actorId: 'new1' }, new Date(now - day)),
  makeEvent('recipe_opened', { actorId: 'u1', subjectId: 'r1' }, new Date(now - 20 * day)),
  makeEvent('favorite_added', { actorId: 'u1', subjectId: 'r1' }, new Date(now - 19 * day)),
  makeEvent('recipe_opened', { actorId: 'u2', subjectId: 'r1' }, new Date(now - 20 * day)),
  makeEvent('recipe_opened', { subjectId: 'r1' }, new Date(now - day)),
  makeEvent('recipe_opened', { actorId: 'u3', subjectId: 'r2' }, new Date(now - 2 * day)),
  makeEvent('recipe_published', { actorId: 'u3', subjectId: 'r3' }, new Date(now - day)),
  makeEvent('recipe_published', { actorId: 'u3', subjectId: 'r4' }, new Date(now)),
  makeEvent('registration', { actorId: 'only-registration' }, new Date(now - day)),
  makeEvent('recipe_opened', { actorId: 'future', subjectId: 'r1' }, new Date(now + day)),
];
const ind = summarize(indicatorEvents, now).indicators;
assert.strictEqual(ind.growth.periods[30].newMembers, 2);
assert.strictEqual(ind.growth.periods[30].approvedProfiles, 1);
assert.strictEqual(ind.activity.weeklyActiveMembers, 1);
assert.strictEqual(ind.activity.monthlyActiveMembers, 3);
assert.strictEqual(ind.activity.publishers[30], 1);
assert.strictEqual(ind.engagement.periods[30].recipeViews, 4);
assert.strictEqual(ind.engagement.periods[30].distinctMembersViewed, 3);
assert.strictEqual(ind.engagement.periods[30].anonymousRecipeViews, 1);
assert.deepStrictEqual(ind.engagement.returnRate, { percent: 50, returned: 1, cohort: 2, measurable: true });
assert.deepStrictEqual(summarize([], now).indicators.engagement.returnRate, { percent: null, returned: 0, cohort: 0, measurable: false });

// Anti-robots : humain probable, robot rejeté, suspect en quarantaine.
const browserUa = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36';
assert.strictEqual(classifyAudienceClient({ userAgent: browserUa, origin: 'https://chef-compass.fr', acceptLanguage: 'fr', allowedOrigin: true }).classification, 'human');
assert.strictEqual(classifyAudienceClient({ userAgent: 'Googlebot/2.1', origin: 'https://chef-compass.fr', allowedOrigin: true }).classification, 'robot');
assert.strictEqual(classifyAudienceClient({ userAgent: 'curl/8.0', origin: 'https://chef-compass.fr', allowedOrigin: true }).classification, 'robot');
assert.strictEqual(classifyAudienceClient({ userAgent: browserUa, origin: 'http://localhost:4200', allowedOrigin: true }).classification, 'robot');
assert.strictEqual(classifyAudienceClient({ userAgent: '', origin: 'https://chef-compass.fr', allowedOrigin: true }).classification, 'suspect');
assert.strictEqual(classifyAudienceClient({ userAgent: browserUa }).classification, 'suspect');
assert.strictEqual(isExcludedUser({ role: 'moderator' }), true);
const guard = createAudienceGuard();
assert.strictEqual(guard({ key: 'm1', type: 'recipe_opened', subjectId: 'r1', classification: 'human' }, now).action, 'count');
assert.strictEqual(guard({ key: 'm1', type: 'recipe_opened', subjectId: 'r1', classification: 'human' }, now + 1000).action, 'duplicate');
assert.strictEqual(guard({ key: 'm1', type: 'recipe_opened', subjectId: 'r1', classification: 'human' }, now + 31 * 60000).action, 'count');
assert.strictEqual(guard({ key: 'bot', type: 'recipe_opened', subjectId: 'r1', classification: 'robot' }, now).action, 'reject');
assert.strictEqual(guard({ key: 'suspect', type: 'recipe_opened', subjectId: 'r1', classification: 'suspect' }, now).action, 'quarantine');
const burstGuard = createAudienceGuard();
let burstAction = '';
for (let i = 0; i < 31; i++) burstAction = burstGuard({ key: 'burst', type: 'recipe_opened', subjectId: 'r' + i, classification: 'human' }, now + i).action;
assert.strictEqual(burstAction, 'quarantine');
const quarantined = summarize([makeEvent('recipe_opened', { actorId: 'u9', subjectId: 'r9', classification: 'suspect', quarantined: true }, new Date(now))], now);
assert.strictEqual(quarantined.total.recipe_opened, 0);
assert.strictEqual(quarantined.quality.quarantinedEvents, 1);
