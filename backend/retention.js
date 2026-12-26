'use strict';

// Rétention historique modération/suppressions validée par Arturo :
// données personnelles anonymisées après 30 jours, historique purgé
// après 6 mois calendaires. Aucun compte actif n'est touché ici.
const crypto = require('crypto');

const DAY_MS = 24 * 60 * 60 * 1000;
const ANONYMIZE_AFTER_MS = 30 * DAY_MS;
const REQUEST_TTL_MS = 60 * 60 * 1000;

function timeOf(value) {
  const time = Date.parse(value || '');
  return Number.isFinite(time) ? time : null;
}

function addMonths(time, months) {
  const date = new Date(time);
  const day = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  date.setUTCDate(Math.min(day, lastDay));
  return date.getTime();
}

function auditTime(entry, actions) {
  const audit = Array.isArray(entry.audit) ? entry.audit : [];
  const found = [...audit].reverse().find((item) => actions.includes(item.action));
  return found ? timeOf(found.at) : null;
}

function historyEventTime(entry) {
  return timeOf(entry.deletedAt)
    || auditTime(entry, ['deleted', 'executed-direct-test-profile'])
    || timeOf(entry.cancelledAt)
    || auditTime(entry, ['cancelled'])
    || timeOf(entry.expiredAt)
    || auditTime(entry, ['expired'])
    || timeOf(entry.requestedAt)
    || timeOf(entry.createdAt);
}

function requestEventTime(request) {
  return timeOf(request.usedAt)
    || timeOf(request.cancelledAt)
    || auditTime(request, ['confirmed', 'cancelled', 'expired'])
    || timeOf(request.createdAt);
}

function cleanAudit(audit) {
  if (!Array.isArray(audit)) return audit;
  return audit.map((item) => {
    const { by, userId, email, name, ...rest } = item || {};
    return {
      ...rest,
      byRole: item.byRole || (by === 'system' ? 'system' : 'admin'),
    };
  });
}

function anonymizeHistoryEntry(entry, now = Date.now(), actorRole = 'system') {
  if (!entry || typeof entry !== 'object') return false;
  const before = JSON.stringify(entry);
  const oldUserId = entry.userId ? String(entry.userId) : '';
  const oldRequestId = entry.requestId ? String(entry.requestId) : '';

  entry.name = 'Profil supprimé';
  entry.email = null;
  entry.photo = null;
  entry.bio = null;
  entry.actorRole = entry.actorRole || entry.requestedByRole || 'admin';
  for (const key of [
    'firstName', 'lastName', 'avatar', 'emailHash', 'userId', 'requestedBy',
    'requestedByRole', 'requestId', 'targetEmail', 'targetName',
    'targetFirstName', 'sessionId', 'token', 'tokenHash', 'ip',
    'userAgent', 'deviceHints', 'location',
  ]) delete entry[key];

  if (!entry.id || (oldUserId && String(entry.id).includes(oldUserId)) || (oldRequestId && String(entry.id).includes(oldRequestId))) {
    entry.id = 'profil-supprime-' + crypto.randomBytes(8).toString('hex');
  }
  entry.audit = cleanAudit(entry.audit);
  if (!entry.anonymizedAt) {
    entry.anonymizedAt = new Date(now).toISOString();
    entry.audit = [...(entry.audit || []), { action: 'anonymized', byRole: actorRole, at: entry.anonymizedAt }];
  }
  return JSON.stringify(entry) !== before;
}

function anonymizeDeletionRequest(request, now = Date.now()) {
  if (!request || typeof request !== 'object') return false;
  const before = JSON.stringify(request);
  request.actorRole = request.actorRole || 'admin';
  request.tokenHash = null;
  request.idempotencyKey = null;
  delete request.requestedBy;
  request.audit = cleanAudit(request.audit);
  request.items = (Array.isArray(request.items) ? request.items : []).map((item) => {
    const clean = { ...item };
    delete clean.targetEmail;
    delete clean.targetName;
    delete clean.targetFirstName;
    if (clean.type === 'user' || clean.type === 'photo') {
      clean.id = null;
      clean.label = 'Profil supprimé';
    } else if (clean.type === 'review') clean.label = 'commentaire de Profil supprimé';
    else if (clean.type === 'message') clean.label = 'message de Profil supprimé';
    return clean;
  });
  if (!request.anonymizedAt) request.anonymizedAt = new Date(now).toISOString();
  return JSON.stringify(request) !== before;
}

function cleanupRetention(state, now = Date.now()) {
  const result = { anonymized: 0, purged: 0, requestsAnonymized: 0, requestsPurged: 0, expired: 0, changed: false };
  const history = Array.isArray(state.deletionHistory) ? state.deletionHistory : [];
  const requests = Array.isArray(state.deletionRequests) ? state.deletionRequests : [];

  for (const entry of history) {
    const requestedAt = timeOf(entry.requestedAt);
    if (entry.status === 'requested' && requestedAt !== null && requestedAt + REQUEST_TTL_MS <= now) {
      entry.status = 'expired';
      entry.expiredAt = new Date(now).toISOString();
      entry.audit = [...(entry.audit || []), { action: 'expired', byRole: 'system', at: entry.expiredAt }];
      result.expired++;
      result.changed = true;
    }
  }
  for (const request of requests) {
    const createdAt = timeOf(request.createdAt);
    if ((!request.status || request.status === 'requested') && !request.usedAt && createdAt !== null && createdAt + REQUEST_TTL_MS <= now) {
      request.status = 'expired';
      request.tokenHash = null;
      request.expiredAt = new Date(now).toISOString();
      request.audit = [...(request.audit || []), { action: 'expired', byRole: 'system', at: request.expiredAt }];
      result.expired++;
      result.changed = true;
    }
  }

  for (let i = history.length - 1; i >= 0; i--) {
    const eventTime = historyEventTime(history[i]);
    if (eventTime === null) continue;
    if (addMonths(eventTime, 6) <= now) {
      history.splice(i, 1);
      result.purged++;
      result.changed = true;
    } else if (eventTime + ANONYMIZE_AFTER_MS <= now && anonymizeHistoryEntry(history[i], now)) {
      result.anonymized++;
      result.changed = true;
    }
  }

  for (let i = requests.length - 1; i >= 0; i--) {
    const eventTime = requestEventTime(requests[i]);
    if (eventTime === null) continue;
    if (addMonths(eventTime, 6) <= now) {
      requests.splice(i, 1);
      result.requestsPurged++;
      result.changed = true;
    } else if (eventTime + ANONYMIZE_AFTER_MS <= now && anonymizeDeletionRequest(requests[i], now)) {
      result.requestsAnonymized++;
      result.changed = true;
    }
  }

  return result;
}

module.exports = {
  ANONYMIZE_AFTER_MS,
  addMonths,
  anonymizeDeletionRequest,
  anonymizeHistoryEntry,
  cleanupRetention,
  historyEventTime,
};
