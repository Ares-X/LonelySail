import { anglingText } from '../i18n/angling.js';
import { Activity } from '../voyage/activity.js';
import { Boat } from '../vessels/boat-state.js';
import { byId } from '../ui/dom.js';
import { M4, TAU, add3, angWrap, clamp, cross3, lerp, mix3, mulberry32, norm3, scale3, smooth } from '../core/math.js';
import { Waves } from '../world/waves.js';
import { harbourContact } from '../world/landmarks.js';
import { vessel } from '../render/scene-resources.js';
import { Spray } from '../vessels/sailing.js';
import { Fish } from '../wildlife/flying-fish.js';
import { Whales } from '../wildlife/whales.js';
import { Snd } from '../audio/soundscape.js';
import { RT } from '../render/targets.js';
import { Cam } from '../voyage/camera.js';
import { Cabin } from '../voyage/cabin.js';
import { TempleView } from '../voyage/temple-view.js';
import { PassagePilot, SailTrial } from '../navigation/pilotage.js';
import { resetInput } from '../input/helm.js';
import { Naturalist } from '../journal/naturalist.js';
import { fishingBedAt } from './grounds-and-gear.js';
import { Fishing } from './angling.js';
import { holdFrame, swingPose } from './bring-aboard.js';
import { FishingRodMotion, FishingVisual } from './tackle-renderer.js';
import { FishingHUD } from './catch-journal.js';
import { S } from '../voyage/state.js';
import { setSail, UI } from '../voyage/aboard.js';

/* ---------- fishing from the port rail ---------- */
const FishingStation = {
  aim: 0, sternView:false, catchView:false, lensScale:1,
  landingMotion:globalThis.matchMedia?.('(prefers-reduced-motion: reduce)') ?? {matches:true},
  get heavyFight() { return Activity.fishing === 'fight' && Fishing.fightClass !== 'small'; },
  // The angler stays at the rail through a strike; the view of the whole boat is the player's to ask for.
  chaseActive() { return this.heavyFight && this.sternView; },
  toggleView() {
    if (Activity.fishing==='landed') this.catchView=!this.catchView;
    else if (this.heavyFight) this.sternView = !this.sternView;
    else return;
    Cam.first = true; Cam.update(0); FishingHUD.update(0);
  },
  get astern() { return Fishing.trollSelected || (Activity.fishing==='fight' && Fishing.catchFish?.bite?.trolling); },
  get bearing() {
    // The strike releases the helm, but the rod must still face the line off the stern.
    return Boat.heading + (this.astern ? Math.PI : vessel.attach['fishing.hand'].yaw - this.aim);
  },
  get grip() {
    const station=(this.astern && vessel.attach['fishing.troll']) || vessel.attach['fishing.hand'];
    return M4.xform(Boat.model,station.at);
  },
  get origin() {
    const p = this.grip;
    return {x: p[0] + Waves.originX, z: p[2] + Waves.originZ};
  },
  aimLimit:1.08,
  adjustAim(delta) {
    if (Activity.fishing === 'ready' && !Fishing.trollSelected) this.aim = clamp(this.aim + delta, -this.aimLimit, this.aimLimit);
  },
  riseBearing(school,origin,age=3.5) {
    const mark=school.rise;
    if (!mark || S.simT-mark.at>age) return null;
    const dx=mark.x-origin.x, dz=mark.z-origin.z;
    const range=Math.hypot(dx,dz), side=angWrap(Math.atan2(dx,dz)-this.bearing);
    if (range<4 || range>Fishing.rod.range || Math.abs(angWrap(side-this.aim))>this.aimLimit+Math.atan2(school.radius,range)) return null;
    return {range,side};
  },
  hearRise(school) {
    if (this.astern || !this.riseBearing(school,this.origin)) return;
    const mark=school.rise, x=mark.x-Waves.originX, z=mark.z-Waves.originZ;
    FishingSound.contact(mark.entry?'entry':'tail',x,Waves.height(x,z),z,.23*mark.length,mark);
  },
  aimHint() {
    if (Fishing.trollSelected) return Fishing.trollingWaterOpen && Fishing.overWater(Fishing.castPoint())
      ? anglingText('trollSet') : anglingText('trollOpenWater');
    if (!Fishing.overWater(Fishing.castPoint())) return anglingText('castOnRocks');
    if (Fishing.deepDrop) return anglingText('deepReady');
    if (Fishing.method==='bottom') return anglingText('soundFirst');
    const origin=this.origin, point=Fishing.castPoint();
    const school=Fishing.closestSchool(point.x,point.z,s=>this.riseBearing(s,origin) && !(s.dip>.35));
    if (school) {
      if (school.scatter) return anglingText('scattered');
      const {side}=this.riseBearing(school,origin);
      if (Math.abs(side)>.32) return anglingText(side>0?'riseLeft':'riseRight');
      if (Fishing.nearness(school,point)<.28) return anglingText('riseAhead');
      return anglingText('breakingWater');
    }
    // Say only what can be seen or heard. Until the first fish is logged, point to the book.
    return Object.keys(Fishing.records).length ? '' : anglingText('openTheBook');
  },
  pierInSight:false, gaze:null,
  pierBetween(eye) {
    // The projected sightline is a thin oriented box. Use the same surveyed
    // edges as the helm, including the gangway. Keep a handspan of clearance
    // before clearing the hint so a rocking eye cannot toggle it on every wave.
    const [x,,z]=FishingRodMotion.waterPoint(), dx=x-eye[0], dz=z-eye[2];
    const distance=Math.hypot(dx,dz);
    return distance>0 && !!harbourContact(Waves.originX+eye[0]+dx/2,Waves.originZ+eye[2]+dz/2,
      dx/distance,dz/distance,distance/2,this.pierInSight ? .25 : 0);
  },
  camera(cam, dt) {
    if (Activity.fishing!=='fight') this.gaze=null;
    const grip = this.grip, bearing = this.bearing;
    const fore = [Math.sin(bearing), 0, Math.cos(bearing)];
    const right = [-fore[2], 0, fore[0]];
    const aspect=RT.w/RT.h, narrow=1-smooth(.60,1.18,aspect);
    const raised=smooth(.34,1.17,FishingRodMotion.pitch.x);
    const eye = add3(add3(grip,scale3(fore,-.90-.13*narrow-.42*raised)),scale3(right,-.31+.18*narrow));
    eye[1] = grip[1] + .34+.06*raised;
    const watchingFloat=Fishing.method==='float' && (Activity.fishing==='wait' || Activity.fishing==='bite');
    if (!this.chaseActive() && Activity.fishing!=='landed') {
      // Duck under the moving boom on the rod side. Work in the hull frame
      // and follow the actual clew, so the swell cannot switch shoulders.
      const sail=vessel.sails.find(s=>s.rig==='gaff');
      if (sail) {
        const local=M4.xform(Boat.inv,eye), foot=sail.foot[3];
        const across=foot*Math.sin(Boat.boom), aft=sail.z+foot*Math.cos(Boat.boom);
        const lean=smooth(-.35,.35,across-local[0])*(1-smooth(1.4,2.9,Math.abs(aft-local[2])));
        const shift=M4.xdir(Boat.model,[-.26*lean,-.30*lean,-.18*lean]);
        eye[0]+=shift[0]; eye[1]+=shift[1]; eye[2]+=shift[2];
      }
    }
    eye[1] = Math.max(eye[1], Waves.height(eye[0], eye[2]) + .95);
    const target = Fishing.target;
    let focus = add3(grip, scale3(fore, 12));
    focus[1] = Waves.height(focus[0], focus[2]) + .55;
    let desiredEye = eye, startled = 0;
    // The deep line enters the sea beside the hull. Look out past the tip, not down at the rail,
    // and keep the tip itself in view: it is all there is to read.
    const plumb=Fishing.deepDrop && (Fishing.deepWaiting || (Activity.fishing==='fight' && !Fishing.rail)) ?
      Activity.fishing==='wait' ? 1 : smooth(5,14,Fishing.fishDepth) : 0;
    // As the string comes up, lean over the rail and watch the dark for the first pale shape.
    const watching=Fishing.deepDrop && Activity.fishing==='fight' && !Fishing.rail && !this.chaseActive() ? 1-plumb : 0;
    const overhead=smooth(.82,1.24,FishingRodMotion.pitch.x);
    let up = [0,1,0], fov = 2*Math.atan(Math.max(.45,.315/aspect))+.055*raised+.18*narrow*overhead;
    const alongside = Activity.fishing === 'landed' && Fishing.alongside(Fishing.catchFish);
    const trophy = alongside && FishingVisual.trophyCamera();
    if (trophy) {
      desiredEye = trophy.eye; focus = trophy.target;
    } else if (this.chaseActive()) {
      // Look across the line from the stern quarter. Keep fish and gunwale on opposite
      // sides of the frame as the ship follows a run, including on a portrait display.
      const x = target.x - Waves.originX, z = target.z - Waves.originZ;
      const dx = x - Boat.x, dz = z - Boat.z, range = Math.max(1, Math.hypot(dx,dz));
      // Keep the horizon bearing from the hook-set. Orbiting with each turn of
      // the fish masks a crossing run and can swing the camera through the rig.
      const sx=Math.sin(this.fightBearing), sz=Math.cos(this.fightBearing), ship=Boat.ship;
      const reach = Math.max(ship.length*.94, (range*.60 + ship.beam*.63) / Math.max(.34,aspect*.47));
      fov = 2*Math.atan(Math.max(.505,.36/aspect));
      focus = [Boat.x+dx*.40,Boat.y+Math.min(2.1,.14*ship.length),Boat.z+dz*.40];
      // Keep the hull to the right and the run above the working brake panel.
      desiredEye = [focus[0]+(sz*.97-sx*.22)*reach,focus[1]+2.4+reach*.39,focus[2]-(sx*.97+sz*.22)*reach];
      focus[1]-=reach*(.14+.045*narrow);
      desiredEye[1] = Math.max(desiredEye[1], Waves.height(desiredEye[0],desiredEye[2])+1);
    } else if (Activity.fishing === 'landed' && Fishing.catchFish) {
      // Eyes follow the fish up out of the bag and rest on it in the hand.
      const fish=Fishing.catchFish, frame=holdFrame(grip,bearing,fish.length), held=FishingVisual.heldFish();
      desiredEye=held.eye; startled=held.startled;
      // The slip takes this much of a wide screen from the left. The fish goes in the middle of what is left.
      const slip=innerWidth>680 ? clamp(414/innerWidth,0,.45)*(1-narrow) : 0, across=(1.22*fish.length+.20)/frame.reach/(1-.75*slip);
      fov=clamp(2*Math.atan(Math.max(.18,.5*across/Math.min(aspect,1.9))),lerp(.40,.62,smooth(.10,.26,fish.length)),1.02+.42*narrow+.32*slip);
      const rest=add3(add3(frame.eye,scale3(fore,4)),scale3(right,4*(.085*(1-narrow)-slip*Math.tan(fov/2)*aspect)));
      rest[1]-=.34+.20*narrow;
      // The slip covers the lower left. Look past the fish on that side, so it plays in the open part of the picture.
      const ahead=norm3(add3(held.look,scale3(held.eye,-1))), beside=norm3(cross3(ahead,[0,1,0])), span=Math.hypot(...add3(held.look,scale3(held.eye,-1)));
      const low=add3(add3(held.look,scale3(beside,-.20*span*(1-narrow))),[0,-.12*span*narrow,0]);
      focus=mix3(low,rest,held.held);
      fov=lerp(.90,fov,held.held);
      if(this.catchView){ focus=mix3(focus,held.p,.82); fov*=.66; }
    } else if (target && ['cast','wait','retrieve','bite','fight'].includes(Activity.fishing)) {
      const x = target.x - Waves.originX, z = target.z - Waves.originZ;
      // Look down with the line as the fish comes alongside.
      focus = [x, Waves.height(x, z) + .22, z];
      // Settle onto the float after splashdown. Keep the same lens through a take.
      if (watchingFloat && !this.landingMotion.matches) {
        const distance=Math.hypot(x-eye[0],z-eye[2]);
        fov*=1-.49*smooth(6,16,distance)*smooth(.05,1.3,Fishing.floatWatch);
      }
      if (watchingFloat && Boat.ship.squareRig) {
        // As the ship swings, follow the cast past the shrouds before the
        // opposite rail blocks the sightline. Keep the float in the same
        // direction and stay clear of the water on the near side of a swell.
        const dx=x-eye[0], dz=z-eye[2], span=Math.hypot(dx,dz);
        const outboard=dx*Math.cos(Boat.heading)-dz*Math.sin(Boat.heading);
        const follow=1-smooth(.25,.72,outboard/Math.max(.1,span));
        if (follow>0) {
          const along=follow*clamp(1-4/Math.max(1,span),0,.8);
          desiredEye=mix3(eye,focus,along);
          desiredEye[1]=Math.max(eye[1],Waves.height(desiredEye[0],desiredEye[2])+1.2);
        }
      }
      if (Activity.fishing==='fight') {
        // Share the frame between the rod and a drifting fish. Keep the eye
        // at the rail: orbiting around the grip can put the boom over the tip.
        const span=Math.hypot(x-eye[0],z-eye[2]), brace=smooth(0,.30,Fishing.age);
        const share=(this.heavyFight?.26:.39)*brace*smooth(3,8,span)*(1-.6*narrow);
        focus[0]=lerp(x,eye[0]+fore[0]*span,share);
        focus[2]=lerp(z,eye[2]+fore[2]*span,share);
        fov+=brace*(.12+.15*raised);
        // Follow a breaching fish above the line entry. For a dive, keep the
        // point where the line enters the sea visible from the working rail.
        focus[1]+=.72*Math.max(0,Fishing.leap-Fishing.fishDepth);
        if (watching>0) {
          const lean=Math.min(.12,.45/Math.max(.1,span));
          desiredEye=mix3(eye,[lerp(eye[0],x,lean),eye[1]+.30,lerp(eye[2],z,lean)],watching);
          fov*=1-.10*watching;
        }
        // The eye trails a running fish, so the line crosses the frame the way the fish is going.
        const toward=Math.atan2(x-eye[0],z-eye[2]);
        this.gaze??=toward;
        const behind=clamp(angWrap(this.gaze-toward)*Math.exp(-dt*.65),-.27,.27);
        this.gaze=toward+behind;
        const turn=behind*smooth(3,8,span), cos=Math.cos(turn), sin=Math.sin(turn);
        const fx=focus[0]-eye[0], fz=focus[2]-eye[2];
        focus[0]=eye[0]+fx*cos+fz*sin; focus[2]=eye[2]+fz*cos-fx*sin;
      }
      if (this.heavyFight) up = norm3(mix3(up, M4.xdir(Boat.model,[0,1,0]), .66));
      if (Activity.fishing === 'cast') focus = mix3(add3(eye, scale3(fore, 11)), focus, smooth(.06,.68,Fishing.flight));
    }
    if (plumb>0 && !this.chaseActive()) {
      const ahead=add3(grip,scale3(fore,5.5));
      ahead[1]=lerp(Waves.height(ahead[0],ahead[2]),FishingRodMotion.pose().tip[1],.42);
      focus=mix3(focus,ahead,plumb);
    }
    let atRail=0, tipBlend=1;
    if((Activity.fishing==='fight' || alongside) && Fishing.rail && !Fishing.rodLanding){
      // Settle against the working quarter. The fish and the tool share a frame;
      // backing out on the last run preserves the direction it broke away.
      const fish=Fishing.catchFish,r=Fishing.rail;
      // Track the fish centre through the swing and into the cockpit. The
      // ordinary net's resting point is outside the boat.
      const pose=Activity.fishing==='fight'?FishingVisual.fightPose():FishingVisual.specimenPose();
      const side=[Math.cos(Boat.heading),0,-Math.sin(Boat.heading)];
      const along=[Math.sin(Boat.heading),0,Math.cos(Boat.heading)];
      const span=Math.hypot(grip[0]-pose.p[0],grip[2]-pose.p[2]);
      const reach=Math.max(1.20,.46*fish.length+.35*span);
      // Keep the net and gloved hand in shot from behind the upper arm.
      // The short net is nearest to the working shoulder after the scoop.
      const aim=mix3(pose.p,grip,alongside ? .29+.07*narrow : .11+.08*narrow);
      aim[1]=lerp(pose.p[1],grip[1],.20)-reach*(.015+.10*narrow);
      // Look over the working shoulder: the near hand stays against the rim of
      // the frame and the angler can see the head pass the lip of the hoop.
      // Lean out over a short line. Looking through the working arm hides
      // the flank after a missed scoop, especially when the boat drifts in.
      const watchFlank=r.stage==='settle' ? smooth(0,.36,r.age) :
        r.stage==='scoop' ? 1-smooth(0,.52,r.age) : 0;
      const leanOut=Activity.fishing==='fight' ? watchFlank*(1-smooth(.50,1.18,span)) : 0;
      const close=add3(add3(grip,scale3(side,-.47+1.42*leanOut)),scale3(along,-reach*(1+.35*narrow-.41*leanOut)));
      close[1]=Math.max(grip[1]+.54+.29*reach*(1+narrow)-.55*leanOut,Waves.height(close[0],close[2])+1.10);
      atRail=1-smooth(3.5+fish.length,7+fish.length,span);
      if(r.stage==='turn')atRail*=smooth(0,.48,r.age);
      if(Activity.fishing==='fight' && r.stage==='settle' && !r.strong && r.age<.20){
        const enter=smooth(0,.20,r.age);
        atRail*=enter;tipBlend=1-enter;
      }
      if(alongside)atRail*=1-smooth(1.05,2.15,Fishing.age);
      desiredEye=mix3(desiredEye,close,atRail); focus=mix3(focus,aim,atRail);
      up=norm3(mix3(up,[0,1,0],atRail));
      fov=lerp(fov,2*Math.atan(Math.max(.46-.15*leanOut,(.36+.115*narrow-.12*leanOut)/aspect)),atRail);
      // Let the fish settle in the sling before easing back to the working rail.
      const inspecting=Activity.fishing==='landed' && this.catchView;
      const show=inspecting ? 1 : Activity.fishing==='landed' && !this.landingMotion.matches
        ? smooth(0,.65,Fishing.age)*(1-smooth(1.55,2.65,Fishing.age)) : 0;
      if(show>0){
        const tanY=Math.max(.57,.43/aspect);
        const viewRange=Math.max(.86,(.74*fish.length+.20)/(tanY*Math.min(aspect,1.35)));
        const viewEye=inspecting ?
          add3(add3(pose.p,scale3(side,.72*viewRange)),scale3(along,-.12*viewRange)) :
          mix3(desiredEye,trophy.eye,.75);
        if(inspecting)viewEye[1]+=.60+.72*viewRange;
        viewEye[1]=Math.max(viewEye[1],Waves.height(viewEye[0],viewEye[2])+.80);
        desiredEye=mix3(desiredEye,viewEye,show);
        let subject=!inspecting ? mix3(pose.p,grip,.06) : pose.p;
        // Frame this fish without moving the eye through the net on short catches.
        let halfAngle=tanY;
        if(inspecting){
          const ray=add3(pose.p,scale3(viewEye,-1));
          const height=(.80*fish.length+.055)/Math.min(aspect,1.25);
          halfAngle=height/Math.hypot(...ray);
          // Leave the lower-left catch slip its own space on a wide screen.
          if(innerWidth>680 && aspect>1){
            const ahead=norm3(ray),right=norm3(cross3(ahead,up)),above=cross3(right,ahead);
            subject=add3(subject,add3(scale3(right,-.13*height*aspect),scale3(above,-.23*height)));
          }
        }
        if(!inspecting && innerWidth>680 && aspect>1) {
          const right=norm3(cross3(add3(pose.p,scale3(viewEye,-1)),up));
          subject=add3(subject,scale3(right,-.26*fish.length));
        }
        focus=mix3(focus,subject,show);
        fov=lerp(fov,2*Math.atan(halfAngle),show);
      }
    }
    if(Activity.fishing==='fight' && Fishing.rodLanding){
      // Step back a little and watch the fish come, from the water to the hand.
      const lift=Fishing.rodLanding, p=swingPose(lift,lift.age).mouth, frame=holdFrame(grip,bearing,Fishing.catchFish.length);
      const near=smooth(0,.30,lift.age), home=smooth(.55,1,lift.age/lift.seconds);
      desiredEye=mix3(desiredEye,frame.eye,near);
      const watch=lift.fall?.mouth ?? p;
      focus=mix3(focus,watch,near);
      fov=lerp(fov,lerp(1.02,.90,home),near);
      up=[0,1,0];
    }
    // Frame the actual top guide through the lift. The flexing tip can
    // rise before the grip reaches the old high-pitch threshold.
    const pumping=Activity.fishing==='fight' ? smooth(.04,.48,Fishing.rodLift) : 0;
    const frameTip=Math.max(raised,pumping)*(atRail<.01?1:tipBlend<1?tipBlend:0);
    if (!this.chaseActive() && frameTip>0 && Activity.fishing!=='landed' && !Fishing.rodLanding) {
      // Share the framing between the top guide and the patch of water under it.
      // At the top of a cast the tip can pass overhead, but the horizon stays in view.
      const tip=FishingRodMotion.pose().tip;
      const reach=Math.max(.1,Math.hypot(focus[0]-eye[0],focus[2]-eye[2]));
      const looking=Math.atan2(focus[1]-eye[1],reach);
      const top=Math.atan2(tip[1]-eye[1],Math.hypot(tip[0]-eye[0],tip[2]-eye[2]))-.37*fov;
      focus[1]=eye[1]+reach*Math.tan(looking+clamp(top-looking,0,.31+.13*pumping)*frameTip);
    }
    if (Activity.fishing === 'ready' && !Fishing.held && !Fishing.pendingCast && FishingVisual.departing) {
      const follow = 1 - smooth(1.02, 2.1, S.t - FishingVisual.departing.at);
      if (follow > 0) {
        const release = FishingVisual.trophyCamera(FishingVisual.freeSwimmer());
        desiredEye = mix3(desiredEye, release.eye, follow);
        focus = mix3(focus, release.target, follow);
      }
    }
    const track = cam.first ? 1 : -Math.expm1(-dt * (6.4+11*startled));
    cam.pos = mix3(cam.pos, desiredEye, track);
    cam.tgt = mix3(cam.tgt, focus, track);
    this.pierInSight=watchingFloat && this.pierBetween(cam.pos);
    cam.up = up; cam.fov = this.lensScale===1 ? fov : 2*Math.atan(Math.tan(fov/2)/this.lensScale);
  }
};

const fishingSprayRandom = mulberry32(0x641bf85a);
const fishingSpraySpreadRandom = mulberry32(0x4653504a);
const fishingSoundRandom = mulberry32(0x506c6f70);
function fishingSplash(worldX, worldZ, strength, contact, heading=Fishing.angle, ringAt) {
  const x = worldX - Waves.originX, z = worldZ - Waves.originZ;
  const y = Waves.height(x,z), dx=Math.sin(heading), dz=Math.cos(heading);
  const size = clamp(strength, .12, 2);
  const soft=contact==='rail-brush' || contact==='net' || contact==='cradle';
  // A visual tail receipt only locates this existing ring. Foam, sound and load keep their original point.
  const ring=Fish.surfaceRing(ringAt?.[0]??x,ringAt?.[1]??z,dx,dz,soft?0:1,S.simT,(soft?.33:.74)+size*.43);
  const count = Math.ceil((soft?1:4)+(soft?5:26)*size);
  // A big body goes through the surface behind torn sheets of water, as the whales and dolphins do.
  if ((contact==='breach' || contact==='entry' || contact==='release') && size>.7)
    Whales.burst(x,z,heading,.05+.075*size,.5+.6*size,contact==='entry' ? .62 : .85);
  const sweep=contact==='rail-slap' ? .82*size : 0;
  const source=[x,y+.035,z];
  for (let i = 0; i < count; i++) {
    const ray = fishingSprayRandom() * TAU, speed = (.3 + fishingSprayRandom()) * size;
    Spray.emit(source,[Math.cos(ray)*speed+dx*sweep,(soft?.16:.42)+(.55+fishingSprayRandom())*size,Math.sin(ray)*speed+dz*sweep],
      .16, .29 + size * .21, 1, (.03 + .05 * fishingSprayRandom()) * Math.sqrt(size), fishingSpraySpreadRandom);
  }
  if (contact) FishingSound.contact(contact,x,y,z,size,Fishing.catchFish);
  else if (Snd.ready) Snd.ripple(x,y,z,size);
  return ring;
}

// A heavier fish throws more water, spread along its track, not larger drops.
function lineSpray(x,z,heading,strength,size=1) {
  const y=Waves.height(x,z)+.03, sin=Math.sin(heading), cos=Math.cos(heading), count=Math.round(6*size*size);
  for (let i=0;i<count;i++) {
    const drift=.5+1.6*fishingSprayRandom(), side=(fishingSprayRandom()-.5)*.7*size, back=(size-1)*.9*fishingSprayRandom();
    Spray.emit([x-sin*back,y,z-cos*back],[sin*drift+cos*side,(.6+1.4*fishingSprayRandom())*strength,cos*drift-sin*side],
      .12,.34+.25*strength,1,(.03+.045*fishingSprayRandom())*(.6+strength),fishingSpraySpreadRandom);
  }
}

// Resonance of the blank and the reel casing are independent of spool RPM.
const timbres={
  shore:   {blank:1,   shell:1,   ring:.85},
  spinning:{blank:1.12,shell:1.16,ring:.61},
  boat:    {blank:.83, shell:.79, ring:1.45},
  surf:    {blank:.90, shell:1.03,ring:.72},
  deep:    {blank:.75, shell:.66, ring:1.12}
};
const FishingSound = {
  bendPeak:0, bendRest:0,
  flex(bend,side,fresh) {
    if (fresh) this.bendPeak=0;
    if (!Snd.ready || Snd.ctx.state!=='running' || document.hidden || !document.hasFocus()) return;
    // Hysteresis follows the bent tip, not each vibration of the spring.
    const arc=Math.hypot(bend+.065,side), t=Snd.ctx.currentTime;
    if (this.bendPeak && arc<.28) {
      this.bendPeak=0;
      if (t>this.bendRest) this.play('rebound');
    } else if (Fishing.linePull>.18 && arc>.55 && !this.bendPeak) {
      this.bendPeak=arc;
      if (t>this.bendRest) this.play('flex',Math.min(1,arc));
    } else if (this.bendPeak && this.bendPeak<1 && arc>=1 && Fishing.linePull>.4) {
      this.bendPeak=arc;
      if (t>this.bendRest) this.play('bearing');
    }
  },
  contact(kind,x,y,z,strength,fish) {
    if (!Snd.ready || Snd.ctx.state!=='running' || document.hidden) return;
    const [distance,pan]=Snd.location(x,y,z);
    const scale=1-Math.exp(-fish.length*.76), reach=17+30*scale;
    if (distance>4*reach) return;
    const t=Snd.ctx.currentTime+distance/343, out=Snd.fxPan(pan,0,Snd.fishingBus);
    const plunge=kind==='entry', tail=kind==='tail' || kind==='rail-slap';
    const force=(.22+.65*strength)/Math.sqrt(1+(distance/reach)**2);
    if (kind==='rail-brush' || kind==='net' || kind==='cradle') {
      // A slipping fin cuts a brief hiss. Mesh trails water behind the entering rim;
      // a submerged hand displaces much less high-frequency water than a net.
      const mesh=kind==='net', hand=kind==='cradle';
      Snd.burst(Snd.pink,t,mesh?.043:.029,hand?610:mesh?1650:2300,.78,
        force*(mesh?.33:hand?.15:.20),'bandpass',out,.004,hand?285:760);
      const wash=Snd.burst(mesh?Snd.white:Snd.brown,t+.015,mesh?.23:hand?.12:.075,
        mesh?1520:hand?510:770,.71,force*(mesh?.39:hand?.30:.18),'lowpass',out,mesh?.035:.016,hand?135:340);
      wash.s.onended=()=>out.disconnect();
      return;
    }
    const spread=(.90+.20*fishingSoundRandom())/(.83+.46*scale);
    // The sharp leading edge of the fin, followed by displaced water. A returning
    // body pushes a broader, lower pulse; the tip of a departing tail is brighter.
    Snd.burst(Snd.white,t,tail?.054:.080,(tail?2850:2050)*spread,.86,
      force*(tail?.96:.73),'lowpass',out,.002,610*spread);
    Snd.burst(Snd.pink,t+.008,.055+(plunge?.15:.078)*scale,
      (plunge?340:520)*spread,.87,force*(.70+.73*scale),'lowpass',out,.005,105*spread);
    const foamTime=(plunge?.32:tail?.12:kind==='hook'?.09:.21)+scale*(plunge?.34:.15);
    const foam=Snd.burst(Snd.white,t+.020,foamTime,(plunge?1950:2450)*spread,.71,
      force*(plunge?.86:kind==='release'?.62:.42),'bandpass',out,plunge?.046:.019,520*spread);
    if (kind==='breach') {
      // The body clears the surface before the trailing fin throws its short spray.
      Snd.burst(Snd.white,t+.062+.074*scale,.074,2860*spread,1.4,.37*force,'bandpass',out,.005,1230*spread);
    }
    const drops=plunge?3:tail?1:2;
    for (let i=0;i<drops;i++) {
      const r=fishingSoundRandom(), at=t+.040+foamTime*(i+.46*r)/(drops+1), hz=(1300+1550*r)*spread;
      Snd.burst(Snd.white,at,.017+.015*r,hz,2.4,.26*force,'bandpass',out,.002,hz*.74);
    }
    foam.s.onended=()=>out.disconnect();
  },
  spoolBuffer(payout) {
    // One turn of the handle drives many finer gear contacts. The drag pawl
    // instead strikes exposed teeth on the spool as line runs out.
    const key = payout ? 'dragTeeth' : 'windGears';
    const material=timbres[Fishing.rodId];
    if (this[key]?.material===material) return this[key].buffer;
    const rate = Math.min(Snd.ctx.sampleRate, 32000), seconds = payout ? .91 : 1.92;
    const buffer = Snd.ctx.createBuffer(1, Math.round(rate*seconds), rate);
    const samples = buffer.getChannelData(0), random = mulberry32(payout ? 31077 : 15149);
    const teeth = payout ? 48 : 39, perTurn = payout ? 16 : 13;
    for (let tooth=0; tooth<teeth; tooth++) {
      const strike = Math.floor((tooth+.06*random())/teeth*samples.length);
      const handle = tooth%perTurn===0;
      const force = (.70+.30*random()) * (payout ? .75 : handle ? 1 : .44);
      const metal = material.shell*(payout ? 2020 : 970)*(.91+.18*random());
      const shell = material.shell*(payout ? 810 : handle ? 450 : 530);
      const decay = material.ring*(payout ? .0056 : handle ? .021 : .007);
      for (let j=0; j<rate*decay*5; j++) {
        const t=j/rate, noise=2*random()-1;
        const edge=noise*Math.exp(-t/.0018)*(payout ? .86 : .42);
        const ring=Math.sin(TAU*metal*t)*Math.exp(-t/(payout ? .0038 : .0025));
        const body=Math.sin(TAU*shell*t)*Math.exp(-t/decay);
        samples[(strike+j)%samples.length] += force*(edge+.35*ring+.32*body)*Math.min(1,j/3);
      }
    }
    this[key] = {buffer,material};
    return buffer;
  },
  windWheel:{}, dragWheel:{}, guides:{},
  spool(windSpeed,load,slipSpeed=0) {
    if ((!windSpeed && !slipSpeed) || !Snd.ready || Snd.ctx.state!=='running' || document.hidden || !document.hasFocus()) {
      this.stopSpool(); return;
    }
    const [distance,pan]=Snd.location(...FishingStation.grip);
    const near=1/(1+Math.max(0,distance-1.4)/19), tension=clamp(load,0,1);
    // The unloaded handle ticks behind the clutch when the fish wins line.
    const purchase=windSpeed>0 ? smooth(0,windSpeed,windSpeed-slipSpeed) : 0;
    this.driveWheel(this.windWheel,false,windSpeed,tension*purchase,near*(.48+.52*purchase),pan);
    this.driveWheel(this.dragWheel,true,slipSpeed,tension,near,pan);
    // Only net travel rubs the guides. Both gears can turn at a standstill.
    const speed=Math.abs(windSpeed-slipSpeed);
    if (speed<.04) { this.quietWheel(this.guides); return; }
    let rub=this.guides.voice;
    if (!rub) {
      rub=this.loop(this.guides,Snd.pink,1,'bandpass',1800,pan);
      rub.source.start();
    }
    Snd.P(rub.shell.frequency,(1240+740*Math.min(3,speed)+1720*tension)*timbres[Fishing.rodId].blank,.055);
    Snd.P(rub.pan.pan,pan*.8,.06);
    Snd.P(rub.gain.gain,near*smooth(.04,1,speed)*(.008+.050*tension),.025);
  },
  loop(part,buffer,playback,filter,cutoff,pan) {
    const ctx=Snd.ctx, source=ctx.createBufferSource(), gain=Snd.g(0);
    const shell=Snd.flt(filter,cutoff,filter==='bandpass'?1.55:.78), position=Snd.fxPan(pan*.8,0,Snd.fishingBus);
    source.buffer=buffer; source.loop=true; source.playbackRate.value=playback;
    source.connect(shell); shell.connect(gain); gain.connect(position);
    const wheel=part.voice={source,gain,shell,pan:position};
    source.onended=()=>{
      source.disconnect(); shell.disconnect(); gain.disconnect(); position.disconnect();
      if (part.retiring===wheel) part.retiring=null;
    };
    return wheel;
  },
  driveWheel(part,payout,pace,tension,near,pan) {
    // The rotor can gather line while the fish slips the clutch. Each mechanism
    // has its own movement, first tooth, attack and tail, even at zero net travel.
    if (pace < (part.voice ? .022 : .050)) { this.quietWheel(part); return; }
    const t=Snd.ctx.currentTime;
    let wheel=part.voice;
    if (wheel && t-wheel.lastMix<.012) return;
    const turns=pace*(payout ? 1/(TAU*FishingRodMotion.spoolRadius) : FishingRodMotion.handleTurnsPerMetre);
    const buffer=this.spoolBuffer(payout), playback=turns*buffer.duration/3;
    const gear=timbres[Fishing.rodId].shell;
    const cutoff=gear*(payout?1500+3900*tension+720*Math.min(3,pace):1020+1500*tension+350*Math.min(3,pace));
    if (!wheel) {
      wheel=this.loop(part,buffer,playback,'lowpass',cutoff,pan);
      // A slipping pawl starts on contact. The crank may resume midway through a turn.
      const turn=payout ? 0 : FishingRodMotion.crank/TAU;
      wheel.source.start(t,turn*buffer.duration/3);
    }
    wheel.lastMix=t;
    const volume=near*smooth(.015,.38,pace)*(payout ? .47+.45*tension : .42+.36*tension);
    Snd.P(wheel.source.playbackRate,playback,.021);
    Snd.P(wheel.shell.frequency,cutoff,.035);
    Snd.P(wheel.pan.pan,pan*.8,.06);
    Snd.P(wheel.gain.gain,volume,payout?.010:.025);
  },
  quietWheel(part) {
    const wheel=part.voice;
    if (!wheel) return;
    const t=Snd.ctx.currentTime;
    if (part.retiring) part.retiring.source.stop(t);
    part.retiring=wheel; part.voice=null;
    const level=wheel.gain.gain;
    level.cancelScheduledValues(t); level.setTargetAtTime(0,t,.010);
    wheel.source.stop(t+.055);
  },
  stopSpool() {
    this.quietWheel(this.windWheel); this.quietWheel(this.dragWheel); this.quietWheel(this.guides);
  },
  play(event, touchGain=1) {
    if (!Snd.ready || Snd.ctx.state!=='running' || document.hidden) return;
    const source=FishingStation.grip;
    const t=Snd.ctx.currentTime, [dist,pan]=Snd.location(...source);
    const level=1/(1+Math.max(0,dist-1.5)*.032), pitch=timbres[Fishing.rodId].blank;
    const gear=Snd.fxPan(pan*.80,0,Snd.fishingBus);
    if (event==='flex' || event==='bearing' || event==='rebound') {
      this.bendRest=t+.26;
      const release=event==='rebound', heavy=event==='bearing';
      const root=(heavy?302:440)*pitch, strength=level*(release?.66:heavy?1.32:.72+.32*touchGain);
      const length=(release?.085:heavy?.19:.132)*Fishing.rod.flex;
      Snd.burst(Snd.pink,t,length,root*2.3,3,.32*strength,'bandpass',gear,.013,root*(release?3.9:1.45));
      Snd.burst(Snd.brown,t+.007,length,root,2,.45*strength,'bandpass',gear,.009,root*(release?1.32:.8));
      const creak=Snd.burst(Snd.pink,t+.018,length,root*1.13,12,.43*strength,'bandpass',gear,.018,root*(release?1.76:.85));
      creak.s.onended=()=>gear.disconnect();
    } else if (event==='in-hand') {
      // Wet skin slaps into the glove, then the tail drums on the sleeve.
      const mass=Math.sqrt(Fishing.catchFish.weight), force=level*(.34+.42*Math.min(1.8,mass)), root=lerp(430,210,clamp(mass/2,0,1));
      Snd.burst(Snd.white,t,.038,2300,1.1,.24*force,'bandpass',gear,.002,900);
      for(let i=0;i<5;i++)Snd.burst(Snd.brown,t+.055+i*.062,.050,root*2,.9,.42*force/(1+.5*i),'lowpass',gear,.003,root);
      const last=Snd.burst(Snd.pink,t+.40,.12,1500,1.2,.10*force,'bandpass',gear,.02,620);
      last.s.onended=()=>gear.disconnect();
    } else if (event==='deck-slap') {
      // A flat wet smack, and the hollow of the hull answering under the planks.
      const mass=Math.sqrt(Fishing.catchFish.weight), force=level*touchGain*(.30+.34*Math.min(2.2,mass)), root=lerp(190,92,clamp(mass/2.4,0,1));
      Snd.burst(Snd.white,t,.030,2700,.9,.30*force,'bandpass',gear,.0012,1000);
      Snd.burst(Snd.pink,t+.004,.060,900,.8,.34*force,'bandpass',gear,.002,420);
      const boards=Snd.burst(Snd.brown,t+.003,.17,root*2,1.4,.80*force,'lowpass',gear,.003,root);
      boards.s.onended=()=>gear.disconnect();
    } else if (event==='kit') {
      // The latch releases before the tackle in its tray settles against the lid.
      const open=Snd.handTempo();
      Snd.burst(Snd.white,t,.023,2850,1.7,.22*level,'bandpass',gear,.0015,1510);
      Snd.tone(t,.055,1760,1680,.038*level,gear,'triangle',.002);
      Snd.burst(Snd.brown,t+.10*open,.14,410,.77,.46*level,'lowpass',gear,.013,175);
      Snd.burst(Snd.pink,t+.16*open,.065,3260,2.4,.18*level,'bandpass',gear,.004,2060);
    } else if (event==='cast' || event==='hook' || event==='lift') {
      const cast=event==='cast', loaded=event==='hook';
      const travel=cast ? clamp(Fishing.throwRange/Fishing.rod.range,0,1) : 0;
      const flex=loaded ? smooth(.1,2.3,Fishing.catchFish?.length || 0) : travel;
      // Let the line load reach the hand before the blank rings back.
      const swing=Snd.burst(Snd.pink,t,cast?.12+.10*travel:.11+.045*flex,(loaded?550-120*flex:690)*pitch,.88,
        (loaded?.27+.09*flex:.16+.06*travel)*level,'bandpass',gear,loaded?.009:.024,(cast?1900+1280*travel:2230)*pitch);
      if (cast) Snd.burst(Snd.white,t+.044+.034*travel,.11+.14*travel,3150*pitch,.82,.12*level,'bandpass',gear,.035,1470*pitch);
      else if (loaded) {
        Snd.burst(Snd.brown,t+.015+.016*flex,.054+.025*flex,760*pitch,.71,.25*level,'lowpass',gear,.003,250*pitch);
        Snd.tone(t+.018,.073+.048*flex,690*pitch,410*pitch,(.029+.021*flex)*level,gear,'triangle',.003);
        swing.s.onended=()=>gear.disconnect();
      } else {
        Snd.burst(Snd.white,t+.055,.09,1970*pitch,.85,.13*level,'bandpass',gear,.015,930*pitch);
      }
    } else if (event==='stow') {
      // Draw the rod in, then let the bail latch and the butt settle against the grip.
      Snd.burst(Snd.pink,t,.22,1850*pitch,.72,.26*level,'bandpass',gear,.038,570*pitch);
      Snd.burst(Snd.white,t+.135,.033,2560*pitch,1.4,.22*level,'bandpass',gear,.0015,1350*pitch);
      Snd.burst(Snd.brown,t+.19,.09,820*pitch,.87,.56*level,'lowpass',gear,.003,260*pitch);
      Snd.tone(t+.19,.042,282*pitch,166*pitch,.064*level,gear,'triangle',.0018);
    } else if (event==='taut' || event==='chafe') {
      // A loaded guide sings higher as the line stretches. Rock rasps through it.
      const strain=pitch*(.86+.34*Fishing.tension), scrape=event==='chafe';
      Snd.burst(Snd.pink,t,.21,1120*strain,scrape?1.4:5,(scrape?.42:.19)*level,'bandpass',gear,.018,2410*strain);
      const ring=Snd.tone(t,.28,710*strain,1190*strain,(scrape?.045:.082)*level,gear,'triangle',.026);
      ring.onended=()=>gear.disconnect();
    } else if (event==='slack') {
      // Loose coils slap the blank twice, with a softer return stroke.
      Snd.burst(Snd.pink,t,.054,910*pitch,1.3,.34*level,'bandpass',gear,.002,290*pitch);
      Snd.tone(t,.088,370*pitch,164*pitch,.12*level,gear,'triangle',.003);
      const echo=Snd.tone(t+.105,.094,309*pitch,126*pitch,.095*level,gear,'triangle',.003);
      echo.onended=()=>gear.disconnect();
    } else if (event==='snap') {
      Snd.burst(Snd.white,t,.050,3290,1.15,.30*level,'bandpass',gear,.0015,1210);
    } else if (event==='lead-seat') {
      // Rock chatters back through the blank. Silt takes the weight almost silently.
      const floor=fishingBedAt(Fishing.target).kind, hard=floor==='rock';
      const mass=Activity.fishing==='sound'?45:Fishing.sinkerGrams;
      const impulse=level*(floor==='silt'?.30:hard?1:.66)*(.77+.40*smooth(15,90,mass));
      Snd.burst(Snd.brown,t,.038,(hard?720:375)*pitch,.74,.18*impulse,'lowpass',gear,.003,150*pitch);
      if (hard) Snd.burst(Snd.pink,t+.037,.019,890*pitch,1.1,.11*impulse,'bandpass',gear,.0015,345*pitch);
      const ring=Snd.tone(t,.063,(hard?389:258)*pitch,161*pitch,.035*impulse,gear,'triangle',.003);
      ring.onended=()=>gear.disconnect();
    } else if (event==='line-mark') {
      // A whipping on the deep line knocks through the top guide.
      Snd.burst(Snd.pink,t,.022,1540*pitch,1.5,.13*level*touchGain,'bandpass',gear,.0015,720*pitch);
      const knock=Snd.tone(t,.05,(touchGain<1?410:290)*pitch,205*pitch,.040*level*touchGain,gear,'triangle',.002);
      knock.onended=()=>gear.disconnect();
    } else if (event==='guide-touch') {
      const touch=Fishing.takeCue() ?? {kind:'shoal',strength:.7}, sharp=touch.kind==='shoal' || touch.kind==='reef';
      const knock=level*(.78+.85*touch.strength)*touchGain;
      // A fin brushing a submerged lure is felt through the guide; it makes
      // a dry tick at the grip. A sideways draw tightens the line more softly.
      if (sharp) Snd.burst(Snd.pink,t,.018,2140*pitch,1.35,.17*knock,'bandpass',gear,.0014,890*pitch);
      Snd.tone(t,sharp?.033:.057,(sharp?1010:540)*pitch,290*pitch,.035*knock,gear,'triangle',sharp?.0015:.009);
      const body=Snd.tone(t+.003,sharp?.050:.075,283*pitch,158*pitch,.034*knock,gear,'sine',.004);
      body.onended=()=>gear.disconnect();
    } else if (event==='spit') {
      // The guides ring upward as the tip unloads, above the low note of a take.
      Snd.burst(Snd.pink,t,.065,970*pitch,.85,.10*level,'bandpass',gear,.002,410);
      const slack=Snd.tone(t,.17,255*pitch,690*pitch,.074*level,gear,'triangle',.004);
      slack.onended=()=>gear.disconnect();
    } else if (event==='bite' || event==='lost') {
      const take=event==='bite', draw=Fishing.take?.kind==='run' || Fishing.take?.kind==='glide';
      const pull=smooth(.12,2.2,Fishing.catchFish?.length || 0);
      Snd.burst(Snd.pink,t,take?.034+.043*pull:.085,(take?1780-350*pull:970)*pitch,.85,
        (take?.15+.09*pull:.11)*level,'bandpass',gear,draw?.009:.002,take?830:410);
      if (take) {
        // The guides load abruptly on a committed bite. A larger jaw produces a
        // lower rebound in the blank; the long draw of a runner builds more slowly.
        const root=(410-119*pull)*pitch, attack=draw?.015:.003;
        Snd.tone(t,draw?.11:.072,root,root*.58,(.055+.050*pull)*level,gear,'triangle',attack);
        const blank=Snd.tone(t+.018,.115+.055*pull,root*.56,root*.36,(.070+.060*pull)*level,gear,'sine',.007);
        blank.onended=()=>gear.disconnect();
      }
    }
  }
};

function toggleFishing() {
  if (document.querySelector('dialog[open]')) return;
  Cabin.close();
  resetInput();
  Cam.first = true;
  if (Activity.fishing !== 'off') {
    Fishing.exit();
  } else {
    SailTrial.stop(); PassagePilot.stop(anglingText('waypointSailingEnded')); setSail();
    if (Activity.naturalist) Naturalist.close();
    if (Activity.temple) TempleView.toggle();
    UI.hidden = false;
    byId('hud').classList.remove('hud-hidden');
    byId('toast').style.opacity = 0;
    FishingStation.aim = 0; FishingStation.lensScale=1;
    Fishing.enter();
  }
  FishingHUD.update(1);
  Cam.update(0);
}

export { FishingSound, FishingStation, fishingSplash, lineSpray, toggleFishing };
