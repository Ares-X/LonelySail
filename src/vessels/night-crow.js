// The Night Crow: a small man-of-war long out of any navy, kept afloat with fir, sheet metal and other ships' canvas.
import { MeshBuilder } from './geometry.js';
import { deckStation, fishingHand } from './hull-geometry.js';
import { hullData } from './hull-data.js';
import { oak, buildNightCrowHull } from './parts/night-crow-hull.js';
import { rigNightCrow, stowNightCrow } from './parts/night-crow-rig.js';
import { aft, buildNightCrowHead, buildNightCrowStern } from './parts/night-crow-stern.js';
import { bronze, manila } from './parts/ship-gear.js';
import { addWheelStand, buildAgedWheel } from './parts/ships-wheel.js';

export function buildNightCrow(ship) {
  const hull=new MeshBuilder(), rudder=new MeshBuilder(), wheel=new MeshBuilder(), lines=hullData(ship), {deck,walkable}=lines;
  const top=deck(aft)+1.18, beam=lines.halfBeam(aft)*.99, pivot=[0,deck(aft)-.35,aft-.17], hub=[0,top+.94,-4.13];
  const timber={stock:oak(.2),worn:oak(.4),metal:bronze(.65,.30),hemp:manila};
  buildNightCrowHull(hull,lines,ship);
  const lantern=buildNightCrowStern(hull,rudder,lines,{top,beam,pivot});
  buildNightCrowHead(hull,lines);
  const sails=rigNightCrow(hull,lines,{beam,top,aft});
  stowNightCrow(hull,lines);
  addWheelStand(hull,hub,top+.10,timber);
  buildAgedWheel(wheel,timber);
  return {hull,sails,
    attach:{
      eye:{at:[.27,top+1.64,-5.55]}, 'lamp.stern':{at:lantern}, 'cargo.bed':{at:[.91,top+.097,-4.02]},
      'crew.bow.feet':deckStation(.63,walkable(.63,4.22),4.22,.18),
      'crew.mast.feet':deckStation(-.80,walkable(-.80,1.57),1.57,-1.08),
      'crew.stern.feet':deckStation(-.37,top+.10,-5.35,-Math.PI+.26),
      // Work in the clear waist between the shrouds. The aft quarter is
      // under the edge of the raised cabin roof, clear only looking astern.
      'fishing.hand':fishingHand(ship,-.07,1.06,1.42),
      'fishing.troll':fishingHand(ship,-.32,1.06,1.42)
    },
    helmsman:{stance:'wheel',feet:[0,top+.10,hub[2]-.38],hub},
    helmParts:[{mesh:wheel,pivot:hub,axis:'wheel',gain:-3.2},{mesh:rudder,pivot,axis:'rudder',gain:-1}]};
}
