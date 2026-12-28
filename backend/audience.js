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
const MEANINGFUL_ACTIONS = ['recipe_opened', 'recipe_published', 'favorite_added', 'recipe_shared', 'discussion_opened', 'message_sent'];
// Robots et navigateurs de test : leur visite ne doit pas gonfler
// les chiffres. Le User-Agent est seulement lu, jamais enregistré.
const AUTOMATED_UA = /(googlebot|bingbot|duckduckbot|applebot|yandex(bot|images)|baiduspider|facebookexternalhit|meta-externalagent|twitterbot|linkedinbot|slackbot|discordbot|telegrambot|whatsapp|semrushbot|ahrefsbot|mj12bot|dotbot|petalbot|headlesschrome|headless|playwright|puppeteer|selenium|webdriver|phantomjs|lighthouse|pagespeed|gtmetrix|pingdom|uptimerobot|statuscake|datadog|newrelic|sentry|crawler|crawl|spider|scraper|scrapy|mechanize|curl\/|wget|python-requests|python-urllib|go-http-client|okhttp|axios|node-fetch|postman|insomnia|libwww|httpclient|zgrab|masscan|nmap|checker|scanner|monitor|preview|\bbot\b|\bbot\/)/i;
function isAutomatedUserAgent(value) {
  return AUTOMATED_UA.test(String(value || ''));
}
function isLocalOrigin(value) {
  try {
    const host = new URL(String(value || '')).hostname.toLowerCase();
    return host === 'localhost' || host === '127.0.0.1' || host === '::1';
  } catch { return false; }
}

function classifyAudienceClient(input = {}) {
  const ua = String(input.userAgent || '').trim();
  if (isLocalOrigin(input.origin)) return { classification: 'robot', reason: 'local-test' };
  if (ua && isAutomatedUserAgent(ua)) return { classification: 'robot', reason: 'known-automation' };
  if (!ua || ua.length < 12) return { classification: 'suspect', reason: 'missing-user-agent' };
  const browserLike = /mozilla\//i.test(ua) && /(applewebkit|gecko|chrome|safari|firefox|edg\/|opr\/|samsungbrowser)/i.test(ua);
  if (!browserLike) return { classification: 'suspect', reason: 'non-browser-client' };
  if (input.authenticated) return { classification: 'human', reason: 'authenticated-browser' };
  const browserHeaders = Boolean(input.acceptLanguage || input.secFetchSite);
  if (!input.allowedOrigin || !browserHeaders) return { classification: 'suspect', reason: 'missing-browser-signals' };
  return { classification: 'human', reason: 'browser-signals' };
}
// Garde mémoire courte : aucune IP, aucun User-Agent conservés.
// La clé reçue est déjà un acteur ou une empreinte éphémère hachée.
function createAudienceGuard() {
  const seen = new Map();
  const bursts = new Map();
  const windows = { recipe_opened: 30 * 60000, recipe_shared: 2 * 60000 };
  function check(input = {}, now = Date.now()) {
    if (input.classification === 'robot') return { action: 'reject', reason: input.reason || 'robot' };
    const key = String(input.key || 'anonymous');
    const burst = (bursts.get(key) || []).filter((time) => now - time < 60000);
    burst.push(now); bursts.set(key, burst);
    if (burst.length > 30) return { action: 'quarantine', reason: 'burst' };
    if (input.classification === 'suspect') return { action: 'quarantine', reason: input.reason || 'suspect' };
    const windowMs = windows[input.type] || 2 * 60000;
    const dedupKey = [key, input.type, input.subjectId || '', input.partnerId || '', input.source || ''].join('|');
    const last = seen.get(dedupKey) || 0;
    if (now - last < windowMs) return { action: 'duplicate', reason: 'short-window' };
    seen.set(dedupKey, now);
    if (seen.size > 5000) for (const [k, time] of seen) if (now - time > 30 * 60000) seen.delete(k);
    return { action: 'count', reason: 'human-probable' };
  }
  check.reset = () => { seen.clear(); bursts.clear(); };
  return check;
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
  if (['human', 'suspect'].includes(input.classification)) data.classification = input.classification;
  if (input.quarantined === true) data.quarantined = true;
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
  return Boolean(user) && (user.role === 'admin' || user.role === 'moderator' || user.isTestProfile === true);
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
const DAY = 86400000;
const parisDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' });
function distinctActors(events) {
  return new Set(events.map((e) => String(e.actorId || '')).filter(Boolean)).size;
}
function indicators(clean, now) {
  const at = (e) => Date.parse(e.createdAt);
  const within = (days, list = clean) => list.filter((e) => now - at(e) <= days * DAY);
  const meaningful = clean.filter((e) => MEANINGFUL_ACTIONS.includes(e.type) && e.actorId);
  const growth = { cumulativePeriods: true, periods: {} };
  const publishers = {};
  const engagement = { periods: {} };
  for (const days of [30, 60, 90]) {
    const period = within(days);
    growth.periods[days] = {
      newMembers: distinctActors(period.filter((e) => e.type === 'registration')),
      approvedProfiles: distinctActors(period.filter((e) => e.type === 'profile_approved')),
    };
    publishers[days] = distinctActors(period.filter((e) => e.type === 'recipe_published'));
    const views = period.filter((e) => e.type === 'recipe_opened');
    engagement.periods[days] = {
      recipeViews: views.length,
      distinctMembersViewed: distinctActors(views),
      anonymousRecipeViews: views.filter((e) => !e.actorId).length,
      favorites: period.filter((e) => e.type === 'favorite_added').length,
      shares: period.filter((e) => e.type === 'recipe_shared').length,
      discussions: period.filter((e) => e.type === 'discussion_opened').length,
      messages: period.filter((e) => e.type === 'message_sent').length,
    };
  }
  const byActor = new Map();
  for (const event of meaningful) {
    const id = String(event.actorId);
    if (!byActor.has(id)) byActor.set(id, []);
    byActor.get(id).push(at(event));
  }
  let cohort = 0;
  let returned = 0;
  for (const times of byActor.values()) {
    times.sort((a, b) => a - b);
    const first = times[0];
    if (first > now - 7 * DAY) continue;
    cohort++;
    const firstDay = parisDay.format(new Date(first));
    if (times.some((time) => time > first && time <= first + 30 * DAY && parisDay.format(new Date(time)) !== firstDay)) returned++;
  }
  engagement.returnRate = {
    percent: cohort ? Math.round((returned / cohort) * 1000) / 10 : null,
    returned, cohort, measurable: cohort > 0,
  };
  return {
    growth,
    activity: {
      weeklyActiveMembers: distinctActors(within(7, meaningful)),
      monthlyActiveMembers: distinctActors(within(30, meaningful)),
      publishers,
    },
    engagement,
  };
}
function summarize(events, now = Date.now(), excludedActorIds = [], excludedSubjectIds = []) {
  const actors = new Set((excludedActorIds || []).map(String));
  const subjects = new Set((excludedSubjectIds || []).map(String));
  const clean = (Array.isArray(events) ? events : []).filter((e) => EVENT_TYPES.includes(e?.type)
    && e.data?.excluded !== true && e.data?.quarantined !== true
    && Number.isFinite(Date.parse(e.createdAt)) && Date.parse(e.createdAt) <= now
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
    total: countTypes(clean), periods, indicators: indicators(clean, now),
    partners: Object.values(partners).sort((a, b) => a.partnerId.localeCompare(b.partnerId)),
    manualCities: Object.entries(cities).map(([city, events]) => ({ city, events })).sort((a, b) => b.events - a.events),
    quality: { quarantinedEvents: (Array.isArray(events) ? events : []).filter((e) => e?.data?.quarantined === true).length },
    partnerVisibility: 'hidden-until-agreement',
  };
}
module.exports = { EVENT_TYPES, CLIENT_EVENT_TYPES, PARTNER_ACTIONS, MEANINGFUL_ACTIONS, cleanId, cleanManualCity, isAutomatedUserAgent, isLocalOrigin, classifyAudienceClient, createAudienceGuard, makeEvent, summarize
, isExcludedUser, markExcluded };