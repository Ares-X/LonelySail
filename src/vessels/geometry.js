import { scale3 } from '../core/math.js';
import { destroyVesselMesh, vesselMesh } from './vessel-mesh.js';
import { pearlHemp } from '../shaders/vessels.js';
import { pearlCordMaterial } from './materials.js';
import { MeshGeometry } from './mesh-geometry.js';
import { padCuts } from './parts/to-mesh.js';
import { batchSloopGeometry, buildSloopGeometry, joinHand } from './sloop-geometry.js';
import { poseSeatedCrew, uploadTillerSleeve, weldCrew } from './tiller-sleeve.js';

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
function uploadVesselGeometry(geometry, rigLayout, crew) {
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
  if (geometry.cut) {
    padCuts(geometry);
    attributes.push({ loc: 4, size: 2, data: new Float32Array(geometry.cut) });
  }
  const flex=geometry.battens ?? geometry.limbs;
  if (flex) attributes.push({ loc: 5, size: 2, data: flex });
  let index;
  if (crew) { index=Uint32Array.from({length:geometry.count},(_,i)=>i); index.set(crew.dealt,crew.start); }
  const m = {...vesselMesh(attributes,index), count:geometry.p.length / 3, solidCount};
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
    if (geometry.cut) geometry.cut.length=solidCount*2;
  }
  return m;
}

function uploadHull(vessel,rigLayout) {
  const crew=vessel.crewPose && weldCrew(vessel), mesh=uploadVesselGeometry(vessel.hull,rigLayout,crew);
  if(crew) mesh.pose=poseSeatedCrew(vessel,crew,mesh);
  return mesh;
}

function uploadVessel(vessel) {
  if (vessel.partContract) {
    batchSloopGeometry(vessel);
    vessel.rigLayout=runningRigLayout(vessel);
  }
  vessel.hull = uploadHull(vessel,vessel.rigLayout);
  for (const sail of vessel.sails) {
    sail.cutSize = sail.clothSize || [sail.plan.chord, sail.plan.high - sail.plan.low];
    sail.mesh = uploadVesselGeometry(sail.mesh);
  }
  for (const part of vessel.helmParts) {
    if (part.hand?.p) joinHand(part);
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
  build(crew) { return uploadVesselGeometry(this,undefined,crew); }
}

export { RIG_SIDES, RIG_SPANS, runningRigLayout, sheetColor, MeshBuilder, replaceVesselPart, rigSpans, uploadVessel, vesselPartSnapshot };
