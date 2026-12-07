/* ---------- small systems ---------- */
const Trail = {
  sternHead: new Float32Array(2),
  pts: [], head: null, u: new Float32Array(160), flow: new Uint32Array(40), bounds: new Float32Array(4), n: 0,
  reset() {
    this.pts.length = 0; this.head = null; this.n = 0;
    this.u.fill(0); this.flow.fill(0); this.bounds.fill(0); this.sternHead.fill(0);
  },
  update(dt, t) {
    const ship=Boat.ship, m=Boat.model, z=-.489*ship.length;
    const forward=Boat.u-Boat.waterFlow[5];
    const across=Boat.v+Boat.yawRate*z-Boat.waterFlow[4];
    const speed=Math.hypot(forward,across);
    while (this.pts.length && t - this.pts[this.pts.length-1].t >= 18) this.pts.pop();
    if (this.head && t - this.head.t >= 18) this.head = null;
    this.sternHead.fill(0);
    if (Boat.waterborne && Boat.u>.16 && forward>.12) {
      const span = ship.hullOffset || .47*fleetHalfBeam(ship,z);
      const keel = HULL.keel(z*7/ship.length)*ship.depth;
      // Intersect each transom's tilted section with its own patch of water.
      // Heel and a crossing wave can leave one canoe lightly loaded or airborne.
      const sternContact = (side, index) => {
        const x = side*span;
        const guess=(Boat.hullSea[4+index]-m[13]-m[1]*x-m[9]*z)/m[5];
        const parcel=[0,0,0], contact=hullWaterlineAt(m,x,z,guess,parcel);
        const wet=smooth(-.04*ship.depth,.19*ship.depth,contact.localY-keel);
        const localSpeed=forward-side*Boat.yawRate*span;
        const loading=clamp((localSpeed+.55*side*across)/Math.max(.35,speed),0,1.65);
        parcel[2]=wet*loading*clamp(.78+.20*ship.depth,.82,1.16);
        return parcel;
      };
      const port=sternContact(1,0), star=sternContact(-1,1);
      // Bow slamming can continue at anchor. Only flow past a wetted stern
      // displaces the new wake, with each float carrying its own load.
      const headLimit=.13+.12*ship.beam+.095*ship.depth;
      const head=-headLimit*Math.expm1(-forward*forward/(2*9.81*headLimit));
      this.sternHead[0]=head*port[2]; this.sternHead[1]=head*star[2];
      const sx=.5*(port[0]+star[0]), sz=.5*(port[1]+star[1]);
      // Each stern has its own water parcel and local loading in a turn.
      const axisByte = (a,b) => 128+Math.round(127*clamp((a-b)/(3*span),-1,1));
      const loadByte = load => Math.round(127.5*clamp(load,0,2));
      const flow=axisByte(port[0],star[0]) | axisByte(port[1],star[1])<<8 |
        loadByte(port[2])<<16 | loadByte(star[2])<<24;
      const h=this.head || (this.head={});
      Object.assign(h,{x:sx,z:sz,t,s:speed,flow,load:(port[2]+star[2])*.5});
      const last=this.pts[0];
      if (!last || (t-last.t>=.45 && Math.hypot(sx-last.x,sz-last.z)>.06)) {
        this.pts.unshift({...h});
        if (this.pts.length>39) this.pts.pop();
      }
    }
    // Freeze the last emission when hove to. Old waves keep travelling by age.
    this.n = this.head ? this.pts.length+1 : 0;
    if (!this.n) return;
    // Include the bow crest where it passes outside the quarters of a long hull.
    const margin=ship.hullOffset+Math.max(ship.beam+4,.48*ship.length+.38*ship.beam+2);
    this.bounds.set([Infinity,Infinity,-Infinity,-Infinity]);
    for (let i=0; i<this.n; i++) {
      const p=i===0?this.head:this.pts[i-1], o=4*i, age=t-p.t;
      this.u[o]=p.x; this.u[o+1]=p.z; this.u[o+2]=age; this.u[o+3]=p.s;
      this.flow[i]=p.flow;
      const pad=margin+.45*p.s*age;
      this.bounds[0]=Math.min(this.bounds[0],p.x-pad); this.bounds[1]=Math.min(this.bounds[1],p.z-pad);
      this.bounds[2]=Math.max(this.bounds[2],p.x+pad); this.bounds[3]=Math.max(this.bounds[3],p.z+pad);
    }
  },
  shift(dx,dz) {
    for (const p of this.pts) { p.x-=dx; p.z-=dz; }
    if (this.head) { this.head.x-=dx; this.head.z-=dz; }
  }
};
const Storm = {
  timer: 6, seq: null, st: 0, bolt: [0, 0, 0, 0], flash: 0, strength: 0, pending: null,
  kind: null, remainingKinds: [],
  nextKind() {
    if (!this.remainingKinds.length) this.remainingKinds = ['crack', 'double', 'roll', 'peel'];
    // Draw without replacement; also avoid repeating the last strike across two draws.
    const choices = this.remainingKinds.filter(kind => kind !== this.kind);
    const kind = choices[Math.floor(voyageRandom()*choices.length)];
    this.remainingKinds.splice(this.remainingKinds.indexOf(kind), 1);
    this.kind = kind;
    return kind;
  },
  resumeThunder() {
    const strike = this.pending;
    if (!strike || Snd.ctx?.state !== 'running') return;
    this.pending = null;
    const remaining = (strike.due - performance.now()) / 1000;
    if (remaining >= 0) Snd.thunder(strike.delay, strike.level,
      Snd.directionPan(Math.sin(strike.az), Math.cos(strike.az)), remaining, strike.kind, strike.strokes);
  },
  update(dt, W) {
    this.flash = 0; this.bolt[2] = 0;
    const charge = W.lightning;
    this.timer -= dt * charge;
    if (charge > 0 && this.timer <= 0) {
      this.timer = 5 + voyageRandom() * 14;
      const az = Math.atan2(Cam.dir[0], Cam.dir[2]) + (voyageRandom() - .5) * 1.6;
      this.bolt = [az, voyageRandom()*100, 0, 0];
      const range = voyageRandom(), delay = .4 + range*3.5;
      this.strength = (.4 + .6*charge)*(1 - .12*range);
      const kind = this.nextKind(), strokes = lightningStrokes(kind);
      this.seq = strokes; this.st = 0;
      const level = (.63 + .37*charge)*(1 - .18*range);
      if (Snd.ctx?.state === 'running') {
        Snd.thunder(delay, level, Snd.directionPan(Math.sin(az), Math.cos(az)), delay, kind, strokes);
      } else {
        this.pending = {due:performance.now()+delay*1000, delay, level, az, kind, strokes};
      }
    }
    if (this.seq) {
      const decay = this.kind === 'roll' ? .145 : .059;
      for (const [offset, strength] of this.seq) {
        const age = this.st-offset;
        if (age >= 0) this.flash = Math.max(this.flash, strength*Math.exp(-age/decay));
      }
      this.flash *= .9*this.strength;
      this.bolt[2] = this.flash*(this.kind === 'roll' ? .28 : 1);
      this.st += dt;
      if (this.st > this.seq[this.seq.length-1][0]+5*decay) this.seq = null;
    }
  }
};
