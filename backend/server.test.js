const assert = require('assert');
const server = require('./server');
(async () => {
  await new Promise((r) => server.listen(0, r));
  const base = 'http://127.0.0.1:' + server.address().port;
  const call = async (path, method = 'GET', body, token) => {
    const res = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
    return { status: res.status, data: await res.json().catch(() => ({})) };
  };
  try {
    let r = await call('/health'); assert.strictEqual(r.status, 200); assert.strictEqual(r.data.recipes, 50);
    r = await call('/auth/register', 'POST', { email: 'bad', password: 'short' }); assert.strictEqual(r.status, 400);
    r = await call('/auth/register', 'POST', { email: 'test@example.com', password: 'motdepasse1', firstName: 'Test' }); assert.strictEqual(r.status, 201);
    r = await call('/auth/login', 'POST', { email: 'test@example.com', password: 'wrong-password' }); assert.strictEqual(r.status, 401);
    r = await call('/auth/login', 'POST', { email: 'test@example.com', password: 'motdepasse1' }); assert.strictEqual(r.status, 200);
    const token = r.data.token;
    r = await call('/profile', 'PUT', { firstName: 'Arturo' }, token); assert.strictEqual(r.data.firstName, 'Arturo');
    r = await call('/recipes', 'POST', { recipe_name: 'test-dish' }, token); assert.strictEqual(r.status, 201);
    const recipeId = r.data.id;
    r = await call('/recipes/' + recipeId, 'PUT', { recipe_name: 'test-dish-2' }, token); assert.strictEqual(r.data.recipe_name, 'test-dish-2');
    r = await call('/favorites', 'POST', { recipeId }, token); assert.ok(r.data.includes(recipeId));
    r = await call('/recipes/' + recipeId + '/reviews', 'POST', { rating: 5, comment: 'Super' }, token); assert.strictEqual(r.status, 201);
    const reviewId = r.data.id;
    r = await call('/reviews/' + reviewId, 'DELETE', null, token); assert.strictEqual(r.status, 200);
    r = await call('/conversations/share-recipe', 'POST', { userId: 'friend-1', recipeId }, token); assert.strictEqual(r.status, 201);
    r = await call('/friends/friend-1', 'DELETE', null, token); assert.strictEqual(r.status, 200);
    r = await call('/recipes/' + recipeId, 'DELETE', null, token); assert.strictEqual(r.status, 200);
    r = await call('/unknown', 'GET', null, token); assert.strictEqual(r.status, 404);
    console.log('backend tests OK');
  } finally { server.close(); }
})().catch((e) => { console.error(e); server.close(); process.exit(1); });
