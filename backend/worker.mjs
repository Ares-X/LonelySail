import {ENCOUNTER_PROTOCOL, ENCOUNTER_SCOPE, UUID} from './encounter-rendezvous.mjs';
export {EncounterRendezvous} from './encounter-rendezvous.mjs';

const BOTTLES_SCOPE = 'lonelysail:bottles:v1';
const WORLD = 1;
// World v1 follows DEPARTURE and Globe in src/world/coastlines.js.
const X_MIN = -314112, X_WIDTH = 76800, Z_MIN = 34816, Z_MAX = 73216;
const ZONE_SIZE = 2400, COLUMNS = X_WIDTH / ZONE_SIZE, ROWS = (Z_MAX - Z_MIN) / ZONE_SIZE;
const PAGE_SIZE = 12;
const DAY = 86_400_000;
const TTL = 30 * DAY;
const CHALLENGE_TTL = 120_000;
const encoder = new TextEncoder();
const bodyDecoder = new TextDecoder('utf-8', {fatal: true, ignoreBOM: true});
const budgets = {
  publish: {owner: 3, network: 18, total: 500},
  mine: {owner: 72, network: 240, total: 1000},
  report: {owner: 10, network: 36, total: 300},
  withdraw: {owner: 30, network: 96, total: 500}
};

class ApiError extends Error {
  constructor(status, code, message, retryAfter) {
    super(message);
    Object.assign(this, {status, code, retryAfter});
  }
}

const reject = (...args) => { throw new ApiError(...args); };
const statement = (db, sql, ...values) => db.prepare(sql).bind(...values);

function response(value, origin, status = 200, retryAfter) {
  const headers = new Headers({'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', Vary: 'Origin'});
  if (origin) {
    headers.set('Access-Control-Allow-Origin', origin);
    headers.set('Access-Control-Expose-Headers', 'Retry-After');
  }
  if (retryAfter) headers.set('Retry-After', String(retryAfter));
  if (status === 204) {
    headers.set('Access-Control-Allow-Methods', 'GET, POST, DELETE');
    headers.set('Access-Control-Allow-Headers', 'Content-Type, X-LS-Key, X-LS-Challenge, X-LS-Signature');
    headers.set('Access-Control-Max-Age', '600');
    return new Response(null, {status, headers});
  }
  headers.set('Content-Type', 'application/json; charset=utf-8');
  return new Response(JSON.stringify(value), {status, headers});
}

function encode(bytes) {
  return btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

function decode(value, length) {
  if (value?.length !== Math.ceil(length * 4 / 3) || !/^[a-z0-9_-]+$/i.test(value)) throw new Error('encoding');
  const bytes = Uint8Array.from(atob(value.replaceAll('-', '+').replaceAll('_', '/')), ch => ch.charCodeAt(0));
  if (bytes.length !== length || encode(bytes) !== value) throw new Error('encoding');
  return bytes;
}

function hmacKey(secret) {
  return crypto.subtle.importKey('raw', encoder.encode(secret), {name: 'HMAC', hash: 'SHA-256'}, false, ['sign', 'verify']);
}

function hmacData(kind, url, origin, value, scope) {
  return encoder.encode(`${scope}:${kind}\n${url.origin}\n${origin}\n${value}`);
}

async function challenge(secret, url, origin, now, scope = BOTTLES_SCOPE) {
  const value = `${now + CHALLENGE_TTL}.${crypto.randomUUID()}`;
  const mac = await crypto.subtle.sign('HMAC', await hmacKey(secret), hmacData('challenge', url, origin, value, scope));
  return `${value}.${encode(mac)}`;
}

async function readBody(request) {
  const maxBytes = 1024;
  if (Number(request.headers.get('Content-Length')) > maxBytes) reject(413, 'BODY_TOO_LARGE', '内容过长。');
  if (!request.body) return '';
  const reader = request.body.getReader();
  const bytes = new Uint8Array(maxBytes);
  let size = 0;
  try {
    for (;;) {
      const {value, done} = await reader.read();
      if (done) return bodyDecoder.decode(bytes.subarray(0, size));
      if (size + value.byteLength > maxBytes) {
        reader.cancel().catch(() => {});
        reject(413, 'BODY_TOO_LARGE', '内容过长。');
      }
      bytes.set(value, size);
      size += value.byteLength;
    }
  } catch (error) {
    if (error instanceof ApiError) throw error;
    reject(400, 'INVALID_BODY', '内容格式不正确。');
  } finally {
    reader.releaseLock();
  }
}

// LonelySky signs the exact method, target and body with a browser-generated
// P-256 identity. Bind this protocol to LonelySail, this API origin, and a
// short-lived server challenge for a different application and replay domain.
async function authenticate(request, url, secret, origin, now, body, scope = BOTTLES_SCOPE) {
  const token = request.headers.get('X-LS-Challenge') || '';
  if (token.length !== 94) reject(401, 'INVALID_SIGNATURE', '匿名签名无效或已过期。');
  const [expires, nonce, tag] = token.split('.');
  if (!/^\d{13}$/.test(expires) || Number(expires) <= now || Number(expires) > now + CHALLENGE_TTL || !UUID.test(nonce)) {
    reject(401, 'INVALID_SIGNATURE', '匿名签名无效或已过期。');
  }
  try {
    const key = await hmacKey(secret);
    const validChallenge = await crypto.subtle.verify('HMAC', key, decode(tag, 32), hmacData('challenge', url, origin, `${expires}.${nonce}`, scope));
    if (!validChallenge) throw new Error('challenge');
    const publicKey = decode(request.headers.get('X-LS-Key'), 65);
    const verifier = await crypto.subtle.importKey('raw', publicKey, {name: 'ECDSA', namedCurve: 'P-256'}, false, ['verify']);
    const canonical = `${scope}\n${url.origin}\n${request.method}\n${url.pathname}${url.search}\n${token}\n${body}`;
    const signature = decode(request.headers.get('X-LS-Signature'), 64);
    if (!await crypto.subtle.verify({name: 'ECDSA', hash: 'SHA-256'}, verifier, signature, encoder.encode(canonical))) throw new Error('signature');
    const owner = encode(await crypto.subtle.digest('SHA-256', publicKey));
    const network = request.headers.get('CF-Connecting-IP');
    // Keep the edge-provided address out of the database. Rotate the keyed
    // network counter each UTC day and also limit every anonymous public key.
    const networkKey = network && network.length <= 64 ? encode(await crypto.subtle.sign('HMAC', key,
      hmacData('network', url, origin, `${Math.floor(now / DAY)}\n${network}`, scope))) : owner;
    return {owner, nonce, networkKey, challengeExpiresAt:Number(expires)};
  } catch {
    reject(401, 'INVALID_SIGNATURE', '匿名签名无效或已过期。');
  }
}

function wrapX(x) {
  return x - X_WIDTH * Math.floor((x - X_MIN) / X_WIDTH);
}

function coordinates(x, z) {
  if (!Number.isFinite(x) || x < X_MIN || x >= X_MIN + X_WIDTH || !Number.isFinite(z) || z < Z_MIN || z > Z_MAX) {
    reject(400, 'INVALID_POSITION', '海图坐标超出范围。');
  }
  return {x, z};
}

function cell(x, z) {
  return {col: Math.floor((x - X_MIN) / ZONE_SIZE), row: Math.min(ROWS - 1, Math.floor((z - Z_MIN) / ZONE_SIZE))};
}

function adjacentZones(x, z) {
  const {col, row} = cell(x, z);
  const zones = [];
  for (let r = Math.max(0, row - 1); r <= Math.min(ROWS - 1, row + 1); r++) {
    for (let c = col - 1; c <= col + 1; c++) zones.push(r * COLUMNS + (c + COLUMNS) % COLUMNS);
  }
  return zones;
}

function parsePublication(body) {
  let entry;
  try { entry = JSON.parse(body); }
  catch { reject(400, 'INVALID_BODY', '内容格式不正确。'); }
  if (!entry || typeof entry !== 'object' || Array.isArray(entry) ||
      Object.keys(entry).some(key => !['x', 'z', 'text', 'world'].includes(key))) reject(400, 'INVALID_BODY', '内容格式不正确。');
  if (Object.hasOwn(entry, 'world') && entry.world !== WORLD) reject(400, 'INVALID_WORLD', '海图版本不兼容。');
  coordinates(entry.x, entry.z);
  const text = typeof entry.text === 'string' ? entry.text.trim() : '';
  if (!text || text.length > 160 || /[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(text)) {
    reject(400, 'INVALID_TEXT', '留言须为 1–160 个字符，不含控制字符。');
  }
  if (/(?:https?:\/\/|www\.|[a-z\d.!#$%&'*+/=?^_`{|}~-]+@[a-z\d-]+\.[a-z]{2,})/iu.test(text)) {
    reject(400, 'INVALID_TEXT', '留言请勿附上网址或电子邮件。');
  }
  const x = wrapX(X_MIN + 100 * Math.round((entry.x - X_MIN) / 100));
  const z = Z_MIN + 100 * Math.round((entry.z - Z_MIN) / 100);
  const {col, row} = cell(x, z);
  return {x, z, zone: row * COLUMNS + col, text};
}

function bottle(row, now) {
  // Calculate approximate drift at read time. Storage and discovery use the
  // rounded launch cell; the bounded drift never needs a simulation tick.
  const angle = Number.parseInt(row.id.slice(0, 8), 16) / 2 ** 32 * 2 * Math.PI;
  const distance = Math.min(400, Math.max(0, now - row.created_at) / DAY * 40);
  return {
    id: row.id, text: row.text,
    x: wrapX(row.x + Math.round(Math.cos(angle) * distance)),
    z: Math.max(Z_MIN, Math.min(Z_MAX, row.z + Math.round(Math.sin(angle) * distance))),
    createdAt: row.created_at, expiresAt: row.expires_at
  };
}

async function listNearby(db, search, now) {
  const {x, z, world, cursor} = Object.fromEntries(search);
  if ([...search.keys()].length !== new Set(search.keys()).size ||
      [...search.keys()].some(key => !['x', 'z', 'world', 'cursor'].includes(key))) reject(400, 'INVALID_QUERY', '请求格式不正确。');
  if (world !== undefined && world !== String(WORLD)) reject(400, 'INVALID_WORLD', '海图版本不兼容。');
  if (!/^-?\d{1,7}(?:\.\d{1,6})?$/.test(x) || !/^-?\d{1,7}(?:\.\d{1,6})?$/.test(z)) {
    reject(400, 'INVALID_POSITION', '海图坐标格式不正确。');
  }
  const pos = coordinates(Number(x), Number(z));
  let beforeTime = now + 1, beforeId = '';
  if (cursor !== undefined) {
    const [time, id] = cursor.split('.');
    if (!/^\d{13}$/.test(time) || !UUID.test(id) || cursor.length !== 50 || Number(time) > now) {
      reject(400, 'INVALID_CURSOR', '海域分页已失效，请重新查看。');
    }
    beforeTime = Number(time);
    beforeId = id;
  }
  // Limit each indexed cell before merging, so storage growth cannot make a
  // dense cell scan or sort every published bottle on a public request. A
  // batch also stays within D1's limit of five terms in a compound SELECT.
  const zones = adjacentZones(pos.x, pos.z);
  const limit = PAGE_SIZE + 1;
  const cellPage = `SELECT id, text, x, z, created_at, expires_at FROM bottles
    WHERE world = 1 AND zone = ? AND hidden_at IS NULL AND created_at > ? AND (created_at, id) < (?, ?)
    ORDER BY created_at DESC, id DESC LIMIT ${limit}`;
  const pages = await db.batch(zones.map(zone => statement(db, cellPage, zone, now - TTL, beforeTime, beforeId)));
  const results = pages.flatMap(page => page.results);
  results.sort((a, b) => b.created_at - a.created_at || (a.id < b.id ? 1 : -1));
  const bottles = results.slice(0, PAGE_SIZE);
  const last = bottles.at(-1);
  return {bottles: bottles.map(row => bottle(row, now)), nextCursor: results.length > PAGE_SIZE ? `${last.created_at}.${last.id}` : null};
}

async function signedRequest(request, url, env, origin, now, action, id) {
  const body = await readBody(request);
  const auth = await authenticate(request, url, env.CHALLENGE_SECRET, origin, now, body);
  const {owner, nonce, networkKey} = auth;
  if (url.search || (action !== 'publish' && body && !(action === 'report' && body === '{}'))) {
    reject(400, 'INVALID_BODY', '请求不接受附加内容。');
  }
  const db = env.DB;
  const requestId = crypto.randomUUID();
  const day = Math.floor(now / DAY);
  const start = day * DAY;
  const end = start + DAY;
  const limits = budgets[action];
  const admit = statement(db, `INSERT INTO admissions(challenge, request_id, action, owner_id, network_key, admitted_at, expires_at)
    SELECT ?, ?, ?, ?, ?, ?, ?
    WHERE COALESCE((SELECT total FROM daily_usage WHERE day = ? AND action = ?), 0) < ?
      AND NOT EXISTS (SELECT 1 FROM admissions WHERE owner_id = ? AND action = ? AND admitted_at >= ? LIMIT 1 OFFSET ?)
      AND NOT EXISTS (SELECT 1 FROM admissions WHERE network_key = ? AND action = ? AND admitted_at >= ? LIMIT 1 OFFSET ?)
    ON CONFLICT(challenge) DO NOTHING RETURNING challenge`, nonce, requestId, action, owner, networkKey, now, end + CHALLENGE_TTL,
    day, action, limits.total, owner, action, start, limits.owner - 1, networkKey, action, start, limits.network - 1);
  // A replay sees the original admission ID. D1 evaluates admission and the
  // effect transactionally, including concurrent requests or an uncertain reply.
  const admitted = 'EXISTS (SELECT 1 FROM admissions WHERE challenge = ? AND request_id = ?)';
  const guard = [nonce, requestId];
  const queries = [];
  let published;
  if (action === 'publish') {
    const entry = parsePublication(body);
    published = {id: crypto.randomUUID(), x: entry.x, z: entry.z, text: entry.text, created_at: now, expires_at: now + TTL};
    queries.push(statement(db, `INSERT INTO bottles(id, owner_id, world, zone, x, z, text, created_at, expires_at)
      SELECT ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE ${admitted}`, published.id, owner, WORLD, entry.zone,
      entry.x, entry.z, entry.text, now, now + TTL, ...guard));
  } else if (action === 'mine') {
    queries.push(statement(db, `SELECT id, text, x, z, created_at, expires_at FROM bottles
      WHERE owner_id = ? AND created_at > ? AND ${admitted} ORDER BY created_at DESC, id DESC LIMIT 90`, owner, now - TTL, ...guard));
  } else if (action === 'withdraw') {
    queries.push(statement(db, `DELETE FROM bottles WHERE id = ? AND owner_id = ? AND expires_at > ? AND ${admitted} RETURNING id`,
      id, owner, now, ...guard));
  } else {
    const reportable = 'id = ? AND owner_id != ? AND expires_at > ? AND hidden_at IS NULL';
    queries.push(statement(db, `INSERT INTO reports(bottle_id, reporter_id, created_at) SELECT id, ?, ? FROM bottles
      WHERE ${reportable} AND ${admitted}
      AND NOT EXISTS (SELECT 1 FROM reports WHERE bottle_id = ? LIMIT 1 OFFSET 24)
      ON CONFLICT(bottle_id, reporter_id) DO NOTHING`, owner, now, id, owner, now, ...guard, id));
    queries.push(statement(db, `SELECT 1 FROM bottles WHERE ${reportable} AND ${admitted}`, id, owner, now, ...guard));
  }

  const [accepted, result, available] = await db.batch([admit, ...queries]);
  // D1's change count can include writes made by triggers or foreign keys.
  if (!accepted.results.length) {
    if (await statement(db, 'SELECT 1 FROM admissions WHERE challenge = ?', nonce).first()) {
      reject(409, 'REPLAY', '这个请求已经处理，请刷新漂流瓶状态。');
    }
    reject(429, 'RATE_LIMIT', '今日的海上邮量已达上限。', Math.ceil((end - now) / 1000));
  }
  if (action === 'publish') return response({bottle: bottle(published, now)}, origin, 201);
  if (action === 'mine') return response({bottles: result.results.map(row => bottle(row, now))}, origin);
  if ((action === 'withdraw' && !result.results.length) || (action === 'report' && !available.results.length)) {
    reject(404, 'BOTTLE_NOT_FOUND', '找不到这只漂流瓶。');
  }
  return response({ok: true}, origin);
}

async function encounters(request, url, env, origin, now, route) {
  if (env.ENCOUNTERS_ENABLED !== 'true' || !env.ENCOUNTERS) {
    reject(503, 'ENCOUNTERS_UNAVAILABLE', '海上偶遇暂不可用。', 60);
  }
  if (url.search) reject(400, 'INVALID_QUERY', '请求格式不正确。');
  if (route === 'GET /v1/encounters/health') return response({ok: true, world: WORLD}, origin);
  if (route === 'GET /v1/encounters/challenge') {
    return response({challenge: await challenge(env.CHALLENGE_SECRET, url, origin, now, ENCOUNTER_SCOPE)}, origin);
  }
  if (route === 'POST /v1/encounters/ticket') {
    const body = await readBody(request);
    if (body) reject(400, 'INVALID_BODY', '偶遇凭证请求不接受正文。');
    const auth = await authenticate(request, url, env.CHALLENGE_SECRET, origin, now, body, ENCOUNTER_SCOPE);
    const instance = env.ENCOUNTERS.getByName('world-1');
    const result = await instance.fetch('https://encounters.internal/ticket', {
      method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(auth)
    });
    return response(await result.json(), origin, result.status, result.status === 429 ? 60 : undefined);
  }
  if (route === 'GET /v1/encounters/socket') {
    const [protocol, ticket, ...extra] = (request.headers.get('Sec-WebSocket-Protocol') || '').split(',').map(part => part.trim());
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket' ||
        protocol !== ENCOUNTER_PROTOCOL || !UUID.test(ticket) || extra.length) {
      reject(400, 'INVALID_SOCKET', '偶遇连接格式不正确。');
    }
    return env.ENCOUNTERS.getByName('world-1').fetch('https://encounters.internal/socket', {
      headers:{Upgrade:'websocket', 'Sec-WebSocket-Protocol':ENCOUNTER_PROTOCOL, 'X-LS-Encounter-Ticket':ticket}
    });
  }
  reject(404, 'NOT_FOUND', '找不到海上偶遇的这个入口。');
}

export async function prune(db, now) {
  // Child reports cascade on removal and are capped at 24 per bottle.
  await db.batch([
    statement(db, 'DELETE FROM bottles WHERE id IN (SELECT id FROM bottles WHERE expires_at <= ? ORDER BY expires_at LIMIT 50)', now),
    statement(db, 'DELETE FROM admissions WHERE challenge IN (SELECT challenge FROM admissions WHERE expires_at <= ? ORDER BY expires_at LIMIT 200)', now),
    statement(db, 'DELETE FROM daily_usage WHERE day < ? AND (day, action) IN (SELECT day, action FROM daily_usage WHERE day < ? ORDER BY day LIMIT 20)',
      Math.floor(now / DAY) - 1, Math.floor(now / DAY) - 1)
  ]);
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin');
    if (!origin || origin !== env.ALLOWED_ORIGIN) return response({code: 'ORIGIN_DENIED', message: '此站点无权访问海上邮局。'}, null, 403);
    const url = new URL(request.url);
    const now = Date.now();
    try {
      if (url.href.length > 1024) reject(414, 'INVALID_QUERY', '请求过长。');
      if (request.method === 'OPTIONS') return response(null, origin, 204);
      if (env.ONLINE_ENABLED === 'false' || !env.CHALLENGE_SECRET || env.CHALLENGE_SECRET.length < 32) {
        reject(503, 'UNAVAILABLE', '海上邮局暂时休息。', 60);
      }
      if (env.REQUEST_LIMITER) {
        const network = request.headers.get('CF-Connecting-IP');
        if (network && !(await env.REQUEST_LIMITER.limit({key: network})).success) reject(429, 'RATE_LIMIT', '请稍后再试。', 60);
      }
      const route = `${request.method} ${url.pathname}`;
      if (url.pathname.startsWith('/v1/encounters/')) return await encounters(request, url, env, origin, now, route);
      if (!env.DB) reject(503, 'UNAVAILABLE', '海上邮局暂时休息。', 60);
      if (route === 'GET /v1/health') {
        await statement(env.DB, 'SELECT 1 FROM bottles LIMIT 1').first();
        return response({ok: true, world: WORLD}, origin);
      }
      if (route === 'GET /v1/challenge') return response({challenge: await challenge(env.CHALLENGE_SECRET, url, origin, now)}, origin);
      if (route === 'GET /v1/bottles') return response(await listNearby(env.DB, url.searchParams, now), origin);
      if (route === 'POST /v1/bottles') return await signedRequest(request, url, env, origin, now, 'publish');
      if (route === 'GET /v1/bottles/mine') return await signedRequest(request, url, env, origin, now, 'mine');
      const [, id, suffix] = /^\/v1\/bottles\/([^/]+)(\/report)?$/.exec(url.pathname) ?? [];
      if (UUID.test(id)) {
        if (!suffix && request.method === 'DELETE') return await signedRequest(request, url, env, origin, now, 'withdraw', id);
        if (suffix && request.method === 'POST') return await signedRequest(request, url, env, origin, now, 'report', id);
      }
      reject(404, 'NOT_FOUND', '找不到海上邮局的这个入口。');
    } catch (error) {
      if (error instanceof ApiError) return response({code: error.code, message: error.message}, origin, error.status, error.retryAfter);
      return response({code: 'UNAVAILABLE', message: '海上邮局暂时休息。'}, origin, 503, 60);
    }
  },

  async scheduled(_controller, env, ctx) {
    if (env.DB) ctx.waitUntil(prune(env.DB, Date.now()));
  }
};
