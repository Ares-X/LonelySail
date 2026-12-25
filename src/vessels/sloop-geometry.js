import { authoredShip } from '../core/scene-identifiers.js';
import { M4 } from '../core/math.js';
import { MeshGeometry } from './mesh-geometry.js';
import { deckStation, fishingHand } from './hull-geometry.js';
import { buildSloopHull, sloopStock } from './parts/sloop-hull.js';
import { buildSloopDeck } from './parts/sloop-deck.js';
import { hullData } from './hull-data.js';
import { addSeatedHelmsman } from './helmsman-geometry.js';
import { buildGaffRig } from './parts/sloop-rig.js';
import { buildCuddy, buildHatch, buildTackle, companion, hatch, roof } from './parts/sloop-cuddy.js';
import { buildRailWear, buildRudder, buildSternLantern, hangFender } from './parts/sloop-fittings.js';
import { stowDeckGear } from './parts/sloop-gear.js';
import { buildPartPlaceholderGeometry, buildSloopPartContract, measurePartGeometry } from './part-contract.js';
import { padCuts } from './parts/to-mesh.js';
import { measureCanvas } from './sail-plan.js';

export const sloopSpecification = { id: 'sloop', name: authoredShip('sloop'),
    grade: 1, price: 0, directPrice: 0, capacityKg: 240, hoistKg: 60, seaworthiness: 1,
    motion: {heave: 2.05, pitch: 2.20, roll: 2.85, rollDamping: .55},
    length: 7, beam: 2.24, loadDraft: .18, coaming: .193, sternTaper: .68, depth: 1, hullOffset: 0, inertia: 1, drive: 1, hullSpeed: 2.7, helm: 1, heel: 1 };

const seatX=-.30, seatY=.88, seatZ=-2.73;
// Slide on the thwart and lean from the hips to follow the long tiller.
// The eye, sleeve and seated mesh all use the same rigid transform.
function crewPose(rudder) {
  const sweep=-Math.sin(rudder), pose=M4.trs([0,0,0],0,0,-.23*sweep);
  pose[12]=seatX+.48*sweep-pose[0]*seatX-pose[4]*seatY;
  pose[13]=seatY-pose[1]*seatX-pose[5]*seatY;
  return pose;
}

export function buildSloopGeometry(ship = sloopSpecification) {
  const hull = new MeshGeometry(), deck = new MeshGeometry(), cabin = new MeshGeometry(), tackle = new MeshGeometry();
  const shell = new MeshGeometry(), wear = new MeshGeometry(), hatchCover = new MeshGeometry();
  const mast = new MeshGeometry(), spars = new MeshGeometry(), lanternCover = new MeshGeometry();
  const sail = new MeshGeometry(), rudder = new MeshGeometry();
  const mastZ = 1.04, mastH = 6.63, stern = -ship.length/2;
  const lines=hullData(ship);
  buildSloopHull(shell,lines,ship);
  buildSloopDeck(deck,lines,{length:ship.length,seatY,seatZ});
  const transomY=lines.deck(stern);
  buildRailWear(wear,lines,ship);
  hangFender(hull,lines,-1.96);
  stowDeckGear(hull,lines);
  buildCuddy(cabin);
  buildHatch(hatchCover);
  const netMount=buildTackle(tackle,sloopStock);
  const stock=[0,transomY+.14,stern-.062];
  const {tip,grip}=buildRudder(rudder,hull,stock,sloopStock);
  // His grip turns with the tiller but stays on his wrist when the timber is replaced.
  const hand=new MeshGeometry(), crewStart=hull.m.length;
  const {eye,neck,sleeve,headSpan}=addSeatedHelmsman(hull,seatX,seatY,seatZ,hand,grip,tip);
  const crewSpan=[crewStart,hull.m.length];

  const lantern=[.63,1.13,stern+.27];
  buildSternLantern(lanternCover,hull,lantern,transomY,sloopStock);
  const mastFoot=roof(0,mastZ)+.04;
  const {footY,tack,clew,throat,peak,leads}=buildGaffRig({mast,spars,sail,hull},lines,{mastZ,mastH,mastFoot},sloopStock);
  mast.spars=spars;
  const attach={
    'sloop.hull':{at:[0,0,0],mesh:shell},
    'sloop.deck':{at:[0,lines.deck(0),0],mesh:deck},
    'sloop.cabin':{at:[0,.625,companion],mesh:cabin},
    'sloop.carvingWear':{at:[0,transomY+.164,stern],mesh:wear},
    'sloop.rudderTiller':{at:stock,mesh:rudder,pivot:stock,axis:'rudder',gain:-1,hand,sleeve},
    'sloop.mastSpars':{at:[0,mastFoot,mastZ],mesh:mast},
    'sloop.hatch':{at:hatch(0,-.17,0),mesh:hatchCover},
    'sloop.lanternCover':{at:lantern,mesh:lanternCover},
    'fishing.tackle':{at:netMount,mesh:tackle},
    eye:{at:eye}, 'crew.neck':{at:neck}, 'lamp.stern':{at:lantern}, 'cargo.bed':{at:[-.36,.513,-1.19]},
    'crew.bow.feet':deckStation(.29,lines.walkable(.29,2.20),2.20,.24),
    'crew.mast.feet':deckStation(-.83,lines.walkable(-.83,.66),.66,-1.10),
    'crew.stern.feet':deckStation(.52,lines.walkable(.52,-2.83),-2.83,Math.PI-.2),
    'fishing.hand':fishingHand(ship,-.32,1.06,1.42)
  };
  const partContract=buildSloopPartContract(attach);
  const helm=attach['sloop.rudderTiller'], mastMount=attach['sloop.mastSpars'];
  const staticParts=Object.values(partContract).map(part=>attach[part.mountId]).filter(part=>part!==helm);
  staticParts.push(attach['fishing.tackle']);
  return {hull, staticParts, partContract, attach,
    headSpan, crewSpan, crewPose, sprayPlatform:[.56,1.265,-.45,1.72],
    flexMasts:[{z:mastZ,base:mastFoot,top:mastH}],
    helmParts:[helm],
    sails:[{mesh:sail,mast:mastMount,plan:measureCanvas(false,sail),z:mastMount.at[2],footY,rig:'gaff',color:sloopStock.flax,sheetLeads:leads,
      foot:[tack[1],tack[2],clew[1],clew[2]],head:[throat[1],throat[2],peak[1],peak[2]]}]};
}

// One vertex stream per transform. Colour and material are vertex attributes,
// so the GPU does not need a new draw for each mount on the same frame.
function appendPieces(target, pieces) {
  for (const mesh of [target,...pieces]) padCuts(mesh);
  for (const key of ['p','n','c','m','cut']) target[key]=target[key].concat(...pieces.map(piece=>piece[key]));
}

/** The hand turns with its helm. Kept last, so an empty seat can leave it out. */
export function joinHand(helm) {
  const {mesh,hand}=helm, first=mesh.count;
  appendPieces(mesh,[hand]);
  helm.hand={first,count:hand.count};
}

export function batchSloopGeometry(vessel, replacements = new Set()) {
  const {partContract, attach, hull, staticParts, helmParts:[helm], sails:[sail]}=vessel;
  for (const [id,spec] of Object.entries(partContract)) {
    const slot=attach[spec.mountId], replaced=replacements.has(id);
    if (replaced) slot.mesh=buildPartPlaceholderGeometry(spec);
    const {mesh}=slot;
    slot.range={first:0,count:mesh.count,replaced,hash:replaced ? measurePartGeometry(mesh).hash : spec.hash};
  }
  const tackle=attach['fishing.tackle'];
  tackle.range={count:tackle.mesh.count};
  let first=hull.count;
  for (const part of staticParts) {
    part.range.first=first;
    first+=part.range.count;
  }
  appendPieces(hull,staticParts.map(part=>part.mesh));
  const cap=attach[partContract.lanternCover.mountId].range;
  vessel.lanternCover=[[cap.first,cap.first+cap.count]];
  const {spars}=sail.mast.mesh;
  for (const part of staticParts) part.mesh=part.range;
  // Cloth keeps its original buffer when the mast is removed. Its trailing
  // spars belong to that mount and are drawn only while it is equipped.
  sail.mast.range.spars={first:sail.mesh.count,count:spars?.count || 0};
  if (spars) appendPieces(sail.mesh,[spars]);
  joinHand(helm);
  return vessel;
}
