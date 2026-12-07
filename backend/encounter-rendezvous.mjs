export const ENCOUNTER_SCOPE = 'lonelysail:encounters:v1';
export const ENCOUNTER_PROTOCOL = 'lonelysail-encounters-v1';
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const identity = /^[A-Za-z0-9_-]{43}$/;
const SOCKET_LIMIT = 48, TICKET_LIMIT = 512;
const TICKET_LIFETIME = 30_000, JOIN_LIFETIME = 15_000, LEASE_LIFETIME = 90_000;
const PAIR_LIFETIME = 30_000, PAIR_COOLDOWN = 60_000;
const INVITE_LIMIT = 48, INVITE_LIFETIME = 15 * 60_000, INVITE_ROOM_LIFETIME = 6 * 60 * 60_000;
const EXPRESSTURN_ENDPOINT = 'free.expressturn.com:3478';

function fields(value, ...names) {
  return value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === names.length && names.every(key => Object.hasOwn(value, key));
}

function expressTurn(value) {
  if (typeof value !== 'string' || value.length > 2048) return null;
  let config;
  try { config = JSON.parse(value); } catch { return null; }
  if (!fields(config, 'endpoint', 'username', 'password') || config.endpoint !== EXPRESSTURN_ENDPOINT) return null;
  const {endpoint, username, password} = config;
  const credential = /^[!-~]{1,512}$/;
  if (typeof username !== 'string' || !credential.test(username) ||
      typeof password !== 'string' || !credential.test(password)) return null;
  return {urls:[`turn:${endpoint}?transport=udp`, `turn:${endpoint}?transport=tcp`], username, credential:password};
}

function nearby(a, b) {
  if (a.col === null || b.col === null) return false;
  const dx = Math.abs(a.col - b.col);
  return Math.min(dx, 32 - dx) <= 1 && Math.abs(a.row - b.row) <= 1;
}

function canPair(a, b) {
  if (a.owner === b.owner) return false;
  if (a.invite || b.invite) return Boolean(a.invite && a.invite === b.invite);
  return nearby(a, b);
}

function validCell(col, row) {
  return Number.isInteger(col) && col >= 0 && col < 32 &&
    Number.isInteger(row) && row >= 0 && row < 16;
}

function validDescription(description, allowRelay) {
  return fields(description, 'type', 'sdp') && ['offer', 'answer'].includes(description.type) &&
    typeof description.sdp === 'string' && description.sdp.length <= 12_000 &&
    description.sdp.startsWith('v=0') &&
    /(?:^|\r?\n)m=application\s/.test(description.sdp) &&
    !/(?:^|\r?\n)m=(?!application\s)/.test(description.sdp) &&
    (allowRelay || !/(?:^|\r?\n)a=candidate:[^\r\n]*\styp\s+relay(?:\s|$)/i.test(description.sdp));
}

function websocketReply(ws, message) {
  try { ws.send(JSON.stringify(message)); }
  catch { ws.close(1011, 'SIGNAL_UNAVAILABLE'); }
}

function failure(status, code) {
  return Response.json({code}, {status});
}

// Cloudflare's hibernation API retains the bounded session state per socket.
// Short-lived admission state survives eviction in this object's private SQLite.
export class EncounterRendezvous {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    this.turnServer = env.ENCOUNTER_RELAY_ENABLED === 'true' ? expressTurn(env.ENCOUNTER_EXPRESSTURN) : null;
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS tickets (
      nonce TEXT PRIMARY KEY, ticket TEXT UNIQUE, owner TEXT NOT NULL, network TEXT NOT NULL,
      issued_at INTEGER NOT NULL, ticket_expires_at INTEGER NOT NULL, replay_expires_at INTEGER NOT NULL
    )`);
    this.sql.exec('CREATE INDEX IF NOT EXISTS tickets_expiry ON tickets(replay_expires_at)');
    // As in LonelySky's private room reservations, membership is scoped to a
    // bounded room and survives a lost WebSocket without reopening its guest slot.
    this.sql.exec(`CREATE TABLE IF NOT EXISTS invitations (
      code TEXT PRIMARY KEY, owner TEXT UNIQUE NOT NULL, guest TEXT,
      expires_at INTEGER NOT NULL, retire_at INTEGER NOT NULL
    )`);
  }

  async fetch(request) {
    if (this.env.ENCOUNTERS_ENABLED !== 'true') return failure(503, 'ENCOUNTERS_UNAVAILABLE');
    const {pathname} = new URL(request.url);
    if (pathname === '/ticket' && request.method === 'POST') return this.issueTicket(request);
    if (pathname === '/socket' && request.headers.get('Upgrade')?.toLowerCase() === 'websocket') return this.accept(request);
    return failure(404, 'NOT_FOUND');
  }

  async issueTicket(request) {
    const auth = await request.json();
    const now = Date.now();
    if (!identity.test(auth.owner) || !identity.test(auth.networkKey) || !UUID.test(auth.nonce) ||
        !Number.isSafeInteger(auth.challengeExpiresAt) || auth.challengeExpiresAt <= now ||
        auth.challengeExpiresAt > now + 120_000) return failure(401, 'INVALID_SIGNATURE');
    this.expireSessions(now);
    this.expireTickets(now);
    if (this.sql.exec('SELECT 1 FROM tickets WHERE nonce = ?', auth.nonce).toArray().length) return failure(409, 'ENCOUNTER_REPLAY');
    const members = this.members();
    if ((members.length >= SOCKET_LIMIT && !members.some(([, state]) => state.owner === auth.owner)) || this.sql.exec('SELECT count(*) AS total FROM tickets').one().total >= TICKET_LIMIT ||
        this.sql.exec('SELECT 1 FROM tickets WHERE owner = ? AND issued_at > ? LIMIT 1 OFFSET 5', auth.owner, now - 60_000).toArray().length ||
        this.sql.exec('SELECT 1 FROM tickets WHERE network = ? AND issued_at > ? LIMIT 1 OFFSET 11', auth.networkKey, now - 60_000).toArray().length) {
      return failure(429, 'ENCOUNTERS_BUSY');
    }
    const ticket = crypto.randomUUID();
    this.sql.exec(`INSERT INTO tickets (nonce,ticket,owner,network,issued_at,ticket_expires_at,replay_expires_at)
      VALUES (?,?,?,?,?,?,?)`, auth.nonce, ticket, auth.owner, auth.networkKey, now,
      now + TICKET_LIFETIME, Math.max(now + 60_000, auth.challengeExpiresAt));
    await this.schedule(now);
    return Response.json({ticket});
  }

  async accept(request) {
    const ticket = request.headers.get('X-LS-Encounter-Ticket');
    if (!UUID.test(ticket)) return failure(401, 'INVALID_TICKET');
    const now = Date.now();
    this.expireSessions(now);
    const row = this.sql.exec('SELECT owner FROM tickets WHERE ticket = ? AND ticket_expires_at > ?', ticket, now).toArray()[0];
    if (!row) return failure(401, 'INVALID_TICKET');
    const members = this.members();
    const older = members.find(([, state]) => state.owner === row.owner);
    if (!older && members.length >= SOCKET_LIMIT) return failure(429, 'ENCOUNTERS_BUSY');
    // No await between reading and consuming the capability or creating the socket.
    this.sql.exec('UPDATE tickets SET ticket = NULL WHERE ticket = ?', ticket);
    if (older) this.end(...older, 1000, 'SUPERSEDED');

    const [client, socket] = Object.values(new WebSocketPair());
    const session = crypto.randomUUID();
    this.ctx.acceptWebSocket(socket, [session]);
    socket.serializeAttachment({owner:row.owner, session, col:null, row:null, expires:now + JOIN_LIFETIME,
      pair:null, skipped:null, lastJoin:0, windowAt:now, windowCount:0});
    await this.schedule(now);
    return new Response(null, {status:101, webSocket:client, headers:{'Sec-WebSocket-Protocol':ENCOUNTER_PROTOCOL}});
  }

  members() {
    const result = [];
    for (const ws of this.ctx.getWebSockets()) {
      const state = ws.deserializeAttachment();
      if (state && ws.readyState === 1) result.push([ws, state]);
    }
    return result;
  }

  peer(state) {
    if (!state.pair) return null;
    const ws = this.ctx.getWebSockets(state.pair.peer)[0];
    const other = ws?.deserializeAttachment();
    return ws?.readyState === 1 && other?.pair?.id === state.pair.id &&
      other.pair.peer === state.session ? [ws, other] : null;
  }

  release(ws, state, now, coolOff = false) {
    const pair = state.pair;
    if (!pair) return;
    const other = this.peer(state);
    state.pair = null;
    state.lastReleasedPair = pair.id;
    if (coolOff && other) state.skipped = {session:other[1].session, until:now + PAIR_COOLDOWN};
    ws.serializeAttachment(state);
    if (ws.readyState === 1) websocketReply(ws, {type:'left', pairId:pair.id});
    if (other) {
      const [peer, member] = other;
      member.pair = null;
      member.lastReleasedPair = pair.id;
      if (coolOff) member.skipped = {session:state.session, until:now + PAIR_COOLDOWN};
      peer.serializeAttachment(member);
      websocketReply(peer, {type:'left', pairId:pair.id});
    }
  }

  end(ws, state, code, reason) {
    this.release(ws, state, Date.now());
    ws.serializeAttachment(null);
    ws.close(code, reason);
  }

  expireSessions(now) {
    for (const [ws, snapshot] of this.members()) {
      // The previous iteration may have already removed this member's pair.
      const state = ws.deserializeAttachment();
      if (!state) continue;
      if (state.inviteRetiresAt <= now) this.closeInvitation(state.invite, 'expired');
      else if (snapshot.expires <= now) this.end(ws, state, 1001, 'LEASE_EXPIRED');
      else if (state.pair?.deadline && state.pair.deadline <= now) this.release(ws, state, now, true);
    }
  }

  expireTickets(now) {
    this.sql.exec('DELETE FROM tickets WHERE replay_expires_at <= ?', now);
  }

  closeInvitation(code, reason, except = null) {
    this.sql.exec('DELETE FROM invitations WHERE code = ?', code);
    for (const [ws, {invite}] of this.members()) {
      if (invite !== code || ws === except) continue;
      const state = ws.deserializeAttachment();
      websocketReply(ws, {type:'invite-rejected', reason});
      this.end(ws, state, 1000, reason === 'revoked' ? 'INVITE_REVOKED' : 'INVITE_EXPIRED');
    }
  }

  expireInvitations(now) {
    const expired = this.sql.exec(`SELECT code FROM invitations
      WHERE retire_at <= ? OR (guest IS NULL AND expires_at <= ?)`, now, now).toArray();
    for (const {code} of expired) this.closeInvitation(code, 'expired');
  }

  async schedule(now) {
    let next = this.sql.exec('SELECT min(replay_expires_at) AS expires FROM tickets').one().expires ?? Infinity;
    const invitation = this.sql.exec(`SELECT min(CASE WHEN guest IS NULL THEN expires_at ELSE retire_at END)
      AS expires FROM invitations`).one().expires;
    next = Math.min(next, invitation ?? Infinity);
    for (const [, state] of this.members()) next = Math.min(next, state.expires, state.pair?.deadline || Infinity);
    const alarm = await this.ctx.storage.getAlarm();
    if (Number.isFinite(next) && (alarm === null || next < alarm)) {
      await this.ctx.storage.setAlarm(Math.max(now + 1, next));
    }
  }

  async alarm() {
    const now = Date.now();
    this.expireTickets(now);
    this.expireInvitations(now);
    this.expireSessions(now);
    await this.schedule(now);
  }

  match(ws, state, now) {
    // Cooldown prevents two open sockets from retrying each other. A new one-use
    // ticket creates a new socket session, so recovery can match immediately.
    const blocked = (member, session) => member.skipped?.session === session && member.skipped.until > now;
    for (const [peer, other] of this.members()) {
      if (peer === ws || other.pair || other.expires <= now || !canPair(state, other) ||
          blocked(state, other.session) || blocked(other, state.session)) continue;
      this.pairSockets(ws, state, peer, other, now);
      return;
    }
  }

  pairSockets(ws, state, peer, other, now, iceServer = null) {
    const id = crypto.randomUUID(), offerer = state.session < other.session;
    const attempt = {id, phase:'offer', deadline:now + PAIR_LIFETIME, relay:iceServer !== null};
    state.pair = {...attempt, peer:other.session, offerer};
    other.pair = {...attempt, peer:state.session, offerer:!offerer};
    ws.serializeAttachment(state);
    peer.serializeAttachment(other);
    const packet = {type:'pair', pairId:id};
    if (iceServer) packet.iceServer = iceServer;
    else if (state.invite && this.turnServer) packet.relayAvailable = true;
    websocketReply(ws, {...packet, offerer});
    websocketReply(peer, {...packet, offerer:!offerer});
  }

  requestTurn(ws, state, pairId, now) {
    const pair = state.pair;
    if (!this.turnServer || !state.invite || pair?.id !== pairId || pair.relay) return false;
    const other = this.peer(state);
    if (!other || !canPair(state, other[1])) return false;
    const [peer, member] = other;
    if (!member.pair.turnRequested) {
      pair.turnRequested = true;
      ws.serializeAttachment(state);
      return false;
    }
    // Both original private sockets requested fallback. Replace the direct pair
    // before sending credentials so delayed descriptions cannot affect the retry.
    this.pairSockets(ws, state, peer, member, now, this.turnServer);
    return true;
  }

  enterInvitation(ws, state, room, now) {
    if (state.invite !== room.code) {
      this.release(ws, state, now);
      Object.assign(state, {invite:room.code, inviteRetiresAt:room.retire_at, col:null, row:null, skipped:null});
    }
    state.expires = now + LEASE_LIFETIME;
    ws.serializeAttachment(state);
  }

  createInvitation(ws, state, now) {
    this.expireInvitations(now);
    state = ws.deserializeAttachment();
    if (!state) return;
    let room = this.sql.exec('SELECT * FROM invitations WHERE owner = ?', state.owner).toArray()[0];
    if (room?.expires_at <= now) {
      // Explicitly creating another link can replace an expired link. Rejoining
      // its existing room still works until the host creates a new invitation.
      this.closeInvitation(room.code, 'revoked', ws);
      state = ws.deserializeAttachment();
      room = null;
    }
    if (!room) {
      if (this.sql.exec('SELECT count(*) AS total FROM invitations').one().total >= INVITE_LIMIT) {
        return websocketReply(ws, {type:'invite-rejected', reason:'unavailable'});
      }
      room = {code:crypto.randomUUID(), expires_at:now + INVITE_LIFETIME, retire_at:now + INVITE_ROOM_LIFETIME};
      this.sql.exec('INSERT INTO invitations (code, owner, expires_at, retire_at) VALUES (?, ?, ?, ?)',
        room.code, state.owner, room.expires_at, room.retire_at);
    }
    this.enterInvitation(ws, state, room, now);
    websocketReply(ws, {type:'invite-ready', code:room.code, expiresAt:room.expires_at});
    if (!state.pair) this.match(ws, state, now);
  }

  joinInvitation(ws, state, code, now) {
    const alreadyJoined = state.invite === code;
    const room = UUID.test(code) && this.sql.exec('SELECT * FROM invitations WHERE code = ?', code).toArray()[0];
    if (!room) return websocketReply(ws, {type:'invite-rejected', reason:'expired'});
    if (room.retire_at <= now || (!room.guest && room.expires_at <= now)) {
      this.closeInvitation(code, 'expired');
      if (!alreadyJoined) websocketReply(ws, {type:'invite-rejected', reason:'expired'});
      return;
    }
    const host = state.owner === room.owner;
    if (!host) {
      if (room.guest && room.guest !== state.owner) {
        return websocketReply(ws, {type:'invite-rejected', reason:'full'});
      }
      // No await between checking and consuming the second seat.
      if (!room.guest) this.sql.exec('UPDATE invitations SET guest = ? WHERE code = ?', state.owner, code);
    }
    this.enterInvitation(ws, state, room, now);
    if (!alreadyJoined) websocketReply(ws, {type:'invite-joined', code, expiresAt:room.expires_at, host});
    if (!state.pair) this.match(ws, state, now);
  }

  revokeInvitation(ws, state, code) {
    if (UUID.test(code) && this.sql.exec('SELECT 1 FROM invitations WHERE code = ? AND owner = ?', code, state.owner).toArray().length) {
      this.closeInvitation(code, 'revoked');
      if (state.invite !== code) websocketReply(ws, {type:'invite-rejected', reason:'revoked'});
    } else {
      websocketReply(ws, {type:'invite-rejected', reason:'unavailable'});
    }
  }

  async webSocketMessage(ws, raw) {
    let state = ws.deserializeAttachment();
    if (!state) return;
    if (this.env.ENCOUNTERS_ENABLED !== 'true') {
      this.end(ws, state, 1001, 'ENCOUNTERS_UNAVAILABLE');
      return;
    }
    const now = Date.now();
    if (now - state.windowAt >= 1000) {
      state.windowAt = now;
      state.windowCount = 0;
    }
    if (++state.windowCount > 12) {
      this.end(ws, state, 1008, 'SIGNAL_RATE_LIMIT');
      return;
    }
    ws.serializeAttachment(state);
    this.expireSessions(now);
    state = ws.deserializeAttachment();
    if (!state) return;

    let message;
    if (typeof raw === 'string' && raw.length <= 16_384) {
      try { message = JSON.parse(raw); } catch { /* Reject malformed messages below. */ }
    }
    if (message?.type === 'invite-create' && fields(message, 'type')) {
      if (now - (state.lastInvite ?? 0) < 1000) return;
      state.lastInvite = now;
      ws.serializeAttachment(state);
      this.createInvitation(ws, state, now);
      await this.schedule(now);
    } else if (message?.type === 'join' && fields(message, 'type', 'invite') && typeof message.invite === 'string') {
      if (now - (state.lastPrivateJoin ?? 0) < 1000) return;
      state.lastPrivateJoin = now;
      ws.serializeAttachment(state);
      this.joinInvitation(ws, state, message.invite, now);
      await this.schedule(now);
    } else if (message?.type === 'invite-revoke' && fields(message, 'type', 'invite') && typeof message.invite === 'string') {
      this.revokeInvitation(ws, state, message.invite);
    } else if (message?.type === 'join' && fields(message, 'type', 'col', 'row') && validCell(message.col, message.row)) {
      if (state.invite) return;
      if (now - state.lastJoin < 1000) return;
      if (state.col !== message.col || state.row !== message.row) state.skipped = null;
      Object.assign(state, {col:message.col, row:message.row, expires:now + LEASE_LIFETIME, lastJoin:now});
      ws.serializeAttachment(state);
      const peer = this.peer(state);
      if (state.pair && (!peer || !nearby(state, peer[1]))) this.release(ws, state, now);
      if (!state.pair) this.match(ws, state, now);
      await this.schedule(now);
    } else if (message?.type === 'leave' && fields(message, 'type', 'pairId') && UUID.test(message.pairId)) {
      if (state.pair?.id === message.pairId) this.release(ws, state, now, true);
    } else if (message?.type === 'turn-request' && fields(message, 'type', 'pairId') && UUID.test(message.pairId)) {
      if (this.requestTurn(ws, state, message.pairId, now)) await this.schedule(now);
    } else if (message?.type === 'signal' && fields(message, 'type', 'pairId', 'description') &&
        UUID.test(message.pairId)) {
      const pair = state.pair;
      if (pair ? pair.id !== message.pairId : state.lastReleasedPair === message.pairId) return;
      if (!validDescription(message.description, pair?.relay === true)) {
        this.end(ws, state, 1008, 'INVALID_SIGNAL');
        return;
      }
      if (!pair) return;
      const type = message.description.type;
      if (pair.phase !== type || pair.offerer !== (type === 'offer')) return;
      const other = this.peer(state);
      if (!other) {
        this.release(ws, state, now);
        return;
      }
      const [peer, member] = other;
      pair.phase = member.pair.phase = type === 'offer' ? 'answer' : 'connected';
      if (type === 'answer') pair.deadline = member.pair.deadline = 0;
      ws.serializeAttachment(state);
      peer.serializeAttachment(member);
      websocketReply(peer, {type:'signal', pairId:pair.id, description:message.description});
    } else {
      this.end(ws, state, 1008, 'INVALID_SIGNAL');
    }
  }

  webSocketClose(ws, code) {
    const state = ws.deserializeAttachment();
    if (state) {
      this.release(ws, state, Date.now());
      ws.serializeAttachment(null);
    }
    if (code >= 1000 && code < 5000 && ![1004, 1005, 1006, 1015].includes(code)) ws.close(code);
    else ws.close();
  }

  webSocketError(ws) {
    this.webSocketClose(ws, 1011);
  }
}
