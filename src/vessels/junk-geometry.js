import { authoredShip } from '../core/scene-identifiers.js';
import { MeshGeometry } from './mesh-geometry.js';
import { deckStation, fishingHand } from './hull-geometry.js';
import { hullData } from './hull-data.js';
import { vesselMaterial } from './materials.js';
import { agedCord } from './parts/aged-timber.js';
import { buildJunkHull, bulwarkFace } from './parts/junk-hull.js';
import { buildJunkHouse } from './parts/junk-house.js';
import { buildJunkRudder, buildRudderGantry } from './parts/junk-stern.js';
import { rigJunkMast } from './parts/junk-rig.js';
import { stowJunkGear } from './parts/junk-gear.js';

export const junkSpecification = { id: 'junk', name: authoredShip('junk'),
    grade: 2, price: 240, directPrice: 340, capacityKg: 520, hoistKg: 120, seaworthiness: 1.5,
    motion: {heave: 3.00, pitch: 3.35, roll: 3.75, rollDamping: 1},
    length: 9.4, beam: 3, loadDraft: 0, sternTaper: .3, depth: 1.2, hullOffset: 0, inertia: 1.28, drive: 1.06, hullSpeed: 2.9, helm: .86, heel: .67 };

export const junkShelter = {stern:-4.40,bow:-1.64,wick:[-.76,1.47,-2.73],doorway:[0,1.94,-4.44],eye:[.08,1.57,-3.70],
  tableLamp:[-.81,1.242,-2.62],tableGlass:[-.50,1.242,-2.72]};

export function junkBulwarkHeight(z) {
  return .25+.87*Math.max(0,z/4.7)**3+.68*Math.max(0,-z/4.7)**3;
}
export function buildJunkGeometry(ship = junkSpecification) {
  const hull = new MeshGeometry(), lines = hullData(ship), face = bulwarkFace(lines, junkBulwarkHeight);
  const cord = [.140, .108, .066], rust = [.060, .036, .024];
  const stern = -ship.length / 2, transomTop = lines.deck(stern) + junkBulwarkHeight(stern);
  // A lifting frame suspends the broad stern rudder from a central swivel.
  const stockZ = stern - .27, gantryY = transomTop + .96, stockY = transomTop + .28;
  buildJunkHull(hull, lines, {length: ship.length, height: junkBulwarkHeight});
  buildRudderGantry(hull, {stern, transomTop, stockZ, gantryY, stockY});
  // The last bow stands clear of the man at the tiller.
  const eaves = {...junkShelter, stern: junkShelter.stern + .12}, roof = buildJunkHouse(hull, lines, eaves);
  stowJunkGear(hull, lines, face);
  const lantern = [.96, 1.28, junkShelter.bow+.03];
  const lampPoint = dy => [lantern[0], lantern[1] + dy, lantern[2]];
  agedCord(hull,{points:[lampPoint(.15),roof(1.17,junkShelter.bow)],radius:.011,segments:4,tint:cord});
  hull.cyl(lampPoint(-.16), lampPoint(-.1), .065, .132, 10, rust, vesselMaterial.rustedIron);
  hull.cyl(lampPoint(-.1), lampPoint(.1), .132, .132, 10, [.62, .42, .19], 3);
  const coverStart=hull.p.length/3;
  hull.cyl(lampPoint(.1), lampPoint(.16), .132, .065, 10, rust, vesselMaterial.rustedIron);
  const lanternCover=[[coverStart,hull.p.length/3]];

  const sweep = new MeshGeometry();
  buildJunkRudder(sweep);

  // The russet main has faded to the colour of old brick; the foresail was never dyed.
  const sails = [
    rigJunkMast(hull, {z: -.46, base: 2.32, scale: 1.22, color: [.46, .125, .045], deck: lines.deck(-.46), sheet: [-.33, gantryY, stockZ]}),
    rigJunkMast(hull, {z: 2.72, base: 1.78, scale: .81, color: [.47, .285, .150], deck: lines.deck(2.72), sheet: face(-1, -.55, 1)}),
  ];
  return { hull, sails, lanternCover,
    attach:{
      eye:{at:[1.23,2.25,-2.25]}, 'lamp.stern':{at:lantern}, 'cargo.bed':{at:[.94,hullData(ship).deck(-.71)-.017,-.71]},
      'crew.bow.feet':deckStation(.59,hullData(ship).walkable(.59,3.65),3.65,.2),
      'crew.mast.feet':deckStation(-.77,hullData(ship).walkable(-.77,-.75),-.75,-1.1),
      'crew.stern.feet':deckStation(1.30,hullData(ship).walkable(1.30,-2.95),-2.95,Math.PI-.35),
      // Aft of the broad battens, casting further round towards the beam.
      // Swing a catch onto the open deck ahead of the woven roof.
      'fishing.hand':fishingHand(ship,-.09,1.06,1.42),
      'fishing.troll':fishingHand(ship,-.44,1.06,2.02)
    },
    helmsman: {stance: 'tiller', feet: [.58, lines.deck(-4.45), -4.43], pivot: [0, stockY, stockZ], bow: roof(.93, eaves.stern)},
    helmParts: [
    {mesh: sweep, pivot: [0, stockY, stockZ], axis: 'rudder', gain: -1}
  ] };
}
