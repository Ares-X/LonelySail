import { Activity } from './activity.js';
import { Boat } from '../vessels/boat-state.js';
import { fromRlyeh, voyage } from './catalog.js';
import { Globe, sleeperBank } from '../world/geography.js';
import { M4, add3, angWrap, clamp, lerp, mix3, norm3, scale3, smooth, radiansPerDegree } from '../core/math.js';
import { Waves } from '../world/waves.js';
import { Weather } from '../world/weather.js';
import { Islands } from '../world/coastlines.js';
import { vessel } from '../render/scene-resources.js';
import { RT } from '../render/targets.js';
import { underway } from './state.js';
import { UI, TempleView, FogVoyage, Cabin, CampShore, MailRelay, OffshoreMail, VoyageSurvival, FishingStation, Naturalist, isDeparturePreview, DeckWalk, PassagePilot } from './aboard.js';

/* ---------- camera ---------- */
const Cam = {
  shoreTime:null,
  encounter: fromRlyeh, mode: 0, yawOff: 0.45, yawRest: 0.45, pitch: 0.1, dist: 16, idle: 10, pos: [0, 4, -15], tgt: [0, 2, 0], dir: [0, 0, 1], up: [0, 1, 0], fov: 52 * Math.PI / 180, ty: 0, cin: 0, first: true,
  helmFollow: 0, glanceUntil:0, lensScale:1,
  glanceAtCompanion(subject='fog') {
    Cabin.close();
    this.glanceUntil=this.glanceSubject===subject && this.glanceUntil>performance.now()?0:performance.now()+4200;
    this.glanceSubject=subject;
    this.first=true; this.update(0);
  },
  selectView(mode) {
    Cabin.close();
    DeckWalk.close();
    this.glanceUntil=0; this.lensScale=1;
    if (!PassagePilot.target) {
      this.frameX=this.frameY=this.minFrameAspect=0;
      this.vistaRange=this.vistaEye=undefined; this.deckEye=null;
    }
    if (this.encounter) { this.encounter=false; this.dist=16; this.pitch=.1; }
    if ((this.mode===2)!==(mode===2)) this.pitch=.1;
    this.mode=mode;
    this.yawOff=mode===0 && !PassagePilot.target ? this.yawRest : 0;
    this.first=true;
    UI.cameraViewToast(mode);
  },
  enterPassage(warp) {
    Cabin.close();
    DeckWalk.close();
    this.beforePassage = {mode:this.mode, encounter:this.encounter, yawOff:this.yawOff, pitch:this.pitch, idle:this.idle};
    if (warp) warp.view=this.mode===0 ? angWrap(Math.atan2(Boat.x-this.pos[0],Boat.z-this.pos[2])-Boat.heading) : 0;
    this.first=!warp || this.mode!==0;
    this.mode=0; this.encounter=false; this.yawOff=warp?.view??0; this.pitch=.1;
  },
  leavePassage() {
    Cabin.close();
    DeckWalk.close();
    Object.assign(this,this.beforePassage);
    if(Cabin.active) Object.assign(Cabin.previous,this.beforePassage);
    this.beforePassage=null; this.first=true;
  },
  update(dt, helmDt=dt) {
    this.idle += helmDt;
    this.departureFraming=isDeparturePreview() ? 1 : (this.departureFraming || 0)*Math.exp(-helmDt*2.8);
    this.ty += (Boat.y - this.ty) * (1 - Math.exp(-dt * 2.5));
    const aspect = RT.w / RT.h;
    this.atCrewEye=false;
    if (CampShore.active && !VoyageSurvival.swimmer) {
      CampShore.camera(this);
      this.near=.09;
      this.updateMatrices(aspect);
      return;
    }
    // Some routes compose the boat and a landmark across the horizon.
    // On narrow displays open the vertical field to keep both.
    const fishing = Activity.fishing !== 'off';
    const passage = !!PassagePilot.target;
    const companion=this.glanceUntil && !fishing && !Activity.temple && !Activity.naturalist &&
      (this.glanceSubject==='mail' ? OffshoreMail.live?.hull : this.glanceSubject==='relay' ?
        MailRelay.live && MailRelay.fix().boat : !FogVoyage.live?.rest && FogVoyage.companion);
    const glancing=companion && performance.now()<this.glanceUntil;
    if (this.glanceUntil && !glancing) {this.glanceUntil=0; this.first=true;}
    const deck=!!DeckWalk.previousView && !glancing && !Activity.temple && !fishing;
    if (DeckWalk.previousView) DeckWalk.showControls(deck && !Activity.naturalist);
    const sceneFrame = !VoyageSurvival.swimmer && !glancing && !Activity.temple && !fishing && !passage;
    const frameAspect = sceneFrame ? Math.max(aspect, this.minFrameAspect || 0) : aspect;
    if (VoyageSurvival.swimmer) {
      const crew=VoyageSurvival.swimmer, heading=crew.heading;
      const h=Waves.height(crew.x,crew.z), sx=Math.sin(heading), cz=Math.cos(heading);
      const want=[crew.x-3.7*sx,h+1.38,crew.z-3.7*cz];
      want[1]=Math.max(want[1],Waves.height(want[0],want[2])+.5);
      this.pos=this.first?want:mix3(this.pos,want,1-Math.exp(-dt*8));
      this.tgt=[Boat.x,Boat.y+Boat.ship.depth,Boat.z];
      // The camera trails on the crests as well as in the troughs.
      this.pos[1]=Math.max(this.pos[1],Waves.height(this.pos[0],this.pos[2])+.55);
      this.up=[0,1,0]; this.fov=62*radiansPerDegree;
    } else if (glancing) {
      const x=Globe.dx(companion.x-Waves.originX), z=companion.z-Waves.originZ;
      const bearing=Math.atan2(x-Boat.x,z-Boat.z);
      const tow=this.glanceSubject==='mail' && OffshoreMail.towing;
      // Look across the tow from the quarter. A dead-astern view puts the
      // whole short line on the centre of the mailboat's stem.
      const rail=Boat.ship.beam*.5, h=Boat.ship.depth+(tow ? 2.1 : 1.3);
      const offset=tow ? rail+1 : 0;
      this.pos=[Boat.x+rail*Math.sin(bearing)+offset*Math.cos(bearing),
        Math.max(Boat.y,Waves.height(Boat.x,Boat.z))+h,
        Boat.z+rail*Math.cos(bearing)-offset*Math.sin(bearing)];
      this.tgt=[x,Waves.height(x,z)+(tow ? 1.15 : 2.4),z];
      this.up=[0,1,0]; this.fov=52*radiansPerDegree;
    } else if (fishing) {
      FishingStation.camera(this, dt);
    } else if (Activity.temple) {
      TempleView.camera(this);
    } else if (Cabin.active) {
      Cabin.camera(this);
    } else if (this.encounter) {
      // Track alongside the stern. Framing is expressed in viewport fractions
      // so the sloop stays below the skyline while the helm remains live.
      const aspect = RT.w / RT.h;
      const tanY = Math.max(.282, .424 / aspect);
      const depth = this.dist / 16 * Math.max(18, 6.65 / tanY) * Math.sqrt(Boat.ship.length/7);
      const horizonSlope = .50*tanY, hullSlope = .908*tanY;
      const height = depth*(hullSlope-horizonSlope)/(1+hullSlope*horizonSlope);
      const lift = Math.atan(horizonSlope);
      const across = .58*tanY*aspect*(depth*Math.cos(lift)-height*Math.sin(lift));
      const yaw = sleeperBank.yaw + Math.atan(.24 * tanY * aspect) + this.yawOff;
      const sx = Math.sin(yaw), cz = Math.cos(yaw);
      const tilt = lift + this.pitch - .1;
      this.pos = [Boat.x + sx*depth + cz*across, this.ty + height, Boat.z + cz*depth - sx*across];
      this.pos[1] = Math.max(this.pos[1], Waves.height(this.pos[0],this.pos[2])+.9);
      this.tgt = add3(this.pos, [-sx*Math.cos(tilt), Math.sin(tilt), -cz*Math.cos(tilt)]);
      this.up = [0,1,0]; this.fov = 2*Math.atan(tanY);
    } else if (this.mode === 0) {
      const crest=VoyageSurvival.lookout;
      if (crest && this.idle<.15) this.freeLookCrest=crest.id;
      const watching=crest?.fromFast && crest.seconds>0 && !Activity.naturalist && this.freeLookCrest!==crest.id;
      const rest = passage ? 0 : this.yawRest;
      if (!watching && !Activity.naturalist && this.idle > 6) this.yawOff = rest + angWrap(this.yawOff - rest) * Math.exp(-helmDt * 0.2);
      const scale = Math.sqrt(Boat.ship.length / 7);
      const narrow = 1-smooth(.65,1.45,frameAspect);
      const followQuarter = voyage ? 0 : (Boat.ship.followQuarter || 0);
      const atHelm = !voyage && underway && !PassagePilot.target && !Activity.naturalist;
      this.helmFollow = lerp(this.helmFollow, atHelm ? 1 : 0, 1-Math.exp(-dt*2.6));
      const helm = this.helmFollow * smooth(7,15,this.dist) * (1-smooth(19,34,this.dist));
      // Tall rigs need more frame room, especially when the bowsprit spans a portrait display.
      const room = 1-smooth(3.9,10.5,Boat.airRig?.height || 0)*lerp(.78,.98,narrow);
      const turn = clamp(Boat.yawRate*.75,-.22,.22)*smooth(.3,1.5,Math.abs(Boat.u))*smooth(.25,1.1,this.idle);
      const quarter = passage ? 0 : followQuarter + helm*(.27*room-turn) - .52*(this.frameX || 0)*narrow;
      if (watching) {
        // Keep the face of the sea clear of the mast. A drag gives the
        // camera back to the player independently of the helm.
        const aim=crest.bearing-Boat.heading-quarter+.24;
        this.yawOff+=angWrap(aim-this.yawOff)*-Math.expm1(-helmDt*2);
      }
      const yaw = Boat.heading + Math.PI + this.yawOff + quarter, hs = Waves.Hs;
      // Let the wave face rise into the storm view. Looking down by hand still clears the rig.
      const rough = smooth(.15,.85,Weather.cur.storm) * smooth(1.5,5.4,hs) * (1-smooth(.25,.75,this.pitch));
      // Fade the automatic swell pullback as the player wheels in to see the cockpit.
      const seaRoom=smooth(7,16,this.dist);
      // Gain a little height over the crests while the harbour camera follows
      // the rig. The same damped eye settles back to the helm after cast-off.
      const harbourSea=this.departureFraming*smooth(.15,.62,Weather.cur.storm)*smooth(1.8,5.3,hs);
      // A tall square rig needs room above the truck and a low view across the rail.
      const rigRoom=(Boat.ship.rigHeight || 0)*seaRoom;
      // Keep the subject clear of the rig. Release the view on drag or danger.
      const sight=!crest && !Activity.naturalist && this.idle>.15 && this.passingSight;
      const k=-Math.expm1(-helmDt*2.3);
      this.lean=lerp(this.lean||0,sight?.close ? 1 : 0,k);
      const dd=(this.dist*scale+hs*lerp(2.2,1.2,rough)*seaRoom+.15*rigRoom)*(1-.32*helm*room);
      const p=this.pitch+.52*this.lean+hs*lerp(.035,-.006,rough)-.065*helm*room;
      const rigCentre=.405*rigRoom;
      const eyeDrop=.30*rigRoom*(1-smooth(.16,.75,this.pitch));
      const eyeBase=this.ty+Math.max(lerp(1.75,2.6,seaRoom)*scale,rigCentre)+hs*.35*seaRoom;
      const side = passage ? 0 : rough * smooth(.8,1.6,aspect) * dd * .13;
      // Lead the bow along the arc the hull is actually turning through.
      const lead = passage ? 0 : helm*room*Boat.ship.length*.19*smooth(.3,3.8,Boat.u);
      const tgt = [Boat.x + Math.cos(yaw)*side + Math.sin(Boat.heading+turn)*lead, eyeBase + rough*1.45*scale - harbourSea*.14*hs,
        Boat.z - Math.sin(yaw)*side + Math.cos(Boat.heading+turn)*lead];
      const want = [Boat.x + Math.sin(yaw)*Math.cos(p)*dd, eyeBase + Math.sin(p)*dd - rough*2.7 + harbourSea*.57*hs - eyeDrop - .6*scale*helm*room,
        Boat.z + Math.cos(yaw)*Math.cos(p)*dd];
      this.pos = this.first ? want : mix3(this.pos, want, 1 - Math.exp(-dt * 3));
      // Keep the camera on the keel line through a turn, damping only its height.
      if (passage) { this.pos[0]=want[0]; this.pos[2]=want[2]; }
      this.tgt = tgt; this.up = [0, 1, 0];
      if(sight){
        const unit=norm3(sight.point.slice(0,3).map((v,i)=>v-this.pos[i]));
        this.sightDir=unit;
      }
      this.attention=lerp(this.attention||0,sight?1:0,k);
      if(this.attention>.001){
        const aim=add3(this.pos,scale3(this.sightDir,dd));
        this.tgt=mix3(tgt,aim,this.attention*(.7+.10*this.lean));
      }
      // Preserve the view to either side of the bow in portrait.
      this.fov = 2 * Math.atan(Math.max(Math.tan(26 * Math.PI / 180), (sceneFrame && this.frameX ? .66 : .5) / frameAspect))*(1-.38*this.attention-.14*this.lean);
    } else if (this.mode === 1) {
      // distant, low, slow: a small boat in a big sea
      this.cin += dt;
      const yaw = Boat.heading + 1.9 + this.cin * 0.012 + this.yawOff;
      const d = (120 + 40*Math.sin(this.cin*.02) + Waves.Hs*8) * (this.vistaRange ?? 120) / 120;
      const tgt = [Boat.x, Math.max(this.ty+4.5,Islands.heightAt(Boat.x,Boat.z)+3), Boat.z];
      const want = [tgt[0] + Math.sin(yaw) * d, (this.vistaEye ?? (2.5 + Waves.Hs * 1.2)) + Math.max(this.pitch - 0.1, 0) * 60, tgt[2] + Math.cos(yaw) * d];
      const eye=this.first ? want : mix3(this.pos,want,1-Math.exp(-dt*.8));
      const reach=Islands.vistaReach(tgt,eye);
      let next=mix3(tgt,eye,reach);
      if(!this.first && reach<1){
        const oldRange=Math.hypot(this.pos[0]-tgt[0],this.pos[2]-tgt[2]);
        const newRange=Math.hypot(next[0]-tgt[0],next[2]-tgt[2]);
        // A tall narrow stack can cut across the orbit in a single frame.
        // Draw in along the last clear bearing before rounding its edge.
        const retreat=dt*(18+.14*oldRange);
        if(oldRange-newRange>retreat){
          next=mix3(tgt,this.pos,1-retreat/oldRange);
          next=mix3(tgt,next,Islands.vistaReach(tgt,next,false));
        }
      }
      // If a grounded hull leaves almost no horizontal room, ease above the
      // rig rather than backing through the crew or collapsing the view axis.
      if(reach<1){
        const range=Math.hypot(next[0]-tgt[0],next[2]-tgt[2]);
        const hullRoom=Boat.ship.length*.7+2;
        const overhead=1-smooth(hullRoom*.35,hullRoom,range);
        if(overhead>0){
          const rigTop=tgt[1]+Math.max(4,Boat.airRig?.height || 0)+2;
          next[1]=Math.max(next[1],lerp(Math.min(tgt[1],want[1]),rigTop,overhead));
        }
        if(range<.01){
          next[0]=tgt[0]+.01*Math.sin(yaw); next[2]=tgt[2]+.01*Math.cos(yaw);
        }
      }
      this.pos=next;
      this.tgt=tgt; this.up=[0,1,0];
      this.fov = 2*Math.atan(Math.max(Math.tan(Math.PI/12), .44/frameAspect));
    } else if (this.mode === 3) {
      this.pos = this.dbgPos.slice(); this.tgt = this.dbgTgt.slice(); this.up = [0, 1, 0]; this.fov = (this.dbgFov || 50) * Math.PI / 180;
    } else {
      const m = Boat.model;
      const yaw = Boat.heading + this.yawOff, p = this.pitch - 0.12;
      let eye=deck ? DeckWalk.eye(helmDt) : this.deckEye || vessel.attach.eye.at;
      this.atCrewEye=!!vessel.attach['crew.neck'] && !this.deckEye && (!deck || DeckWalk.station==='helm');
      if(this.atCrewEye) {
        // Turn about the nape. When glancing down the eyes move forward over
        // the collar, rather than pivoting in place inside the coat.
        const joint=vessel.attach['crew.neck'].at, height=eye[1]-joint[1];
        const reach=Math.hypot(eye[0]-joint[0],eye[2]-joint[2]);
        const bend=clamp(-.58*p,-.49,.75), c=Math.cos(bend), s=Math.sin(bend);
        const offset=reach*c+height*s;
        eye=M4.xform(vessel.crewPose(Boat.rudder),[joint[0]+Math.sin(this.yawOff)*offset, joint[1]+height*c-reach*s,
          joint[2]+Math.cos(this.yawOff)*offset]);
      }
      this.pos = M4.xform(m,eye);
      if (deck) this.pos[1]=Math.max(this.pos[1],Waves.height(this.pos[0],this.pos[2])+.42);
      // Brace against the deck while steadying the gaze on the horizon. A
      // beam sea tilts the view in a different direction when looking abeam.
      const sway=deck && DeckWalk.motion.matches ? 0 : deck && DeckWalk.spyglass ? .17 : .36;
      this.up = norm3(mix3([0,1,0], M4.xdir(m,[0,1,0]),sway));
      const sx=Math.sin(yaw), cz=Math.cos(yaw);
      const ahead=norm3([sx,-(this.up[0]*sx+this.up[2]*cz)/this.up[1],cz]);
      this.tgt=add3(this.pos,add3(scale3(ahead,Math.cos(p)),scale3(this.up,Math.sin(p))));
      this.fov = (this.deckEye && voyage?.deckFov || 66) * Math.PI / 180;
    }
    if (!VoyageSurvival.swimmer && !fishing && !Activity.temple && this.mode < 2) { const h = Waves.height(this.pos[0], this.pos[2]) + 0.9; if (this.pos[1] < h) this.pos[1] = h; }
    if (!VoyageSurvival.swimmer && Cabin.shift) Cabin.animateCamera(this,helmDt);
    // Keep the actual sight line as the watch camera gives up its subject.
    // The boat can turn under the glass. Only the player's drag changes aim.
    if (Activity.naturalist && !VoyageSurvival.swimmer) {
      const yaw=Naturalist.bearing+this.yawOff;
      const pitch=clamp(Naturalist.elevation+(this.mode===2?1:-1)*this.pitch,-1.52,1.52);
      this.tgt=add3(this.pos,[Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)]);
    }
    this.first = false;
    this.dir = norm3([this.tgt[0] - this.pos[0], this.tgt[1] - this.pos[1], this.tgt[2] - this.pos[2]]);
    if (frameAspect > aspect) this.fov = 2*Math.atan(Math.tan(this.fov/2)*frameAspect/aspect);
    if (!glancing && !Activity.temple && !this.encounter && !fishing && this.mode!==0 && this.lensScale!==1)
      this.fov=2*Math.atan(Math.tan(this.fov/2)/this.lensScale);
    if (deck && DeckWalk.spyglass && !Activity.naturalist) this.fov=2*Math.atan(Math.tan(this.fov/2)/3);
    if (Activity.naturalist) this.fov=2*Math.atan(Math.tan(this.fov/2)/Naturalist.zoom);
    // The downward cockpit view sees the shoulder and tiller at close range.
    // Seated deck views also need room for nearby shrouds and cabin rails.
    const onDeck=deck && DeckWalk.station!=='helm';
    this.near=Cabin.active || Cabin.shift ? .10 : this.atCrewEye ? lerp(.3,.075,smooth(.10,.78,-this.dir[1])) : onDeck ? .13 : .3;
    this.updateMatrices(aspect,sceneFrame,frameAspect);
  },
  updateMatrices(aspect,sceneFrame=false,frameAspect=aspect) {
    this.projectionAspect=aspect;
    this.far=60000;
    this.proj = M4.persp(this.fov, aspect, this.near, this.far);
    // Horizontal lens shift composes the landmark alongside the hull. Keep
    // the full sailing corridor on portrait screens and when changing camera.
    if (sceneFrame && this.frameX) this.proj[8] = this.frameX * smooth(.85,1.65,frameAspect);
    if (sceneFrame && this.frameY) this.proj[9] = this.frameY;
    if (sceneFrame && this.departureFraming>.001) {
      const landscape=smooth(.8,1.5,aspect);
      this.proj[8]-=.40*landscape*this.departureFraming;
      this.proj[9]-=.18*(1-landscape)*this.departureFraming;
    }
    this.view = M4.lookAt(this.pos, this.tgt, this.up);
    this.composeProjection();
  },
  fitProjection(aspect) {
    if (this.projectionAspect===aspect) return;
    this.projectionAspect=aspect;
    // Resize a frozen view without advancing camera animation or lens shift.
    this.proj[0]=this.proj[5]/aspect;
    this.composeProjection();
  },
  composeProjection() {
    this.vp = M4.mul(this.proj, this.view);
    const vr = this.view.slice(); vr[12] = vr[13] = vr[14] = 0;
    this.invVProt = M4.inv(M4.mul(this.proj, vr));
  }
};

export { Cam };
