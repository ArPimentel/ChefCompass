// Mesure d'audience simple : une ligne par action utile.
// Aucune adresse IP, aucune coordonnée, aucun texte de discussion.
const EVENT_TYPES = [
  'registration', 'profile_approved', 'recipe_published', 'recipe_opened',
  'favorite_added', 'recipe_shared', 'discussion_opened', 'message_sent',
  'partner_profile_viewed', 'where_to_find_viewed', 'partner_click',
  'partner_qr_scan', 'partner_promo_used',
];
const CLIENT_EVENT_TYPES = [
  'recipe_opened', 'recipe_shared', 'partner_profile_viewed',
  'where_to_find_viewed', 'partner_click', 'partner_qr_scan', 'partner_promo_used',
];
const PARTNER_ACTIONS = ['directions', 'call', 'website', 'booking'];
// Robots et navigateurs de test : leur visite ne doit pas gonfler
// les chiffres. Le User-Agent est seulement lu, jamais enregistré.
const AUTOMATED_UA = /(googlebot|bingbot|duckduckbot|applebot|yandexbot|baiduspider|facebookexternalhit|meta-externalagent|twitterbot|linkedinbot|slackbot|discordbot|telegrambot|whatsapp|semrushbot|ahrefsbot|mj12bot|dotbot|petalbot|headlesschrome|playwright|puppeteer|selenium|webdriver|lighthouse|pagespeed|crawler|spider)/i;
function isAutomatedUserAgent(value) {
  return AUTOMATED_UA.test(String(value || ''));
}
function isLocalOrigin(value) {
  try {
    const host = new URL(String(value || '')).hostname.toLowerCase();
    return host === 'localhost' || host === '127.0.0.1' || host === '::1';
  } catch { return false; }
}

function cleanId(value) {
  const text = String(value || '').trim().slice(0, 80);
  return /^[A-Za-z0-9._:-]+$/.test(text) ? text : '';
}
function cleanManualCity(value) {
  return String(value || '').trim().replace(/\s+/g, ' ').slice(0, 60);
}
function makeEvent(type, input = {}, now = new Date()) {
  if (!EVENT_TYPES.includes(type)) return null;
  const data = {};
  if (type === 'partner_click' && PARTNER_ACTIONS.includes(input.action)) data.action = input.action;
  if (input.manualCity) data.manualCity = cleanManualCity(input.manualCity);
  if (input.source) data.source = cleanId(input.source);
  return {
    id: input.id || '',
    type,
    actorId: cleanId(input.actorId) || null,
    subjectId: cleanId(input.subjectId) || null,
    partnerId: cleanId(input.partnerId) || null,
    data,
    createdAt: now.toISOString(),
  };
}
function countTypes(events) {
  const counts = {};
  for (const type of EVENT_TYPES) counts[type] = 0;
  for (const event of events) if (counts[event.type] !== undefined) counts[event.type]++;
  return counts;
}
function isExcludedUser(user) {
  return Boolean(user) && (user.role === 'admin' || user.isTestProfile === true);
}
function markExcluded(events, actorId, subjectIds = []) {
  const subjects = new Set((subjectIds || []).map(String));
  let changed = 0;
  for (const event of Array.isArray(events) ? events : []) {
    if (String(event.actorId || '') !== String(actorId || '') && !subjects.has(String(event.subjectId || ''))) continue;
    event.data = { ...(event.data || {}), excluded: true };
    changed++;
  }
  return changed;
}
function summarize(events, now = Date.now(), excludedActorIds = [], excludedSubjectIds = []) {
  const actors = new Set((excludedActorIds || []).map(String));
  const subjects = new Set((excludedSubjectIds || []).map(String));
  const clean = (Array.isArray(events) ? events : []).filter((e) => EVENT_TYPES.includes(e?.type)
    && e.data?.excluded !== true
    && !actors.has(String(e.actorId || ''))
    && !subjects.has(String(e.subjectId || '')));
  const periods = {};
  for (const days of [30, 60, 90]) {
    periods[days] = countTypes(clean.filter((e) => now - Date.parse(e.createdAt) <= days * 86400000));
  }
  const partners = {};
  for (const event of clean) {
    if (!event.partnerId) continue;
    if (!partners[event.partnerId]) partners[event.partnerId] = { partnerId: event.partnerId, hidden: true, periods: {} };
    for (const days of [30, 60, 90]) {
      if (!partners[event.partnerId].periods[days]) partners[event.partnerId].periods[days] = countTypes([]);
      if (now - Date.parse(event.createdAt) <= days * 86400000) partners[event.partnerId].periods[days][event.type]++;
    }
  }
  const cities = {};
  for (const event of clean) {
    const city = cleanManualCity(event.data?.manualCity);
    if (city) cities[city] = (cities[city] || 0) + 1;
  }
  return {
    total: countTypes(clean), periods,
    partners: Object.values(partners).sort((a, b) => a.partnerId.localeCompare(b.partnerId)),
    manualCities: Object.entries(cities).map(([city, events]) => ({ city, events })).sort((a, b) => b.events - a.events),
    partnerVisibility: 'hidden-until-agreement',
  };
}
module.exports = { EVENT_TYPES, CLIENT_EVENT_TYPES, PARTNER_ACTIONS, cleanId, cleanManualCity, makeEvent, summarize, isExcludedUser, markExcluded };
module.exports = { EVENT_TYPES, CLIENT_EVENT_TYPES, PARTNER_ACTIONS, cleanId, cleanManualCity, isAutomatedUserAgent, isLocalOrigin, makeEvent, summarize 
, isExcludedUser, markExcluded };