// The double canoe: two hewn trunks, three beams and a mat sail, held together with nothing but sennit.
import { add3, norm3, scale3 } from '../core/math.js';
import { MeshBuilder } from './geometry.js';
import { addCrossLeggedHelmsman } from './helmsman-geometry.js';
import { deckStation, fishingHand } from './hull-geometry.js';
import { hullData } from './hull-data.js';
import { buildCanoes } from './parts/double-canoe-hulls.js';
import { beams, buildPlatform } from './parts/double-canoe-platform.js';
import { buildSweep, rigClaw } from './parts/double-canoe-rig.js';

export function buildDoubleCanoe(ship) {
  const hull=new MeshBuilder(), lines=hullData(ship), width=ship.hullOffset, beamY=lines.canoeRim(beams[0])+.08;
  // The sweep turns in the skipper's right fist, and the sleeve follows it.
  const sitting=[-.83,beamY+.241,-2.46], leadHand=add3(sitting,[.34,.43,.49]), pivot=add3(sitting,[-.61,.42,.29]);
  buildCanoes(hull,lines,ship);
  const lantern=buildPlatform(hull,lines,{width,beamY});
  const sails=rigClaw(hull,lines,{width,beamY,clew:leadHand});
  const sheet=norm3(add3(sails[0].sheetLeads[0].spars[0],scale3(leadHand,-1)));
  const {blade,loom}=buildSweep(), hand=new MeshBuilder();
  const {headSpan,crewSpan,sleeve}=addCrossLeggedHelmsman(hull,{sitting,hand,sheet:{at:leadHand,along:sheet,radius:.012},sweep:{along:loom,radius:.037}});
  return {hull,sails,
    headSpan,crewSpan,
    sprayPlatform:[1.26,beamY+.23,beams[0]-.095,beams[2]+.095],
    attach:{
      eye:{at:[-.69,beamY+1.38,-2.10]}, 'lamp.stern':{at:lantern}, 'cargo.bed':{at:[.62,beamY+.232,-1.03]},
      // The claw sweeps over the forward crossbeam. Stand ahead of it
      // on the port canoe, or behind the sheets on the bamboo platform.
      'crew.bow.feet':deckStation(-width,lines.deckSurface(3.26),3.26,-.21),
      'crew.mast.feet':deckStation(.65,beamY+.24,-1.36,-1.1),
      'crew.stern.feet':deckStation(.42,beamY+.24,-2.73,Math.PI-.33),
      'fishing.hand':fishingHand(ship,-.32,1.06,1.42)
    },
    helmParts:[{mesh:blade,hand,sleeve,pivot,axis:'rudder',gain:-.46}]};
}
