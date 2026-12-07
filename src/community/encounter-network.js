import { DEPARTURE, Globe } from '../world/geography.js';
import { SeaBottles } from './bottles.js';
import { EncounterPose } from './encounter-pose.js';

// Public encounters use chart cells. Private invitations use a room on the same
// signed socket. Precise boat poses travel on one WebRTC connection.
class EncounterNetwork {
  static protocol='lonelysail-encounters-v1';
  static cellSize=2400;
  static tickMs=500;
  static renewMs=25000;
  static poseTimeoutMs=6000;
  static connectTimeoutMs=15000;
  static peerTimeoutMs=22000;
  static relayWaitMs=25000;
  static pathCheckMs=2000;
  static retryMs=[1500,4000,10000];
  static id=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  static turnUrls=Object.freeze([
    'turn:free.expressturn.com:3478?transport=udp',
    'turn:free.expressturn.com:3478?transport=tcp'
  ]);
  static turnText=/^[\x21-\x7e]{1,512}$/;

  constructor({endpoint,getPose,onStatus,onPose,onPeerLost,isShip,onInvite=()=>{},onInviteRejected=()=>{}}) {
    this.endpoint=new URL(endpoint);
    this.getPose=getPose;
    this.onStatus=onStatus;
    this.onPose=onPose;
    this.onPeerLost=onPeerLost;
    this.onInvite=onInvite;
    this.onInviteRejected=onInviteRejected;
    this.isShip=isShip;
    this.generation=0;
    this.active=false;
    this.status='idle';
    this.retries=0;
    this.socket=null;
    this.peer=null;
    this.attempt=null;
    this.invite=null;
    this.inviteAdmitted=false;
    this.revokeTimer=null;
    this.relayPending=null;
  }

  start(invite=null) {
    if (this.active) return;
    if (invite!==null && invite?.create!==true &&
        (typeof invite?.code!=='string' || !EncounterNetwork.id.test(invite.code))) {
      throw new TypeError('Invalid private sailing invitation');
    }
    this.invite=invite===null ? null : {code:invite.create===true ? null : invite.code.toLowerCase(),host:false};
    this.active=true;
    this.retries=0;
    this.connect(++this.generation);
  }

  stop() {
    if (!this.active) return;
    this.active=false;
    ++this.generation;
    clearTimeout(this.retryTimer);
    this.clearSocket();
    this.invite=null;
    this.setStatus('idle');
  }

  revokeInvite() {
    const invite=this.invite;
    if (!invite?.host || !this.inviteAdmitted || this.revokeTimer!==null ||
        !this.sendSignal({type:'invite-revoke',invite:invite.code})) return false;
    this.revokeTimer=setTimeout(()=>this.rejectInvite('unavailable'),5000);
    this.clearRelayPending();
    this.clearPeer();
    return true;
  }

  rejectInvite(reason) {
    this.clearSocket();
    this.setStatus('unavailable');
    this.onInviteRejected(reason);
  }

  // The current SCTP ICE pair is authoritative, as in LonelySky's inspectPeerPath.
  // Keep raw RTC candidates and addresses inside the transport.
  async inspectPeerPath() {
    const peer=this.peer, pc=peer?.pc;
    if (peer?.channel?.readyState!=='open') return null;
    const ice=pc.sctp?.transport?.iceTransport;
    const hasCurrentPair=typeof ice?.getSelectedCandidatePair==='function';
    const current=hasCurrentPair && ['connected','completed'].includes(ice.state) ? ice.getSelectedCandidatePair() : null;
    if (hasCurrentPair && !current) return null;
    const statistics=await pc.getStats().catch(()=>null);
    if (this.peer!==peer || peer.channel?.readyState!=='open' || !statistics) return null;
    let local=current?.local?.type, remote=current?.remote?.type;
    if (!hasCurrentPair) {
      const selected=new Set();
      for (const entry of statistics.values()) {
        if (entry.type==='transport' && typeof entry.selectedCandidatePairId==='string') selected.add(entry.selectedCandidatePairId);
      }
      if (selected.size!==1) return null;
      const pair=statistics.get([...selected][0]);
      if (pair?.type!=='candidate-pair' || pair.state!=='succeeded') return null;
      local=statistics.get(pair.localCandidateId)?.candidateType;
      remote=statistics.get(pair.remoteCandidateId)?.candidateType;
    }
    const channel=[...statistics.values()].find(entry=>entry.type==='data-channel' && entry.label===EncounterPose.label && entry.state==='open');
    const candidateType=value=>['host','srflx','prflx','relay'].includes(value) ? value : null;
    return {local:candidateType(local),remote:candidateType(remote),
      sent:channel?.messagesSent ?? 0,received:channel?.messagesReceived ?? 0};
  }

  setStatus(status) {
    if (this.status===status) return;
    this.status=status;
    this.onStatus(status);
  }

  sameGeneration(generation) {
    return this.active && this.generation===generation;
  }

  async connect(generation) {
    if (!this.sameGeneration(generation)) return;
    this.setStatus('connecting');
    const attempt=new AbortController();
    const {signal}=attempt;
    this.attempt=attempt;
    const timeout=setTimeout(()=>{
      if (this.attempt===attempt) this.retry(generation);
    },EncounterNetwork.connectTimeoutMs);
    signal.addEventListener('abort',()=>clearTimeout(timeout),{once:true});
    const request=async(path,method='GET',makeHeaders)=>{
      const url=new URL(path,this.endpoint);
      const headers=makeHeaders ? await makeHeaders(url) : undefined;
      const response=await fetch(url,{method,headers,credentials:'omit',cache:'no-store',
        redirect:'error',referrerPolicy:'no-referrer',signal});
      if (!response.ok) {
        const error=new Error('Encounter authentication failed');
        error.terminal=response.status<500 || response.headers.has('Retry-After');
        throw error;
      }
      return response.json();
    };
    try {
      if (!navigator.onLine) throw new Error('Offline');
      const {challenge}=await request('/v1/encounters/challenge');
      const {ticket}=await request('/v1/encounters/ticket','POST',url=>
        SeaBottles.signRequest({domain:'lonelysail:encounters:v1',url,method:'POST',challenge,signal}));
      if (signal.aborted || this.attempt!==attempt || !this.sameGeneration(generation)) return;
      if (typeof ticket!=='string' || !EncounterNetwork.id.test(ticket)) throw new Error('Invalid encounter ticket');
      const target=new URL('/v1/encounters/socket',this.endpoint);
      target.protocol=target.protocol==='https:' ? 'wss:' : 'ws:';
      const socket=new WebSocket(target,[EncounterNetwork.protocol,ticket]);
      this.socket=socket;
      socket.onopen=()=>{
        if (socket!==this.socket || this.attempt!==attempt) return;
        if (socket.protocol!==EncounterNetwork.protocol) { this.retry(generation); return; }
        clearTimeout(timeout);
        this.attempt=null;
        this.openedAt=performance.now();
        this.setStatus('searching');
        this.tick(socket,generation);
        if (this.socket===socket) this.ticker=setInterval(()=>this.tick(socket,generation),EncounterNetwork.tickMs);
      };
      socket.onmessage=event=>{
        if (socket===this.socket) this.receiveSignal(event.data);
      };
      socket.onclose=event=>{
        if (socket!==this.socket) return;
        if (this.revokeTimer!==null) {
          this.rejectInvite('unavailable');
        } else if (event.reason==='SUPERSEDED') {
          this.clearSocket();
          this.setStatus('superseded');
        } else this.retry(generation);
      };
    } catch (error) {
      if (this.attempt!==attempt) return;
      if (error?.terminal) {
        this.clearSocket();
        this.setStatus('unavailable');
      } else this.retry(generation);
    }
  }

  clearSocket() {
    this.attempt?.abort();
    this.attempt=null;
    clearInterval(this.ticker);
    clearTimeout(this.revokeTimer);
    this.revokeTimer=null;
    this.lastJoin=null;
    this.inviteAdmitted=false;
    const socket=this.socket;
    this.socket=null;
    this.clearRelayPending();
    this.clearPeer();
    if (socket) {
      socket.onopen=socket.onmessage=socket.onclose=null;
      try { socket.close(1000,'Leaving encounters'); } catch {}
    }
  }

  retry(generation) {
    if (!this.sameGeneration(generation)) return;
    this.clearSocket();
    const wait=EncounterNetwork.retryMs[this.retries++];
    if (wait===undefined) {
      this.setStatus('unavailable');
      return;
    }
    this.setStatus('retrying');
    this.retryTimer=setTimeout(()=>this.connect(generation),wait*(.85+Math.random()*.3));
  }

  sendSignal(value) {
    const socket=this.socket;
    if (socket?.readyState!==WebSocket.OPEN) return false;
    // LonelySky's WebSocket writer checks both the frame and the resulting send queue.
    const text=JSON.stringify(value);
    const bytes=EncounterPose.utf8Bytes(text);
    if (bytes>16384 || socket.bufferedAmount+bytes>32768) return false;
    try { socket.send(text); return true; }
    catch { return false; }
  }

  sample() {
    const value=this.getPose();
    if (!value || !Number.isFinite(value.x) || !Number.isFinite(value.heading)) return null;
    const pose={x:Globe.xNear(value.x,DEPARTURE.x),z:value.z,
      heading:Math.atan2(Math.sin(value.heading),Math.cos(value.heading)),ship:value.ship,sail:value.sail};
    return this.validPose(pose) ? pose : null;
  }

  validPose({x,z,heading,ship,sail}) {
    return [x,z,heading,sail].every(Number.isFinite) && Globe.xNear(x,DEPARTURE.x)===x &&
      Math.abs(z-DEPARTURE.z)<=Globe.pole && Math.abs(heading)<=Math.PI &&
      typeof ship==='string' && this.isShip(ship) && sail>=0 && sail<=1;
  }

  tick(socket,generation) {
    if (this.socket!==socket || this.revokeTimer!==null) return;
    const now=performance.now();
    if (now-this.openedAt>=30000) this.retries=0;
    const pose=this.sample(), last=this.lastJoin;
    if (this.invite) {
      if (!this.inviteAdmitted && now-this.openedAt>=EncounterNetwork.connectTimeoutMs) {
        this.retry(generation);
        return;
      }
      if (!last || this.inviteAdmitted && now-last.at>=EncounterNetwork.renewMs) {
        const code=this.invite.code;
        const message=code ? {type:'join',invite:code} : {type:'invite-create'};
        if (!this.sendSignal(message)) { this.retry(generation); return; }
        this.lastJoin={at:now};
      }
    } else if (pose) {
      const cell=EncounterNetwork.cellSize;
      const col=Math.floor((pose.x-DEPARTURE.x+Globe.width/2)/cell);
      const row=Math.min(Math.floor(2*Globe.pole/cell)-1,Math.floor((pose.z-DEPARTURE.z+Globe.pole)/cell));
      const elapsed=last ? now-last.at : Infinity;
      if (!last || elapsed>=EncounterNetwork.renewMs || elapsed>=1200 && (last.col!==col || last.row!==row)) {
        if (!this.sendSignal({type:'join',col,row})) { this.retry(generation); return; }
        this.lastJoin={col,row,at:now};
      }
    }
    const peer=this.peer;
    if (!peer || !peer.open) return;
    if (now-peer.lastPoseAt>=EncounterNetwork.poseTimeoutMs) { this.failPeer(peer); return; }
    if (pose) EncounterPose.send(peer.channel,peer.poseFrame,pose);
    if (peer.withTurn && now>=peer.nextPathCheck) this.updateRelayPath(peer,now);
  }

  updateRelayPath(peer,now) {
    const next=now+EncounterNetwork.pathCheckMs;
    peer.nextPathCheck=next;
    this.inspectPeerPath().then(path=>{
      if (this.peer!==peer || peer.nextPathCheck!==next) return;
      if (path?.local==='relay' || path?.remote==='relay') this.setStatus('relay-connected');
      else this.setStatus(path?.local && path.remote ? 'connected' : 'connected-path-pending');
    },()=>{});
  }

  receiveSignal(data) {
    if (typeof data!=='string' || data.length>16384 || EncounterPose.utf8Bytes(data)>16384) return;
    let message;
    try { message=JSON.parse(data); } catch { return; }
    if (this.invite && message?.type==='invite-rejected' && typeof message.reason==='string') {
      this.rejectInvite(message.reason);
      return;
    }
    if (this.revokeTimer!==null) return;
    if (this.invite && !this.inviteAdmitted) {
      this.acceptInvitation(message);
      return;
    }
    if (!message || typeof message.pairId!=='string' || !EncounterNetwork.id.test(message.pairId)) return;
    if (this.relayPending) {
      this.acceptRelayResponse(message);
      return;
    }
    if (message.type==='pair' && typeof message.offerer==='boolean') {
      if (!this.peer && !Object.hasOwn(message,'iceServer')) {
        this.beginPeer(message.pairId,message.offerer,{relayAvailable:!!this.invite && message.relayAvailable===true});
      }
      return;
    }
    const peer=this.peer;
    if (peer?.id!==message.pairId) return;
    if (message.type==='left') {
      this.clearPeer();
      this.setStatus('searching');
      return;
    }
    const desc=message.description;
    if (message.type!=='signal' || peer.receivedDescription || desc?.type!==(peer.offerer ? 'answer' : 'offer') ||
        typeof desc.sdp!=='string' || desc.sdp.length>16000) return;
    peer.receivedDescription=true;
    this.acceptDescription(peer,desc).catch(()=>this.failPeer(peer));
  }

  acceptInvitation(message) {
    const creating=this.invite.code===null;
    const type=creating ? 'invite-ready' : 'invite-joined';
    if (message?.type!==type || typeof message.code!=='string' ||
        !EncounterNetwork.id.test(message.code) || !Number.isSafeInteger(message.expiresAt) ||
        message.expiresAt<=0 || !creating && (message.code!==this.invite.code || typeof message.host!=='boolean')) return;
    this.invite={code:message.code,host:creating || message.host};
    this.inviteAdmitted=true;
    this.onInvite({...this.invite,expiresAt:message.expiresAt});
  }

  acceptRelayResponse(message) {
    const {id}=this.relayPending;
    if (message.type==='left' && message.pairId===id) {
      this.clearRelayPending();
      this.setStatus('searching');
      return;
    }
    if (!this.inviteAdmitted || message.type!=='pair' || message.pairId.toLowerCase()===id.toLowerCase() ||
        typeof message.offerer!=='boolean') return;
    const iceServer=message.iceServer;
    if (!iceServer || typeof iceServer!=='object' || Object.keys(iceServer).length!==3) return;
    const {urls,username,credential}=iceServer;
    if (!Array.isArray(urls) || urls.length!==EncounterNetwork.turnUrls.length ||
        !EncounterNetwork.turnUrls.every(url=>urls.includes(url)) ||
        typeof username!=='string' || !EncounterNetwork.turnText.test(username) ||
        typeof credential!=='string' || !EncounterNetwork.turnText.test(credential)) return;
    this.clearRelayPending();
    this.beginPeer(message.pairId,message.offerer,{iceServer:{urls:EncounterNetwork.turnUrls,username,credential}});
  }

  clearRelayPending() {
    clearTimeout(this.relayPending?.timer);
    this.relayPending=null;
  }

  beginPeer(id,offerer,{relayAvailable=false,iceServer}={}) {
    const iceServers=[{urls:'stun:stun.cloudflare.com:3478'}];
    if (iceServer) iceServers.push(iceServer);
    let pc;
    try { pc=new RTCPeerConnection({iceServers}); }
    catch {
      this.leavePair(id);
      return;
    }
    const peer={id,offerer,pc,open:false,channel:null,receivedDescription:false,
      relayAvailable,withTurn:!!iceServer,nextPathCheck:0,
      poseFrame:{v:1,seq:0},received:0,lastReadAt:-Infinity,lastPoseAt:0};
    this.peer=peer;
    this.setStatus(peer.withTurn ? 'relay-negotiating' : 'negotiating');
    peer.deadline=setTimeout(()=>this.failPeer(peer,true),EncounterNetwork.peerTimeoutMs);
    pc.oniceconnectionstatechange=()=>{
      if (pc.iceConnectionState==='failed') this.failPeer(peer,true);
    };
    pc.onconnectionstatechange=()=>{
      if (pc.connectionState==='failed' || pc.connectionState==='closed') {
        this.failPeer(peer,pc.iceConnectionState==='failed');
      }
    };
    pc.ondatachannel=event=>this.attachChannel(peer,event.channel);
    if (offerer) this.offer(peer).catch(()=>this.failPeer(peer));
  }

  async offer(peer) {
    this.attachChannel(peer,peer.pc.createDataChannel(EncounterPose.label,EncounterPose.options));
    await this.sendDescription(peer,await peer.pc.createOffer());
  }

  async acceptDescription(peer,description) {
    await peer.pc.setRemoteDescription(description);
    if (this.peer===peer && !peer.offerer) await this.sendDescription(peer,await peer.pc.createAnswer());
  }

  async sendDescription(peer,description) {
    if (this.peer!==peer) return;
    const pc=peer.pc;
    await pc.setLocalDescription(description);
    if (this.peer!==peer) return;
    // A single SDP includes the gathered ICE candidates, avoiding per-candidate Worker traffic.
    await this.gatherIce(peer);
    if (this.peer!==peer) return;
    const {type,sdp}=pc.localDescription;
    if (!this.sendSignal({type:'signal',pairId:peer.id,description:{type,sdp}})) this.retry(this.generation);
  }

  gatherIce(peer) {
    const pc=peer.pc;
    if (pc.iceGatheringState==='complete') return Promise.resolve();
    return new Promise(resolve=>{
      const changed=()=>{
        if (pc.iceGatheringState==='complete') done();
      };
      const done=()=>{
        clearTimeout(timeout);
        pc.removeEventListener('icegatheringstatechange',changed);
        peer.finishGathering=null;
        resolve();
      };
      const timeout=setTimeout(done,peer.withTurn ? 8000 : 6500);
      peer.finishGathering=done;
      pc.addEventListener('icegatheringstatechange',changed);
    });
  }

  attachChannel(peer,channel) {
    if (this.peer!==peer || peer.channel || !EncounterPose.accepts(channel)) {
      channel.close();
      return;
    }
    peer.channel=channel;
    channel.onopen=()=>{
      if (this.peer!==peer || peer.open) return;
      clearTimeout(peer.deadline);
      peer.open=true;
      peer.lastPoseAt=performance.now();
      this.setStatus(peer.withTurn ? 'connected-path-pending' : 'connected');
      if (peer.withTurn) this.updateRelayPath(peer,peer.lastPoseAt);
    };
    channel.onmessage=event=>this.receivePose(peer,event.data);
    channel.onclose=channel.onerror=()=>this.failPeer(peer);
    if (channel.readyState==='open') channel.onopen();
  }

  receivePose(peer,data) {
    if (this.peer!==peer || peer.channel?.readyState!=='open') return;
    const now=performance.now();
    if (now-peer.lastReadAt<80) return;
    peer.lastReadAt=now;
    const value=EncounterPose.read(data,peer.received);
    if (!value || !this.validPose(value)) return;
    peer.received=value.seq;
    peer.lastPoseAt=now;
    const {x,z,heading,ship,sail}=value;
    this.onPose({x,z,heading,ship,sail});
  }

  clearPeer() {
    const peer=this.peer;
    if (!peer) return;
    this.peer=null;
    clearTimeout(peer.deadline);
    peer.finishGathering?.();
    if (peer.channel) {
      peer.channel.onopen=peer.channel.onmessage=peer.channel.onclose=peer.channel.onerror=null;
      peer.channel.close();
    }
    peer.pc.ondatachannel=peer.pc.onconnectionstatechange=peer.pc.oniceconnectionstatechange=null;
    peer.pc.close();
    this.onPeerLost();
  }

  failPeer(peer,directFailed=false) {
    if (this.peer!==peer) return;
    const canRelay=directFailed && this.inviteAdmitted && peer.relayAvailable && !peer.open &&
      peer.channel?.readyState!=='open';
    this.clearPeer();
    if (canRelay && this.sendSignal({type:'turn-request',pairId:peer.id})) {
      const pending={id:peer.id,timer:setTimeout(()=>{
        if (this.relayPending!==pending) return;
        this.clearRelayPending();
        this.leavePair(pending.id);
      },EncounterNetwork.relayWaitMs)};
      this.relayPending=pending;
      this.setStatus('relay-negotiating');
      return;
    }
    this.leavePair(peer.id);
  }

  leavePair(id) {
    if (this.sendSignal({type:'leave',pairId:id})) this.setStatus('searching');
    else this.retry(this.generation);
  }
}

export { EncounterNetwork };
