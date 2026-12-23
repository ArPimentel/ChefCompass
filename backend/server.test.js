const assert = require('assert');
process.env.ADMIN_TOKEN = 'test-admin-token';
process.env.ADMIN_EMAIL='boss@example.com';
const server = require('./server');
(async () => {
  await new Promise((r) => server.listen(0, r));
  const base = 'http://127.0.0.1:' + server.address().port;
  const call = async (path, method = 'GET', body, token, admin) => {
    const res = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}), ...(admin ? { 'X-Admin-Token': admin } : {}) }, body: body ? JSON.stringify(body) : undefined });
    return { status: res.status, data: await res.json().catch(() => ({})) };
  };
  try {
    let r = await call('/health'); assert.strictEqual(r.status, 200); assert.strictEqual(r.data.recipes, 50);
    r = await call('/auth/register', 'POST', { email: 'bad', password: 'short' }); assert.strictEqual(r.status, 400);
    r = await call('/auth/register', 'POST', { email: 'test@example.com', password: 'motdepasse1', firstName: 'Test' }); assert.strictEqual(r.status, 201); assert.strictEqual(r.data.moderationStatus, 'pending'); assert.strictEqual(r.data.adminNotified, false); // aucun canal configuré : pas de faux envoi
    r = await call('/community/profiles'); assert.strictEqual(r.data.length, 0); // pending invisible communauté
    r = await call('/auth/login', 'POST', { email: 'test@example.com', password: 'wrong-password' }); assert.strictEqual(r.status, 401);
    r = await call('/auth/login', 'POST', { email: 'test@example.com', password: 'motdepasse1' }); assert.strictEqual(r.status, 200);
    assert.strictEqual(r.data.user.moderationStatus, 'pending');
    const token = r.data.token;
    r = await call('/recipes', 'POST', { recipe_name: 'blocked-dish' }, token); assert.strictEqual(r.status, 403); assert.strictEqual(r.data.error, 'profile-pending-approval');
    r = await call('/admin/moderation/queue'); assert.strictEqual(r.status, 401);
    r = await call('/admin/moderation/queue', 'GET', null, null, 'test-admin-token'); assert.strictEqual(r.data.profiles.length, 1);
    const pendingId = r.data.profiles[0].id;
    r = await call('/admin/moderation/profiles/' + pendingId + '/approve', 'POST', {}, null, 'test-admin-token'); assert.strictEqual(r.data.moderationStatus, 'approved');
    r = await call('/community/profiles'); assert.strictEqual(r.data.length, 1);
    r = await call('/profile', 'PUT', { firstName: 'Arturo' }, token); assert.strictEqual(r.data.firstName, 'Arturo');
    const pngHeader = Buffer.alloc(33); Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]).copy(pngHeader, 0); pngHeader.writeUInt32BE(13, 8); pngHeader.write('IHDR', 12, 'ascii'); pngHeader.writeUInt32BE(400, 16); pngHeader.writeUInt32BE(300, 20);
    const dishImage = 'data:image/png;base64,' + pngHeader.toString('base64');
    r = await call('/moderation/image', 'POST', { image: 'data:image/png;base64,' + Buffer.from('not a png').toString('base64') }, token); assert.strictEqual(r.status, 400);
    r = await call('/recipes', 'POST', { recipe_name: 'test-dish', picture: dishImage }, token); assert.strictEqual(r.status, 201); assert.strictEqual(r.data.moderationStatus, 'pending'); const createdRecipeId = r.data.id; // IA absente : jamais publié auto
    r = await call('/recipes'); assert.ok(!r.data.some((x) => x.recipe_name === 'test-dish'));
    r = await call('/admin/moderation/queue', 'GET', null, null, 'test-admin-token'); const imgItem = r.data.images.find((x) => x.recipeId); assert.ok(imgItem);
    r = await call('/admin/moderation/images/' + imgItem.id + '/approve', 'POST', {}, null, 'test-admin-token'); assert.strictEqual(r.data.status, 'approved');
    r = await call('/recipes'); assert.ok(r.data.some((x) => x.recipe_name === 'test-dish'));
    const recipeId = createdRecipeId;
    r = await call('/recipes/' + recipeId, 'PUT', { recipe_name: 'test-dish-2' }, token); assert.strictEqual(r.data.recipe_name, 'test-dish-2');
    r = await call('/favorites', 'POST', { recipeId }, token); assert.ok(r.data.includes(recipeId));
    r = await call('/recipes/' + recipeId + '/reviews', 'POST', { rating: 5, comment: 'Super' }, token); assert.strictEqual(r.status, 201);
    const reviewId = r.data.id;
    r = await call('/reviews/' + reviewId, 'DELETE', null, token); assert.strictEqual(r.status, 200);
    r = await call('/conversations/share-recipe', 'POST', { userId: 'friend-1', recipeId }, token); assert.strictEqual(r.status, 201);
    r = await call('/friends/friend-1', 'DELETE', null, token); assert.strictEqual(r.status, 200);
    r = await call('/recipes/' + recipeId, 'DELETE', null, token); assert.strictEqual(r.status, 200);

    // Rôles : aucun auto-admin, premier admin env, modérateur contenu seulement
    r = await call('/auth/register', 'POST', { email: 'sneaky@example.com', password: 'motdepasse1', role: 'admin' }); assert.strictEqual(r.data.role, 'user'); assert.strictEqual(r.data.moderationStatus, 'pending');
    r = await call('/auth/register', 'POST', { email: 'boss@example.com', password: 'motdepasse1' }); assert.strictEqual(r.data.role, 'admin'); assert.strictEqual(r.data.moderationStatus, 'approved');
    r = await call('/auth/login', 'POST', { email: 'boss@example.com', password: 'motdepasse1' }); const bossToken = r.data.token; assert.strictEqual(r.data.user.role, 'admin');
    r = await call('/admin/users', 'GET', null, bossToken); assert.strictEqual(r.status, 200); const testUser = r.data.find((u) => u.email === 'test@example.com');
    r = await call('/admin/users/' + testUser.id + '/role', 'PATCH', { role: 'moderator' }, bossToken); assert.strictEqual(r.data.role, 'moderator');
    r = await call('/admin/moderation/queue', 'GET', null, token); assert.strictEqual(r.status, 200); assert.strictEqual(r.data.role, 'moderator'); assert.strictEqual(r.data.profiles.length, 0);
    r = await call('/admin/users', 'GET', null, token); assert.strictEqual(r.status, 403);
    r = await call('/admin/users/' + testUser.id + '/role', 'PATCH', { role: 'admin' }, token); assert.strictEqual(r.status, 403);
    r = await call('/recipes'); assert.strictEqual(r.status, 200); // invité lecture
    r = await call('/unknown', 'GET', null, token); assert.strictEqual(r.status, 404);
    console.log('backend tests OK');
  } finally { server.close(); }
})().catch((e) => { console.error(e); server.close(); process.exit(1); });
