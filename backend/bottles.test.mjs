import assert from 'node:assert/strict';
import test from 'node:test';
import worker, {prune} from './worker.mjs';
import {openTestD1} from './test-support/d1.mjs';

const SITE = 'https://lonelysail-staging.pages.dev';
const API = 'https://lonelysail-community-staging.example.com';
const NEARBY = '/v1/bottles?world=1&x=-275712&z=54016';
const position = {x: -275712, z: 54016, world: 1};
const day = 86_400_000;
const base64 = value => Buffer.from(value).toString('base64url');
const generateKey = () => crypto.subtle.generateKey({name: 'ECDSA', namedCurve: 'P-256'}, true, ['sign', 'verify']);

function fixture(t) {
  const db = openTestD1();
  t.after(db.close);
  const env = {ALLOWED_ORIGIN: SITE, CHALLENGE_SECRET: 'test-fixture-secret-for-local-d1-only', DB: db};
  const send = (path, init, host = API) => worker.fetch(new Request(host + path, {
    ...init, headers: {Origin: SITE, ...init?.headers}
  }), env);
  const token = async () => (await (await send('/v1/challenge')).json()).challenge;
  const sign = async (key, method, path, body, challenge, canonicalOrigin = API) => {
    const nonce = challenge ?? await token();
    const canonical = `lonelysail:bottles:v1\n${canonicalOrigin}\n${method}\n${path}\n${nonce}\n${body ?? ''}`;
    const signature = await crypto.subtle.sign({name: 'ECDSA', hash: 'SHA-256'}, key.privateKey, new TextEncoder().encode(canonical));
    const publicKey = await crypto.subtle.exportKey('raw', key.publicKey);
    return {method, body, headers: {
      'X-LS-Key': base64(publicKey), 'X-LS-Challenge': nonce, 'X-LS-Signature': base64(signature)
    }};
  };
  const publish = async (key, text, where = position) => send('/v1/bottles', await sign(key, 'POST', '/v1/bottles', JSON.stringify({...where, text})));
  return {db, env, send, token, sign, publish};
}

test('anonymous launch, discovery, report, operator review and author withdrawal', async t => {
  const {db, send, sign, publish} = fixture(t);
  const [owner, neighbor] = await Promise.all([generateKey(), generateKey()]);
  assert.deepEqual(await (await send('/v1/health')).json(), {ok: true, world: 1});
  const launched = await publish(owner, '远处看见了两座灯塔');
  assert.equal(launched.status, 201);
  const {bottle} = await launched.json();
  assert.deepEqual(Object.keys(bottle).sort(), ['createdAt', 'expiresAt', 'id', 'text', 'x', 'z']);
  assert.equal(bottle.expiresAt - bottle.createdAt, 30 * day);
  const discovery = await send(NEARBY);
  assert.equal(discovery.headers.get('Cache-Control'), 'no-store');
  assert.deepEqual(await discovery.json(), {bottles: [bottle], nextCursor: null});

  const mine = '/v1/bottles/mine';
  assert.deepEqual(await (await send(mine, await sign(neighbor, 'GET', mine))).json(), {bottles: []});
  const mineRequest = await sign(owner, 'GET', mine);
  assert.deepEqual(await (await send(mine, mineRequest)).json(), {bottles: [bottle]});
  assert.equal((await send(mine, mineRequest)).status, 409);
  const path = `/v1/bottles/${bottle.id}`;
  assert.equal((await send(path, await sign(neighbor, 'DELETE', path))).status, 404);
  const report = `${path}/report`;
  assert.equal((await send(report, await sign(owner, 'POST', report))).status, 404);
  for (let i = 0; i < 2; i++) assert.equal((await send(report, await sign(neighbor, 'POST', report))).status, 200);
  assert.equal(db.sqlite.prepare('SELECT COUNT(*) n FROM reports WHERE bottle_id = ?').get(bottle.id).n, 1);
  db.sqlite.prepare('UPDATE bottles SET hidden_at = ? WHERE id = ?').run(Date.now(), bottle.id);
  assert.deepEqual(await (await send(NEARBY)).json(), {bottles: [], nextCursor: null});
  assert.deepEqual(await (await send(mine, await sign(owner, 'GET', mine))).json(), {bottles: [bottle]});
  assert.equal((await send(path, await sign(owner, 'DELETE', path))).status, 200);
  assert.equal(db.sqlite.prepare('SELECT COUNT(*) n FROM reports').get().n, 0);
  assert.deepEqual(await (await send(mine, await sign(owner, 'GET', mine))).json(), {bottles: []});
});

test('signature boundaries, expired challenges, replay and atomic launch limit', async t => {
  const {db, send, sign, token, publish} = fixture(t);
  const key = await generateKey();
  const path = '/v1/bottles';
  const body = JSON.stringify({...position, text: '平安启航'});
  const signed = await sign(key, 'POST', path, body);
  assert.equal((await send(path, {...signed, body: body.replace('平安', '结伴')})).status, 401);
  assert.equal((await send(path, signed, 'https://wrong-worker.example.com')).status, 401);
  assert.equal((await send('/v1/bottles/mine', {...signed, method: 'GET', body: undefined})).status, 401);
  const issued = await token();
  const tooLate = issued.replace(/^\d+/, String(Date.now() - 1));
  assert.equal((await send(path, await sign(key, 'POST', path, body, tooLate))).status, 401);

  const duplicateReplies = await Promise.all([send(path, signed), send(path, signed)]);
  assert.deepEqual(duplicateReplies.map(reply => reply.status).sort(), [201, 409]);
  const requests = await Promise.all(Array.from({length: 4}, () => sign(key, 'POST', path, body)));
  const replies = await Promise.all(requests.map(init => send(path, init)));
  const statuses = replies.map(reply => reply.status).sort();
  assert.deepEqual(statuses, [201, 201, 429, 429]);
  assert.ok(Number(replies.find(reply => reply.status === 429).headers.get('Retry-After')) > 0);
  assert.equal(db.sqlite.prepare('SELECT total FROM daily_usage WHERE action = ?').get('publish').total, 3);
  assert.equal(db.sqlite.prepare('SELECT COUNT(*) n FROM bottles').get().n, 3);

  // Exhaust the publish budget and keep owner withdrawal available.
  db.sqlite.prepare('UPDATE daily_usage SET total = 500 WHERE action = ?').run('publish');
  assert.equal((await publish(await generateKey(), '新的身份也无法超出预算')).status, 429);
  const id = db.sqlite.prepare('SELECT id FROM bottles LIMIT 1').get().id;
  const withdraw = `/v1/bottles/${id}`;
  assert.equal((await send(withdraw, await sign(key, 'DELETE', withdraw))).status, 200);
});

test('CORS, body validation and bounded service failure', async t => {
  const {env, send, sign, publish} = fixture(t);
  const key = await generateKey();
  const denied = await send(NEARBY, {headers: {Origin: 'https://lonelysail-staging.pages.dev.invalid'}});
  assert.equal(denied.status, 403);
  assert.equal(denied.headers.get('Access-Control-Allow-Origin'), null);
  assert.equal((await worker.fetch(new Request(API + NEARBY), env)).status, 403);
  const preflight = await send(NEARBY, {method: 'OPTIONS'});
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('Access-Control-Allow-Origin'), SITE);
  assert.match(preflight.headers.get('Access-Control-Allow-Headers'), /X-LS-Challenge/);
  assert.equal((await send('/v1/bottles?x=&z=54016')).status, 400);
  assert.equal((await send(`${NEARBY}&world=1`)).status, 400);
  assert.equal((await send(`${NEARBY}&cursor=broken`)).status, 400);
  assert.equal((await publish(key, '海图已改变', {...position, world: 2})).status, 400);
  assert.equal((await publish(key, '经线超出范围', {...position, x: -237312})).status, 400);
  assert.equal((await publish(key, '纬线超出范围', {...position, z: 73217})).status, 400);
  assert.equal((await publish(key, 'https://example.com')).status, 400);
  assert.equal((await publish(key, '暴雨\t放晴')).status, 400);
  assert.equal((await send('/v1/bottles', await sign(key, 'POST', '/v1/bottles', 'a'.repeat(1025)))).status, 413);
  env.REQUEST_LIMITER = {limit: async () => ({success: false})};
  assert.equal((await send(NEARBY, {headers: {'CF-Connecting-IP': '192.0.2.10'}})).status, 429);
  env.ONLINE_ENABLED = 'false';
  const offline = await send(NEARBY);
  assert.equal(offline.status, 503);
  assert.equal(offline.headers.get('Retry-After'), '60');
  delete env.ONLINE_ENABLED;
  env.DB = {prepare() { throw new Error('mock quota exhaustion'); }};
  const quota = await send(NEARBY);
  assert.equal(quota.status, 503);
  assert.doesNotMatch(await quota.text(), /mock quota exhaustion/);
});

test('wrapped discovery, indexed pagination, expiry and bounded pruning', async t => {
  const {db, env, send, publish} = fixture(t);
  const launch = await publish(await generateKey(), '海图两侧相通', {x: -237313, z: 73216});
  assert.equal(launch.status, 201);
  const {bottle: wrapped} = await launch.json();
  assert.equal(wrapped.x, -314112);
  assert.equal(wrapped.z, 73216);
  assert.deepEqual((await (await send('/v1/bottles?x=-237900&z=73100')).json()).bottles, [wrapped]);
  assert.deepEqual((await (await send(NEARBY)).json()).bottles, []);

  const create = db.sqlite.prepare('INSERT INTO bottles(id, owner_id, world, zone, x, z, text, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
  const now = Date.now();
  const live = Array.from({length: 31}, () => crypto.randomUUID());
  // Same timestamp forces the second half of the keyset cursor to take effect.
  for (const id of live) create.run(id, 'test-owner', 1, 272, position.x, position.z, id, now, now + 30 * day);
  for (let i = 0; i < 55; i++) create.run(crypto.randomUUID(), 'test-owner', 1, 272, position.x, position.z, 'expired', now - 30 * day - 1, now - 1);
  let usedIndex = false;
  env.DB = {...db, prepare(sql) {
    const prepared = db.prepare(sql);
    if (!sql.includes('WHERE world = 1 AND zone = ?')) return prepared;
    return {bind(...values) {
      const plan = db.sqlite.prepare('EXPLAIN QUERY PLAN ' + sql).all(...values);
      usedIndex = plan.some(row => row.detail.includes('SEARCH bottles USING INDEX bottles_nearby'));
      return prepared.bind(...values);
    }};
  }};
  let path = NEARBY;
  const received = [];
  const lengths = [];
  while (path) {
    const result = await (await send(path)).json();
    received.push(...result.bottles.map(bottle => bottle.id));
    lengths.push(result.bottles.length);
    path = result.nextCursor && `${NEARBY}&cursor=${encodeURIComponent(result.nextCursor)}`;
  }
  assert.deepEqual(lengths, [12, 12, 7]);
  assert.deepEqual(received, live.toSorted().reverse());
  assert.equal(usedIndex, true);
  await prune(db, now);
  assert.equal(db.sqlite.prepare('SELECT COUNT(*) n FROM bottles WHERE expires_at <= ?').get(now).n, 5);
  await prune(db, now);
  assert.equal(db.sqlite.prepare('SELECT COUNT(*) n FROM bottles WHERE expires_at <= ?').get(now).n, 0);
});
