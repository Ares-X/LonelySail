import { TAU, scale3 } from '../core/math.js';
import { destroyVesselMesh, vesselMesh } from './vessel-mesh.js';
import { pearlHemp, wheelWood } from '../shaders/vessels.js';
import { Waves } from '../world/waves.js';
import { solveHullWaterline } from './waterline.js';
import { pearlCordMaterial } from './materials.js';
import { MeshGeometry } from './mesh-geometry.js';
import { batchSloopGeometry, buildSloopGeometry } from './sloop-geometry.js';
import { poseSeatedCrew, uploadTillerSleeve } from './tiller-sleeve.js';

// Four-sided ropes in boat space. The same moving geometry serves the sea,
// shadow, reflection and boatyard passes.
const RIG_SPANS = 12, RIG_SIDES = 4;
const sheetColor = [.24, .17, .102];
function runningRigLayout(parts) {
  const leads = [];
  let count = 0;
  for (const [sailIndex,sail] of parts.sails.entries()) for (const lead of sail.sheetLeads || []) {
    leads.push({sail,sailIndex,...lead});
    count += lead.spars.length + (lead.spars.length > 1 ? 1 : 0);
  }
  const ringVertices = (RIG_SPANS + 1) * RIG_SIDES;
  const positions = new Float32Array(count * ringVertices * 3), normals = new Float32Array(positions.length);
  const indices = [];
  for (let rope = 0; rope < count; rope++) for (let row = 0; row < RIG_SPANS; row++) {
    const first = rope * ringVertices + row * RIG_SIDES;
    for (let side = 0; side < RIG_SIDES; side++) {
      const a = first + side, b = first + (side + 1) % RIG_SIDES;
      indices.push(a, b, b + RIG_SIDES, a, b + RIG_SIDES, a + RIG_SIDES);
    }
  }
  return {leads,count,indices:new Uint16Array(indices),positions,normals};
}

// One instanced screen footprint per physical span, twelve floats each. Keep the original tubes
// for depth maps, planar reflections and the independent dock camera.
const rigSpans = data => ({data, count:data.length/12});
function uploadVesselGeometry(geometry, rigLayout) {
  const solidCount = geometry.p.length / 3;
  geometry.appendStayTriangles();
  const rigStart=geometry.count;
  if (rigLayout) {
    for (let i=0;i<rigLayout.indices.length;i++) {
      geometry.p.push(0,0,0); geometry.n.push(0,0,0);
      geometry.c.push(...sheetColor); geometry.m.push(2);
    }
  }
  const attributes = [{ loc: 0, size: 3, data: new Float32Array(geometry.p) }, { loc: 1, size: 3, data: new Float32Array(geometry.n) },
  { loc: 2, size: 3, data: new Float32Array(geometry.c) }, { loc: 3, size: 1, data: new Float32Array(geometry.m) }];
  const flex=geometry.battens ?? geometry.limbs;
  if (flex) attributes.push({ loc: 5, size: 2, data: flex });
  const m = {...vesselMesh(attributes), count:geometry.p.length / 3, solidCount};
  if (rigLayout) m.rigStart=rigStart;
  // A sphere round the rest pose, in the mesh's own metres, lets the sun
  // shadow fit the harbour works and vessels that stand beside each other.
  let lo=[Infinity,Infinity,Infinity], hi=[-Infinity,-Infinity,-Infinity];
  for(let i=0;i<geometry.p.length;i+=3) for(let a=0;a<3;a++){
    if(geometry.p[i+a]<lo[a]) lo[a]=geometry.p[i+a];
    if(geometry.p[i+a]>hi[a]) hi[a]=geometry.p[i+a];
  }
  m.bounds=lo[0]<=hi[0] ? {c:lo.map((v,a)=>(v+hi[a])*.5),r:.5*Math.hypot(hi[0]-lo[0],hi[1]-lo[1],hi[2]-lo[2]),h:hi[1]-lo[1]} : {c:[0,0,0],r:0,h:0};
  if (geometry.stays) {
    const spans = geometry.stays.flatMap(([a,b,r0,r1,,color,mat]) => {
      const fiber=mat===pearlCordMaterial ? scale3(pearlHemp,color[0]) : color;
      return [...a,r0,...b,r1,...fiber,0];
    });
    m.stays = rigSpans(new Float32Array(spans));
    geometry.p.length=geometry.n.length=geometry.c.length=solidCount*3;
    geometry.m.length=solidCount;
  }
  return m;
}

function uploadHull(vessel,rigLayout) {
  const mesh=uploadVesselGeometry(vessel.hull,rigLayout);
  if(vessel.crewPose) mesh.pose=poseSeatedCrew(vessel,mesh);
  return mesh;
}

function uploadVessel(vessel) {
  if (vessel.partContract) {
    batchSloopGeometry(vessel);
    vessel.rigLayout=runningRigLayout(vessel);
  }
  vessel.hull = uploadHull(vessel,vessel.rigLayout);
  for (const sail of vessel.sails) sail.mesh = uploadVesselGeometry(sail.mesh);
  for (const part of vessel.helmParts) {
    part.mesh = part.sleeve ? uploadTillerSleeve(part.sleeve, part.mesh) : uploadVesselGeometry(part.mesh);
  }
  return vessel;
}

function vesselPartSnapshot(vessel) {
  if (!vessel.partContract) return null;
  const out = {};
  for (const [id, spec] of Object.entries(vessel.partContract)) {
    const {range} = vessel.attach[spec.mountId];
    const {mountId, materialChannel, size, orientation, pivot} = spec;
    const triangles = (range.count + (range.spars?.count || 0)) / 3;
    out[id] = {id, mountId, materialChannel, size, orientation, pivot, replaced: range.replaced,
      hash: range.hash, triangles, triangleDelta: triangles - spec.triangles};
  }
  return out;
}

function replaceVesselPart(vessel, partId, mode = 'placeholder') {
  if (!vessel.partContract) return {ok: false, reason: 'no-part-contract'};
  if (typeof partId !== 'string' || !Object.hasOwn(vessel.partContract, partId) ||
      (mode !== 'default' && mode !== 'placeholder')) return {ok: false, reason: 'invalid-part-or-mode'};
  const slot = vessel.attach[vessel.partContract[partId].mountId];
  const replace = mode === 'placeholder';
  if (slot.range.replaced !== replace) {
    // Regenerate only at a refit. Only the animated crew keeps rest vertices during a
    // voyage. Re-upload the edited frame, preserving the live sail and crew.
    const changes = new Set(Object.values(vessel.partContract)
      .filter(spec => vessel.attach[spec.mountId].range.replaced).map(spec => spec.id));
    if (replace) changes.add(partId);
    else changes.delete(partId);
    const next = batchSloopGeometry(buildSloopGeometry(), changes);
    if (slot === vessel.helmParts[0]) {
      const helm = next.helmParts[0];
      const old = slot.mesh;
      slot.mesh = uploadTillerSleeve(helm.sleeve, helm.mesh);
      slot.range = helm.range;
      Object.assign(slot.hand, helm.hand);
      destroyVesselMesh(old);
    } else {
      const old = vessel.hull;
      vessel.hull = uploadHull(next,vessel.rigLayout);
      vessel.runningRig = null;
      vessel.lanternCover = next.lanternCover;
      for (const [i, part] of vessel.staticParts.entries()) {
        Object.assign(part.range, next.staticParts[i].range);
      }
      destroyVesselMesh(old);
    }
  }
  const parts = vesselPartSnapshot(vessel);
  return {ok: true, ...parts[partId], parts};
}

class MeshBuilder extends MeshGeometry {
  build() { return uploadVesselGeometry(this); }
}

// Intersect a vertical line in the tilted hull frame with the travelling sea.
// The previous local height can seed a second sample near a heeled shoulder.
function hullWaterlineAt(m,x,z,guessY=0,materialXZ) {
  return solveHullWaterline(m,x,z,guessY,(wx,wz,parcel)=>Waves.height(wx,wz,parcel),materialXZ);
}
function buildShipsWheel(oak, brass) {
  const wheel = new MeshBuilder();
  // Eight felloe pieces, each with a scarf and rounded, hand-worn arrises.
  const profile=[[.426,-.026],[.437,-.043],[.449,-.049],[.495,-.049],[.508,-.037],
    [.516,-.019],[.516,.022],[.499,.047],[.444,.047],[.427,.031],[.426,-.026]];
  for (let piece=0;piece<8;piece++) {
    const rim=[], finish=[];
    for (const t of [0,.022,.20,.40,.60,.80,.978,1]) {
      const row=[], tones=[];
      for (const [r,z] of profile) {
        const a=(piece+t)*TAU/8+.29+(r-.47)*1.6;
        row.push([r*Math.sin(a),r*Math.cos(a),z]);
        const joint=t===0 || t===1, rubbed=r>.495 || z<-.04;
        tones.push(scale3(oak,(joint?.60:rubbed?1.19:1)*(.77+.07*Math.sin(piece*2.6))));
      }
      rim.push(row); finish.push(tones);
    }
    wheel.grid(rim,finish,wheelWood.felloe,false);
  }
  const grip = (angle,r) => [Math.sin(angle)*r,Math.cos(angle)*r,0];
  const turns = [[.065,.035],[.31,.025],[.42,.043],[.51,.035],[.54,.027],[.59,.045],[.63,.044],[.655,.030],[.662,.014]];
  for (let i = 0; i < 8; i++) {
    const a = TAU*i/8;
    for (let j = 1; j < turns.length; j++) {
      const [r0,w0] = turns[j-1], [r1,w1] = turns[j];
      const band = i === 0 && j >= 6;
      wheel.cyl(grip(a,r0),grip(a,r1),w0,w1,12,band ? brass : oak,band ? 2 : wheelWood.spoke,j===turns.length-1);
    }
  }
  // The iron spindle passes through a timber nave and turns the barrel ahead of it.
  wheel.cyl([0,0,-.095],[0,0,.082],.103,.133,16,oak,15,true);
  wheel.cyl([0,0,-.074],[0,0,-.049],.113,.117,16,brass,2,true);
  wheel.cyl([0,0,-.107],[0,0,-.095],.043,.047,8,brass,2,true);
  wheel.cyl([0,0,.075],[0,0,.545],.048,.048,12,brass,2,true);
  wheel.cyl([0,0,.177],[0,0,.407],.115,.115,18,oak,15,true);
  for (const z of [.169,.404]) wheel.cyl([0,0,z],[0,0,z+.012],.133,.133,18,oak,15,true);
  return wheel.build();
}

function addWheelBitts(B, hub, deckY, oak, bronze) {
  const [x,y,z]=hub;
  const foot=deckY-y, at=(side,h,d)=>[x+side,y+h,z+d];
  const iron=[.076,.069,.054], ropeTone=.156;
  B.box(x-.193,deckY,z+.065,x+.193,deckY+.044,z+.54,oak,15);
  // Bearing cheeks stand clear of the turns of rope between them.
  for (const d of [.116,.469]) {
    const levels=[[foot+.04,.151],[foot+.115,.151],[-.22,.079],[-.088,.090],[.02,.076],[.065,.038]];
    for (let i=1;i<levels.length;i++) {
      const [a,wa]=levels[i-1], [b,wb]=levels[i];
      for (const face of [-.032,.032])
        B.quad(at(-wa,a,d+face),at(wa,a,d+face),at(wb,b,d+face),at(-wb,b,d+face),oak,15);
      for (const side of [-1,1])
        B.quad(at(wa*side,a,d-.032),at(wa*side,a,d+.032),at(wb*side,b,d+.032),at(wb*side,b,d-.032),oak,15);
    }
    B.quad(at(-.038,.065,d-.032),at(.038,.065,d-.032),at(.038,.065,d+.032),at(-.038,.065,d+.032),oak,15);
    B.cyl(at(0,0,d-.038),at(0,0,d+.038),.061,.061,14,bronze,2,true);
    for(const side of [-1,1]) B.cyl(at(side*.101,foot+.09,d-.038),at(side*.101,foot+.09,d+.038),.015,.015,7,iron,2,true);
  }
  // Each end leaves the barrel tangentially and descends into a deck fairlead.
  // The axle turns inside the rope as one fall pays out and the other hauls in.
  const wrap=t=>at(.135*Math.cos(t*9*Math.PI),.135*Math.sin(t*9*Math.PI),.195+.193*t);
  const falls=Array.from({length:73},(_,i)=>wrap(i/72));
  for(const t of [0,1]) {
    const [sx,,sz]=wrap(t), offset=t?-.018:.018;
    const foot=[sx+offset,deckY+.075,sz];
    if(t===0) falls.unshift(foot); else falls.push(foot);
    B.cyl([sx+offset,deckY+.044,sz],[sx+offset,deckY+.078,sz],.051,.042,10,iron,2,true);
    B.cyl([sx+offset,deckY+.078,sz],[sx+offset,deckY+.080,sz],.027,.027,10,scale3(iron,.41),0,true);
  }
  B.cord(falls,.021,ropeTone);
}

function addCapstan(B, capstanZ, capstanY, oak, tar, brass) {
  // The capstan's bars cross above its bell, leaving room to walk around it.
  B.cyl([0, capstanY, capstanZ], [0, capstanY + .11, capstanZ], .37, .31, 12, tar, 2);
  B.cyl([0, capstanY + .10, capstanZ], [0, capstanY + .66, capstanZ], .30, .19, 12, oak,15);
  B.cyl([0, capstanY + .64, capstanZ], [0, capstanY + .76, capstanZ], .285, .27, 12, brass, 2);
  for (let i = 0; i < 12; i++) {
    const rim = k => [.27 * Math.cos(k * TAU / 12), capstanY + .76, capstanZ + .27 * Math.sin(k * TAU / 12)];
    B.tri([0, capstanY + .78, capstanZ], rim(i + 1), rim(i), oak,15);
  }
  for (const dx of [-1, 1]) B.cyl([-.57, capstanY + .70, capstanZ - .46 * dx],
    [.57, capstanY + .70, capstanZ + .46 * dx], .037, .037, 8, oak,15,true);
}

export { RIG_SIDES, RIG_SPANS, runningRigLayout, sheetColor, MeshBuilder, addCapstan, addWheelBitts, buildShipsWheel, hullWaterlineAt, replaceVesselPart, rigSpans, uploadVessel, vesselPartSnapshot };
