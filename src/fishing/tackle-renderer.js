import { Activity } from '../voyage/activity.js';
import { Boat } from '../vessels/boat-state.js';
import { hullData } from '../vessels/hull-data.js';
import { Globe } from '../world/geography.js';
import { M4, TAU, add3, angWrap, clamp, cross3, lerp, mix3, norm3, scale3, smooth } from '../core/math.js';
import { State, bindTexture, draw as drawMesh, setU, updateBuffer } from '../render/gpu.js';
import { PR } from '../render/programs.js';
import { reflectionTex } from '../render/static-targets.js';
import { Waves } from '../world/waves.js';
import { Islands } from '../world/coastlines.js';
import { Sky } from '../world/sky.js';
import { MeshBuilder } from '../vessels/geometry.js';
import { addFishingReelSpool } from '../vessels/parts/reel-spool.js';
import { addFishingRodGrip } from '../vessels/parts/rod-grip.js';
import { addFishingFloat } from '../vessels/parts/rod-float.js';
import { addSoundingLeadBody, leadEyeHeight } from '../vessels/parts/sounding-lead.js';
import { vesselMesh } from '../vessels/vessel-mesh.js';
import { Weather } from '../world/weather.js';
import { Fish } from '../wildlife/flying-fish.js';
import { Schools } from '../wildlife/schools.js';
import { vessel } from '../render/scene-resources.js';
import { RT, renderProfiles } from '../render/targets.js';
import { buildFightingWhiting } from './sand-whiting-visual.js';
import { liftedFishFrame } from './rod-lift.js';
import { bentRodTip } from './rod-blank.js';
import { leaderTurns, readFishSurfacePoint, retainFishMouth } from './fish-mesh-surface.js';
import { landedFishFor, landedFishMesh } from './landed-fish-models.js';
import { MirrorView } from '../render/mirror-target.js';
import { FLOAT_HOOK_DROP, FLOAT_TRIM, WIDE_HOOK_OPENING } from './grounds-and-gear.js';
import { Fishing } from './angling.js';
import { sampleRailCaudal } from './caudal-water.js';
import { FishingSound, FishingStation, fishingSplash } from './station-and-sound.js';
import { FishingLead } from './catch-journal.js';
import { DeepLine } from './deep-line.js';
import { S } from '../voyage/state.js';
import { applyFishMotion, strikeGesture } from './swim-motion.js';

/* Tackle, shoal flashes and the fish in the landing net share the light of the voyage.
   Mesh coordinates are metres for gear and fractions of fork length for animals. */
const LANDING_TRANSFER_SECONDS=1.15;
const MINNOW_EYE=[0,.008,.083];
const FLOAT_IDLE_PITCH=-.065;
function floatIdleRoll(motion){return .09*Math.sin(S.t*2.3)+motion.floatLean;}
function tackleModel(pos,yaw,pitch,roll,scale) {
  const model=M4.trs(pos,yaw,pitch,roll);
  for(let j=0;j<12;j++)model[j]*=scale;
  return model;
}

// An authored mesh may opt in only for the tackle route that shares its visual anchor.
const HOOKED_FLOAT_AXIAL='hooked-float';
function useActiveAxial(recipe,method,hooked=false) {
  const mode=recipe?.profile.activeAxial;
  return !!recipe?.profile.discStroke || mode===true || (mode==='lure' && method==='lure') ||
    (mode===HOOKED_FLOAT_AXIAL && hooked && method==='float');
}

function anchoredFishModel(mesh,mouth,yaw,pitch,roll,length,slot=0) {
  const model=tackleModel([0,0,0],yaw,pitch,roll,length);
  const {positions,vertices}=mesh.mouth;
  const offset=readFishSurfacePoint(positions,vertices[vertices.length===1?0:slot],model);
  for(let i=0;i<3;i++)model[12+i]=mouth[i]-offset[i];
  return model;
}

function isFightingWhiting(f,fish) {
  return f.phase==='fight' && fish===f.catchFish && fish?.species.id==='sand-whiting' &&
    (f.method==='float' || f.method==='bottom');
}
function isHookedSparid(f,fish,recipe) {
  return f.phase==='fight' && fish===f.catchFish && recipe?.profile.hookedMesh &&
    (f.method==='float' || f.method==='bottom');
}
const WHITING_TAIL_SLOTS=Symbol('whiting caudal layout');
const FREE_SWIM_EFFORT=.14;

// Wrist and tip have different response times. Only the simulation clock advances
// these modes. Reflection, colour and screenshot passes all read the same pose.
const FishingRodMotion = {
  handleTurnsPerMetre:1.4,
  // The area of the wound line, less the arbor, follows the remaining length.
  get spoolFill() {
    const f=Fishing;
    if (f.phase!=='fight' || f.fightClass==='small') return 1;
    return Math.sqrt(1-.84*clamp(f.lineOut/f.lineCapacity,0,1));
  },
  get spoolRadius() { return .043*this.spoolFill; },
  lureBeat:0, popperStroke:0, popperReturn:0,
  lureTouchdown:false, spoonRoll:null,
  active:false, pitch:{x:.32,v:0}, yaw:{x:0,v:0}, bend:{x:-.065,v:0}, side:{x:0,v:0},
  pendulum:{x:0,v:0}, sag:.008, drift:0, reelHand:0, blank:new Float32Array(17*3), crank:0, rotor:0, spool:0,
  quiver:{x:0,v:0}, bottomTravel:0, rigSide:0, floatHeave:0, floatLean:0, touchLoaded:false, swimYaw:0, swimPitch:0, lastSwimHeight:0,
  spring(s,goal,frequency,damping,dt) {
    // Exact damped oscillator for a held target, stable across different simulation steps.
    const decay=frequency*damping, w=Math.sqrt(frequency*frequency-decay*decay);
    const e=Math.exp(-decay*dt), a=s.x-goal, b=(s.v+decay*a)/w;
    const c=Math.cos(w*dt), h=Math.sin(w*dt);
    s.x=goal+e*(a*c+b*h);
    s.v=e*((b*w-decay*a)*c-(a*w+decay*b)*h);
  },
  step(dt) {
    const f=Fishing, phase=f.phase, freeTailRing=this.freeTailRing;
    this.freeTailRing=null;
    if(phase!=='fight' && FishingVisual.bluefinSource)FishingVisual.bluefinSource=null;
    if(phase==='off'){this.active=this.lureTouchdown=false;this.spoonRoll=null;this.freeCaudalSample=null;this.popperReturn=this.popperStroke=0;return}
    const rod=f.rod, station=FishingStation.bearing;
    if(!this.active){
      this.active=true; this.pitch.x=.32; this.yaw.x=station+.105;
      this.bend.x=-.065; this.side.x=this.pendulum.x=this.quiver.x=0;
      this.lastBottomState=null; this.bottomTravel=0;
      for(const s of [this.pitch,this.yaw,this.side,this.bend,this.pendulum,this.quiver])s.v=0;
      this.launch=null; this.lastHang=null; this.hadTake=false; this.lastPhase='ready'; this.sag=.008; this.drift=0; this.reelHand=0;
      this.rigSide=this.floatHeave=this.floatLean=0; this.touchLoaded=false;
    }
    const cast=phase==='cast', fight=phase==='fight', retrieve=phase==='retrieve';
    const sounding=phase==='sound', soundingStroke=sounding && FishingLead.stage==='cast';
    const bottom=f.method==='bottom', bottomWait=bottom && phase==='wait';
    const load=soundingStroke?.54*smooth(0,.28,FishingLead.progress)*(1-smooth(.28,.56,FishingLead.progress)):(phase==='ready'||cast)?f.castLoad:0;
    const backswing=load*(1-(cast?f.castSwing:0));
    const stroke=retrieve?Math.max(f.jerkStroke||0,(f.baitId==='popper'||f.baitId==='feather')?f.lureStroke*.7:0):0;
    const follow=cast?f.castSwing*(1-smooth(.12,.94,f.flight)):soundingStroke?
      smooth(.24,.53,FishingLead.progress)*(1-smooth(.56,1,FishingLead.progress)):0;
    const strike=fight?strikeGesture(f.age):0;
    // A strike off the bow loads the same wrist in pitch and yaw.
    const brace=fight?smooth(0,.12,f.age):0;
    const braced=brace*(.20+(f.rodLiftAngle||0)+.19*strike-.11*f.towLoad);
    // Positive side pressure moves the hands to screen right, opposite positive world yaw.
    const followArc=fight && f.fightClass!=='small' ? 1.92 : 1.16;
    const aim=brace*(clamp(angWrap(f.angle-station),-followArc,followArc)*.72-.56*f.sidePressure);
    const breath=.012*Math.sin(S.simT*1.63)+.005*Math.sin(.7+S.simT*.91);
    const pitch=.32+breath+(bottomWait || (bottom && phase==='bite')?.12:0)+.98*backswing-.19*follow+braced+.23*stroke;
    const yaw=station+.105+aim+.47*backswing-.085*follow-.12*stroke;
    this.spring(this.pitch,pitch,cast?30:20,.83,dt);
    this.spring(this.yaw,this.yaw.x+angWrap(yaw-this.yaw.x),cast?27:16,.82,dt);
    const flex=rod.length*rod.flex/2.7;
    const cue=f.takeCue(), touch=cue?.strength || 0, across=cue?.side || 0;
    // Heavy blanks transmit less of an exploratory small fish's movement.
    // Do not attenuate the swallowed-bait signal or the float and line itself.
    const biteGain=rod.smallBiteGain!==undefined && cue && !cue.ready && f.take ?
      lerp(rod.smallBiteGain,1,smooth(.18,1.4,f.take.weight)) : 1;
    const rodTouch=touch*biteGain;
    const floating=f.method==='float', lifted=cue?.kind==='bottom' && !cue.ready;
    const heave=cue?.ready?-.39:lifted?.13*touch:-.207*touch;
    const lean=lifted?.91*touch:.73*across-.28*touch;
    // A heavier float moves less under a light exploratory pull. Leave the
    // swallowed-bait cue, line motion and rod response on their own paths.
    const floatGain=floating && f.heavyFloat && cue && !cue.ready ?
      lerp(.42,1,smooth(.18,1.4,f.take.weight)) : 1;
    this.floatHeave=lerp(this.floatHeave,heave*floatGain,-Math.expm1(-dt*13));
    this.floatLean=lerp(this.floatLean,lean*floatGain,-Math.expm1(-dt*10));
    const nextSide=bottom?0:lerp(this.rigSide,across*(floating?1.1:.66),-Math.expm1(-dt*11));
    if (!across || f.overWater({x:f.target.x-Math.cos(f.angle)*nextSide,z:f.target.z+Math.sin(f.angle)*nextSide}))
      this.rigSide=nextSide;
    // A float dimples the water at the start of each pull. A submerged lure can
    // transmit a dry tick to the guides, even when the sea above it is undisturbed.
    const contactTouch=floating && !lifted ? touch*floatGain : touch;
    if (cue && !cue.ready && !this.touchLoaded && contactTouch>.29) {
      this.touchLoaded=true;
      if (floating && !lifted) {
        const [x,,z]=this.waterPoint();
        Fish.surfaceRing(x,z,Math.sin(f.angle),Math.cos(f.angle),0,S.simT,.40);
      }
      if (f.method==='lure' || floating) this.quiver.v-=rodTouch*(cue.kind==='reef'?7:4.5);
      FishingSound.play('guide-touch',biteGain);
    }
    if (contactTouch<.14 || !cue) this.touchLoaded=false;
    // Once the lead takes bottom, the main line holds a slight set in the painted tip.
    // A rolling lead loads and releases it as the rig travels. A lift bite unloads it.
    let tipSet=floating && cue?.ready?-.47*rodTouch:0;
    if (f.take?.elapsed<0 && this.hadTake) this.quiver.v+=6;
    this.hadTake=!!cue;
    if (bottomWait || (bottom && phase==='bite')) {
      const seat=f.bottomState==='holding' || f.bottomState==='rolling';
      if (seat && f.deepDrop) {
        // The tip springs up as the bed takes a pound of lead off it.
        if (this.lastBottomState && this.lastBottomState!=='holding') this.quiver.v+=8;
      } else if (seat && this.lastBottomState==='sinking') {
        this.quiver.v+=3.4;
        FishingSound.play('lead-seat');
      }
      tipSet=f.bottomState==='sinking'?-.17:f.bottomState==='short'?-.29:-.21;
      if (f.deepDrop) {
        const load=f.bottomState==='hanging' ? .52+.20*smooth(500,1000,f.sinkerGrams) : DeepLine.running ? (DeepLine.onBed ? .02 : .26) :
          .13*(1-smooth(.5,4,DeepLine.slack));
        const tug=DeepLine.tug;
        tipSet=-load-.42*tug;
        if (tug>.62 && this.lastTug<=.62) FishingSound.play('guide-touch',.8);
        this.lastTug=tug;
      }
      if (f.bottomState==='rolling' && this.lastBottomState==='rolling') {
        this.bottomTravel+=Math.hypot(f.target.x-this.lastBottomX,f.target.z-this.lastBottomZ);
        tipSet-=.15*Math.max(0,Math.sin(this.bottomTravel*8)+.22*Math.sin(this.bottomTravel*21));
      }
      tipSet+=cue?.ready?-.73*rodTouch:rodTouch*(lifted?.47:-.65);
      this.lastBottomX=f.target.x; this.lastBottomZ=f.target.z;
    }
    this.lastBottomState=bottomWait?f.bottomState:null;
    if (!bottomWait) this.bottomTravel=0;
    this.spring(this.quiver,tipSet,24,.32,dt);
    // A swimming plug loads its lip twice per wobble. A fluttering spoon loads
    // the line on its broad face. Their cadence is driven by retrieved metres.
    const lureSpeed=f.troll?.waterSpeed ?? f.windRate;
    if (retrieve) {
      const cadence=f.baitId==='spoon'?6:f.baitId==='jig'?4:10;
      const sinking=f.baitId==='spoon' && !f.held && f.hookDepth<f.waterColumn-.15;
      this.lureBeat=(this.lureBeat+dt*(cadence*lureSpeed+(sinking?2.8:0)))%TAU;
    } else if (phase!=='bite') this.lureBeat=0;
    if(retrieve && f.baitId==='popper' && f.lureDepth<=.02){
      // Continue the visible cup and its line together briefly after releasing the crank.
      // A chasing fish needs the real lure point as soon as it closes its mouth.
      if(!f.pursuit && !f.held && f.pauseAge===dt && this.lastPhase===phase)this.popperReturn=this.popperStroke;
      this.popperReturn=Math.max(0,this.popperReturn-9*dt);
      this.popperStroke=Math.max(f.lureStroke,this.popperReturn);
    }else this.popperReturn=this.popperStroke=0;
    if(retrieve && f.baitId==='spoon'){
      // The spoon banks with the turn of the reel, not with the button edge.
      const roll=f.held?1.65:.8*Math.exp(-clamp(f.pauseAge||0,0,2.2)), step=8*dt;
      this.spoonRoll=this.spoonRoll===null?roll:this.spoonRoll+clamp(roll-this.spoonRoll,-step,step);
    }else this.spoonRoll=null;
    // A first wet frame is the cast arriving, not a fish spitting the lure back out.
    this.lureTouchdown=retrieve && (f.baitId==='feather' || f.baitId==='minnow') &&
      (this.lastPhase==='cast' || (this.lastPhase===phase && this.lureTouchdown));
    const wobble=Math.sin(this.lureBeat);
    let lurePull=0;
    if (retrieve) {
      const drag=f.baitId==='minnow'?.115+.075*wobble*wobble:
        f.baitId==='spoon'?.075+.085*wobble:f.baitId==='popper'?.06+.23*f.lureStroke:.065;
      lurePull=drag*lureSpeed+.14*stroke;
    }
    const takePull=bottom?.16*rodTouch:cue?.ready ? .44*rodTouch : rodTouch*(lifted?-.17:floating?.23:.34);
    // Resolve the taut line about the blank. A sounding fish bends the rod
    // down into the butt; a cross-run can bend it sideways even with a low tip.
    const relative=angWrap(f.angle-this.yaw.x), pitchAngle=this.pitch.x;
    const slope=fight?f.lineSlope:0, horizontal=Math.sqrt(Math.max(0,1-slope*slope));
    // A loaded line transmits the same tail beat seen on the fish. Slack damps it completely.
    const pulse=fight && !f.rail && f.leap<=f.fishDepth ? f.burst*Math.sin(f.tailPhase) : 0;
    const loadScale=fight?f.linePull*(1.65+1.95*(1-Math.exp(-f.catchFish.weight/35)))*(1+.10*pulse):0;
    const down=horizontal*Math.cos(relative)*Math.sin(pitchAngle)+slope*Math.cos(pitchAngle);
    const beat=f.warningBeat;
    const shiver=f.lineWarning && f.lineWarning!=='slack'?Math.sin(beat*37)*Math.exp(-beat*6):0;
    const pull=fight?loadScale*down+.40*shiver:lurePull+takePull;
    const sidePull=fight?loadScale*(horizontal*Math.sin(relative)+.26*f.headShake+.13*pulse)+.28*shiver:
      -across*biteGain*(floating?.09:.32)+(retrieve?lurePull*.14*wobble:0);
    const vertical=clamp(-.065-flex*pull-.13*flex*this.pitch.v,-1.61,1.26);
    const lateral=clamp(sidePull-.12*flex*this.yaw.v,-1.1,1.1);
    const frequency=22/Math.sqrt(flex);
    this.spring(this.bend,vertical,frequency,.40,dt);
    this.spring(this.side,lateral,frequency,.45,dt);
    this.spring(this.pendulum,clamp(.20*this.pitch.v,-.90,.84),6,.37,dt);
    if (fight) {
      const turningIn=smooth(.64,.15,f.stamina)*(1-f.burst);
      const heading=f.runHeading+f.headShake+angWrap(f.angle+Math.PI-f.runHeading)*turningIn;
      const fresh=this.lastPhase!=='fight';
      if (dt>0) FishingSound.flex(this.bend.x,this.side.x,fresh);
      this.swimYaw=fresh?(f.hookAttitude?.yaw ?? heading):this.swimYaw+angWrap(heading-this.swimYaw)*(-Math.expm1(-dt*5));
      const height=f.leap-f.fishDepth;
      const rise=fresh || !dt?0:(height-this.lastSwimHeight)/dt;
      const pitch=-.84*Math.tanh(rise/Math.max(.62,.70*f.catchFish.length));
      this.swimPitch=fresh?(f.hookAttitude?.pitch ?? 0):lerp(this.swimPitch,pitch,-Math.expm1(-dt*10));
      this.lastSwimHeight=height;
    }
    const haulingLead=sounding && FishingLead.stage==='haul';
    const onWheel=retrieve||fight||phase==='bite'||bottomWait||haulingLead;
    this.reelHand=lerp(this.reelHand,+onWheel,-Math.expm1(-dt*(onWheel?9:11)));
    const rewind=haulingLead?FishingLead.winding:(retrieve || fight)?f.windRate:0;
    this.crank=(this.crank+dt*rewind*TAU*this.handleTurnsPerMetre)%TAU;
    this.rotor=(this.rotor+dt*rewind*TAU*4.8)%TAU;
    if(fight)this.spool=(this.spool+dt*f.payoutRate/this.spoolRadius)%TAU;
    // Small-deflection arc excess is 8*sag²/(3*span). A fish swimming
    // toward the boat leaves a visible belly until the handle gathers it.
    const belly=fight?Math.sqrt(.375*f.distance*f.looseLine):0;
    // Wind can bow an unloaded line even before the fish swims back.
    const flutter=f.lineWarning==='slack'?.24+.16*Math.cos(beat*TAU/.44):0;
    const slack=fight?.009+Math.min(1.15,belly+flutter):cast?.012+.24*Math.sin(Math.PI*f.flight):
      retrieve?.025+.14*(1-clamp(f.winding||0,0,1))*(1-.7*stroke):
      bottomWait?(f.bottomState==='sinking'?.11:.025):phase==='wait'?.16:phase==='bite'?.04:.008;
    const settle=-Math.expm1(-dt*(slack<this.sag?12:5.5));
    this.sag=lerp(this.sag,slack*(lifted?1+1.9*touch:1-.73*touch),settle);
    const wind=Math.sin(Waves.windAng-this.yaw.x)*clamp(Weather.cur.wind/10,0,1);
    this.drift=lerp(this.drift,this.sag*wind-.012*clamp(this.yaw.v,-2,2),-Math.expm1(-dt*5));
    if((phase==='ready'||cast) && (!cast || !f.flight || !this.launch)){
      const pose=this.pose(), hang=this.hanging(pose);
      hang[0]+=Waves.originX;hang[2]+=Waves.originZ;
      if(cast&&f.flight>0){
        const release=clamp(1-f.flight*f.flightTime/Math.max(.0001,dt),0,1);
        this.launch=this.lastHang?mix3(this.lastHang,hang,release):hang;
      }else this.launch=null;
      this.lastHang=hang;
    }
    if(!cast)this.launch=null;
    this.lastPhase=phase;
    if (fight && f.rail && dt>0) this.railWater(dt,FishingVisual.whitingCaudalFrame(f));
    else if (!fight || !f.rail) this.waterRail=null;
    if (fight && !f.rail && dt>0 && isFightingWhiting(f,f.catchFish)) this.placeFreeTailRing(f,dt,freeTailRing);
    else this.freeCaudalSample=null;
  },
  noteFreeTailRing(ring) {
    const f=Fishing,fish=f.catchFish;
    if(ring && isFightingWhiting(f,fish))this.freeTailRing={ring,fish,simT:S.simT};
  },
  placeFreeTailRing(f,dt,pending) {
    // Fishing.update emitted the stock splash before the rod's final pose.
    // Move that ring only; never borrow a render frame or replay its effects.
    const fish=f.catchFish,frame=FishingVisual.whitingCaudalFrame(f);
    const sample=this.freeCaudalSample=sampleRailCaudal(this.freeCaudalSample,frame,fish,f.rail,S.simT,dt,Waves,Globe);
    if(!sample?.ringAt || pending?.fish!==fish || pending.simT!==S.simT || !Fish.rings.includes(pending.ring))return;
    [pending.ring.x,pending.ring.z]=sample.ringAt;
  },
  railWater(dt, caudalFrame) {
    // Sample the rendered fish and tool poses after the rod/line and swimming posture
    // have advanced. Reflection and main draws must never emit a second contact.
    const rail=Fishing.rail;
    if (this.waterRail!==rail) {
      this.waterRail=rail;
      this.tailSample=this.gearSample=this.caudalSample=null;
    }
    this.caudalSample=sampleRailCaudal(this.caudalSample,caudalFrame,Fishing.catchFish,rail,S.simT,dt,Waves,Globe);
    // The tail impulse changes the arm, not the fish pose. Rebuild the arm below.
    const body=FishingVisual.fightPose();
    this.tailSample=this.sampleWater(FishingVisual.railTailPoint(body),this.tailSample,dt,false,this.caudalSample?.ringAt);
    const gear=FishingVisual.railGearContact(body);
    this.gearSample=this.sampleWater(gear?.low,this.gearSample,dt,true,undefined,gear?.sling?gear:null);
  },
  sampleWater(point,prior,dt,gear,ringAt,sling) {
    if (!point) return null;
    const [x,y,z]=point, gap=y-Waves.height(x,z);
    const wx=x+Waves.originX, wz=z+Waves.originZ;
    const sample={x:wx,z:wz,gap,armed:prior?.armed || gap>.012,wet:prior?.wet || false};
    if(sling) sample.cloth=sling.lowLocal;
    if (!prior || !sample.armed || (gear && sample.wet) || prior.gap<0 || gap>=0) return sample;
    sample.armed=false; sample.wet=true;
    const drop=prior.gap-gap, t=prior.gap/drop;
    const dx=Globe.dx(wx-prior.x), dz=wz-prior.z, drift=Math.hypot(dx,dz);
    const fish=Fishing.catchFish, scale=1-Math.exp(-.70*fish.length);
    const pace=drop/dt, size=clamp((.16+.42*pace+.09*Math.min(3,drift/dt))*(.48+.64*scale),.12,1.85);
    const kind=gear?(Fishing.alongside(fish)?'cradle':'net'):(pace>.65 && size>.34?'rail-slap':'rail-brush');
    const strength=gear?Math.min(.64,size):size;
    let heading=drift>.001 ? Math.atan2(dx,dz) : Fishing.angle;
    let contactX=prior.x+t*dx, contactZ=prior.z+t*dz;
    // As the cradle dips, the lowest world-y point can switch from one
    // canvas strip to the other. If the previous cloth point also
    // crosses, keep the authorized splash on that same physical point.
    if(sling && prior.cloth && prior.cloth[2]!==sling.lowLocal[2]){
      const [cx,cy,cz]=M4.xform(sling.model,scale3(prior.cloth,sling.scale));
      const sameGap=cy-Waves.height(cx,cz);
      if(sameGap<0){
        const fraction=prior.gap/(prior.gap-sameGap);
        const sameX=Globe.dx(cx+Waves.originX-prior.x), sameZ=cz+Waves.originZ-prior.z;
        contactX=prior.x+fraction*sameX;
        contactZ=prior.z+fraction*sameZ;
        heading=Math.hypot(sameX,sameZ)>.001 ? Math.atan2(sameX,sameZ) : Fishing.angle;
      }
    }
    fishingSplash(contactX,contactZ,strength,kind,heading,ringAt);
    if (!gear) {
      // The shock reaches the upper guides only while the same line carries load.
      const impulse={x:0,v:strength*Fishing.linePull};
      const flex=Fishing.rod.length*Fishing.rod.flex/2.7;
      // The crossing can occur between samples. Advance the impulse for the
      // remainder of that frame so the guide starts to flex in the splash frame.
      this.spring(impulse,0,22/Math.sqrt(flex),.40,dt*(1-t));
      const side=3.6*Math.sin((kind==='rail-slap'?Fishing.angle:heading)-this.yaw.x);
      this.bend.x-=6*impulse.x; this.bend.v-=6*impulse.v;
      this.side.x+=side*impulse.x; this.side.v+=side*impulse.v;
    }
    return sample;
  },
  waterPoint(sameStep=true) {
    const f=Fishing, sampled=sameStep && f.scopedLureWater;
    if (sampled) return sampled.point;
    const x=f.target.x-Waves.originX-Math.cos(f.angle)*this.rigSide;
    const z=f.target.z-Waves.originZ+Math.sin(f.angle)*this.rigSide;
    return [x,Waves.height(x,z),z];
  },
  pose() {
    const f=Fishing,L=f.rod.length,g=FishingStation.grip,station=FishingStation.bearing;
    const yaw=this.active?this.yaw.x:station+.105,p=this.pitch.x;
    const chase=FishingStation.chaseActive();
    // Hands draw the butt back towards the shoulder and extend it on the delivery.
    const lift=clamp(p-.32,-.25,1.12), side=clamp(angWrap(yaw-station)-.105,-.75,.75);
    const advance=chase?0:-.20*lift;
    const grip=chase?g:[g[0]+advance*Math.sin(station)+.09*side*Math.cos(station),
      g[1]+.16*lift,g[2]+advance*Math.cos(station)-.09*side*Math.sin(station)];
    const roll=clamp(-.085*side+.16*Boat.roll,-.19,.19);
    const model=M4.trs(grip,yaw,-p,roll);
    const tip=bentRodTip(L,model,this.bend.x,this.side.x,this.quiver.x,this.blank);
    return {grip,yaw,pitch:-p,roll,tip};
  },
  hanging(pose) {
    const angle=this.pendulum.x, reach=.55*Math.sin(angle), a=pose.yaw;
    return [pose.tip[0]+reach*Math.sin(a),pose.tip[1]-.55*Math.cos(angle),pose.tip[2]+reach*Math.cos(a)];
  },
  airborne(pose) {
    const f=Fishing, launch=this.launch, t=f.flight;
    if(!launch||!t)return this.hanging(pose);
    const x=lerp(launch[0],f.castTo.x,t)-Waves.originX,z=lerp(launch[2],f.castTo.z,t)-Waves.originZ;
    const y=Waves.height(f.castTo.x-Waves.originX,f.castTo.z-Waves.originZ)+(f.method==='float'?FLOAT_TRIM:0);
    return [x,lerp(launch[1],y,t)+4.905*f.flightTime**2*t*(1-t),z];
  }
};

const FishingVisual = {
  forms:{silver:[.067,.113,.117,.074],bass:[.081,.136,.145,.040],bream:[.077,.174,.146,.074],
      mackerel:[.063,.092,.128,.080],tuna:[.084,.122,.158,.108],mahi:[.071,.136,.159,.094],
      flying:[.052,.084,.119,.073],grouper:[.104,.150,.155,.008],
      marlin:[.068,.119,.152,.110],swordfish:[.078,.144,.159,.112],pike:[.059,.081,.122,.079],
      eel:[.041,.039,0,0],cod:[.077,.119,.106,.027],ribbon:[.020,.087,.031,.014],needle:[.027,.044,.066,.036],gurnard:[.079,.110,.119,.051]},
  models:new Map(),
  whitingFights:new Map(),
  buildTackle(){
    const B=new MeshBuilder();
    for(let i=0;i<20;i++){
      const z=i/20,z1=(i+1)/20;
      B.quad([-1,0,z],[1,0,z],[1,0,z1],[-1,0,z1],[.32,.38,.33],0);
    }
    this.line=B.build();
    this.net=this.buildNet();
    this.sling=this.buildSling();
    const pole=new MeshBuilder();
    pole.cyl([0,0,0],[0,0,1],.018,.022,10,[.27,.15,.065],4,true);
    pole.cyl([0,0,0],[0,0,.065],.022,.022,10,[.45,.32,.14],3,true);
    for(const z of [.73,.75,.77,.79,.81])
      pole.cyl([0,0,z],[0,0,z+.014],.024,.024,8,[.13,.12,.075],4);
    this.netPole=pole.build();
    const glove=new MeshBuilder();this.gripHand(glove,false);this.netHand=glove.build();
    const sleeve=new MeshBuilder();
    sleeve.cyl([0,0,0],[0,0,1],.071,.049,10,[.091,.137,.127],4,true);
    this.netSleeve=sleeve.build();
    // In the quarter view the rod foot sits in a bronze swivel socket at the rail.
    const holder=new MeshBuilder();
    holder.cyl([0,-.85,-.67],[0,-.11,-.16],.033,.026,8,[.19,.144,.065],3,true);
    holder.cyl([0,-.11,-.16],[0,-.045,.038],.048,.041,10,[.26,.19,.091],3,true);
    this.rodSocket=holder.build();
    this.float=this.buildBait('float');
    this.lead=this.buildBait('lead');
    this.rigs=new Map();
    this.wideRigs=new Map();
  },
  color(hex){
    const rgb=parseInt(hex.slice(1),16);
    return [rgb>>16,(rgb>>8)&255,rgb&255].map(v=>Math.pow(v/255,2.2));
  },
  prepareBluefin(species){
    // A simulation tick can reach the rail before the next draw. Keep one CPU
    // source until the normal fish cache uploads it; never upload during contact.
    if(!this.bluefinSource){
      const source=this.buildFish(species);
      this.bluefinSource={source,mouth:retainFishMouth(source.p,source.mouthVertices),railTail:Float32Array.from(source.railTail)};
    }
    return this.bluefinSource;
  },
  fish(species,landedModel=false){
    if(landedModel)return landedFishMesh(landedFishFor(species.id),RT.profile===renderProfiles.high);
    if(!this.models.has(species.id)){
      const bluefin=species.id==='bluefin'?this.prepareBluefin(species):null;
      const source=bluefin?.source??this.buildFish(species),mesh=source.build();
      if(source.mouthVertices)mesh.mouth=bluefin?.mouth??retainFishMouth(source.p,source.mouthVertices);
      if(bluefin){
        mesh.railTail=bluefin.railTail;
        this.bluefinSource=null;
      }
      this.models.set(species.id,mesh);
    }
    return this.models.get(species.id);
  },
  posePectorals(species, angle, bank) {
    const stock=this.fish(species);
    let fold=stock.pectoralPose;
    if (!fold) {
      const source=this.buildFish(species);
      const mesh=source.build();
      mesh.mouth=stock.mouth;
      const fins=source.pectoralBands.map(({first,end,root,side})=>({
        first, root, side, position:new Float32Array(source.p.slice(first,end)),
        normal:new Float32Array(source.n.slice(first,end)), moved:new Float32Array(end-first)
      }));
      fold=stock.pectoralPose={mesh,fins,angle:0,bank:0};
    }
    // Keep the school mesh rigid. Both views reuse the same posed pair.
    if (fold.angle===angle && fold.bank===bank) return fold.mesh;
    for (const {first,root,side,position,normal,moved} of fold.fins) {
      const a=side*angle+bank, c=Math.cos(a), s=Math.sin(a), [rx,ry]=root;
      for (let i=0;i<moved.length;i+=3) {
        const x=position[i]-rx, y=position[i+1]-ry;
        moved[i]=rx+c*x-s*y; moved[i+1]=ry+s*x+c*y; moved[i+2]=position[i+2];
      }
      updateBuffer(fold.mesh.buffers[0],moved,moved.length,0,first);
      for (let i=0;i<moved.length;i+=3) {
        const x=normal[i], y=normal[i+1];
        moved[i]=c*x-s*y; moved[i+1]=s*x+c*y; moved[i+2]=normal[i+2];
      }
      updateBuffer(fold.mesh.buffers[1],moved,moved.length,0,first);
    }
    fold.angle=angle;fold.bank=bank;
    return fold.mesh;
  },
  fightWhitingFrame(f,pose){
    const fish=f.catchFish, time=S.simT, previous=this.whitingFrame;
    const near=RT.profile===renderProfiles.high;
    if(previous?.fish===fish && previous.time===time && previous===this.whitingFights.get(near))return previous;
    let entry=this.whitingFights.get(near);
    if(!entry){
      entry={model:buildFightingWhiting(near,true),mesh:null,
        caudal:{continuity:WHITING_TAIL_SLOTS,xyz:new Float64Array(45)}};
      this.whitingFights.set(near,entry);
    }
    const {mouth,yaw,pitch,roll,swim,amplitude}=pose, length=fish.length;
    const {model}=entry;
    entry.style=model.poseSurface(f,swim,amplitude);
    entry.matrix=anchoredFishModel(model,mouth,yaw,pitch,roll,length);
    entry.fish=fish;entry.time=time;entry.swim=swim;entry.amplitude=amplitude;
    entry.submitted=false;
    this.whitingFrame=entry;
    return entry;
  },
  whitingCaudalFrame(f) {
    const fish=f.catchFish;
    if(!isFightingWhiting(f,fish))return null;
    const entry=this.fightWhitingFrame(f,this.fightPose());
    const {model,matrix,caudal}=entry, points=model.views[0].data, point=[0,0,0];
    for(const [j,i] of model.caudal.entries()){
      readFishSurfacePoint(points,i,matrix,point);
      caudal.xyz.set(point,j*3);
    }
    caudal.fish=fish;caudal.rail=f.rail;caudal.simT=S.simT;
    return caudal;
  },
  fightWhiting(f,pose){
    const entry=this.fightWhitingFrame(f,pose), {model}=entry;
    if(!entry.submitted){
      // Intermediate steps wrote only the mouth and caudal samples.
      // Normals and GPU upload still happen only for a presented step.
      model.pose(entry.swim,entry.amplitude,entry.style);
      if(entry.mesh)for(let i=0;i<2;i++)updateBuffer(entry.mesh.buffers[i],model.views[i].data);
      else entry.mesh=vesselMesh(model.views,model.index);
      entry.submitted=true;
    }
    return entry;
  },
  skinPattern(species){
    const marks={'star-trevally':6,skipjack:5,wahoo:8,haddock:11,saithe:12,'striped-knifejaw':13,bluefin:0,yellowtail:0,albacore:0};
    return marks[species.id]??({mackerel:1,bream:2,bass:4,mahi:3,grouper:4,marlin:7,
      flatfish:9,ribbon:10,pike:8,gurnard:4})[species.shape]??0;
  },
  neutralMarking:[0,0,0,0],
  skinMarking(seed){
    if (seed===undefined) return this.neutralMarking;
    // Longitudinal pattern offset, flank position, height and width in body-length units.
    return [((seed&255)/255-.5)*.064,((seed>>>8&255)/255-.5)*.39,
      ((seed>>>16&255)/255-.5)*.036,.032+(seed>>>24)/255*.019];
  },
  buildFish(species){
    const shape=species.shape, b=new MeshBuilder(), back=scale3(this.color(species.color),.57), belly=scale3(this.color(species.belly),.83);
    if(shape==='eel') return this.eel(b,back,belly,species.id);
    if(shape==='flatfish') return this.flatfish(b,back,belly);
    const billed=shape==='swordfish'||shape==='marlin';
    const hairtailLip=species.id==='cutlassfish'?[0,0,.475]:null;
    // Half-girth, half-depth, tail fan depth and fork depth. Rear-heavy groupers
    // carry a broad paddle, whereas tuna carry a narrow wrist and crescent tail.
    const [width,height,fan,fork]=this.forms[shape]||this.forms.silver;
    const stations=[[-.345,.12,.15],[-.29,.18,.20],[-.21,.44,.47],[-.09,.78,.82],
      [.055,1,.99],[.18,1,1],[.285,.86,.84],[.375,.63,.61],[.438,.41,.42],[.478,.25,.22],[.495,.045,.055]];
    if(shape==='mahi'){
      stations[7]=[.375,.78,.82];stations[8]=[.438,.68,.77];stations[9]=[.478,.43,.56];
    }else if(shape==='ribbon'){
      stations[0]=[-.47,.03,.045];stations[1]=[-.38,.15,.23];stations[2]=[-.26,.34,.43];
      stations[3]=[-.12,.69,.71];
    }else if(shape==='gurnard'){
      stations[7]=[.375,.84,.69];stations[8]=[.438,.68,.47];stations[9]=[.478,.49,.30];
    }else if(shape==='grouper'||shape==='bass'){
      stations[7]=[.375,.78,.72];stations[8]=[.438,.54,.52];stations[9]=[.478,.33,.30];
    }
    const center=z=>(shape==='mahi'?.034:.014)*Math.sin((z+.345)/.84*Math.PI)+.008*(1-z);
    const section=(z,side,h)=>{
      let i=1;while(i<stations.length-1 && stations[i][0]<z)i++;
      const a=stations[i-1],c=stations[i],k=clamp((z-a[0])/(c[0]-a[0]),0,1);
      return [side*width*lerp(a[1],c[1],k)*Math.sqrt(Math.max(.0,1-h*h)),center(z)+height*lerp(a[2],c[2],k)*h,z];
    };
    const rows=[],colors=[];const flank=mix3(back,belly,.22);
    const ring=point=>{
      const row=[],tints=[];
      for(let j=0;j<=24;j++){
        const a=TAU*j/24, up=Math.cos(a);
        row.push(point(a,up));
        const pigment=mix3(belly,mix3(flank,back,smooth(.01,.66,up)),smooth(-.62,-.08,up));
        tints.push(mix3(pigment,belly,.32*(1-smooth(.01,.105,Math.abs(up+.11)))));
      }
      rows.push(row);colors.push(tints);
    };
    for(const [z,w,h] of stations){
      if(hairtailLip && z>.438)break;
      ring((a,up)=>[width*w*Math.sin(a),height*h*up+center(z),z]);
    }
    if(hairtailLip){
      // Finish the legacy head with the ribbonfish model's three
      // foremost cross-sections; the upper lip is a real cap vertex.
      for(const [u,w,backY,bellyY] of [[.030,.0054,.009,-.007],[.012,.0032,.006,-.004],[.004,.001,.001,-.002]])
        ring((a,up)=>[Math.sin(a)*w,lerp(bellyY,backY,(1+up)/2),hairtailLip[2]-u]);
    }
    b.grid(rows,colors,1);
    if(hairtailLip){
      const front=rows.at(-1),tints=colors.at(-1);
      b.mouthVertices=[b.p.length/3];
      for(let j=0;j<24;j++)b.tri(hairtailLip,front[j+1],front[j],[flank,tints[j+1],tints[j]],1);
    }
    const finColor=mix3(back,belly,.11),rayColor=mix3(finColor,belly,.21);
    // A fin consists of a thin fan, with a rib in the leading third of each web.
    const fin=(root,edge,col)=>{
      for(let i=0;i<edge.length-1;i++){
        const a=edge[i],c=edge[i+1],rib=mix3(a,c,.105);
        b.tri(root,a,rib,rayColor,2);b.tri(root,rib,c,col,2);
      }
    };
    const caudal=[0,.012,-.305],tailFin=(y,z)=>[.012*(1-Math.abs(y)/fan),y+.012,z];
    const upperTip=tailFin(fan,-.5);
    fin(caudal,[tailFin(fan*.27,-.363),tailFin(fan*.94,-.465),upperTip,
      tailFin(fan*.68,-.508+fork*.38),tailFin(fan*.31,-.51+fork*.84),tailFin(0,-.512+fork),
      tailFin(-fan*.36,-.508+fork*.86),tailFin(-fan*.73,-.51+fork*.38),
      tailFin(-fan*(shape==='flying'?1.26:.93),-.495),tailFin(-fan*.72,-.446),tailFin(-fan*.12,-.343)],finColor);
    if(species.id==='bluefin')b.railTail=upperTip;
    const dorsal=(z,h)=>{const p=section(z,1,1);return [0,p[1]+h,z];};
    if(billed||shape==='needle'){
      const blade=shape==='swordfish',jaw=shape==='needle';
      const baseY=center(.48)+(jaw?-.014:.006),reach=jaw?.64:blade?.82:.73;
      const rows=[],tints=[];
      for(const [z,w,h] of [[.442,blade?.029:.020,.019],[.50,blade?.026:.014,.013],
        [(reach+.50)/2,blade?.019:.009,.007],[reach,.0008,.0009]]){
        const row=[],colors=[];
        for(let j=0;j<=12;j++){
          const angle=j*TAU/12,up=Math.cos(angle);
          row.push([Math.sin(angle)*w,baseY+up*h+.022*(z-.44),z]);
          colors.push(mix3(back,belly,.32-.22*up));
        }
        rows.push(row);tints.push(colors);
      }
      b.grid(rows,tints,1);
    }
    if(shape==='cod'){
      // Cod relatives have three soft dorsal lobes and two separate anal fins.
      for(const [front,back,high] of [[.215,.043,.073],[.015,-.142,.062],[-.158,-.27,.043]]){
        const span=front-back;
        fin(dorsal(front-span*.5,-.008),[dorsal(front,0),dorsal(front-span*.32,high),
          dorsal(front-span*.68,high*.76),dorsal(back,.002)],finColor);
      }
      const vent=(z,depth)=>{const p=section(z,1,-1);p[1]-=depth;return p;};
      for(const [front,back] of [[.043,-.143],[-.166,-.27]])
        fin(vent(front-.035,-.007),[vent(front,0),vent(front-.035,.045),vent(back+.023,.03),vent(back,0)],finColor);
      if(['haddock','greenland-cod','polar-cod'].includes(species.id)){
        const lip=vent(.405,0),mid=add3(lip,[.003,-.027,.005]);
        b.cyl(lip,mid,.0045,.003,7,belly,1);b.cyl(mid,add3(mid,[.002,-.025,-.007]),.003,.0006,6,belly,1);
      }
    }else if(shape==='ribbon'||shape==='marlin'){
      const n=27,tail=shape==='ribbon'?-.42:-.22;
      const root=t=>dorsal(lerp(.28,tail,t),-.007);
      const top=t=>{
        const tall=shape==='marlin'?(.114*Math.exp(-5.2*t)+.030):.020+.014*(1-t);
        return dorsal(lerp(.29,tail-.017,t),tall*smooth(0,.07,t)*(1-smooth(.86,1,t)));
      };
      const web=shape==='ribbon'?mix3(finColor,[.13,.103,.066],.38):scale3(back,1.12);
      for(let j=0;j<n;j++){
        const a=j/n,c=(j+1)/n,r=root(a),next=root(c),first=top(a),end=top(c),rib=mix3(first,end,.12);
        b.tri(r,first,rib,rayColor,2);b.tri(r,rib,end,web,2);b.tri(r,end,next,web,2);
      }
    }else if(shape==='swordfish'||shape==='pike'||shape==='needle'){
      const front=shape==='swordfish'?.20:shape==='pike'?.06:-.20;
      const high=shape==='swordfish'?.18:shape==='needle'?.042:.065;
      fin(dorsal(front-.03,-.016),[dorsal(front+.044,0),dorsal(front+.012,high*.59),
        dorsal(front-.038,high),dorsal(front-.093,high*.36),dorsal(front-.137,.008)],finColor);
      if(shape!=='needle')fin(dorsal(-.22,-.01),[dorsal(-.154,0),dorsal(-.20,.049),dorsal(-.28,.006)],finColor);
    }else if(shape==='mahi'){
      // Long dorsal membrane supported by fine, swept rays from nape to tail.
      for(let i=0;i<32;i++){
        const a=i/32,c=(i+1)/32,root=t=>dorsal(lerp(.37,-.26,t),-.006);
        const edge=t=>dorsal(lerp(.37,-.30,t),(.068+.027*(1-t))*smooth(0,.07,t)*(1-smooth(.78,1,t)));
        const r=root(a),next=root(c),tip=edge(a),end=edge(c),rib=mix3(tip,end,.14);
        b.quad(r,tip,rib,next,mix3(finColor,back,.50),2);
        b.quad(next,rib,end,root(c+.0005),finColor,2);
      }
    }else{
      const spiny=['bass','grouper','bream'].includes(shape);
      const border=[dorsal(.155,-.009)];
      for(let i=0;i<7;i++){
        const z=.125-.028*i;
        border.push(dorsal(z,.086-.005*i),dorsal(z-.011,spiny?.049-.005*i:.079-.005*i));
      }
      border.push(dorsal(-.103,-.006));
      fin(dorsal(.0,-.023),border,finColor);
      fin(dorsal(-.167,-.01),[dorsal(-.112,0),dorsal(-.127,.045),dorsal(-.181,.031),dorsal(-.224,-.004)],finColor);
    }
    if(shape==='tuna'||shape==='mackerel')for(let i=0;i<4;i++){
      const z=-.21-i*.029;fin(dorsal(z,-.003),[dorsal(z+.016,0),dorsal(z,.018),dorsal(z-.017,0)],rayColor);
    }
    function outside(p,side,amount=.002){return [p[0]+side*amount,p[1],p[2]];}
    const hinged=landedFishFor(species.id)?.profile.pectoralArc;
    for(const s of [-1,1]){
      // Seat the hinge inside the triangulated flank, not on the paint layer.
      const root=outside(section(.185,s,-.13),s,hinged?-.004:.002);
      if(shape==='flying'){
        // Folded for landing: a translucent, tapered fan with extended leading ray
        // and a scalloped trailing edge, instead of a triangular wing.
        const scallop=[[.081,-.019,.128],[.155,-.012,.077],[.231,.003,-.006],[.275,.010,-.102],
          [.283,.006,-.177],[.258,-.004,-.206],[.225,-.008,-.210],[.182,-.010,-.198],
          [.143,-.015,-.162],[.103,-.021,-.129],[.070,-.025,-.077],[.048,-.026,.025]];
        const wing=scallop.map(([x,y,z])=>[s*x,root[1]+y,z]);
        const membrane=mix3(finColor,[.080,.115,.134],.55);
        for(let i=0;i<wing.length-1;i++){
          const a=wing[i],tip=wing[i+1],rib=mix3(a,tip,.085);
          b.tri(root,a,rib,rayColor,2);
          b.tri(root,rib,tip,[mix3(membrane,rayColor,.4),scale3(membrane,.65),membrane],2);
        }
      }else if(shape==='gurnard'){
        const fan=[[.065,.18],[.14,.15],[.203,.074],[.236,-.012],[.219,-.107],[.158,-.165],[.097,-.113],[.066,-.005]];
        const edge=fan.map(([x,z])=>[s*x,root[1]-.016-.18*x,z]);
        const first=b.p.length;
        fin(root,edge,mix3(finColor,[.027,.13,.16],.75));
        if(species.id==='bartail-flathead') (b.pectoralBands ??= []).push({first,end:b.p.length,root,side:s});
        for(let j=0;j<3;j++){
          const from=[root[0],root[1]-.021,root[2]+.015*j],to=[s*(.125+.014*j),-.101,.08+.047*j];
          b.cyl(from,to,.004,.0023,5,rayColor,2);
        }
      }else{
        const reach=billed?.162:shape==='tuna'?.12:shape==='needle'||shape==='ribbon'?.042:.085;
        const first=b.p.length;
        fin(root,[outside(section(.12,s,-.20),s),[s*(width+reach*.58),root[1]-.055,-.006],
          [s*(width+reach),root[1]-.070,-.11],[s*(width+reach*.48),root[1]-.008,.015],outside(section(.195,s,-.09),s)],finColor);
        if(hinged)(b.pectoralBands ??= []).push({first,end:b.p.length,root:root.map(Math.fround),side:s});
      }
      if(shape==='cod'){
        const throat=section(.228,s,-.83);
        fin(throat,[section(.263,s,-.86),[s*(width+.009),throat[1]-.045,.152],section(.202,s,-.83)],rayColor);
      }else{
        const root2=section(-.08,s,-.85);
        fin(root2,[section(-.012,s,-.88),[s*(width*.6),root2[1]-.047,-.176],section(-.156,s,-.74)],finColor);
      }
      const stroke=(z,h)=>outside(section(z,s,h),s,.0028);
      // Curved operculum and lip seam, fitted to the local cross section.
      let last=stroke(.274,.54);
      for(const [z,h] of [[.25,.32],[.245,.03],[.25,-.24],[.27,-.50],[.30,-.65]]){
        const next=stroke(z,h);
        b.quad(last,next,[next[0],next[1],next[2]+.006],[last[0],last[1],last[2]+.006],mix3(flank,back,.65),1);last=next;
      }
      if(!hairtailLip){
        // The bill is part of the recorded length. Its mouth is at the
        // root, beyond the flexing body even after rescaling the long sword.
        const lip=stroke(.403,-.16),lipTip=stroke(billed?.502:.489,-.15);
        (b.mouthVertices??=[]).push(b.p.length/3+1);
        b.tri(lip,lipTip,stroke(.446,-.26),scale3(back,.37),2);
      }
      const eyeZ=shape==='grouper'?.347:.361;
      // Conforming discs stay on the cheek even where the head narrows quickly.
      const disc=(r,col,lift,dy=0,dz=0)=>{
        const point=(y,z)=>{
          const rel=.29+(dy+y)/(height*.64),p=outside(section(eyeZ+z+dz,s,rel),s,lift);
          return p;
        };
        for(let j=0;j<14;j++){
          const a=j*TAU/14,c=(j+1)*TAU/14;
          b.tri(point(0,0),point(r*Math.sin(a),r*Math.cos(a)),point(r*Math.sin(c),r*Math.cos(c)),col,3);
        }
      };
      disc(.022,[.038,.046,.033],.003);
      disc(.019,[.20,.166,.068],.0039);
      disc(.0145,[.004,.009,.010],.0048);
      disc(.0028,[.50,.59,.58],.0058,.005,.004);
    }
    // Recorded length includes the bill. Centre the finished animal and keep metre scale at the net.
    if(billed||shape==='needle'){
      const front=shape==='swordfish'?.82:shape==='marlin'?.73:.64;
      const span=front+.51,mid=(front-.51)/2;
      for(let i=0;i<b.p.length;i+=3){
        b.p[i]/=span;b.p[i+1]/=span;b.p[i+2]=(b.p[i+2]-mid)/span;
      }
    }
    return b;
  },
  eel(b,back,belly,id){
    const catfish=id==='striped-eel-catfish',dagger=id==='daggertooth-pike-conger';
    const girth=catfish?.055:.041, snout=dagger?.335:.385;
    const flank=mix3(back,belly,.22),web=mix3(back,belly,.42);
    const radius=z=>girth*Math.pow(Math.max(.001,z+.5),.62)*(1-.97*smooth(snout,.505,z));
    const point=(z,angle)=>{
      const r=radius(z);
      return [r*Math.sin(angle),r*.94*Math.cos(angle),z];
    };
    const rows=[],tints=[];
    for(let i=0;i<=48;i++){
      const z=i/48-.5,row=[],color=[];
      for(let j=0;j<=24;j++){
        const a=TAU*j/24,up=Math.cos(a);
        row.push(point(z,a));
        const base=mix3(belly,mix3(flank,back,smooth(.0,.72,up)),smooth(-.70,-.1,up));
        const stripe=catfish?Math.max(1-smooth(.018,.135,Math.abs(up-.47)),1-smooth(.018,.13,Math.abs(up+.16))):0;
        color.push(mix3(base,belly,.85*stripe));
      }
      rows.push(row);tints.push(color);
    }
    b.grid(rows,tints,8);
    // The dorsal and anal membranes taper into the same pointed tail as the body.
    for(const side of [-1,1]){
      const end=side>0?.27:-.055,root=z=>[0,side*.91*radius(z),z];
      const rim=z=>[0,side*(.94*radius(z)+.035*smooth(-.505,-.27,z)*(1-smooth(end-.15,end,z))),z];
      for(let j=0;j<32;j++){
        const z=lerp(-.5,end,j/32),next=lerp(-.5,end,(j+1)/32);
        b.quad(root(z),rim(z),rim(next),root(next),mix3(web,back,.17*(j%2)),2);
      }
    }
    for(const side of [-1,1]){
      const skin=(z,y)=>[side*Math.sqrt(Math.max(0,radius(z)**2-(y/.94)**2)),y,z];
      const fin=skin(.30,-.008);
      b.quad(fin,[side*.074,-.019,.266],[side*.082,-.016,.226],skin(.272,-.013),web,2);
      b.cyl(skin(.314,.008),skin(.315,-.018),.0021,.0014,6,back,8);
      const lip=skin(.414,-.007);
      // The third vertex of the first seam triangle lies on its tip ring.
      (b.mouthVertices??=[]).push(b.p.length/3+2);
      b.cyl(lip,skin(.485,-.0012),.0024,.00055,6,scale3(back,.39),8);
      const eye=skin(.385,.009),disc=(inset,outset,r,c)=>{
        b.cyl([eye[0]+side*inset,eye[1],eye[2]],[eye[0]+side*outset,eye[1],eye[2]],r,r,14,c,3,true);
      };
      disc(-.002,.002,.010,belly);disc(.002,.004,.0072,[.008,.012,.012]);
      if(catfish)for(let j=0;j<3;j++){
        const p=skin(.43+.012*j,-.004);
        b.cyl(p,[p[0]+side*(.044+.009*j),-.025-.013*j,.42-.025*j],.0018,.0005,5,web,2);
      }
    }
    return b;
  },
  flatfish(b,back,belly){
    // A flounder rests on its blind side. Both eyes sit on the sand-coloured upper surface.
    const profiles=[[-.37,.026,.015],[-.28,.077,.030],[-.16,.154,.050],[0,.186,.064],
      [.18,.167,.066],[.32,.123,.057],[.42,.066,.037],[.49,.012,.017]],rows=[],colors=[];
    const skinTone=up=>mix3(belly,back,smooth(-.17,.34,up));
    for(const [z,w,h] of profiles){
      const row=[],tints=[];
      for(let j=0;j<=20;j++){
        const a=TAU*j/20,y=Math.cos(a);
        row.push([w*Math.sin(a)+.018*y*Math.max(0,z),h*y,z]);
        tints.push(skinTone(y));
      }
      rows.push(row);colors.push(tints);
    }
    b.grid(rows,colors,1);
    // Close the snout with a lip on the ocular face.
    const upperLip=[.005,.004,.5];
    const ring=[],tints=[];
    for(let j=0;j<=20;j++){
      const a=TAU*j/20,x=Math.sin(a),up=Math.cos(a);
      ring.push([upperLip[0]+x*(x<0?.012:.015),
        Math.sign(up)*Math.abs(up)**.78*(up<0?.012:.013),upperLip[2]]);
      tints.push(skinTone(up));
    }
    b.grid([rows.at(-1),ring],[colors.at(-1),tints],1);
    b.mouthVertices=[b.p.length/3];
    for(let j=0;j<20;j++)b.tri(upperLip,ring[j+1],ring[j],
      [skinTone(upperLip[1]/.013),tints[j+1],tints[j]],1);
    for(const s of [-1,1]){
      for(let i=1;i<profiles.length-1;i++){
        const [z,w]=profiles[i-1],[z1,w1]=profiles[i];
        for(let j=0;j<4;j++){
          const a=j/4,c=(j+1)/4,x=lerp(w,w1,a),next=lerp(w,w1,c),za=lerp(z,z1,a),zc=lerp(z,z1,c);
          const fringe=.014+.052*Math.sin(Math.PI*(za+.37)/.87);
          b.quad([s*x,0,za],[s*(x+fringe),-.006,za-.015],[s*(next+fringe),-.005,zc-.015],[s*next,0,zc],
            mix3(back,belly,j%2?.20:.32),2);
        }
      }
    }
    b.quad([-.024,.0,-.345],[-.079,-.003,-.482],[.062,-.003,-.502],[.025,.0,-.346],mix3(back,belly,.24),2);
    for(const [x,y,z] of [[-.041,.055,.302],[.013,.051,.360]]){
      b.cyl([x,y-.012,z],[x,y+.006,z],.023,.017,12,back,1,true);
      b.cyl([x,y+.005,z],[x,y+.009,z],.015,.013,12,[.17,.14,.067],3,true);
      b.cyl([x,y+.009,z],[x,y+.011,z],.009,.009,12,[.010,.014,.014],3,true);
    }
    return b;
  },
  gripHand(b,sleeve=true){
    // A seam runs across the knuckles of a salt-worn deck glove. The cuff
    // flares back towards the unseen elbow rather than floating off the handle.
    const leather=[.19,.115,.064],stitch=[.31,.218,.134],coat=[.091,.137,.127];
    const rings=[],tones=[];
    for(const [x,y,z,w,h] of [[-.122,-.068,-.109,.045,.035],[-.084,-.052,-.081,.044,.033],
      [-.054,-.030,-.060,.040,.032],[-.041,-.026,-.022,.039,.034],[-.042,-.019,.022,.035,.030],[-.044,-.014,.042,.022,.017]]){
      const row=[],color=[];
      for(let i=0;i<=12;i++){
        const a=i*TAU/12;row.push([x+w*Math.sin(a),y+h*Math.cos(a),z]);
        color.push(leather);
      }
      rings.push(row);tones.push(color);
    }
    b.grid(rings,tones,4);
    for(let i=0;i<4;i++){
      const z=.027-i*.023,r=.0106-i*.00055;
      let previous=[-.048,-.016,z];
      for(const [x,y] of [[-.037,-.035],[-.011,-.037],[.014,-.029],[.027,-.012],[.024,.006]]){
        const next=[x,y,z-.004*x/.03];b.cyl(previous,next,r,r*.93,8,leather,4,true);previous=next;
      }
      b.cyl([-.055,.006,z],[-.034,.014,z+.003],.0018,.0014,4,stitch,4);
    }
    b.cyl([-.057,.001,-.020],[-.028,.027,.009],.013,.013,9,leather,4,true);
    b.cyl([-.028,.027,.009],[.006,.029,.023],.013,.011,9,leather,4,true);
    b.cyl([.006,.029,.023],[.019,.017,.035],.011,.010,9,leather,4,true);
    if(!sleeve){
      b.cyl([-.132,-.076,-.123],[-.096,-.059,-.093],.054,.048,12,[.135,.149,.120],4,true);
      return;
    }
    b.cyl([-.72,-.62,-.71],[-.32,-.22,-.34],.088,.071,12,coat,4,true);
    b.cyl([-.32,-.22,-.34],[-.111,-.067,-.111],.071,.046,12,coat,4,true);
    b.cyl([-.127,-.075,-.123],[-.108,-.066,-.105],.050,.049,12,[.135,.149,.120],4,true);
  },
  rod(def){
    const key='rod/'+def.id;
    if(this.models.has(key))return this.models.get(key);
    const b=new MeshBuilder(), L=def.length, blank=this.color(def.color), brass=[.60,.41,.17],
      dark=[.049,.060,.057], cork=[.53,.32,.145],silk=[.24,.068,.040];
    const sleeve=(a,c,r0,r1,col,mat=0)=>b.cyl([0,0,a],[0,0,c],r0,r1,12,col,mat,true);
    addFishingRodGrip(b,dark,cork);
    for(let i=0;i<15;i++){
      const u=i/15,v=(i+1)/15;
      sleeve(.27+(L-.27)*u,.27+(L-.27)*v,lerp(.015,.003,u),lerp(.015,.003,v),blank);
    }
    const guide=(z,r)=>{
      const center=[0,-r-.012,z];
      for(let i=0;i<10;i++){
        const a=i*TAU/10,c=(i+1)*TAU/10;
        b.cyl([r*Math.cos(a),center[1]+r*Math.sin(a),z],[r*Math.cos(c),center[1]+r*Math.sin(c),z],.0028,.0028,4,brass,3);
      }
      b.cyl([0,-.011,z-.060],[0,center[1]+r,z],.004,.003,5,brass,3);
    };
    let firstGuide=null,lastGuide=null;
    for(const t of [.28,.51,.69,.83,.94,1]){
      const r=lerp(.015,.003,t),z=L*t;
      sleeve(z-.054,z-.015,r+.003,r+.003,silk);sleeve(z-.020,z-.012,r+.0032,r+.0032,brass,3);
      const ring=lerp(.031,.008,t), eye=[0,-ring-.012,z];
      guide(z,ring);
      if(lastGuide)b.cyl(lastGuide,eye,.0015,.0012,4,[.37,.44,.39],3);
      else firstGuide=eye;
      lastGuide=eye;
    }
    // Reel foot, stem, spool, bail arm and crank. The front lip is visibly
    // wider than the line bed between its two brass shoulders.
    b.cyl([0,-.008,.12],[0,-.085,.076],.011,.013,7,dark,3);
    b.cyl([0,-.083,.069],[0,-.105,.125],.032,.043,10,dark,3,true);
    const spoolBegin=b.p.length/3;
    addFishingReelSpool(b,brass);
    b.cyl([.040,-.106,.138],[.040,-.106,.173],.0023,.0023,5,brass,3);
    const rotorBegin=b.p.length/3;
    let prev=[.052,-.106,.137];
    for(let i=1;i<=12;i++){
      const a=Math.PI*i/12, next=[.052*Math.cos(a),-.106-.014*Math.sin(a),.137+.089*Math.sin(a)];
      b.cyl(prev,next,.003,.003,5,brass,3);prev=next;
    }
    // Line peels off through the rotating line roller; the other end remains
    // threaded through the first bent guide as the bail travels around the spool.
    b.cyl([.047,-.106,.137],[.057,-.106,.137],.0065,.0065,8,brass,3,true);
    b.cyl([.052,-.104,.142],firstGuide,.0015,.0013,4,[.37,.44,.39],3);
    const crankBegin=b.p.length/3;
    b.cyl([0,-.086,.09],[.054,-.090,.09],.011,.007,6,brass,3);
    b.cyl([.054,-.090,.09],[.065,-.135,.049],.007,.007,6,brass,3);
    b.cyl([.06,-.135,.049],[.091,-.135,.049],.013,.011,7,cork,4,true);
    const bareRodCount=b.p.length/3;
    this.gripHand(b);
    const singleHandCount=b.p.length/3;
    this.gripHand(b);
    const mesh=b.build();mesh.bareCount=bareRodCount;mesh.singleHandCount=singleHandCount;
    mesh.wheelParts=[spoolBegin,rotorBegin,crankBegin,bareRodCount];
    this.models.set(key,mesh);return mesh;
  },
  baitRig(){
    const id=Fishing.baitId,wide=Fishing.usesWideHook(),cache=wide?this.wideRigs:this.rigs;
    if (!cache.has(id)) cache.set(id,this.buildBait(id,wide));
    return cache.get(id);
  },
  buildBait(kind,wideHook=false){
    const b=new MeshBuilder();
    let hookCount=0;
    if(kind==='lead'){
      // Pear lead, dark cast seam and a bronze through-eye. Its eye is the line endpoint.
      const brass=[.49,.32,.13];
      for(let i=0;i<9;i++){
        const a=i*TAU/9,c=(i+1)*TAU/9;
        b.cyl([.007*Math.sin(a),-.007+.007*Math.cos(a),0],[.007*Math.sin(c),-.007+.007*Math.cos(c),0],.0015,.0015,5,brass,3);
      }
      addSoundingLeadBody(b);
      return b.build();
    }
    if(kind==='float'){
      addFishingFloat(b);
    }else if(['shrimp','worm','sardine','live-scad','clam','squid'].includes(kind)){
      // The baited leader is visible below the stem while the rig hangs free.
      b.cyl([0,-.179,0],[0,-.305,0],.0014,.0014,4,[.54,.57,.51],0);
      const eye=[0,-.305,0], shank=[0,-.347,.006], bend=[0,-.350,.016], point=[0,-.340,.022];
      const wire=.0016, pointRadius=.0007, steel=[.19,.18,.14];
      if (wideHook) {
        // Widen the open side of the bend without moving the eye, shank or bait.
        const dy=eye[1]-shank[1], dz=shank[2]-eye[2];
        const newPointZ=eye[2]+((WIDE_HOOK_OPENING+wire+pointRadius)*Math.hypot(dy,dz)-dz*(point[1]-eye[1]))/dy;
        bend[2]+=newPointZ-point[2]; point[2]=newPointZ;
      }
      b.cyl(eye,shank,wire,wire,5,steel,3);
      b.cyl(shank,bend,wire,wire,5,steel,3);
      b.cyl(bend,point,wire,pointRadius,5,steel,3);
      hookCount=b.p.length/3;
      if(kind==='live-scad'){
        const rows=[],colors=[];
        for(const [z,w,h] of [[-.085,.003,.005],[-.052,.012,.017],[.005,.019,.027],[.06,.015,.021],[.09,.003,.006]]){
          const row=[],tints=[];
          for(let j=0;j<=12;j++){
            const a=TAU*j/12,up=Math.cos(a);
            row.push([Math.sin(a)*w,-.346+h*up,z]);
            tints.push(mix3([.61,.63,.49],[.045,.100,.101],smooth(-.43,.55,up)));
          }
          rows.push(row);colors.push(tints);
        }
        b.grid(rows,colors,1);
        b.tri([0,-.346,-.08],[0,-.324,-.114],[0,-.346,-.102],[.12,.19,.16],2);
        b.tri([0,-.346,-.08],[0,-.346,-.102],[0,-.368,-.111],[.12,.19,.16],2);
        for(const side of [-1,1])b.cyl([side*.012,-.338,.052],[side*.018,-.338,.052],.004,.0035,8,[.018,.019,.012],3,true);
      }else if(kind==='clam'){
        // A folded mantle around the bend, an amber foot and scalloped edges.
        const rows=[],colors=[];
        for(let j=0;j<=7;j++){
          const v=j/7, waist=.10+.90*Math.sin(Math.PI*v), row=[], tint=[];
          for(let i=0;i<=16;i++){
            const a=i*TAU/16,rim=1+.10*Math.cos(a*5+2*v);
            row.push([.002+.025*waist*rim*Math.sin(a),-.321-.052*v,
              .008+.020*waist*rim*Math.cos(a)+.009*v*v]);
            tint.push(mix3([.78,.64,.37],[.41,.28,.13],.66*v+.16*(1+Math.cos(a*5))));
          }
          rows.push(row);colors.push(tint);
        }
        b.grid(rows,colors,0);
        b.cyl([.005,-.347,.009],[.025,-.362,.026],.014,.010,9,[.76,.43,.18],0,true);
        b.cyl([.025,-.362,.026],[.027,-.371,.033],.010,.004,9,[.77,.51,.25],0,true);
      }else if(kind==='squid'){
        // A thin strip of mantle with the rose skin still along one edge.
        const rows=[],colors=[];
        for(let i=0;i<=9;i++){
          const t=i/9,w=.012*(1-.65*t),a=.36+2.3*t;
          const cx=.014*Math.sin(t*4.3),cy=-.322-.105*t,cz=.016*t+.005*Math.cos(t*5);
          const row=[],tint=[];
          for(const side of [-1,0,1]){
            row.push([cx+side*w*Math.cos(a),cy,cz+side*w*Math.sin(a)+(side===0?.004:0)]);
            tint.push(side===1?mix3([.57,.27,.29],[.81,.55,.52],i%3/3):[.84,.79,.68]);
          }
          rows.push(row);colors.push(tint);
        }
        b.grid(rows,colors,0);b.grid(rows,colors,0,true);
      }else if(kind==='sardine'){
        const tip=[.006,-.404,.018],top=[-.005,-.314,-.011],fat=[.008,-.330,.027];
        b.tri(top,[.012,-.343,.017],tip,[.44,.53,.52],3);
        b.tri(top,fat,[.012,-.343,.017],[.78,.73,.60],0);
        b.tri(fat,tip,[.012,-.343,.017],[.71,.60,.49],0);
      }else{
        let prev=[0,-.309,-.004];const shrimp=kind==='shrimp',n=shrimp?7:13;
        for(let i=1;i<=n;i++){
          const t=i/n, r=shrimp?.009*Math.sin(.24+t*2.55):.0048*(1-.46*t);
          const next=[.008*Math.sin(4.6*t),-.309-(shrimp?.048:.084)*t,.036*t*t+.004*Math.sin(t*8)];
          b.cyl(prev,next,r,r*.94,7,shrimp?[.74,.43,.30]:[.36,.162,.095],0,true);
          if(shrimp && i>1 && i<5){
            for(const side of [-1,1])b.cyl(next,[next[0]+side*.011,next[1]-.012,next[2]-.005],.001,.0005,4,[.72,.53,.37],0);
          }
          prev=next;
        }
        if(shrimp)b.tri(prev,[prev[0]+.009,prev[1]-.01,prev[2]+.011],[prev[0]-.009,prev[1]-.012,prev[2]+.008],[.73,.385,.265],0);
      }
    }else{
      const spoon=kind==='spoon', jig=kind==='jig';
      if(kind==='feather'){
        // A single curved hook dressed with tapered vanes behind a weighted bead.
        const steel=[.21,.24,.22], cream=[.80,.79,.62], teal=[.10,.37,.37];
        b.cyl([0,0,-.060],[0,0,.041],.0018,.0018,6,steel,3);
        b.cyl([0,0,-.060],[0,-.016,-.075],.0018,.0018,6,steel,3);
        b.cyl([0,-.016,-.075],[0,-.027,-.058],.0018,.0014,6,steel,3);
        b.cyl([0,-.027,-.058],[0,-.019,-.045],.0014,.0003,6,steel,3);
        b.cyl([0,0,.021],[0,0,.038],.006,.011,12,[.53,.51,.41],3);
        b.cyl([0,0,.038],[0,0,.047],.011,.003,12,[.75,.73,.58],3,true);
        for(let i=0;i<7;i++){
          const a=TAU*i/7,nx=Math.cos(a),ny=Math.sin(a),reach=.012+.012*(i%3);
          const root=[nx*.005,ny*.005,.025],tip=[nx*reach,ny*reach-.009,-.068-.014*(i%3)];
          const mid=mix3(root,tip,.60),w=.0055;
          const left=[mid[0]-ny*w,mid[1]+nx*w,mid[2]],right=[mid[0]+ny*w,mid[1]-nx*w,mid[2]];
          const color=i%3===1?teal:cream;
          b.quad(root,left,tip,right,color,0);b.quad(root,right,tip,left,color,0);
          b.cyl(root,tip,.0012,.0003,4,[.60,.59,.45],2);
        }
        b.cyl([0,0,.016],[0,0,.026],.007,.006,10,[.71,.14,.076],0,true);
        return b.build();
      }else if(kind==='popper'){
        // The flared, concave mouth projects ahead of the lacquered cedar plug.
        const rows=[],colors=[];
        for(const [z,r] of [[-.073,.004],[-.055,.015],[-.018,.023],[.026,.024],[.057,.027],[.069,.028],[.055,.006]]){
          const row=[],tint=[];
          for(let i=0;i<=16;i++){
            const a=TAU*i/16,up=Math.cos(a);
            row.push([Math.sin(a)*r,.87*up*r,z]);
            tint.push(z>.05?(r<.010?[.28,.052,.030]:[.82,.18,.076]):
              mix3([.77,.75,.55],[.070,.31,.29],smooth(-.42,.32,up)));
          }
          rows.push(row);colors.push(tint);
        }
        b.grid(rows,colors,0);
        for(const side of [-1,1])b.cyl([side*.021,.004,.035],[side*.025,.004,.035],.004,.004,8,[.047,.040,.031],3,true);
      }else if(spoon){
        // A cupped willow leaf, with a burnished rim and a hammered convex face.
        const outline=[[-.082,.003],[-.062,.018],[-.032,.030],[.005,.036],[.045,.032],[.077,.018],[.084,.005]];
        const rows=[],colors=[];
        for(const [z,r] of outline){
          const row=[],tint=[];
          for(let i=0;i<9;i++){
            const x=i/4-1;
            row.push([r*x,.012*(1-x*x)*Math.sin(Math.PI*(z+.083)/.168)+.065*z,z]);
            tint.push(Math.abs(x)>.80?[.69,.49,.20]:[.76,.78,.69]);
          }
          rows.push(row);colors.push(tint);
        }
        b.grid(rows,colors,7);
      }else{
        const rows=[],colors=[];
        const profile=jig?[[-.105,.003],[-.071,.013],[-.015,.019],[.064,.014],[.102,.003]]:
          [[-.092,.003],[-.060,.012],[.0,.022],[.052,.021],[MINNOW_EYE[2],MINNOW_EYE[1]]];
        for(const [z,r] of profile){
          const row=[],tint=[],sides=jig?4:12;
          for(let i=0;i<=sides;i++){
            const a=i*TAU/sides;row.push([Math.sin(a)*r*(jig?.50:.63),Math.cos(a)*r,z]);
            tint.push(Math.cos(a)>.27?(jig?[.13,.23,.39]:[.18,.36,.28]):jig?[.72,.79,.84]:[.79,.69,.31]);
          }
          rows.push(row);colors.push(tint);
        }
        b.grid(rows,colors,3);
        if(!jig){
          b.quad([-.012,-.004,.062],[.012,-.004,.062],[.020,-.015,.102],[-.020,-.015,.102],[.67,.77,.72],3);
          b.cyl([.008,.005,.055],[.013,.005,.055],.006,.006,9,[.019,.023,.021],3,true);
        }
      }
      const z=spoon?-.073:jig?-.099:-.06;
      b.cyl([0,-.004,z],[0,-.035,z],.002,.002,4,[.14,.15,.13],3);
      for(const a of [0,TAU/3,2*TAU/3]){
        const x=Math.cos(a)*.014,dz=Math.sin(a)*.014;
        b.cyl([0,-.035,z],[x,-.039,z+dz],.002,.002,4,[.14,.15,.13],3);
        b.cyl([x,-.039,z+dz],[x*1.2,-.023,z+dz*1.2],.002,.0005,4,[.14,.15,.13],3);
      }
    }
    const mesh=b.build();
    if(hookCount) mesh.hookCount=hookCount;
    return mesh;
  },
  buildNet(){
    const b=new MeshBuilder(),edge=[.45,.30,.15];
    const point=(a,t)=>{
      const radius=Math.sqrt(t);
      return [.34*Math.cos(a)*radius,-.125+.225*t**1.55,.57*Math.sin(a)*radius];
    };
    for(let i=0;i<48;i++){
      const a=TAU*i/48,c=TAU*(i+1)/48;
      b.cyl(point(a,1),point(c,1),.012,.012,7,edge,4);
      for(let j=0;j<5;j++){
        const s=j/5,t=(j+1)/5,low=[point(a,s),point(c,s)],hi=[point(a,t),point(c,t)];
        b.quad(low[0],hi[0],hi[1],low[1],[.04,.06,.04],5);
      }
    }
    return b.build();
  },
  buildSling(){
    // An open-ended canvas sling leaves both the gills and the tail in the water.
    const b=new MeshBuilder(), selvage=[.35,.30,.19], sailcloth=[.21,.26,.205];
    for(const z of [-.22,.16]){
      const strap=(i,dz)=>{ const a=i*Math.PI/16;return [.20*Math.cos(a),.082-.225*Math.sin(a),z+dz]; };
      for(let i=0;i<16;i++){
        b.quad(strap(i,-.044),strap(i,.044),strap(i+1,.044),strap(i+1,-.044),sailcloth,4);
        for(const dz of [-.044,.044]) b.cyl(strap(i,dz),strap(i+1,dz),.006,.006,6,selvage,4);
      }
    }
    for(const x of [-.20,.20])
      b.cyl([x,.082,-.30],[x,.082,.25],.012,.012,9,[.37,.25,.13],4,true);
    return b.build();
  },
  specimenPose(){
    const fish=Fishing.catchFish,g=FishingStation.grip,L=fish.length;
    const a=Boat.heading,side=[Math.cos(a),0,-Math.sin(a)],fore=[Math.sin(a),0,Math.cos(a)];
    const pos=add3(add3(g,scale3(side,.73+.27*L)),scale3(fore,L*.09*Math.sin(Fishing.age*.69)));
    const yaw=a+.08*Math.sin(Fishing.age*.89),dx=Math.sin(yaw)*L*.32,dz=Math.cos(yaw)*L*.32;
    const h=Waves.height(pos[0],pos[2]),nose=Waves.height(pos[0]+dx,pos[2]+dz),tail=Waves.height(pos[0]-dx,pos[2]-dz);
    pos[1]=h+L*(-.021+.009*Math.sin(Fishing.age*2.1));
    return this.transferPose({p:pos,yaw,pitch:clamp(-Math.atan2(nose-tail,L*.64),-.48,.48),
      roll:-.38+.10*Math.sin(Fishing.age*1.29),species:fish.species,length:L,visualSeed:fish.visualSeed});
  },
  // Head forward against the starboard side, half awash, held by two ropes.
  lashedPose(fish){
    const ship=Boat.ship,L=fish.length,lines=hullData(ship);
    const a=Boat.heading,side=[-Math.cos(a),0,Math.sin(a)],fore=[Math.sin(a),0,Math.cos(a)];
    const z=-.06*ship.length, out=ship.hullOffset+lines.halfBeam(z)+.09*L;
    const at=(along,across)=>add3(add3([Boat.x,0,Boat.z],scale3(side,across)),scale3(fore,z+along));
    const p=at(0,out),head=at(.33*L,out),tail=at(-.33*L,out);
    const h=Waves.height(head[0],head[2]),t=Waves.height(tail[0],tail[2]);
    p[1]=(h+t)*.5+.012*L;
    const ropes=[.24,-.36].map(k=>{
      const cleat=M4.xform(Boat.model,[-(ship.hullOffset+lines.halfBeam(z+k*L)-.03),lines.deck(z+k*L)+.12,z+k*L]);
      const girth=at(k*L,out); girth[1]=lerp(t,h,(k+.33)/.66)+(k>0?.06:.01)*L;
      return [cleat,girth];
    });
    return {p,yaw:a,pitch:-Math.atan2(h-t,.66*L),roll:1.15,ropes};
  },
  trophyCamera(pose=this.specimenPose()){
    // Stand off the port quarter so the real hull and waterline give the animal scale.
    const L=pose.length,a=Boat.heading;
    const side=[Math.cos(a),0,-Math.sin(a)],fore=[Math.sin(a),0,Math.cos(a)];
    const range=Math.max(2.3,(1.35*L+1.12)/(2*Math.max(.285,.43*RT.w/RT.h)));
    const eye=add3(add3(pose.p,scale3(side,range*.79)),scale3(fore,-range*.46));
    eye[1]=Math.max(Waves.height(eye[0],eye[2])+.80,pose.p[1]+range*.56+.46);
    const target=add3(pose.p,scale3(side,-(.11*L+.20)));
    target[1]+=.12+.13*L;
    // Frame the same animal through measuring and release. Its bill passes
    // the port edge of the slip as it turns and the camera follows behind.
    if (innerWidth>680 && RT.w>RT.h) {
      const right=norm3(cross3(add3(target,scale3(eye,-1)),[0,1,0]));
      return {eye,target:add3(target,scale3(right,-.30*L))};
    }
    return {eye,target};
  },
  release(fish){
    if(!Fishing.alongside(fish))return;
    const pose=this.specimenPose();
    const frame=this.landedFrame?.fish===fish ? this.landedFrame : null;
    // Keep the last submitted landing skin and phase; the existing splash
    // still belongs to the release action's current water contact.
    const x=frame ? frame.x : pose.p[0]+Waves.originX;
    const z=frame ? frame.z : pose.p[2]+Waves.originZ;
    const releaseVisual=frame && {mesh:frame.mesh,stroke:frame.stroke,authored:!!landedFishFor(fish.species.id),simT:S.simT};
    this.departing={...(frame?.pose ?? pose),x,z,at:S.t,
      filmOffset:(frame?.y ?? pose.p[1])-Waves.height(x-Waves.originX,z-Waves.originZ),releaseVisual};
    fishingSplash(pose.p[0]+Waves.originX,pose.p[2]+Waves.originZ,Math.min(1.6,.55+.22*fish.length),'release',this.departing.yaw);
  },
  departOnSlack(fish, side){
    const last=this.fightFrame;
    if(last?.fish!==fish || Fishing.rail)return;
    const water=Waves.height(last.x-Waves.originX,last.z-Waves.originZ);
    const filmOffset=last.y-water;
    if(filmOffset < -.55*fish.length)return;
    this.departing={...last.pose,x:last.x,z:last.z,at:S.t,filmOffset,phase:'lost',turn:.59*side,
      releaseVisual:{mesh:last.mesh,stroke:last.stroke,authored:true,simT:S.simT,rate:last.rate}};
  },
  pursuitPose(){
    const f=Fishing,p=f.pursuit,fish=p.take;
    let mouth=[p.x-Waves.originX,p.y,p.z-Waves.originZ];
    if(f.take && !p.away){
      const [x,water,z]=FishingRodMotion.waterPoint();
      mouth=[x,water-(f.phase==='bite'?f.biteDepth:f.hookDepth),z];
    }
    const jaw=this.jawLength(fish),forward=jaw*Math.cos(p.pitch);
    const centre=[mouth[0]-forward*Math.sin(p.yaw),mouth[1]+jaw*Math.sin(p.pitch),mouth[2]-forward*Math.cos(p.yaw)];
    const pose={p:centre,mouth,yaw:p.yaw,pitch:p.pitch,roll:p.roll,species:fish.species,length:fish.length,visualSeed:fish.visualSeed,swim:p.beat,
      visibility:smooth(0,.42,p.age)*(1-smooth(1.48,2.2,p.away))};
    return p.away && !f.take ? applyFishMotion(fish.species,pose,{kind:'escape',elapsed:p.away}) : pose;
  },
  jawLength(fish){
    return (({swordfish:.251,marlin:.286,needle:.349})[fish.species.shape]||.475)*fish.length;
  },
  departingAge(){
    return this.departing && Activity.fishing===(this.departing.phase ?? 'ready') ? S.t-this.departing.at : Infinity;
  },
  huntPose(school,t){
    const {predator:species,radius,heading}=school,ox=Waves.originX,oz=Waves.originZ;
    const sx=school.x-ox,sz=school.z-oz,stamp=S.t;
    const prev=this.huntSample;
    if(prev && prev.stamp===stamp && prev.t===t && prev.ox===ox && prev.oz===oz && prev.sx===sx && prev.sz===sz &&
        prev.radius===radius && prev.heading===heading && prev.species===species) return prev.pose;
    const sample=this.huntSample={stamp,t,ox,oz,sx,sz,radius,heading,species,pose:null};
    const length=lerp(species.length[0],species.length[1],.44);
    const angle=heading+.63*t,r=radius*.85;
    const x=school.x-ox+r*Math.cos(angle),z=school.z-oz+r*Math.sin(angle);
    const surfacing=Math.sin(Math.PI*t/4.8)**2;
    const yaw=-angle,pitch=.07*Math.sin(t*1.3),roll=.28*surfacing;
    const surface=Waves.height(x,z), dx=.47*length*Math.sin(yaw),dz=.47*length*Math.cos(yaw);
    // Leave room for the stock torso and tail across the hunting path, not just the centre.
    const [width,depth,tail]=this.forms[species.shape] || this.forms.silver;
    const sideClearance=length*(Math.max(depth,tail)+.05+width*Math.abs(Math.sin(roll)));
    const bed=Math.max(Islands.heightAt(x,z),Islands.heightAt(x-dx,z-dz),Islands.heightAt(x+dx,z+dz));
    const clearance=length*(Math.max(depth,tail)+.05+width*Math.abs(Math.sin(roll))+.47*Math.abs(Math.sin(pitch)));
    const floor=bed+clearance;
    // Do not lift the hunter higher than the original top of the arc to squeeze it in.
    const ceiling=surface-.10*length;
    if(floor>=ceiling) return null;
    const raw=surface-length*(.10+.71*(1-surfacing));
    const ease=Math.min(.06*length,ceiling-floor);
    const blend=Math.max(0,ease-Math.abs(raw-floor));
    const y=Math.max(raw,floor)+blend*blend/(4*ease);
    const patrolPitchLimit=Math.asin(clamp((y-bed-sideClearance)/(.47*length),0,1));
    return sample.pose={p:[x,y,z],yaw,pitch,roll,species,length,patrolPitchLimit};
  },
  schoolHunter(){
    if(!['ready','wait','retrieve','bite'].includes(Activity.fishing) ||
        Fishing.pursuit || this.departingAge()<2.7)return null;
    // Keep the render selection and ready hint on the same school object.
    for(const school of Fishing.shoals){
      if(!school.predator)continue;
      const period=17,t=((S.t+school.seed%period)%period+period)%period;
      if(t>4.8)continue;
      if(school.source && (school.source.k<=.01 || !Schools.list.includes(school.source)))return null;
      const pose=this.huntPose(school,t);
      return pose ? {school,t,pose} : null;
    }
    return null;
  },
  freeSwimmer(){
    if(Activity.fishing==='off')return null;
    if(Fishing.pursuit)return this.pursuitPose();
    if(this.departing){
      const last=this.departing,t=this.departingAge(),duration=2.7;
      if(t<duration){
        const L=last.length,yaw=last.yaw+(last.turn??.59)*smooth(.0,1.8,t),travel=L*(.28*t+.21*t*t);
        const x=last.x-Waves.originX+Math.sin(yaw)*travel,z=last.z-Waves.originZ+Math.cos(yaw)*travel;
        // A released fish rights itself at the surface before the first sounding.
        // A fish slipping the hook is already swimming away.
        const dive=smooth(last.phase==='lost'?0:.72,2.5,t);
        let releaseVisual=last.releaseVisual;
        const offset=lerp(last.filmOffset,-.661*L,dive);
        if(releaseVisual){
          const [effort,swim,waveNumber,front]=releaseVisual.stroke;
          const wave=landedFishFor(last.species.id)?.profile.membraneStroke;
          const settled=waveNumber>1 ? wave.neutral+wave.gain*FREE_SWIM_EFFORT : FREE_SWIM_EFFORT;
          const travelPhase=waveNumber===1 ? S.simT-releaseVisual.simT : (releaseVisual.rate??4.6)*t;
          releaseVisual={...releaseVisual,stroke:[lerp(effort,settled,smooth(0,.8,t)),swim+travelPhase,waveNumber,front]};
        }
        const pose={...last,p:[x,Waves.height(x,z)+offset,z],yaw,releaseVisual,
          pitch:last.pitch+.30*(last.phase==='lost'?smooth(.14,1.4,t):smooth(.65,1.75,t)),roll:last.roll*(1-smooth(0,1.2,t))};
        // A submerged escape still casts an ocean silhouette after the mesh is occluded.
        if(last.phase==='lost'){
          pose.swim=releaseVisual.stroke[1];
          pose.visibility=1-smooth(1.48,duration,t);
        }
        return pose;
      }
      this.departing=null;
    }
    const selected=this.schoolHunter();
    if(!selected)return null;
    const {school,t,pose}=selected;
    const duration=4.8, arc=Math.PI*t/duration;
    // The live school selector owns the site and shallow-bed clearance.
    // Motion only changes the already-visible stock pose, never its lookup.
    const swimming=applyFishMotion(pose.species,{...pose,visibility:smooth(0,.42,t)*(1-smooth(duration-.42,duration,t))},{
      kind:'patrol',elapsed:t,crest:duration*.5,seed:school.seed,
      forwardRate:.63*school.radius*.85,riseRate:.71*pose.length*Math.PI/duration*Math.sin(2*arc)
    });
    if(swimming.pitch!==pose.pitch)swimming.pitch=clamp(swimming.pitch,-pose.patrolPitchLimit,pose.patrolPitchLimit);
    if(pose.species.id==='japanese-flounder')swimming.patrolEyeCoat=true;
    return swimming;
  },
  // The hooked string in the last stretch of a deep haul. The other fish hang on
  // their droppers below the one that is fighting.
  risingString(){
    const f=Fishing;
    if(!f.deepDrop || Activity.fishing!=='fight' || f.fishDepth>16)return [];
    const pose=this.fightPose(), top={...pose,fish:f.catchFish};
    return [top,...(f.catchFish.mates ?? []).map((fish,i)=>{
      const a=pose.yaw+1.9*(i+1), sway=.16*Math.sin(S.t*1.3+i*2.1), out=.18+.5*fish.length;
      return {fish,p:[pose.mouth[0]+out*Math.sin(a),pose.mouth[1]-.95*(i+1),pose.mouth[2]+out*Math.cos(a)],
        yaw:a+Math.PI,pitch:.25+sway,roll:1.1+sway,swim:S.t*3.1+i};
    })];
  },
  waterAnimal(){
    if(Activity.fishing==='fight'){
      const fish=Fishing.catchFish,pose=this.fightPose(),rail=Fishing.rail;
      if(rail?.stage==='turn' && rail.entryFlank!==undefined && rail.age<.18)
        pose.roll=lerp(rail.entryFlank,pose.roll,smooth(0,.18,rail.age));
      // A deep string shows by its pale flanks instead of a shadow. Schools draws those.
      return {...pose,species:fish.species,length:fish.length,visualSeed:fish.visualSeed,visibility:Fishing.deepDrop ? 0 : 1};
    }
    if(Activity.fishing==='landed' && Fishing.alongside(Fishing.catchFish))return this.specimenPose();
    return this.freeSwimmer();
  },
  landingPoint(){
    if(Fishing.rodLanding?.settled)return M4.xform(Boat.model,Fishing.rodLanding.rig.mouth);
    const g=FishingStation.grip,a=FishingStation.bearing,size=Fishing.catchFish?.length||.5;
    const x=g[0]+Math.sin(a)*.94,z=g[2]+Math.cos(a)*.94;
    return [x,Math.max(Waves.height(x,z)+.12,g[1]-.35-Math.min(.48,size*.20)),z];
  },
  secureAtRail(scoopTailRate){
    const fish=Fishing.catchFish, recipe=landedFishFor(fish.species.id);
    const activeAxial=useActiveAxial(recipe,Fishing.method,Fishing.phase==='fight'), hookedSparid=isHookedSparid(Fishing,fish,recipe);
    const pose=this.fightPose(true);
    // Carry the pose only when both stages use the same stroke.
    const stroke=recipe?.profile.membraneStroke || activeAxial || hookedSparid || isFightingWhiting(Fishing,fish) ||
      (fish.species.shape!=='eel' && (!recipe || recipe.profile.carryStockLandingStroke))
      ? {phase:pose.swim,amplitude:pose.amplitude,rate:scoopTailRate} : null;
    // If the live fish was drawn, the landing camera starts at that actual mesh origin.
    const mesh=activeAxial || hookedSparid || recipe?.profile.membraneStroke
      ? landedFishMesh(recipe,RT.profile===renderProfiles.high) : null;
    const position=mesh ? anchoredFishModel(mesh,pose.mouth,pose.yaw,pose.pitch,pose.roll,fish.length).slice(12,15) : pose.p;
    // Bigeye scad changes mesh here: keep the beat, not the old fight effort.
    const landingPhase=fish.species.id==='bigeye-scad' ? angWrap(pose.swim) : 0;
    this.secured={fish,local:M4.xform(Boat.inv,position),yaw:pose.yaw-Boat.heading,
      pitch:pose.pitch,roll:pose.roll,stroke,landingPhase};
  },
  transferPose(pose){
    const start=this.secured;
    if(!start || start.fish!==Fishing.catchFish || Activity.fishing!=='landed')return pose;
    const k=smooth(0,LANDING_TRANSFER_SECONDS,Fishing.age), yaw=Boat.heading+start.yaw;
    pose.p=mix3(M4.xform(Boat.model,start.local),pose.p,k);
    pose.yaw=yaw+angWrap(pose.yaw-yaw)*k;
    pose.pitch=lerp(start.pitch,pose.pitch,k);pose.roll=lerp(start.roll,pose.roll,k);
    return pose;
  },
  nettedPose(){
    const fish=Fishing.catchFish;
    return this.transferPose({p:this.landingPoint(),yaw:Boat.heading+.10,pitch:-.065,
      roll:fish.species.shape==='flatfish'?-.78:.32,species:fish.species,length:fish.length,visualSeed:fish.visualSeed});
  },
  fightFloat(tip,end){
    const f=Fishing,motion=FishingRodMotion;
    const span=Math.max(.01,Math.hypot(...tip.map((v,i)=>v-end[i])));
    // The stop sets leader length to the eye, not the centre of the float.
    // As the fish comes under the rod the shaft follows the line up to
    // the tip, rather than hanging across the rolling flank.
    const running=mix3(end,tip,clamp((f.floatDepth+.179)/span,0,.92));
    const standing=[end[0],end[1]+f.strikeDepth+FLOAT_TRIM+motion.floatHeave,end[2]];
    const travel=smooth(0,.65,f.age),pos=mix3(standing,running,travel);
    // The strike leaves the float in the same pose. The swing to the running
    // line turns it over after the hook tick.
    const dx=tip[0]-end[0], dz=tip[2]-end[2];
    const yaw=f.angle+angWrap(Math.atan2(-dx,-dz)-f.angle)*travel;
    const pitch=lerp(FLOAT_IDLE_PITCH,-Math.atan2(Math.hypot(dx,dz),tip[1]-end[1]),travel);
    const roll=travel<1?(1-travel)*floatIdleRoll(motion):0;
    const eye=M4.xform(M4.trs(pos,yaw,pitch,roll),[0,-.179,0]);
    return {pos,yaw,pitch,roll,eye};
  },
  fightAttitude(visual=false){
    const f=Fishing, motion=FishingRodMotion;
    const strike=f.hookAttitude ? f.strikeBlend : 0;
    const twist=Math.sin(f.tailPhase)*f.burst*(1-strike);
    const yaw=(motion.lastPhase==='fight'?motion.swimYaw:(f.hookAttitude?.yaw ?? f.runHeading))+.13*twist;
    const pitch=(motion.lastPhase==='fight'?motion.swimPitch:(f.hookAttitude?.pitch ?? 0))+.11*twist;
    const fish=f.catchFish, rail=f.rail, gap=angWrap(f.runHeading-yaw), bankLimit=.80, reverse=Math.PI-bankLimit;
    let bank=clamp(gap,-bankLimit,bankLimit)*f.burst;
    // At a full reversal the sign of the bank flips. Ease the open-water
    // marlin through it without affecting the water and gear simulation.
    if(visual && !rail && fish.species.shape==='marlin' && fish.species.fight==='jump' && Math.abs(gap)>reverse)
      bank*=1-smooth(reverse,Math.PI,Math.abs(gap));
    // A deep fish swollen by its own gas comes up on its side.
    const roll=lerp(.52*bank+.37*twist,f.hookAttitude?.roll ?? 0,strike)+(rail?.roll||0)+(rail?0:1.35*f.floated);
    return {yaw,pitch,roll};
  },
  fightPose(visual=false){
    const f=Fishing, [x,water,z]=FishingRodMotion.waterPoint(), pose=this.fightAttitude(visual);
    const {yaw,pitch,roll}=pose,fish=f.catchFish,rail=f.rail,jaw=this.jawLength(fish);
    const forward=jaw*Math.cos(pitch), offset=[forward*Math.sin(yaw),-jaw*Math.sin(pitch),forward*Math.cos(yaw)];
    // On the strike the jaw is at the lure. Let the body take over as the first run develops.
    const p=add3([x,water+f.leap-f.fishDepth,z],scale3(offset,-f.strikeBlend));
    if(rail?.stage==='scoop' && !f.alongside(fish))p[1]+=.24*smooth(.22,.85,rail.netAge);
    const straining=rail?.stage==='turn'?Math.min(1,Math.abs(roll)):0;
    pose.p=p; pose.mouth=add3(p,offset); pose.swim=f.tailPhase;
    pose.amplitude=.18+.22*f.burst+.33*straining;
    // End the visual handoff with the strike gesture, not the depth-dependent line blend.
    const visualStrike=visual && f.hookAttitude ? strikeGesture(f.age) : 0;
    if(visualStrike)
      applyFishMotion(fish.species,pose,{kind:'strike',effort:FREE_SWIM_EFFORT,blend:visualStrike});
    return pose;
  },
  railTailPoint(body){
    const f=Fishing,fish=f.catchFish;
    if(!fish || !f.rail || f.phase!=='fight')return null;
    const pose=body??this.fightPose(),shape=fish.species.shape,form=this.forms[shape]||this.forms.silver;
    let z=-.5, y=.012+form[2], x=0;
    if(shape==='eel'){
      y=0;
      x=(.06+.22*pose.amplitude)*(.40-z)*Math.sin(12*(.40-z)-4.5*S.simT);
    }else{
      const recipe=landedFishFor(fish.species.id),disc=recipe?.profile.discStroke;
      if(disc){
        const {hand,anchors:{mouth:[mx,my,mz],tail:[tx,ty,tz]}}=recipe.profile;
        const model=tackleModel(pose.mouth,pose.yaw,pose.pitch,pose.roll,fish.length);
        const wave=disc*pose.amplitude*(.26-tz)**2*Math.sin(pose.swim+8*tz);
        return M4.xform(model,[hand*(tx-mx),ty+wave-my,tz-mz]);
      }
      if(shape==='flatfish'){ x=.062;y=-.003;z=-.502; }
      if(['marlin','swordfish','needle'].includes(shape)){
        const head=shape==='swordfish'?.82:shape==='marlin'?.73:.64;
        const span=head+.51;z=(z-(head-.51)*.5)/span;y/=span;
      }
      const authored=useActiveAxial(recipe,f.method,true) || isHookedSparid(f,fish,recipe) || isFightingWhiting(f,fish);
      if(fish.species.id==='bluefin' && !authored && !recipe?.profile.membraneStroke){
        // The visible stock tail shares the model hung from the selected lip.
        const mesh=this.models.get(fish.species.id)??this.prepareBluefin(fish.species), visual=this.fightPose(true);
        const model=anchoredFishModel(mesh,visual.mouth,visual.yaw,visual.pitch,visual.roll,fish.length,fish.visualMouthSlot);
        [x,y,z]=mesh.railTail;
        // Stock tackle shader bends across x; the lip and fork length stay fixed.
        x+=visual.amplitude*(.26-z)**2*Math.sin(visual.swim-8*z);
        return M4.xform(model,[x,y,z]);
      }
      x+=pose.amplitude*(.26-z)**2*Math.sin(pose.swim+(authored?8:-8)*z);
    }
    const model=M4.trs(pose.p,pose.yaw,pose.pitch,pose.roll);
    return M4.xform(model,scale3([x,y,z],fish.length));
  },
  gearPose(fishPose,arm,sampleSlingContact=true){
    const f=Fishing,fish=f.catchFish,rail=f.rail,landed=f.phase==='landed';
    const sling=f.alongside(fish), scale=sling?fish.length:Math.max(.55,fish.length*1.16);
    const [x,y,z]=fishPose.p, g=FishingStation.grip, a=Boat.heading;
    const side=[Math.cos(a),0,-Math.sin(a)], fore=[Math.sin(a),0,Math.cos(a)];
    const hand=add3(add3(g,scale3(fore,.32)),scale3(side,-.12));hand[1]-=.26;
    const age=rail?.netAge??Infinity, active=Number.isFinite(age);
    const stroke=landed?1:active?smooth(0,.24,age)*(rail.missed?1-smooth(.26,.81,age):1):0;
    const ready=add3(add3(hand,scale3(side,.52+(sling?.20:.34)*scale)),scale3(fore,-.16));
    const surface=Waves.height(x,z);
    ready[1]=Math.max(Waves.height(ready[0],ready[2])+.26+.16*scale,hand[1]-.38);
    // The scoop comes in below the fish. The lift carries the fish and the bag together.
    const under=sling?.05*scale:.042*scale;
    // Tip the leading rim under the head while the rear rim stays visible at the film.
    // A sweep is limited by pole length and the working side of the gunwale.
    // A fish running past the reach of the gear leaves the hoop visibly behind.
    const dx=x-g[0],dz=z-g[2],maxReach=f.landingReach;
    const outward=dx*side[0]+dz*side[2],along=dx*fore[0]+dz*fore[2];
    const sideReach=Math.max(.12,outward),fraction=landed?1:Math.min(1,maxReach/Math.hypot(sideReach,along));
    const target=landed?[x,y-under,z]:[g[0]+fraction*(sideReach*side[0]+along*fore[0]),
      Math.max(surface-.044*scale,y-under),g[2]+fraction*(sideReach*side[2]+along*fore[2])];
    if(active && !landed)target[1]-=.03*(1-smooth(.24,.56,age));
    const centre=mix3(ready,target,stroke), yaw=a+angWrap(fishPose.yaw-a)*stroke;
    const lifting=landed?1:rail.stage==='scoop'?smooth(.24,.85,age):0;
    const pitch=lerp(-.23,sling?.07:lerp(.34,.08,lifting),stroke), roll=lerp(.23,-.07,stroke);
    const model=M4.trs(centre,yaw,pitch,roll);
    const toHand=[hand[0]-centre[0],0,hand[2]-centre[2]];
    const localX=toHand[0]*Math.cos(yaw)-toHand[2]*Math.sin(yaw);
    const localZ=toHand[0]*Math.sin(yaw)+toHand[2]*Math.cos(yaw);
    const angle=Math.atan2(localZ/.57,localX/.34);
    // Keep the shaft on the rail it is mounted to when the sling is ready.
    const socket=sling?[-.20,.082,-.03]:[.34*Math.cos(angle),.10,.57*Math.sin(angle)];
    const joint=M4.xform(model,scale3(socket,scale));
    // A fixed shaft slides through the free hand. Size it once in hull space so
    // the player can reach the water even from the higher deck of the Pearl.
    const shaftLength=Math.hypot(maxReach+.22,M4.xform(Boat.inv,g)[1])+.20;
    const shaft=hand.map((v,i)=>v-joint[i]), shaftSpan=Math.max(.001,Math.hypot(...shaft));
    const butt=add3(joint,scale3(shaft,shaftLength/shaftSpan));
    const palm=add3(joint,scale3(shaft,Math.min(1,(shaftLength-.10)/shaftSpan)));
    // Sample the actual lowest vertex of the tilted hoop or canvas for water contact.
    let low,lowLocal;
    if(sling && sampleSlingContact){
      for(const along of [-.264,.204])for(let i=0;i<=16;i++){
        const theta=i*Math.PI/16;
        const local=[.20*Math.cos(theta),.082-.225*Math.sin(theta),along];
        const point=M4.xform(model,scale3(local,scale));
        if(!low || point[1]<low[1]){low=point;lowLocal=local;}
      }
    } else if(!sling){
      const t=Math.atan2(-.57*model[9],-.34*model[1]);
      low=M4.xform(model,scale3([.34*Math.cos(t),.10,.57*Math.sin(t)],scale));
    }
    // Brace inside the coaming. The shoulder heels with the deck while
    // the palm slides on the shaft and the hoop follows the water.
    const shoulder=add3(g,M4.xdir(Boat.model,[-.56,.13,.27]));
    // Slide the support hand from the crank onto the butt. Once the fish settles the
    // net can rest at the gunwale while the angler still gathers line with the free hand.
    const moving=landed?1:active?smooth(0,.16,age):0;
    const rod=arm??FishingRodMotion.pose(),rodModel=M4.trs(rod.grip,rod.yaw,rod.pitch,rod.roll);
    const crank=M4.xform(rodModel,[.08,-.12,.07]);
    const grip=mix3(crank,palm,moving),elbow=mix3(shoulder,grip,.46);
    elbow[1]-=.16;elbow[0]-=.14*fore[0];elbow[2]-=.14*fore[2];
    return {centre,yaw,pitch,roll,scale,sling,joint,butt,low,lowLocal,model,shoulder,elbow,grip,moving};
  },
  railGearContact(body){
    const f=Fishing;
    if(f.phase!=='fight' || !f.rail || !(f.rail.netAge<.85))return null;
    return this.gearPose(body??this.fightPose());
  },
  draw(mirrored,vp,eye){
    const f=Fishing,m=f.phase;
    const lashed=Boat.lashed;
    if((m!=='off' || lashed) && !this.rigs)this.buildTackle();
    const P=PR.tackle;
    bindTexture(P,'uSkyReflection',reflectionTex);
    setU(P,'uVP',vp);setU(P,'uEye',eye);setU(P,'uMirror',+mirrored);
    setU(P,'uSun',Sky.sunDir);setU(P,'uDirect',Sky.sunCol);setU(P,'uMoon',Sky.moonDir);
    setU(P,'uMoonlight',Sky.moonCol);setU(P,'uAmbient',Sky.ambTop);setU(P,'uLower',Sky.ambBot);
    setU(P,'uDensity',Weather.cur.fog);setU(P,'uFog',Sky.fogCol);
    setU(P,'uSeaTint',mix3(scale3(Sky.ambTop,.26),Weather.cur.water,.32));
    const lamp=M4.xform(Boat.model,vessel.attach['lamp.stern'].at);setU(P,'uLamp',[...lamp,S.lanternOn]);
    let presented;
    const drawModel=(mesh,model,kind,pose,pattern=0,count=mesh.count)=>{
      // A ribbon's uPose.w is its fin origin, not an instancing flag. Clear
      // the separate batch selector even when an earlier draw filled uShoal.
      setU(P,'uSchoolBatch',0);
      setU(P,'uModel',model);setU(P,'uKind',kind);setU(P,'uPose',pose);setU(P,'uPattern',pattern);
      drawMesh(P,mesh,State.opaque,0,count);
      if(m==='landed' && !mirrored && kind===1)presented={mesh,model,stroke:pose};
      return model;
    };
    const draw=(mesh,pos,yaw,pitch,roll,scale,kind,pose,pattern,count)=>
      drawModel(mesh,tackleModel(pos,yaw,pitch,roll,scale),kind,pose,pattern,count);
    const drawBait=(pos,yaw,pitch,roll)=>{
      const mesh=this.baitRig();
      draw(mesh,pos,yaw,pitch,roll,1,0,[0,0,1,0],0,m==='ready' && f.outOfBait?mesh.hookCount:mesh.count);
    };
    const segment=(mesh,start,end,girth=1)=>{
      setU(P,'uKind',0);
      const d=end.map((v,i)=>v-start[i]),length=Math.hypot(...d);
      const yaw=Math.atan2(d[0],d[2]), pitch=-Math.atan2(d[1],Math.hypot(d[0],d[2]));
      const model=M4.trs(start,yaw,pitch,0);
      for(let i=0;i<11;i++)model[i]*=i<8?girth:length;
      setU(P,'uModel',model);drawMesh(P,mesh,State.opaque,0,mesh.count);
    };
    const gear=(pose,arm)=>{
      // Colour passes don't consume the sampled point on the two straps.
      const rig=this.gearPose(pose,arm,false);
      draw(rig.sling?this.sling:this.net,rig.centre,rig.yaw,rig.pitch,rig.roll,rig.scale,0,[0,0,1,0]);
      segment(this.netPole,rig.joint,rig.butt);
      if(rig.moving>0){
        const d=rig.joint.map((v,i)=>v-rig.grip[i]),yaw=Math.atan2(d[0],d[2]);
        const pitch=-Math.atan2(d[1],Math.hypot(d[0],d[2]));
        const wrist=M4.xform(M4.trs(rig.grip,yaw,pitch,0),[-.11,-.07,-.10]);
        segment(this.netSleeve,rig.shoulder,rig.elbow);segment(this.netSleeve,rig.elbow,wrist);
        draw(this.netHand,rig.grip,yaw,pitch,0,1,0,[0,0,1,0]);
      }
    };
    const drawFish=(fish,pos,yaw,pitch,roll,length,swim,amplitude,mouth)=>{
      const s=fish.species,recipe=landedFishFor(s.id),landedModel=m==='landed' && !!recipe;
      const stroke=(mouth || landedModel) && recipe?.profile.membraneStroke;
      const activeAxial=mouth && useActiveAxial(recipe,f.method,m==='fight' && fish===f.catchFish);
      const carriedStroke=landedModel && this.secured?.fish===f.catchFish && this.secured.stroke;
      // Float/bottom are the stock worm/shrimp rigs. A shoal fish of the same
      // species is still a separate actor and must retain its existing path.
      const fightingWhiting=mouth && isFightingWhiting(f,fish);
      const hookedSparid=mouth && isHookedSparid(f,fish,recipe);
      const hookedMesh=mouth && (hookedSparid || activeAxial || stroke)
        ? landedFishMesh(recipe,RT.profile===renderProfiles.high) : null;
      const hookedModel=hookedMesh ? anchoredFishModel(hookedMesh,mouth,yaw,pitch,roll,length) : null;
      const released=fish.releaseVisual;
      const authored=landedModel || stroke || activeAxial || hookedSparid || released?.authored;
      const stockSkin=landedModel && recipe.profile.stockSkin===true;
      const neutralSkin=authored && !stockSkin;
      const pattern=(landedModel || neutralSkin) && !recipe?.profile.flankPattern ? 0 :
        fish.patrolEyeCoat ? 17 : this.skinPattern(s);
      setU(P,'uMarking',neutralSkin || fightingWhiting?this.neutralMarking:this.skinMarking(fish.visualSeed));
      if(hookedModel || carriedStroke || fightingWhiting || (released && m!=='lost') || length>1 || (m==='landed' && Fishing.alongside(f.catchFish))){
        // The water plane follows the centre actually submitted for this short
        // hooked fish, not the uncorrected physical proxy or the viewport.
        const x=hookedModel?hookedModel[12]:pos[0],z=hookedModel?hookedModel[14]:pos[2];
        const d=Math.max(.15,length*.22),water=Waves.height(x,z);
        const dx=(Waves.height(x+d,z)-Waves.height(x-d,z))/(2*d);
        const dz=(Waves.height(x,z+d)-Waves.height(x,z-d))/(2*d);
        setU(P,'uSkinWater',[dx,dz,water-dx*x-dz*z,3/length]);
      }else setU(P,'uSkinWater',[0,0,0,0]);
      if(released){
        draw(released.mesh,pos,yaw,pitch,roll,length,1,released.stroke,pattern);
        return;
      }
      if(fightingWhiting){
        const entry=this.fightWhiting(f,{mouth,yaw,pitch,roll,swim,amplitude});
        // The simulated tail and the render use one posed mesh/matrix. The
        // stock line still ends at its mouth; there is no second shader stroke.
        drawModel(entry.mesh,entry.matrix,1,[0,swim,0,0],pattern);
        return {mouth:entry.model.mouth,model:entry.matrix};
      }
      if(hookedMesh || carriedStroke || (landedModel && (stroke || recipe.profile.discStroke))){
        // Keep the same tier when the fish settles into the net.
        const mesh=hookedMesh || landedFishMesh(recipe,RT.profile===renderProfiles.high);
        const model=hookedModel || tackleModel(pos,yaw,pitch,roll,length);
        let swimPose=[amplitude,swim,-2,0];
        if(recipe.profile.discStroke){
          // Flatfish undulate across the thickness of the disc. The head,
          // eyes and lip stay rigid in front of the wave.
          swimPose=[amplitude*recipe.profile.discStroke,swim,-1,0];
        }else if(stroke){
          const {sectionOriginZ,anchors,fins}=recipe.profile;
          const front=sectionOriginZ-fins.dorsal.range[0]-stroke.headMargin;
          const waveNumber=TAU*stroke.waves/(front-anchors.tail[2]);
          // setHook begins with pursuit.beat; carry its effort before handing over to the fight load.
          const effort=m==='fight' ? lerp(amplitude,FREE_SWIM_EFFORT,f.strikeBlend) : amplitude;
          swimPose=[stroke.neutral+stroke.gain*effort,swim,waveNumber,front];
        }
        drawModel(mesh,model,1,swimPose,pattern);
        if(m==='fight' && !mirrored && fish===f.catchFish && recipe.profile.visibleSlackEscape){
          const last=this.fightFrame?.fish===fish ? this.fightFrame : null;
          const rate=last && S.t>last.at ? (swimPose[1]-last.stroke[1])/(S.t-last.at) : last?.rate;
          this.fightFrame={fish,mesh,stroke:swimPose,x:model[12]+Waves.originX,y:model[13],z:model[14]+Waves.originZ,at:S.t,rate,
            pose:{yaw,pitch,roll,species:s,length,visualSeed:fish.visualSeed}};
        }
        if(hookedMesh)return {mouth:mesh.mouth,model};
        return;
      }
      const eel=s.shape==='eel';
      let lift=0,bank=0;
      if (mouth && m==='fight' && fish===f.catchFish && recipe?.profile.pectoralArc) {
        // Under load the fins tuck; a tired fish holds them steady to bank.
        const settle=f.rail?.stage==='scoop' ? 1-smooth(.32,.85,f.rail.netAge) : 1;
        const arc=recipe.profile.pectoralArc*smooth(0,.24,f.age)*(1-.65*f.burst)*settle;
        lift=arc*(.60+.24*f.stamina*Math.sin(swim-.9));
        bank=-.16*arc*Math.sin(roll);
      } else if (!landedModel && s.id==='bartail-flathead' && f.rail?.stage==='scoop' &&
          (m==='landed' || (m==='fight' && fish===f.catchFish)) && !f.alongside(f.catchFish)) {
        const support=m==='fight' ? smooth(.22,.46,f.rail.netAge) : 1-smooth(.16,.62,f.age);
        lift=(14*Math.PI/180)*support;
      }
      const mesh=lift>0 ? this.posePectorals(s,lift,bank) : this.fish(s,landedModel);
      // Place the selected lip at the hook. Moving the line to a nominally
      // centred fish would make the endpoint jump on a submerged strike.
      const model=mouth && mesh.mouth ? anchoredFishModel(mesh,mouth,yaw,pitch,roll,length,fish.visualMouthSlot)
        : tackleModel(pos,yaw,pitch,roll,length);
      drawModel(mesh,model,1,[amplitude,eel?S.simT:swim,+eel,0],pattern);
      if(mouth)return {mouth:mesh.mouth,model};
    };
    if(lashed){
      const fish={species:Fishing.species.find(f=>f.id===lashed.species),length:lashed.length,visualSeed:lashed.visualSeed};
      if(fish.species){
        const {p,yaw,pitch,roll,ropes}=this.lashedPose(fish);
        drawFish(fish,p,yaw,pitch,roll,fish.length,0,.03);
        for(const [cleat,girth] of ropes)segment(this.netPole,cleat,girth,.34);
      }
    }
    if(m!=='landed'){
      // Preserve draw order. Adjacent fish share a species mesh and skin, but
      // each instance keeps its own model, tail phase and local waterline.
      const school=Schools.surfacing;
      for(let first=0;first<school.length;){
        const {species,visualSeed}=school[first], eel=species.shape==='eel';
        const poses=this.schoolPoses ||= new Float32Array(10*20);
        let n=0;
        while(first<school.length && n*20<poses.length){
          const fish=school[first];
          if(fish.species!==species || fish.visualSeed!==visualSeed)break;
          const {x,y,z,turn,length,water}=fish, at=n*20;
          const model=M4.trs([x,y,z],turn.yaw,turn.pitch,turn.roll);
          for(let j=0;j<12;j++)model[j]*=length;
          poses.set(model,at);
          poses.set([turn.amplitude,eel?S.simT:turn.swim,water,3/length],at+16);
          n++; first++;
        }
        setU(P,'uKind',1);setU(P,'uPose',[0,0,+eel,0]);setU(P,'uSchoolBatch',1);
        setU(P,'uPattern',this.skinPattern(species));setU(P,'uMarking',this.skinMarking(visualSeed));
        setU(P,'uShoal',poses.subarray(0,n*20));
        const mesh=this.fish(species);
        drawMesh(P,mesh,State.opaque,0,mesh.count,n);
      }
      const leap=Schools.leap;
      if(leap)drawFish(leap,leap.p,leap.yaw,leap.pitch,leap.roll,leap.length,leap.swim,leap.amplitude);
      if(m==='off')return;
      if(m!=='fight'){
        const fish=this.freeSwimmer();
        if(fish)drawFish(fish,fish.p,fish.yaw,fish.pitch,fish.roll,fish.length,
          fish.swim ?? S.t*4.6,fish.amplitude ?? FREE_SWIM_EFFORT,fish.mouth);
      }
    }
    const lift=f.rodLanding;
    const drawLiftFish=()=>{
      if(!lift.fishModels){
        const fish=f.catchFish, mouth=M4.xform(Boat.model,lift.rig.mouth), up=M4.xdir(Boat.model,lift.up);
        const p=add3(mouth,scale3(up,-this.jawLength(fish)));
        const yaw=Math.atan2(up[0],up[2]),pitch=-Math.asin(clamp(up[1],-1,1));
        const roll=1.48*smooth(0,.34,lift.rest?.time??0);
        drawFish(fish,p,yaw,pitch,roll,fish.length,f.tailPhase+lift.time*7,.06,mouth);
        return;
      }
      const near=RT.profile===renderProfiles.high;
      const {model,frame}=liftedFishFrame(lift,near?0:1);
      let entry=this.whitingFights.get(near);
      if(!entry?.mesh){
        this.fightWhiting(f,this.fightPose(true));
        entry=this.whitingFights.get(near);
      }
      if(entry.liftFrame!==lift.rig){
        for(let i=0;i<2;i++)updateBuffer(entry.mesh.buffers[i],model.views[i].data);
        entry.liftFrame=lift.rig; entry.submitted=false;
      }
      setU(P,'uMarking',this.neutralMarking);setU(P,'uSkinWater',[0,0,0,0]);
      drawModel(entry.mesh,M4.mul(Boat.model,frame),1,[0,0,0,0],this.skinPattern(f.catchFish.species));
    };
    if(m==='landed' && lift?.settled){
      drawLiftFish();
      return;
    }
    if(m==='landed' && f.catchFish){
      const fish=f.alongside(f.catchFish)?this.specimenPose():this.nettedPose();
      const age=f.age, restRate=3.1, start=this.secured;
      let swim=age*restRate, amplitude=.05+.03*Math.sin(age*1.7)**2;
      if(start?.fish===f.catchFish && start.stroke){
        const {phase,amplitude:from,rate}=start.stroke;
        const duration=LANDING_TRANSFER_SECONDS, u=Math.min(age/duration,1);
        // Integrate the rate blend so the old tail phase never restarts at zero.
        const ramp=duration*u*u*u*(1-.5*u)+Math.max(0,age-duration);
        swim=phase+rate*age+(restRate-rate)*ramp;
        amplitude=lerp(from,amplitude,smooth(0,duration,age));
      }else if(start?.fish===f.catchFish && start.landingPhase && age<LANDING_TRANSFER_SECONDS){
        // Ease only the wrapped phase offset; a linear fade cannot reverse the rest stroke.
        swim+=start.landingPhase*(1-age/LANDING_TRANSFER_SECONDS);
      }
      gear(fish);
      drawFish(fish,fish.p,fish.yaw,fish.pitch,fish.roll,fish.length,swim,amplitude);
      if(presented && f.alongside(f.catchFish)){
        const {mesh,model,stroke}=presented;
        this.landedFrame={fish:f.catchFish,pose:fish,mesh,stroke,
          x:model[12]+Waves.originX,y:model[13],z:model[14]+Waves.originZ};
      }
      return;
    }
    const rod=f.rod,motion=FishingRodMotion,arm=motion.pose(),tip=arm.tip;
    const cast=m==='cast',inWater=['wait','retrieve','bite','fight'].includes(m),chase=FishingStation.chaseActive();
    const rodMesh=this.rod(rod);
    if(!lift?.command){
      if(chase)draw(this.rodSocket,arm.grip,Boat.heading+Math.PI/2,0,0,1,0,[0,0,1,0]);
      setU(P,'uBlank',motion.blank);setU(P,'uWheelParts',rodMesh.wheelParts);
      setU(P,'uTurns',[motion.spool,motion.rotor,motion.crank,motion.spoolFill]);setU(P,'uPalm',[rodMesh.singleHandCount,motion.reelHand]);
      draw(rodMesh,arm.grip,arm.yaw,arm.pitch,arm.roll,1,2,[0,0,rod.length,+(f.method==='bottom')],0,chase?rodMesh.bareCount:motion.reelHand>.005 && !(f.rail?.netAge<.85)?rodMesh.count:rodMesh.singleHandCount);
    }
    let end,pose,floatBiteDepth,hooked;
    const line=(a,b,sag,side=0,width=1)=>{
      const turns=hooked && b===pose.mouth
        ? leaderTurns(hooked.mouth,hooked.model,f.catchFish.visualMouthSlot,a,b) : null;
      const n=turns?.length??0;
      if(n){
        // The school and leader are separate draws. Reuse its vec4 array to
        // instance the short contact spans without adding a draw per bend.
        const points=this.linePoints??=new Float32Array(50*4);
        for(let i=0;i<n;i++)points.set(turns[n-1-i],i*4);
        setU(P,'uShoal',points.subarray(0,n*4));
      }
      setU(P,'uKind',3);setU(P,'uPose',[sag,side,width,n]);setU(P,'uLineA',a);setU(P,'uLineB',b);
      setU(P,'uPixels',mirrored?[MirrorView.w,MirrorView.h]:[RT.w,RT.h]);
      drawMesh(P,this.line,State.opaque,0,this.line.count,n+1);
    };
    if(lift?.command){
      const command=lift.command,matrix=M4.mul(Boat.model,command.model);
      setU(P,'uBlank',command.blank);setU(P,'uWheelParts',rodMesh.wheelParts);
      setU(P,'uTurns',[motion.spool,motion.rotor,command.crank,1]);setU(P,'uPalm',[rodMesh.singleHandCount,0]);
      drawModel(rodMesh,matrix,2,[0,0,rod.length,0],0,command.arms?rodMesh.bareCount:rodMesh.singleHandCount);
      const {arms}=command;
      for(let i=0;arms && i<2;i++){
        const [shoulder,elbow,wrist]=[arms.shoulders[i],arms.elbows[i],arms.wrists[i]].map(p=>M4.xform(Boat.model,p));
        segment(this.netSleeve,shoulder,elbow);segment(this.netSleeve,elbow,wrist);
        // Use the same crank-pin transform as the regular reeling glove.
        // This mesh contains only the glove, with no reel vertices or sleeve.
        if(i){
          setU(P,'uWheelParts',[0,0,0,0]);setU(P,'uPalm',[0,1]);
        }
        drawModel(this.netHand,matrix,i?2:0,[0,0,1,0]);
      }
      drawLiftFish();
      if(!lift.bottom)drawModel(this.float,M4.mul(Boat.model,lift.tackle.floatFrame),0,[0,0,1,0]);
      const [tip,eye,mouth]=[command.tip,lift.rig.eye,lift.rig.mouth].map(p=>M4.xform(Boat.model,p));
      if(lift.bottom)line(tip,mouth,0);
      else { line(tip,eye,0); line(eye,mouth,0); }
      return;
    }
    if (m==='sound') {
      const toe=FishingLead.tipPoint(arm);
      const lead=[toe[0],toe[1]+leadEyeHeight,toe[2]];
      draw(this.lead,lead,arm.yaw,0,0,1,0,[0,0,1,0]);
      line(tip,lead,FishingLead.stage==='cast'?.11:.025);
      return;
    }
    const jig=f.baitId==='jig', spoon=f.baitId==='spoon', popper=f.baitId==='popper', feather=f.baitId==='feather', minnow=f.baitId==='minnow';
    const pause=clamp(f.pauseAge||0,0,2.2);
    if(cast){
      end=motion.airborne(arm);
    }else if(inWater && f.target){
      if(m==='fight' && f.catchFish){
        pose=this.fightPose(true);
        if(f.rail && (f.rail.netAge<.85 || f.rail.stage==='settle' || f.rail.stage==='scoop'))gear(pose,arm);
        hooked=drawFish(f.catchFish,pose.p,pose.yaw,pose.pitch,pose.roll,f.catchFish.length,
          pose.swim,pose.amplitude,pose.mouth);
        for (const mate of this.risingString().slice(1))
          drawFish(mate.fish,mate.p,mate.yaw,mate.pitch,mate.roll,mate.fish.length,mate.swim,.10);
        end=pose.mouth;
      }else{

        const waterPoint=motion.waterPoint(), [x,surface,z]=waterPoint;
        const floating=f.method==='float';
        if (floating && m==='bite') floatBiteDepth=f.biteDepthAt(waterPoint);
        const dip=floating ? FLOAT_TRIM+motion.floatHeave : m==='bite'?-f.biteDepth:-f.hookDepth;
        end=[x,surface+dip,z];
      }
    }else{
      end=motion.hanging(arm);
    }
    if (f.method==='bottom' && m!=='lost') {
      // A paternoster keeps the bait just above the lead. The branch is still attached
      // when a fish lifts the bait and comes to the rail.
      const a=inWater||cast?f.angle:arm.yaw;
      const size=Math.cbrt(f.sinkerGrams/45), hook=end;
      const knot=[hook[0]+.11*Math.cos(a),hook[1]+.20,hook[2]-.11*Math.sin(a)];
      // A take can lift the bait before the player lifts the lead off the bed.
      const lift=m==='bite' ? 0 : m==='fight' ? smooth(0,.24,f.age) : 1;
      const drop=f.deepDrop ? .5+.95*(m==='fight' ? f.catchFish.mates?.length ?? 0 : 2) : .12;
      const leadY=lift<1 ? lerp(f.sinkerY,hook[1]-drop,lift) : hook[1]-drop;
      const eye=[knot[0],leadY+leadEyeHeight*size,knot[2]];
      draw(this.lead,eye,a,0,0,size,0,[0,0,1,0]);
      line(knot,eye,0,0,.64);
      if (!pose) {
        drawBait([hook[0],hook[1]+FLOAT_HOOK_DROP,hook[2]],a,0,0);
        line(knot,[hook[0],hook[1]+FLOAT_HOOK_DROP-.179,hook[2]],.012,0,.64);
      } else line(knot,hook,0,0,.64);
      end=knot;
    } else if(!pose && m!=='lost'){
      const floating=f.method==='float';
      const forwardRetrieve=feather || minnow;
      const entry=forwardRetrieve && m==='retrieve' && motion.lureTouchdown?smooth(0,.14,f.age):1;
      // These lures fly away from the rod, then swim head-first toward it.
      const a=(inWater||cast?f.angle:FishingStation.bearing)+((m==='retrieve' || m==='bite') && (popper||forwardRetrieve)?Math.PI*entry:0);
      const beat=(m==='retrieve' || m==='bite')?Math.sin(motion.lureBeat):Math.sin(S.t*(jig?4.5:spoon?9.1:12.5));
      const moving=m==='retrieve' && f.held;
      const floatPopper=popper && m==='retrieve' && f.lureDepth<=.02;
      const stroke=f.lureStroke, visualStroke=floatPopper?motion.popperStroke:stroke;
      const dart=moving&&!jig&&!spoon ? (popper?.42*visualStroke:feather?.17:.64)*beat :
        floatPopper ? .42*motion.popperReturn*beat : 0;
      if(floatPopper)end[1]+=.05*(visualStroke-stroke);
      let pitch=floating?FLOAT_IDLE_PITCH:jig?(moving?-.52:.94):spoon?.24:-.10;
      if(popper)pitch=m==='ready'? -1.15+.07*beat : .05-.30*visualStroke;
      if(feather){
        pitch=(m==='retrieve' || m==='bite') ? (moving?.33-.93*f.lureStroke:.82) : cast?.26:-1.23+.08*beat;
        if(entry<1)pitch=lerp(.26,pitch,entry);
      }
      const roll=floating?floatIdleRoll(motion):
        spoon?(m==='retrieve'?(motion.spoonRoll??.8):.8*Math.exp(-pause))*beat:.11*beat;
      // The line leads to the cup or the weighted eye while the lure dangles and swims.
      let rigOrigin=end;
      if(popper || feather){
        const knot=popper?.057:.044,yaw=a+dart,projected=knot*Math.cos(pitch);
        rigOrigin=[end[0]-projected*Math.sin(yaw),end[1]+knot*Math.sin(pitch),end[2]-projected*Math.cos(yaw)];
      }
      const rig=draw(floating?this.float:this.baitRig(),rigOrigin,a+dart,pitch,roll,1,0,[0,0,1,0]);
      if(floating){
        if(!inWater)drawBait(end,a,pitch,roll);
        else{
          const depth=m==='bite'?floatBiteDepth:f.floatDepth;
          const hook=Waves.height(end[0],end[2])-depth;
          const eye=M4.xform(rig,[0,-.179,0]);
          line(eye,[end[0],hook+FLOAT_HOOK_DROP-.179,end[2]],0);
          draw(this.baitRig(),[end[0],hook+FLOAT_HOOK_DROP,end[2]],a,0,0,1,0,[0,0,1,0]);
        }
      }else if(minnow && (m==='retrieve' || m==='bite'))end=mix3(end,M4.xform(rig,MINNOW_EYE),entry);
    }
    if(m!=='lost'){
      if(pose && f.method==='float'){
        const {pos,yaw,pitch,roll,eye}=this.fightFloat(tip,end);
        draw(this.float,pos,yaw,pitch,roll,1,0,[0,0,1,0]);
        line(eye,end,0);
        end=pos;
      }
      const span=Math.hypot(tip[0]-end[0],tip[2]-end[2]);
      const sag=Math.min(span*.13,motion.sag), drift=clamp(motion.drift,-span*.085,span*.085);
      // With a slack float rig the last length rests on the surface. As the
      // fish pulls tight the wet section straightens, leaving the antenna clear.
      const lay=f.method==='float' && inWater?Math.min(span*.24,sag*8)*(pose?1-smooth(0,.55,f.age):1):0;
      const endWater=inWater && f.method!=='float' ? Waves.height(end[0],end[2]) : undefined;
      if(lay>.045){
        const t=lay/span, curl=lay*(.085+drift);
        const x=lerp(end[0],tip[0],t)-Math.cos(f.angle)*curl, z=lerp(end[2],tip[2],t)+Math.sin(f.angle)*curl;
        const contact=[x,Waves.height(x,z)+.012,z];
        line(tip,contact,sag,drift);
        line(contact,end,0,curl*.42,.63);
      }else if(endWater!==undefined && end[1]<endWater-.10){
        // Split the leader where the bowed line enters the moving surface. Wind
        // pulls on the aerial section; the underwater leader runs finer and straighter.
        const clearance=tip[1]-Waves.height(tip[0],tip[2]);
        const depth=endWater-end[1];
        let t=clamp(clearance/Math.max(.01,clearance+depth),0,1);
        let contact=mix3(tip,end,t);
        const error=contact[1]-4*t*(1-t)*sag-Waves.height(contact[0],contact[2]);
        t=clamp(t+error/Math.max(.01,clearance+depth),0,1);
        contact=mix3(tip,end,t);
        contact[1]=Waves.height(contact[0],contact[2]);
        line(tip,contact,sag*t*t,drift*t,1);
        line(contact,end,.10*sag*(1-t),0,.69);
      }else line(tip,end,sag,drift);
    }
  }
};

export { FishingRodMotion, FishingVisual };
