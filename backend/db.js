// Persistance Chefs’ Compass — PostgreSQL (Neon) via DATABASE_URL, 0 € strict.
// - DATABASE_URL présente et joignable : schéma créé/migré de façon idempotente
//   au démarrage, état chargé depuis la base, chaque mutation persistée.
// - DATABASE_URL absente, driver pg manquant ou base injoignable : fallback
//   mémoire honnête (mode 'memory', visible dans /health et /auth/config),
//   aucune donnée inventée, le serveur démarre quand même.
// Aucune donnée existante n'est migrée : la base démarre vide, les recettes
// de référence (seed) restent en mémoire et ne sont écrites que si un admin
// les modifie (override) ou les supprime (tombstone).
const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS cc_users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL DEFAULT 'user',
  moderation_status TEXT NOT NULL DEFAULT 'pending',
  data JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS cc_recipes (
  id TEXT PRIMARY KEY,
  owner_id TEXT,
  moderation_status TEXT NOT NULL DEFAULT 'pending',
  reference BOOLEAN NOT NULL DEFAULT false,
  data JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS cc_recipes_owner_idx ON cc_recipes (owner_id);
CREATE TABLE IF NOT EXISTS cc_favorites (
  user_id TEXT NOT NULL,
  recipe_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, recipe_id)
);
CREATE TABLE IF NOT EXISTS cc_reviews (
  id TEXT PRIMARY KEY,
  recipe_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  data JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS cc_reviews_recipe_idx ON cc_reviews (recipe_id);
CREATE TABLE IF NOT EXISTS cc_conversations (
  id TEXT PRIMARY KEY,
  from_id TEXT NOT NULL,
  to_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  data JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS cc_conversations_parties_idx ON cc_conversations (from_id, to_id);
CREATE TABLE IF NOT EXISTS cc_messages (
  id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL,
  sender_id TEXT NOT NULL,
  recipient_id TEXT NOT NULL,
  data JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS cc_messages_conversation_idx ON cc_messages (conversation_id, created_at);
CREATE INDEX IF NOT EXISTS cc_messages_recipient_idx ON cc_messages (recipient_id, created_at DESC);
CREATE TABLE IF NOT EXISTS cc_moderation_queue (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  owner_id TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  data JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS cc_moderation_queue_status_idx ON cc_moderation_queue (status);
CREATE TABLE IF NOT EXISTS cc_notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  type TEXT NOT NULL,
  is_read BOOLEAN NOT NULL DEFAULT false,
  data JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS cc_notifications_user_idx ON cc_notifications (user_id, created_at DESC);
CREATE TABLE IF NOT EXISTS cc_recipe_translations (
  id TEXT PRIMARY KEY,
  recipe_id TEXT NOT NULL,
  target_lang TEXT NOT NULL,
  data JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (recipe_id, target_lang)
);
CREATE INDEX IF NOT EXISTS cc_recipe_translations_recipe_idx ON cc_recipe_translations (recipe_id);
CREATE TABLE IF NOT EXISTS cc_settings (
  key TEXT PRIMARY KEY,
  data JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS cc_deleted_seed_recipes (
  id TEXT PRIMARY KEY,
  deleted_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS cc_audience_events (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  actor_id TEXT,
  subject_id TEXT,
  partner_id TEXT,
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS cc_audience_events_created_idx ON cc_audience_events (created_at DESC);
CREATE INDEX IF NOT EXISTS cc_audience_events_partner_idx ON cc_audience_events (partner_id, created_at DESC);
`;

// Ne jamais laisser fuiter l'URL de connexion (elle contient le mot de passe)
// dans les logs ou les réponses.
function sanitizeError(error, databaseUrl) {
  let message = String((error && error.message) || error || 'unknown-error');
  if (databaseUrl) message = message.split(databaseUrl).join('[DATABASE_URL]');
  message = message.replace(/postgres(?:ql)?:\/\/[^\s'"]+/gi, '[DATABASE_URL]');
  return message.slice(0, 300);
}

function sslConfig(databaseUrl) {
  if (/sslmode=disable/i.test(databaseUrl)) return false;
  if (/@(localhost|127\.0\.0\.1)[:/]/i.test(databaseUrl)) return false;
  // Neon exige TLS. rejectUnauthorized:false = chiffrement TLS sans épinglage
  // de certificat (pratique courante avec l'endpoint poolé Neon/Render).
  return { rejectUnauthorized: false };
}

function createStore(state, env = process.env) {
  const store = {
    mode: 'memory', // 'postgres' une fois la base joignable et chargée
    lastError: null,
    pool: null,

    async init() {
      if (!env.DATABASE_URL) return store; // fallback mémoire assumé
      let Pool;
      try {
        ({ Pool } = require('pg'));
      } catch {
        store.lastError = 'pg-driver-missing';
        console.warn('[db] DATABASE_URL présente mais driver pg absent, fallback mémoire');
        return store;
      }
      try {
        store.pool = new Pool({
          connectionString: env.DATABASE_URL,
          max: 5,
          connectionTimeoutMillis: 5000,
          idleTimeoutMillis: 30000,
          ssl: sslConfig(env.DATABASE_URL),
        });
        store.pool.on('error', (error) => {
          store.lastError = sanitizeError(error, env.DATABASE_URL);
          console.warn('[db] erreur pool PostgreSQL:', store.lastError);
        });
        await store.pool.query(SCHEMA_SQL);
        await load();
        store.mode = 'postgres';
        console.log('[db] PostgreSQL connecté, persistance active');
      } catch (error) {
        store.lastError = sanitizeError(error, env.DATABASE_URL);
        console.warn('[db] DATABASE_URL présente mais base injoignable, fallback mémoire:', store.lastError);
        if (store.pool) { try { await store.pool.end(); } catch { /* déjà fermé */ } }
        store.pool = null;
        store.mode = 'memory';
      }
      return store;
    },

    saveUser(user) {
      return run('user',
        `INSERT INTO cc_users (id, email, role, moderation_status, data, updated_at)
         VALUES ($1, $2, $3, $4, $5::jsonb, now())
         ON CONFLICT (id) DO UPDATE SET email = EXCLUDED.email, role = EXCLUDED.role,
           moderation_status = EXCLUDED.moderation_status, data = EXCLUDED.data, updated_at = now()`,
        [user.id, user.email, user.role || 'user', user.moderationStatus || 'pending', JSON.stringify(user)]);
    },

    saveRecipe(recipe) {
      return run('recipe',
        `INSERT INTO cc_recipes (id, owner_id, moderation_status, reference, data, updated_at)
         VALUES ($1, $2, $3, $4, $5::jsonb, now())
         ON CONFLICT (id) DO UPDATE SET owner_id = EXCLUDED.owner_id,
           moderation_status = EXCLUDED.moderation_status, reference = EXCLUDED.reference,
           data = EXCLUDED.data, updated_at = now()`,
        [String(recipe.id), recipe.ownerId || null, recipe.moderationStatus || 'pending',
         recipe.reference === true, JSON.stringify(recipe)]);
    },

    /* Lot admin : une seule transaction Neon, rollback complet si une
       recette échoue. En mémoire, l'appelant ne remplace l'état qu'après
       succès, donc aucun changement partiel non plus. */
    async saveRecipes(list) {
      if (!list.length) return true;
      if (store.mode !== 'postgres' || !store.pool) return true;
      let client;
      try {
        client = await store.pool.connect();
        await client.query('BEGIN');
        for (const recipe of list) {
          await client.query(
            `INSERT INTO cc_recipes (id, owner_id, moderation_status, reference, data, updated_at)
             VALUES ($1, $2, $3, $4, $5::jsonb, now())
             ON CONFLICT (id) DO UPDATE SET owner_id = EXCLUDED.owner_id,
               moderation_status = EXCLUDED.moderation_status, reference = EXCLUDED.reference,
               data = EXCLUDED.data, updated_at = now()`,
            [String(recipe.id), recipe.ownerId || null, recipe.moderationStatus || 'pending',
             recipe.reference === true, JSON.stringify(recipe)]);
        }
        await client.query('COMMIT');
        return true;
      } catch (error) {
        if (client) { try { await client.query('ROLLBACK'); } catch { /* connexion perdue */ } }
        store.lastError = sanitizeError(error, env.DATABASE_URL);
        console.warn('[db] échec saveRecipes, rollback:', store.lastError);
        return false;
      } finally {
        if (client) client.release();
      }
    },

    async deleteRecipe(recipe) {
      if (!recipe) return false;
      const removed = await run('recipe-delete', 'DELETE FROM cc_recipes WHERE id = $1', [String(recipe.id)]);
      if (recipe.reference) {
        state.deletedSeedIds.add(String(recipe.id));
        await run('seed-tombstone',
          'INSERT INTO cc_deleted_seed_recipes (id) VALUES ($1) ON CONFLICT (id) DO NOTHING',
          [String(recipe.id)]);
      }
      return removed;
    },

    async saveFavorites(userId, recipeIds) {
      if (store.mode !== 'postgres' || !store.pool) return false;
      let client;
      try {
        client = await store.pool.connect();
        await client.query('BEGIN');
        await client.query('DELETE FROM cc_favorites WHERE user_id = $1', [userId]);
        for (const recipeId of recipeIds) {
          await client.query(
            'INSERT INTO cc_favorites (user_id, recipe_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
            [userId, String(recipeId)]);
        }
        await client.query('COMMIT');
        return true;
      } catch (error) {
        if (client) { try { await client.query('ROLLBACK'); } catch { /* rien à annuler */ } }
        store.lastError = sanitizeError(error, env.DATABASE_URL);
        console.warn('[db] écriture échouée (favorites), donnée gardée en mémoire:', store.lastError);
        return false;
      } finally {
        if (client) client.release();
      }
    },

    saveReview(review) {
      return run('review',
        `INSERT INTO cc_reviews (id, recipe_id, user_id, data, updated_at)
         VALUES ($1, $2, $3, $4::jsonb, now())
         ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = now()`,
        [review.id, String(review.recipeId), review.userId, JSON.stringify(review)]);
    },

    deleteReview(review) {
      if (!review) return Promise.resolve(false);
      return run('review-delete', 'DELETE FROM cc_reviews WHERE id = $1', [review.id]);
    },

    saveConversation(conversation) {
      return run('conversation',
        `INSERT INTO cc_conversations (id, from_id, to_id, status, data, updated_at)
         VALUES ($1, $2, $3, $4, $5::jsonb, now())
         ON CONFLICT (id) DO UPDATE SET status = EXCLUDED.status, data = EXCLUDED.data, updated_at = now()`,
        [conversation.id, conversation.from, conversation.to, conversation.status || 'pending',
         JSON.stringify(conversation)]);
    },

    saveMessage(message) {
      return run('message',
        `INSERT INTO cc_messages (id, conversation_id, sender_id, recipient_id, data, updated_at)
         VALUES ($1, $2, $3, $4, $5::jsonb, now())
         ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = now()`,
        [message.id, message.conversationId, message.senderId, message.recipientId, JSON.stringify(message)]);
    },

    deleteMessage(id) {
      return run('message-delete', 'DELETE FROM cc_messages WHERE id = $1', [id]);
    },

    deleteMessagesForConversation(conversationId) {
      return run('messages-conversation-delete', 'DELETE FROM cc_messages WHERE conversation_id = $1', [conversationId]);
    },

    deleteConversation(id) {
      return run('conversation-delete-one', 'DELETE FROM cc_conversations WHERE id = $1', [id]);
    },

    deleteConversationsBetween(a, b) {
      return run('conversation-delete',
        'DELETE FROM cc_conversations WHERE (from_id = $1 AND to_id = $2) OR (from_id = $2 AND to_id = $1)',
        [a, b]);
    },

    // Suppression de compte : efface toutes les lignes liées à l'utilisateur.
    // Les recettes anonymisées sont réécrites par l'appelant (saveRecipe).
    async deleteAccountData(userId, deletedRecipeIds = []) {
      if (store.mode !== 'postgres' || !store.pool) return false;
      const ids = deletedRecipeIds.map(String);
      // Ordre important : notifications/modération d'abord, pendant que
      // conversations/messages existent encore pour les sous-requêtes.
      const queries = [
        // Discussions/messages conservés anonymisés côté front, mais
        // aucune notification orpheline : celles de la personne et
        // toutes celles dont elle était l'actrice sont effacées.
        [`DELETE FROM cc_notifications WHERE user_id = $1 OR data->>'actorId' = $1
           OR data->>'commentId' IN (SELECT id FROM cc_reviews WHERE user_id = $1)`, [userId]],
        [`DELETE FROM cc_moderation_queue WHERE owner_id = $1 OR data->>'reporterId' = $1
           OR data->>'contentId' IN (SELECT id FROM cc_messages WHERE sender_id = $1 OR recipient_id = $1)
           OR data->>'contentId' IN (SELECT id FROM cc_reviews WHERE user_id = $1)`, [userId]],
        ['DELETE FROM cc_favorites WHERE user_id = $1', [userId]],
        ['DELETE FROM cc_reviews WHERE user_id = $1', [userId]],
        ['DELETE FROM cc_audience_events WHERE actor_id = $1', [userId]],
      ];
      if (ids.length) {
        queries.push(['DELETE FROM cc_favorites WHERE recipe_id = ANY($1::text[])', [ids]]);
        queries.push(['DELETE FROM cc_reviews WHERE recipe_id = ANY($1::text[])', [ids]]);
        queries.unshift(['DELETE FROM cc_notifications WHERE data->>\'recipeId\' = ANY($1::text[]) OR data->>\'commentId\' IN (SELECT id FROM cc_reviews WHERE recipe_id = ANY($1::text[]))', [ids]]);
        queries.push(['DELETE FROM cc_moderation_queue WHERE data->>\'recipeId\' = ANY($1::text[]) OR data->>\'contentId\' IN (SELECT id FROM cc_reviews WHERE recipe_id = ANY($1::text[]))', [ids]]);
        queries.push(['DELETE FROM cc_recipe_translations WHERE recipe_id = ANY($1::text[])', [ids]]);
        queries.push(['DELETE FROM cc_recipes WHERE id = ANY($1::text[])', [ids]]);
      }
      queries.push(['DELETE FROM cc_users WHERE id = $1', [userId]]);
      let client;
      try {
        client = await store.pool.connect();
        await client.query('BEGIN');
        for (const [sql, params] of queries) await client.query(sql, params);
        await client.query('COMMIT');
        return true;
      } catch (error) {
        if (client) { try { await client.query('ROLLBACK'); } catch { /* rien à annuler */ } }
        store.lastError = sanitizeError(error, env.DATABASE_URL);
        console.warn('[db] suppression compte échouée:', store.lastError);
        return false;
      } finally { if (client) client.release(); }
    },

    saveNotification(notification) {
      return run('notification',
        `INSERT INTO cc_notifications (id, user_id, type, is_read, data, updated_at)
         VALUES ($1, $2, $3, $4, $5::jsonb, now())
         ON CONFLICT (id) DO UPDATE SET is_read = EXCLUDED.is_read,
           data = EXCLUDED.data, updated_at = now()`,
        [notification.id, notification.userId, notification.type,
         notification.read === true, JSON.stringify(notification)]);
    },

    deleteNotification(id) { return run('notification-delete', 'DELETE FROM cc_notifications WHERE id = $1', [String(id)]); },

    saveTranslation(translation) {
      return run('translation',
        `INSERT INTO cc_recipe_translations (id, recipe_id, target_lang, data, updated_at)
         VALUES ($1, $2, $3, $4::jsonb, now())
         ON CONFLICT (recipe_id, target_lang) DO UPDATE SET data = EXCLUDED.data, updated_at = now()`,
        [translation.id, String(translation.recipeId), translation.targetLang, JSON.stringify(translation)]);
    },

    deleteTranslations(recipeId) {
      return run('translation-delete', 'DELETE FROM cc_recipe_translations WHERE recipe_id = $1', [String(recipeId)]);
    },

    saveSetting(key, data) {
      return run('setting',
        `INSERT INTO cc_settings (key, data, updated_at) VALUES ($1, $2::jsonb, now())
         ON CONFLICT (key) DO UPDATE SET data = EXCLUDED.data, updated_at = now()`,
        [key, JSON.stringify(data)]);
    },
    deleteSetting(key) { return run('setting-delete', 'DELETE FROM cc_settings WHERE key = $1', [key]); },
    saveAudienceEvent(event) {
      return run('audience-event',
        `INSERT INTO cc_audience_events (id, type, actor_id, subject_id, partner_id, data, created_at)
         VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7) ON CONFLICT (id) DO NOTHING`,
        [event.id, event.type, event.actorId || null, event.subjectId || null,
         event.partnerId || null, JSON.stringify(event.data || {}), event.createdAt]);
    },
    excludeAudienceEvents(actorId, subjectIds = []) {
      if (store.mode !== 'postgres' || !store.pool) return Promise.resolve(true);
      return run('audience-exclude',
        `UPDATE cc_audience_events
            SET data = COALESCE(data, '{}'::jsonb) || '{"excluded":true}'::jsonb
          WHERE actor_id = $1 OR subject_id = ANY($2::text[])`,
        [String(actorId), (subjectIds || []).map(String)]);
    },
    deleteAllAudienceEvents() {
      if (store.mode !== 'postgres' || !store.pool) return Promise.resolve(true);
      return run('audience-reset-all', 'DELETE FROM cc_audience_events');
    },
    deleteAudienceEventsForSubject(subjectId) {
      if (store.mode !== 'postgres' || !store.pool) return Promise.resolve(true);
      return run('audience-subject-delete', 'DELETE FROM cc_audience_events WHERE subject_id = $1', [String(subjectId)]);
    },
    saveModerationItem(item) {
      return run('moderation-item',
        `INSERT INTO cc_moderation_queue (id, kind, owner_id, status, data, updated_at)
         VALUES ($1, $2, $3, $4, $5::jsonb, now())
         ON CONFLICT (id) DO UPDATE SET status = EXCLUDED.status, data = EXCLUDED.data, updated_at = now()`,
        [item.id, item.kind, item.ownerId || null, item.status || 'pending', JSON.stringify(item)]);
    },
  };

  // Écriture best-effort : un échec base ne casse pas la requête, la donnée
  // reste en mémoire et l'erreur est journalisée + visible via /health.
  async function run(label, sql, params) {
    if (store.mode !== 'postgres' || !store.pool) return false;
    try {
      await store.pool.query(sql, params);
      return true;
    } catch (error) {
      store.lastError = sanitizeError(error, env.DATABASE_URL);
      console.warn('[db] écriture échouée (' + label + '), donnée gardée en mémoire:', store.lastError);
      return false;
    }
  }

  async function load() {
    const users = await store.pool.query('SELECT data FROM cc_users ORDER BY created_at');
    for (const row of users.rows) {
      if (row.data && row.data.email) state.users.set(row.data.email, row.data);
    }
    const tombstones = await store.pool.query('SELECT id FROM cc_deleted_seed_recipes');
    for (const row of tombstones.rows) state.deletedSeedIds.add(String(row.id));
    for (let i = state.recipes.length - 1; i >= 0; i--) {
      if (state.recipes[i].reference && state.deletedSeedIds.has(String(state.recipes[i].id))) {
        state.recipes.splice(i, 1);
      }
    }
    const recipes = await store.pool.query('SELECT data FROM cc_recipes ORDER BY created_at');
    for (const row of recipes.rows) {
      if (!row.data || row.data.id === undefined) continue;
      const index = state.recipes.findIndex((r) => String(r.id) === String(row.data.id));
      if (index >= 0) state.recipes[index] = row.data; // override admin d'une recette seed
      else state.recipes.push(row.data);
    }
    const favorites = await store.pool.query('SELECT user_id, recipe_id FROM cc_favorites ORDER BY created_at');
    for (const row of favorites.rows) {
      const list = state.favorites.get(row.user_id) || [];
      list.push(row.recipe_id);
      state.favorites.set(row.user_id, list);
    }
    const reviews = await store.pool.query('SELECT data FROM cc_reviews ORDER BY created_at');
    for (const row of reviews.rows) if (row.data) state.reviews.push(row.data);
    const conversations = await store.pool.query('SELECT data FROM cc_conversations ORDER BY created_at');
    for (const row of conversations.rows) if (row.data) state.conversations.push(row.data);
    const messages = await store.pool.query('SELECT data FROM cc_messages ORDER BY created_at');
    for (const row of messages.rows) if (row.data && Array.isArray(state.messages)) state.messages.push(row.data);
    const queue = await store.pool.query('SELECT data FROM cc_moderation_queue ORDER BY created_at');
    for (const row of queue.rows) if (row.data) state.moderationQueue.push(row.data);
    const translations = await store.pool.query('SELECT data FROM cc_recipe_translations ORDER BY created_at');
    for (const row of translations.rows) if (row.data && Array.isArray(state.translations)) state.translations.push(row.data);
    try { const settings = await store.pool.query("SELECT key, data FROM cc_settings WHERE key IN ('email-templates', 'site-content', 'deletion-requests', 'deletion-history', 'contact-messages', 'partner-shops')"); for (const row of settings.rows) { if (row.key === 'email-templates') state.emailTemplates = row.data; if (row.key === 'site-content') state.siteContent = row.data; if (row.key === 'deletion-requests') state.deletionRequests = Array.isArray(row.data) ? row.data : []; if (row.key === 'deletion-history') state.deletionHistory = Array.isArray(row.data) ? row.data : []; if (row.key === 'contact-messages') state.contactMessages = Array.isArray(row.data) ? row.data : []; if (row.key === 'partner-shops') state.partnerShops = Array.isArray(row.data) ? row.data : null; } } catch { /* table créée par le schéma */ }
    const notifications = await store.pool.query('SELECT data FROM cc_notifications ORDER BY created_at');
    for (const row of notifications.rows) if (row.data && Array.isArray(state.notifications)) state.notifications.push(row.data);
    const audience = await store.pool.query('SELECT id, type, actor_id, subject_id, partner_id, data, created_at FROM cc_audience_events ORDER BY created_at');
    for (const row of audience.rows) if (Array.isArray(state.audienceEvents)) state.audienceEvents.push({ id: row.id, type: row.type, actorId: row.actor_id, subjectId: row.subject_id, partnerId: row.partner_id, data: row.data || {}, createdAt: new Date(row.created_at).toISOString() });
  }

  return store;
}

module.exports = { createStore, SCHEMA_SQL, sanitizeError };
