import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {test} from 'node:test';
import worker, {EncounterRendezvous} from './worker.mjs';
import {ENCOUNTER_PROTOCOL, ENCOUNTER_SCOPE, UUID} from './encounter-rendezvous.mjs';

const origin = 'https://staging.example.test', api = 'https://api.example.test';
const ticketPath = '/v1/encounters/ticket';
const encoder = new TextEncoder();
const turnConfig = {endpoint:'free.expressturn.com:3478',username:'test-turn-user',password:'test-turn-password'};

function fixture(overrides = {}) {
  const db = new DatabaseSync(':memory:');
  const sockets = [];
  let alarm = null;
  const ctx = {
    storage: {
      sql: {
        exec(query, ...params) {
          const statement = db.prepare(query);
          return {
            toArray: () => statement.all(...params),
            one: () => statement.get(...params),
            run: () => statement.run(...params)
          };
        }
      },
      getAlarm: async () => alarm,
      setAlarm: async next => { alarm = next; }
    },
    getWebSockets: tag => sockets.filter(ws => tag === undefined || tag === ws.state?.session)
  };
  // Cloudflare executes mutating statements when exec is called.
  const execute = ctx.storage.sql.exec;
  ctx.storage.sql.exec = (query, ...params) => {
    const cursor = execute(query, ...params);
    if (!query.trimStart().startsWith('SELECT')) cursor.run();
    return cursor;
  };
  const env = {ALLOWED_ORIGIN:origin, ENCOUNTERS_ENABLED:'true', CHALLENGE_SECRET:'a-local-test-secret-long-enough-for-hmac', ...overrides};
  let service = new EncounterRendezvous(ctx, env);
  let lastInternal;
  env.ENCOUNTERS = {getByName(name) {
    assert.equal(name, 'world-1');
    return {
      fetch: (input, init) => {
        lastInternal = new Request(input, init);
        if (new URL(input).pathname === '/socket') return Response.json({handshake: true});
        return service.fetch(lastInternal);
      }
    };
  }};
  function socket(owner = crypto.randomUUID()) {
    const ws = {
      state:{owner, session:crypto.randomUUID(), col:null, row:null, expires:Date.now() + 15_000,
        pair:null, skipped:null, lastJoin:0, windowAt:Date.now(), windowCount:0},
      readyState:1, messages:[],
      send(raw) { this.messages.push(JSON.parse(raw)); },
      close(code) { this.readyState = 3; this.closeCode = code; },
      serializeAttachment(state) { this.state = structuredClone(state); },
      deserializeAttachment() { return structuredClone(this.state); }
    };
    sockets.push(ws);
    return ws;
  }
  return {
    get service() { return service; },
    get lastInternal() { return lastInternal; },
    get alarm() { return alarm; },
    env, db, socket,
    restart: () => { service = new EncounterRendezvous(ctx, env); },
    runAlarm: async () => { alarm = null; await service.alarm(); },
    write: (socket, message) => service.webSocketMessage(socket, JSON.stringify(message)),
    send(path, options = {}) {
      const headers = new Headers({Origin:origin, ...options.headers});
      return worker.fetch(new Request(api + path, {...options, headers}), env);
    }
  };
}

async function anonymousKey() {
  const keys = await crypto.subtle.generateKey({name:'ECDSA', namedCurve:'P-256'}, true, ['sign', 'verify']);
  return {key:keys.privateKey, publicKey:Buffer.from(await crypto.subtle.exportKey('raw', keys.publicKey)).toString('base64url')};
}

async function signature(keys, challenge, scope = ENCOUNTER_SCOPE) {
  const proof = [scope, api, 'POST', ticketPath, challenge, ''].join('\n');
  const signed = await crypto.subtle.sign({name:'ECDSA', hash:'SHA-256'}, keys.key, encoder.encode(proof));
  return {'X-LS-Key':keys.publicKey, 'X-LS-Challenge':challenge, 'X-LS-Signature':Buffer.from(signed).toString('base64url')};
}

test('separates realtime and bottle challenges, bounds authorization, and forwards only a verified socket request', async () => {
  const f = fixture();
  try {
    const {challenge} = await (await f.send('/v1/encounters/challenge')).json();
    const {challenge:bottleChallenge} = await (await f.send('/v1/challenge', {headers:{Origin:'https://wrong.example.test'}})).json();
    assert.equal(bottleChallenge, undefined);
    const bottleFixture = {...f.env, DB:{}};
    const bottleResponse = await worker.fetch(new Request(api + '/v1/challenge', {headers:{Origin:origin}}), bottleFixture);
    const old = (await bottleResponse.json()).challenge;
    const keys = await anonymousKey();
    async function redeem(token, scope) {
      return f.send(ticketPath, {method:'POST', headers:await signature(keys, token, scope)});
    }
    assert.equal((await redeem(old)).status, 401);
    assert.equal((await redeem(challenge, 'lonelysail:bottles:v1')).status, 401);
    const good = await redeem(challenge);
    assert.equal(good.status, 200);
    const {ticket} = await good.json();
    assert.match(ticket, /^[0-9a-f-]{36}$/);
    assert.equal((await redeem(challenge)).status, 409);

    const socketPath = '/v1/encounters/socket';
    const headers = {Upgrade:'websocket', 'Sec-WebSocket-Protocol':ENCOUNTER_PROTOCOL + ', ' + ticket, 'X-LS-Internal':'untrusted'};
    assert.equal((await f.send(socketPath, {headers:{...headers, Origin:'https://wrong.example.test'}})).status, 403);
    assert.equal((await f.send(socketPath + '?ticket=ignored', {headers})).status, 400);
    assert.equal((await f.send(socketPath, {headers})).status, 200);
    assert.equal(f.lastInternal.headers.get('X-LS-Internal'), null);
    assert.equal(f.lastInternal.headers.get('X-LS-Encounter-Ticket'), ticket);
    for (let i = 0; i < 6; i++) {
      const next = await (await f.send('/v1/encounters/challenge')).json();
      assert.equal((await redeem(next.challenge)).status, i < 5 ? 200 : 429);
    }
    f.env.ENCOUNTERS_ENABLED = 'false';
    assert.equal((await f.send('/v1/encounters/challenge')).status, 503);
  } finally { f.db.close(); }
});

test('pairs one adjacent peer across longitude wrap and restores pair fencing after sleeping', async () => {
  const f = fixture();
  try {
    const write = (socket, message) => f.service.webSocketMessage(socket, JSON.stringify(message));
    const join = (socket, col, row) => write(socket, {type:'join', col, row});
    const a = f.socket(), b = f.socket(), c = f.socket();
    await join(a, 31, 8);
    await join(b, 0, 8);
    await join(c, 0, 8);
    assert.equal(c.messages.length, 0);
    const pair = a.messages[0];
    assert.equal(pair.type, 'pair');
    assert.equal(b.messages[0].pairId, pair.pairId);
    assert.notEqual(pair.offerer, b.messages[0].offerer);
    const offerer = pair.offerer ? a : b, answerer = pair.offerer ? b : a;
    const signal = (socket, type, pairId = pair.pairId) => write(socket, {type:'signal', pairId,
      description:{type, sdp:'v=0\r\nm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\n'}});
    f.restart();
    await signal(c, 'offer');
    await signal(answerer, 'offer');
    assert.equal(offerer.messages.length, 1);
    await signal(offerer, 'offer');
    assert.equal(answerer.messages.at(-1).description.type, 'offer');
    await signal(answerer, 'answer');
    assert.equal(offerer.messages.at(-1).description.type, 'answer');
    assert.equal(offerer.state.pair.deadline, 0);
    await signal(answerer, 'answer');
    assert.equal(offerer.messages.length, 2);

    await write(a, {type:'leave',pairId:pair.pairId});
    a.state.lastJoin = b.state.lastJoin = 0;
    // Once the pair has released, its stale descriptions no longer reach either captain.
    await signal(offerer, 'offer');
    assert.equal(answerer.messages.at(-1).type, 'left');
    await join(a, 31, 8);
    assert.equal(a.state.pair.peer, c.state.session); // Both can still discover a different neighbor.
    assert.notEqual(a.state.pair.id, pair.pairId);
    a.state.lastJoin = 0;
    await join(a, 10, 8);
    assert.equal(a.state.pair, null);
    assert.equal(c.messages.at(-1).type, 'left');

    c.state.expires = Date.now() - 1;
    await f.runAlarm();
    assert.equal(c.closeCode, 1001);
    assert.ok(f.alarm > Date.now());
  } finally { f.db.close(); }
});

test('a failed connection holds its socket pair in cooldown but permits a signed reconnect', async () => {
  const f = fixture();
  try {
    const write = (socket, message) => f.service.webSocketMessage(socket, JSON.stringify(message));
    const join = socket => write(socket, {type:'join',col:31,row:8});
    const a = f.socket(), b = f.socket();
    await join(a);
    await join(b);
    const pairId = a.state.pair.id;

    // The surviving connection can release while the other browser has lost its network.
    await write(a, {type:'leave',pairId});
    a.state.lastJoin = b.state.lastJoin = 0;
    await join(a);
    await join(b);
    assert.equal(a.state.pair, null);
    assert.equal(b.state.pair, null);

    const owner = b.state.owner;
    f.service.webSocketClose(b, 1006);
    const restarted = f.socket(owner);
    await join(restarted);
    assert.equal(a.state.pair.peer, restarted.state.session);
    assert.notEqual(a.state.pair.id, pairId);
  } finally { f.db.close(); }
});

test('a private invitation pairs only its two members and keeps public discovery independent', async () => {
  const f = fixture();
  try {
    const host = f.socket(), guest = f.socket(), otherHost = f.socket(), outsider = f.socket();
    const publicA = f.socket(), publicB = f.socket();
    await f.write(host, {type:'join',col:0,row:8});
    await f.write(host, {type:'invite-create'});
    const ready = host.messages[0];
    assert.equal(ready.type, 'invite-ready');
    assert.match(ready.code, UUID);
    assert.ok(ready.expiresAt > Date.now());
    await f.write(otherHost, {type:'invite-create'});
    assert.notEqual(otherHost.messages[0].code, ready.code);
    await f.write(host, {type:'join',col:0,row:8});
    await f.write(publicA, {type:'join',col:1,row:8});
    await f.write(publicB, {type:'join',col:0,row:8});
    assert.equal(publicA.state.pair.peer, publicB.state.session);
    assert.equal(host.state.col, null);
    assert.equal(host.state.pair, null);

    await f.write(guest, {type:'join',invite:ready.code});
    const [joined, guestPair] = guest.messages;
    const hostPair = host.messages.at(-1);
    assert.deepEqual(joined, {type:'invite-joined',code:ready.code,expiresAt:ready.expiresAt,host:false});
    assert.deepEqual(guestPair, {type:'pair',pairId:hostPair.pairId,offerer:!hostPair.offerer});
    assert.equal(guest.state.col, null);
    assert.equal(otherHost.state.pair, null);
    await f.write(outsider, {type:'join',invite:ready.code});
    assert.deepEqual(outsider.messages, [{type:'invite-rejected',reason:'full'}]);

    const offerer = hostPair.offerer ? host : guest;
    const answerer = hostPair.offerer ? guest : host;
    const sdp = 'v=0\r\nm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\n';
    const offer = {type:'signal',pairId:hostPair.pairId,description:{type:'offer',sdp}};
    await f.write(outsider, offer);
    assert.equal(answerer.messages.at(-1).type, 'pair');
    await f.write(offerer, offer);
    assert.deepEqual(answerer.messages.at(-1), offer);
    const answer = {...offer, description:{type:'answer',sdp}};
    await f.write(answerer, answer);
    assert.deepEqual(offerer.messages.at(-1), answer);
    assert.deepEqual(outsider.messages, [{type:'invite-rejected',reason:'full'}]);
    const messageCount = guest.messages.length;
    guest.state.lastPrivateJoin = 0;
    await f.write(guest, {type:'join',invite:ready.code});
    assert.equal(guest.messages.length, messageCount);
    assert.equal(guest.state.pair.id, guestPair.pairId);
  } finally { f.db.close(); }
});

test('only the creator can revoke, and the registered guest can reconnect after hibernation', async () => {
  const f = fixture();
  try {
    const host = f.socket(), guest = f.socket();
    await f.write(host, {type:'invite-create'});
    const {code} = host.messages[0];
    await f.write(guest, {type:'join',invite:code});
    const firstPair = guest.state.pair.id;
    const hostOwner = host.state.owner, guestOwner = guest.state.owner;
    await f.write(guest, {type:'invite-revoke',invite:code});
    assert.deepEqual(guest.messages.at(-1), {type:'invite-rejected',reason:'unavailable'});
    assert.equal(host.state.pair.id, firstPair);
    f.service.webSocketClose(guest, 1006);
    f.service.webSocketClose(host, 1006);

    const expiredAt = Date.now() - 1;
    f.db.prepare('UPDATE invitations SET expires_at = ?').run(expiredAt);
    f.restart();
    await f.runAlarm();
    const returningHost = f.socket(hostOwner), returningGuest = f.socket(guestOwner), stranger = f.socket();
    await f.write(stranger, {type:'join',invite:code});
    assert.deepEqual(stranger.messages, [{type:'invite-rejected',reason:'full'}]);
    await f.write(returningHost, {type:'join',invite:code});
    await f.write(returningGuest, {type:'join',invite:code});
    assert.deepEqual(returningHost.messages[0], {type:'invite-joined',code,expiresAt:expiredAt,host:true});
    assert.deepEqual(returningGuest.messages[0], {type:'invite-joined',code,expiresAt:expiredAt,host:false});
    assert.equal(returningHost.state.pair.peer, returningGuest.state.session);
    assert.notEqual(returningHost.state.pair.id, firstPair);

    await f.write(returningHost, {type:'invite-revoke',invite:code});
    for (const ws of [returningHost, returningGuest]) {
      assert.ok(ws.messages.some(message => message.type === 'invite-rejected' && message.reason === 'revoked'));
      assert.equal(ws.state, null);
      assert.equal(ws.closeCode, 1000);
    }
    const revokedGuest = f.socket(guestOwner);
    await f.write(revokedGuest, {type:'join',invite:code});
    assert.deepEqual(revokedGuest.messages, [{type:'invite-rejected',reason:'expired'}]);
  } finally { f.db.close(); }
});

test('an alarm removes unclaimed invitations and retires established rooms on schedule', async () => {
  const f = fixture();
  try {
    const waiting = f.socket(), host = f.socket(), guest = f.socket();
    await f.write(waiting, {type:'invite-create'});
    await f.write(host, {type:'invite-create'});
    const waitingCode = waiting.messages[0].code, activeCode = host.messages[0].code;
    await f.write(guest, {type:'join',invite:activeCode});
    const expiredAt = Date.now() - 1;
    f.db.prepare('UPDATE invitations SET expires_at = ? WHERE code = ?').run(expiredAt, waitingCode);
    f.db.prepare('UPDATE invitations SET retire_at = ? WHERE code = ?').run(expiredAt, activeCode);
    f.restart();
    await f.runAlarm();

    for (const ws of [waiting, host, guest]) {
      assert.ok(ws.messages.some(message => message.type === 'invite-rejected' && message.reason === 'expired'));
      assert.equal(ws.state, null);
      assert.equal(ws.closeCode, 1000);
    }
    assert.equal(f.db.prepare('SELECT count(*) AS total FROM invitations').get().total, 0);
    const late = f.socket();
    await f.write(late, {type:'join',invite:waitingCode});
    assert.deepEqual(late.messages, [{type:'invite-rejected',reason:'expired'}]);
    assert.equal(late.readyState, 1);
  } finally { f.db.close(); }
});

test('leaves private pairs direct-only if fallback is disabled or its secret is absent or invalid', async () => {
  const invalid = [undefined, '{', JSON.stringify({...turnConfig, endpoint:'paid.example.test:3478'}),
    JSON.stringify({...turnConfig, password:'  '}), JSON.stringify({...turnConfig, username:'abc\n'})];
  const disabled = [
    {ENCOUNTER_RELAY_ENABLED:'false', ENCOUNTER_EXPRESSTURN:JSON.stringify(turnConfig)},
    ...invalid.map(value => ({ENCOUNTER_RELAY_ENABLED:'true', ENCOUNTER_EXPRESSTURN:value}))
  ];
  for (const settings of disabled) {
    const f = fixture(settings);
    try {
      const host = f.socket(), guest = f.socket();
      await f.write(host, {type:'invite-create'});
      await f.write(guest, {type:'join',invite:host.messages[0].code});
      const direct = host.messages.at(-1);
      assert.equal(direct.type, 'pair');
      assert.equal(direct.relayAvailable, undefined);
      assert.equal(direct.iceServer, undefined);
      const request = {type:'turn-request',pairId:direct.pairId};
      await f.write(host, request);
      await f.write(guest, request);
      assert.equal(host.messages.length, 2);
      assert.equal(guest.messages.length, 2);
      assert.equal(host.state.pair.id, direct.pairId);
      assert.equal(guest.state.pair.id, direct.pairId);
    } finally { f.db.close(); }
  }
});

test('requires both original private sockets and fences old signaling during a single TURN retry', async () => {
  const f = fixture({ENCOUNTER_RELAY_ENABLED:'true', ENCOUNTER_EXPRESSTURN:JSON.stringify(turnConfig)});
  try {
    const host = f.socket(), guest = f.socket(), otherHost = f.socket();
    const publicA = f.socket(), publicB = f.socket();
    await f.write(publicA, {type:'join',col:1,row:8});
    await f.write(publicB, {type:'join',col:0,row:8});
    const publicPair = publicA.messages[0];
    assert.deepEqual(publicPair, {type:'pair',pairId:publicPair.pairId,offerer:publicPair.offerer});
    const publicRequest = {type:'turn-request',pairId:publicPair.pairId};
    await f.write(publicA, publicRequest);
    await f.write(publicB, publicRequest);
    assert.equal(publicA.messages.length, 1);
    assert.equal(publicB.messages.length, 1);

    await f.write(host, {type:'invite-create'});
    await f.write(guest, {type:'join',invite:host.messages[0].code});
    await f.write(otherHost, {type:'invite-create'});
    const direct = host.messages.at(-1), directGuest = guest.messages.at(-1);
    assert.deepEqual(direct, {type:'pair',pairId:direct.pairId,offerer:direct.offerer,relayAvailable:true});
    assert.deepEqual(directGuest, {...direct,offerer:!direct.offerer});
    const request = {type:'turn-request',pairId:direct.pairId};
    await f.write(host, request);
    await f.write(host, request);
    await f.write(otherHost, request);
    assert.equal(host.messages.length, 2);
    assert.equal(guest.messages.length, 2);
    assert.equal(otherHost.messages.length, 1);

    f.restart();
    await f.write(guest, request);
    const retry = host.messages.at(-1), retryGuest = guest.messages.at(-1);
    assert.match(retry.pairId, UUID);
    assert.notEqual(retry.pairId, direct.pairId);
    assert.deepEqual(retry, {type:'pair',pairId:retry.pairId,offerer:direct.offerer,iceServer:{
      urls:[`turn:${turnConfig.endpoint}?transport=udp`, `turn:${turnConfig.endpoint}?transport=tcp`],
      username:turnConfig.username,credential:turnConfig.password
    }});
    assert.deepEqual(retryGuest, {...retry,offerer:!retry.offerer});
    assert.ok(!JSON.stringify([host.state, guest.state]).includes(turnConfig.password));

    for (const ws of [host, guest]) {
      await f.write(ws, request);
      await f.write(ws, {type:'turn-request',pairId:retry.pairId});
    }
    assert.equal(host.messages.length, 3);
    assert.equal(guest.messages.length, 3);
    const offerer = retry.offerer ? host : guest, answerer = retry.offerer ? guest : host;
    const directSdp = 'v=0\r\nm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\n';
    const stale = {type:'signal',pairId:direct.pairId,description:{type:'offer',sdp:directSdp}};
    await f.write(offerer, stale);
    await f.write(answerer, {type:'leave',pairId:direct.pairId});
    assert.equal(answerer.messages.length, 3);
    const sdp = directSdp + 'a=candidate:9 1 udp 0 192.0.2.1 9 typ relay\r\n';
    const offer = {type:'signal',pairId:retry.pairId,description:{type:'offer',sdp}};
    const answer = {...offer,description:{type:'answer',sdp}};
    await f.write(offerer, offer);
    await f.write(answerer, answer);
    assert.deepEqual(answerer.messages.at(-1), offer);
    assert.deepEqual(offerer.messages.at(-1), answer);
    assert.equal(otherHost.messages.length, 1);

    await f.write(offerer, {type:'leave',pairId:retry.pairId});
    await f.write(offerer, offer);
    await f.write(answerer, answer);
    assert.ok(!offerer.state.pair && !answerer.state.pair);
    host.state.skipped = guest.state.skipped = null;
    host.state.lastPrivateJoin = 0;
    await f.write(host, {type:'join',invite:host.messages[0].code});
    const nextDirect = host.messages.at(-1);
    assert.equal(nextDirect.relayAvailable, true);
    assert.equal(nextDirect.iceServer, undefined);
    await f.write(offerer, offer);
    await f.write(answerer, answer);
    assert.equal(offerer.state.pair.id, nextDirect.pairId);
    assert.equal(answerer.state.pair.id, nextDirect.pairId);
  } finally { f.db.close(); }
});

test('rejects relay candidates during the initial direct attempt of an eligible private pair', async () => {
  const f = fixture({ENCOUNTER_RELAY_ENABLED:'true', ENCOUNTER_EXPRESSTURN:JSON.stringify(turnConfig)});
  try {
    const host = f.socket(), guest = f.socket();
    await f.write(host, {type:'invite-create'});
    await f.write(guest, {type:'join',invite:host.messages[0].code});
    const direct = host.messages.at(-1);
    assert.equal(direct.relayAvailable, true);
    const offerer = direct.offerer ? host : guest, answerer = direct.offerer ? guest : host;
    const sdp = 'v=0\r\nm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\na=candidate:9 1 udp 0 192.0.2.1 9 typ relay\r\n';
    await f.write(offerer, {type:'signal',pairId:direct.pairId,description:{type:'offer',sdp}});
    assert.equal(offerer.closeCode, 1008);
    assert.deepEqual(answerer.messages.at(-1), {type:'left',pairId:direct.pairId});
  } finally { f.db.close(); }
});

test('accepts data-only WebRTC descriptions and rejects anonymous WS abuse', async () => {
  const f = fixture();
  try {
    const invalid = f.socket();
    await f.service.webSocketMessage(invalid, JSON.stringify({type:'join',col:32,row:0}));
    assert.equal(invalid.closeCode, 1008);
    const media = f.socket();
    await f.service.webSocketMessage(media, JSON.stringify({type:'signal',pairId:crypto.randomUUID(),
      description:{type:'offer', sdp:'v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n'}}));
    assert.equal(media.closeCode, 1008);
    const relay = f.socket();
    await f.service.webSocketMessage(relay, JSON.stringify({type:'signal',pairId:crypto.randomUUID(),
      description:{type:'offer', sdp:'v=0\r\nm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\na=candidate:9 1 udp 0 192.0.2.1 9 typ relay\r\n'}}));
    assert.equal(relay.closeCode, 1008);
    const burst = f.socket();
    for (let i = 0; i < 13; i++) await f.service.webSocketMessage(burst, '{"type":"join","col":0,"row":0}');
    assert.equal(burst.closeCode, 1008);
  } finally { f.db.close(); }
});
