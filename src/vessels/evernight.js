// The Evernight. She was the Everlight once; the sea has put her together again a board at a time.
import { ExtrudeGeometry, Shape, Vector2 } from 'three';
import { lerp, smooth } from '../core/math.js';
import { MeshBuilder } from './geometry.js';
import { hullData } from './hull-data.js';
import { deckStation, fishingHand } from './hull-geometry.js';
import { vesselMaterial } from './materials.js';
import { addSpar, sawn } from './parts/aged-timber.js';
import { buildEvernightCastle } from './parts/evernight-castle.js';
import { buildFigurehead } from './parts/evernight-figurehead.js';
import { buildEvernightGear } from './parts/evernight-gear.js';
import { buildEvernightHull, forecastle, oak, quarterdeck } from './parts/evernight-hull.js';
import { rigEvernight } from './parts/evernight-rig.js';
import { bronze, iron, manila } from './parts/ship-gear.js';
import { addWheelStand, buildAgedWheel } from './parts/ships-wheel.js';
import { addGeometry } from './parts/to-mesh.js';

const {agedTimber,rustedIron}=vesselMaterial;

function buildRudder(rudder) {
  // Four baulks bolted edge to edge on the stock, broadest at the heel.
  const edge=y=>y>.0?lerp(-.30,-.52,1-y/.78):lerp(-.95,-.62,smooth(-1.4,0,y)), seams=[.10,-.14,-.38,-.64,-1.02];
  for(let k=0;k<4;k++){
    const fore=seams[k]-.006, aft=y=>Math.max(seams[k+1]+.006,edge(y)), rows=[.78,.40,0,-.6,-1.2,-1.9,-2.55-.03*k].filter(y=>aft(y)<fore-.03);
    const outline=new Shape([...rows.map(y=>[-fore,y]),...rows.slice().reverse().map(y=>[-aft(y),y])].map(([a,b])=>new Vector2(a,b)));
    const baulk=new ExtrudeGeometry(outline,{depth:.27,bevelSize:.012,bevelOffset:-.012,bevelThickness:.012,bevelSegments:1}).translate(0,0,-.135);
    addGeometry(rudder,sawn(baulk,{seed:15000+k*13,grain:'y',coat:.95,rub:.06,stock:oak(k===2?.98:.15)}).rotateY(Math.PI/2),[1,1,1],agedTimber);
  }
  for(const y of [-1.75,-.57,.22]){
    rudder.box(-.158,y-.055,y>0?-.44:-.80,.158,y+.055,.09,iron,rustedIron);
    addSpar(rudder,{from:[0,y-.13,.06],to:[0,y+.12,.06],radius:()=>.07,seed:15100,sides:9,steps:1,crook:0,finish:()=>[1,0,oak(0)]});
  }
}

export function buildEvernight(ship) {
  const hull=new MeshBuilder(), rudder=new MeshBuilder(), wheel=new MeshBuilder(), lines=hullData(ship), {deck,halfBeam}=lines;
  const timber={stock:oak(.2),worn:oak(.45),metal:bronze(.75,.25),hemp:manila};
  buildEvernightHull(hull,lines,ship);
  const lantern=buildEvernightCastle(hull,lines);
  buildFigurehead(hull,lines);
  const {sails,masts,flexMasts}=rigEvernight(hull,lines,{top:ship.rigHeight,tip:[0,8.35,21.2],partners:[deck(7.15),deck(-1.30),quarterdeck]});
  buildEvernightGear(hull,lines,masts);
  const hub=[0,quarterdeck+.94,-8.4], pivot=[0,deck(-13)-.24,-13.09];
  addWheelStand(hull,hub,quarterdeck,timber);
  buildAgedWheel(wheel,timber);
  buildRudder(rudder);
  for(const y of [-1.75,-.57,.22])hull.box(-.15,pivot[1]+y-.20,-13.10,.15,pivot[1]+y-.07,-12.85,iron,rustedIron);
  return {hull,sails,flexMasts,
    sprayPlatform:[halfBeam(-10.0),quarterdeck,-13,-6.50],
    attach:{
      // Keep both eye heights outside the sheets' sweep as the staysails reef.
      eye:{at:[1.72,quarterdeck+1.64,-8.90]}, 'lamp.stern':{at:lantern}, 'cargo.bed':{at:[1.23,quarterdeck-.003,-7.37]},
      'crew.bow.feet':deckStation(1.68,deck(7.72)+forecastle,7.72,.17),
      'crew.mast.feet':deckStation(-.68,lines.walkable(-.68,-1.60),-1.60,-1.07),
      'crew.stern.feet':deckStation(-1.47,quarterdeck,-12.45,-Math.PI+.97),
      // Forward of the raised quarterdeck, with the hand at the higher rail.
      'fishing.hand':fishingHand(ship,-.186,1.39,1.42)
    },
    helmsman:{stance:'wheel',feet:[0,quarterdeck,hub[2]-.38],hub},
    helmParts:[{mesh:wheel,pivot:hub,axis:'wheel',gain:-4.2},{mesh:rudder,pivot,axis:'rudder',gain:-1}]};
}
