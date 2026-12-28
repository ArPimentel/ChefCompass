const assert = require('assert');
const http = require('http');
process.env.ADMIN_EMAIL = 'boss-audience@example.com';
for (const key of ['DATABASE_URL','GOOGLE_CLIENT_ID','RECAPTCHA_SECRET','IMAGE_MODERATION_URL']) delete process.env[key];
const emails = [];
const stub = http.createServer((req, res) => { let d=''; req.on('data',c=>d+=c); req.on('end',()=>{ emails.push(JSON.parse(d||'{}')); res.setHeader('Content-Type','application/json'); res.end(JSON.stringify({id:'mail'})); }); });
(async () => {
  await new Promise((r) => stub.listen(0, r));
  Object.assign(process.env, { RESEND_API_KEY: 'test-key', RESEND_API_URL: 'http://127.0.0.1:' + stub.address().port, MAIL_FROM: 'Chefs Compass <contact@example.com>' });
  const server = require('./server');
  await new Promise((r) => server.listen(0, r));
  const base = 'http://127.0.0.1:' + server.address().port;
  const call = async (path, method='GET', body, token, extraHeaders = {}) => {
    const res = await fetch(base + path, { method, headers: { 'Content-Type':'application/json', 'User-Agent':'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36', Origin:'https://chef-compass.fr', 'Accept-Language':'fr-FR', ...(token ? { Authorization:'Bearer '+token } : {}), ...extraHeaders }, body: body ? JSON.stringify(body) : undefined });
    return { status: res.status, data: await res.json().catch(() => ({})) };
  };
  const counts = async (token) => (await call('/admin/audience','GET',null,token)).data.periods[30];
  const recipe = (name) => ({ recipe_name:name, description:'Une recette de test complète et réaliste.', prep_time:15, cook_time:20, servings:4,
    ingredients:['Farine: 200 g','Sel: 1 pincée','Huile: 2 cuillères à soupe'], steps:['Mélanger la farine puis cuire doucement.'] });
  try {
    let r = await call('/auth/register','POST',{ email:'boss-audience@example.com', password:'motdepasse1', firstName:'Boss' });
    assert.strictEqual(r.status, 201);
    const verify = emails.at(-1).text.match(/verify-email-token=([a-f0-9]+)/)[1];
    r = await call('/auth/verify-email?token=' + verify); assert.strictEqual(r.status, 200);
    r = await call('/auth/login','POST',{ email:'boss-audience@example.com', password:'motdepasse1' });
    const adminToken = r.data.token; assert.ok(adminToken);
    const before = await counts(adminToken);
    assert.strictEqual(before.registration, 0); assert.strictEqual(before.profile_approved, 0);

    const makeTest = async (email, firstName) => {
      const created = await call('/admin/test-profile','POST',{ email, firstName, password:'motdepasse1' }, adminToken);
      assert.strictEqual(created.status, 201, JSON.stringify(created.data));
      const login = await call('/auth/login','POST',{ email, password:'motdepasse1' });
      assert.strictEqual(login.data.user.isTestProfile, true);
      return { id: created.data.id, token: login.data.token };
    };
    const tester = await makeTest('tester-audience@example.com','Tester');
    const recipient = await makeTest('recipient-audience@example.com','Recipient');

    // Mêmes boutons admin/TEST : ajouter, étoile, ouverture, partage, discussion.
    r = await call('/recipes','POST',recipe('recette-test-audience'), tester.token);
    assert.strictEqual(r.status, 201); assert.strictEqual(r.data.isTestRecipe, true);
    const testRecipeId = r.data.id;
    r = await call('/recipes','POST',recipe('recette-admin-audience'), adminToken);
    assert.strictEqual(r.status, 201); assert.strictEqual(r.data.isTestRecipe, true);
    const adminRecipeId = r.data.id;
    const seed = (await call('/recipes')).data[0]; assert.ok(seed?.id);
    assert.strictEqual((await call('/favorites','POST',{ recipeId:String(seed.id) }, tester.token)).status, 200);
    assert.strictEqual((await call('/favorites','POST',{ recipeId:String(seed.id) }, adminToken)).status, 200);
    for (const token of [tester.token, adminToken]) {
      await call('/audience/events','POST',{ type:'recipe_opened', subjectId:String(seed.id), excluded:false }, token);
      await call('/audience/events','POST',{ type:'recipe_shared', subjectId:String(seed.id), source:'external' }, token);
    }
    r = await call('/conversations/requests','POST',{ userId:recipient.id }, tester.token);
    assert.strictEqual(r.status, 201, JSON.stringify(r.data));
    r = await call('/conversations/share-recipe','POST',{ userId:recipient.id, recipeId:testRecipeId }, tester.token);
    assert.ok([200,201].includes(r.status), JSON.stringify(r.data));
    r = await call('/conversations/share-recipe','POST',{ userId:recipient.id, recipeId:adminRecipeId }, adminToken);
    assert.ok([200,201].includes(r.status), JSON.stringify(r.data));
    let now = await counts(adminToken);
    for (const key of ['registration','profile_approved','recipe_published','recipe_opened','favorite_added','recipe_shared','discussion_opened','message_sent'])
      assert.strictEqual(now[key], before[key], key + ' faussé par admin/TEST');

    // Public réel : ni profil TEST, ni recette TEST, aucun contournement.
    r = await call('/recipes'); assert.ok(!r.data.some((x) => String(x.id) === String(testRecipeId)));
    r = await call('/community/profiles'); assert.ok(!r.data.some((x) => x.id === tester.id));
    r = await call('/recipes','GET',null,tester.token); assert.ok(r.data.some((x) => String(x.id) === String(testRecipeId) && x.isTestRecipe));
    r = await call('/community/profiles','GET',null,adminToken); assert.ok(r.data.some((x) => x.id === tester.id && x.isTestProfile));
    r = await call('/favorites','POST',{ recipeId:testRecipeId }, recipient.token); assert.strictEqual(r.status, 404);
    await call('/audience/events','POST',{ type:'recipe_opened', subjectId:testRecipeId, excluded:false });
    now = await counts(adminToken); assert.strictEqual(now.recipe_opened, before.recipe_opened);

    // Compte réel puis bascule TEST : le passé disparaît du calcul.
    await call('/admin/users/' + tester.id + '/test-profile','POST',{ isTestProfile:false }, adminToken);
    await call('/admin/users/' + recipient.id + '/test-profile','POST',{ isTestProfile:false }, adminToken);
    const otherSeed = (await call('/recipes')).data[1];
    await call('/favorites','POST',{ recipeId:String(otherSeed.id) }, tester.token);
    await call('/audience/events','POST',{ type:'recipe_opened', subjectId:String(otherSeed.id) }, tester.token);
    await call('/audience/events','POST',{ type:'recipe_shared', subjectId:String(otherSeed.id), source:'copy' }, tester.token);
    r = await call('/conversations/requests','POST',{ userId:recipient.id }, tester.token);
    assert.ok([200,201].includes(r.status));
    now = await counts(adminToken);
    assert.strictEqual(now.favorite_added, before.favorite_added + 1);
    assert.strictEqual(now.recipe_opened, before.recipe_opened + 1);
    assert.strictEqual(now.recipe_shared, before.recipe_shared + 1);
    r = await call('/admin/users/' + tester.id + '/test-profile','POST',{ isTestProfile:true }, adminToken);
    assert.strictEqual(r.status, 200); assert.ok(r.data.excludedAudienceEvents >= 3);
    now = await counts(adminToken);
    assert.strictEqual(now.favorite_added, before.favorite_added);
    assert.strictEqual(now.recipe_opened, before.recipe_opened);
    assert.strictEqual(now.recipe_shared, before.recipe_shared);
    assert.strictEqual(now.discussion_opened, before.discussion_opened);
    // Repasser réel ne réactive pas le passé TEST.
    await call('/admin/users/' + tester.id + '/test-profile','POST',{ isTestProfile:false }, adminToken);
    now = await counts(adminToken); assert.strictEqual(now.favorite_added, before.favorite_added);

    // Suppression directe TEST seulement.
    r = await call('/admin/recipes/' + otherSeed.id + '/test-delete','POST',{},adminToken); assert.strictEqual(r.status, 403);
    r = await call('/admin/recipes/' + testRecipeId + '/test-delete','POST',{},adminToken); assert.strictEqual(r.status, 200);
    r = await call('/recipes','GET',null,adminToken); assert.ok(!r.data.some((x) => String(x.id) === String(testRecipeId)));
    // Remise à zéro explicite : confirmation forte, puis Audience à zéro.
    await call('/audience/events','POST',{ type:'recipe_opened', subjectId:String(seed.id) });
    await call('/audience/events','POST',{ type:'recipe_shared', subjectId:String(seed.id), source:'copy' });
    now = await counts(adminToken); assert.ok(now.recipe_opened >= 1 && now.recipe_shared >= 1);
    r = await call('/admin/audience/reset','POST',{ confirmation:'RESET' }, adminToken); assert.strictEqual(r.status, 400);
    r = await call('/admin/audience/reset','POST',{ confirmation:'RESET AUDIENCE' }, tester.token); assert.strictEqual(r.status, 403);
    r = await call('/admin/audience/reset','POST',{ confirmation:'RESET AUDIENCE' }, adminToken);
    assert.strictEqual(r.status, 200); assert.ok(r.data.deletedEvents >= 2);
    now = await counts(adminToken);
    for (const key of Object.keys(now)) assert.strictEqual(now[key], 0, key + ' pas à zéro');
    // Robot rejeté, suspect en quarantaine, humain compté une fois.
    await call('/audience/events','POST',{ type:'recipe_opened', subjectId:String(seed.id) }, null, { 'User-Agent':'Googlebot/2.1' });
    await call('/audience/events','POST',{ type:'recipe_opened', subjectId:String(seed.id) }, null, { 'User-Agent':'curl/8.0' });
    let quality = (await call('/admin/audience','GET',null,adminToken)).data;
    assert.strictEqual(quality.periods[30].recipe_opened, 0);
    await call('/audience/events','POST',{ type:'recipe_opened', subjectId:String(seed.id) }, null, { Origin:'https://example.invalid' });
    quality = (await call('/admin/audience','GET',null,adminToken)).data;
    assert.strictEqual(quality.periods[30].recipe_opened, 0);
    assert.strictEqual(quality.quality.quarantinedEvents, 1);
    await call('/audience/events','POST',{ type:'recipe_opened', subjectId:String(seed.id) });
    await call('/audience/events','POST',{ type:'recipe_opened', subjectId:String(seed.id) });
    quality = (await call('/admin/audience','GET',null,adminToken)).data;
    assert.strictEqual(quality.periods[30].recipe_opened, 1);
    console.log('audience-server.test.js OK');
  } finally { server.close(); stub.close(); }
})().catch((e) => { console.error(e); stub.close(); process.exit(1); });
