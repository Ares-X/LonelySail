// Cape transition prototype. Import only from an explicit diagnostic host.
// Only the owner of voyage rendering may call presented(); no new input or RAF.
const EDGE = 0.92;
const clipPlanes = [
  p=>p[3]-1e-7, p=>p[3]+p[0], p=>p[3]-p[0], p=>p[3]+p[1],
  p=>p[3]-p[1], p=>p[3]+p[2], p=>p[3]-p[2]
];
const empty = Object.freeze({fraction:0,centre:false,polygon:Object.freeze([])});

// The quad is from the same rigid mesh transform and local origin as the
// successful main draw. Cam.vp is column-major, clip Z is [-w,+w].
export function capeCover(vp, quad) {
  if (vp?.length!==16 || !Array.from(vp).every(Number.isFinite) || quad?.length!==4) return empty;
  let points=[];
  for (const v of quad) {
    if (v?.length!==3 || !Array.from(v).every(Number.isFinite)) return empty;
    const [x,y,z]=v;
    points.push([0,1,2,3].map(i=>vp[i]*x+vp[4+i]*y+vp[8+i]*z+vp[12+i]));
  }
  for (const side of clipPlanes) {
    if (points.length<3) return empty;
    const next=[];
    for (let i=0;i<points.length;i++) {
      const a=points[i], b=points[(i+1)%points.length], va=side(a), vb=side(b);
      if (va>=0) next.push(a);
      if ((va>=0)!==(vb>=0)) next.push(a.map((x,j)=>x+(b[j]-x)*va/(va-vb)));
    }
    points=next;
  }
  const polygon=points.map(([x,y,,w])=>[x/w,y/w]);
  let signed=0,min=0,max=0;
  for (let i=0;i<polygon.length;i++) {
    const [x,y]=polygon[i],[u,v]=polygon[(i+1)%polygon.length], cross=x*v-y*u;
    signed+=cross; min=Math.min(min,cross); max=Math.max(max,cross);
  }
  return {fraction:Math.min(1,Math.abs(signed)/8),centre:min>=-1e-7||max<=1e-7,polygon};
}

// The painter supplies a real door/jamb/foreground material, not a black fade.
// Its clip is the projected mesh from capeCover, in the same viewport as scene.
export function paintCapeMatte(ctx, width, height, polygon, paint) {
  if (polygon.length<3) return;
  ctx.save();
  try {
    ctx.beginPath();
    for (let i=0;i<polygon.length;i++) {
      const [nx,ny]=polygon[i], x=(nx+1)*width/2, y=(1-ny)*height/2;
      if (i) ctx.lineTo(x,y); else ctx.moveTo(x,y);
    }
    ctx.closePath();ctx.clip();
    paint(ctx);
  } finally {ctx.restore();}
}

const shore = zone=>zone==='lane'||zone==='porch';
const stage = (route,zone)=>zone==='room'?'room':route==='B'&&shore(zone)?'shore':null;
const portalKind = (old,next)=>old==='room'||next==='room'?'door':'bridge';

// Diagnostic aim only. Snapshot/native input is owned by the game; the host
// may use its existing short camera lease to ease toward this real leaf.
// Never override gameplay yaw/feet; reduced motion keeps the original eye/view.
export function capeDoorAim(eye, corners, reducedMotion=false) {
  if (reducedMotion || eye?.length!==3 || !Array.from(eye).every(Number.isFinite) ||
      corners?.length!==4 || !corners.every(v=>v?.length===3&&Array.from(v).every(Number.isFinite))) return null;
  const [a,b,c,d]=corners;
  const dx=b[0]-a[0],dz=b[2]-a[2], n=dx*dx+dz*dz;
  if (n<1e-6) return null;
  const along=Math.max(.2,Math.min(.8,((eye[0]-a[0])*dx+(eye[2]-a[2])*dz)/n+.10/Math.sqrt(n)));
  return a.map((x,i)=>(x+(b[i]-x)*along)*.30+(d[i]+(c[i]-d[i])*along)*.70);
}

const RAD=Math.PI/180;
const settle=(x)=>Math.max(0,Math.min(1,x));
const unit=(a)=>{const n=Math.hypot(...a);return n>1e-6?a.map(v=>v/n):null;};
const dot=(a,b)=>a.reduce((n,v,i)=>n+v*b[i],0);
const viewId=(i)=>i?.kind==='door'&&(i.direction==='in'||i.direction==='out')&&
  Number.isSafeInteger(i.serial)&&i.serial>=0 ? i.direction+':'+i.serial : null;

// The native frame owner calls this BEFORE preparing the main draw, using the
// unmodified game's frame view and the actual door vertices. Return value only:
// no input suppression, position changes, RAF, or stored state in Cam.
export function createCapeDoorCamera() {
  let lease=null,retired=null;
  function cancel(){if(lease)retired=lease.id;lease=null;}
  return {cancel, frame({base,intent,clockS,corners,aspect,reducedMotion,roomCanvasOpaque}) {
    const id=viewId(intent);
    if (!id || reducedMotion || !Number.isFinite(clockS) || !Number.isFinite(aspect) || aspect<=0 ||
        !Number.isFinite(base?.fov) || !Array.isArray(base?.eye) || !Array.isArray(base?.target)) {
      cancel();return base;
    }
    if (retired===id) return base;
    if (lease?.id!==id) lease={id,start:clockS};
    const elapsed=clockS-lease.start;
    if(elapsed<0||elapsed>.25) {cancel();return base;}
    const focus=capeDoorAim(base.eye,corners);
    const old=unit(base.target.map((v,j)=>v-base.eye[j]));
    const wanted=focus&&unit(focus.map((v,j)=>v-base.eye[j]));
    if(!old||!wanted){cancel();return base;}
    const t=settle(elapsed/.18), weight=t*t*(3-2*t);
    const cos=Math.max(-1,Math.min(1,dot(old,wanted)));
    const angle=Math.acos(cos);
    // Larger reframe is only hidden under a room Canvas we actually own.
    // On entry a visible look cannot jerk towards a near-behind hinge.
    const limit=(intent.direction==='out'&&roomCanvasOpaque)?angle:Math.min(angle,40*RAD);
    const n=angle>1e-5?unit(wanted.map((v,i)=>v-old[i]*cos)):null;
    if(angle>Math.PI-.001||!n&&angle>1e-5){cancel();return base;}
    const turn=limit*weight;
    const target=base.eye.map((v,i)=>v+old[i]*Math.cos(turn)+(n?.[i]??0)*Math.sin(turn));
    const goal=aspect>=1.45?Math.min(base.fov,52*RAD):base.fov;
    return {...base,target,fov:base.fov+(goal-base.fov)*weight};
  }};
}

function screenGate(input,kind,needCrossing=true) {
  const g=input.portal;
  if (!g || g.kind!==kind || !g.mainOpaque || (needCrossing&&!g.crossed)) return null;
  if (kind==='door' && !(Number.isFinite(g.angle)&&Number.isFinite(g.clearAngle)&&
      g.clearAngle>0&&Math.abs(g.angle)>=g.clearAngle)) return null;
  const matte=capeCover(input.vp,g.corners);
  return matte.fraction>=EDGE&&matte.centre?matte:null;
}

// Host contract: paint(payload) returns true only for a decoded, actually
// composited overlay. retain() grants an isolated camera/focus lease and
// returns a disposer; native keeps rendering and owns all voyage/game state.
// Optional openTalk uses explicitly provided diagnostic text and the host's
// normal controls. It takes a done callback and returns a separate disposer.
// This module never changes story facts, anchor, weather, position or audio.
export function createCapeHandoff({paint,clear,retain,openTalk}) {
  let run=null,scene=null,last=-1,release=null,talk=null,suspendedRoom=false,lastTransition=null;
  const endTalk=()=>{
    const t=talk;talk=null;
    t?.dispose?.();
  };
  const resetView=()=>{
    if (scene===null&&!release&&!talk) return;
    const drop=release;release=null;scene=null;
    try {endTalk();} finally {
      try {clear();} finally {drop?.();}
    }
  };
  const leave=ticket=>{
    if (ticket!==run||!run) return false;
    run=null;last=-1;suspendedRoom=false;lastTransition=null;resetView();return true;
  };
  return {
    enter(route) {
      if (route!=='A'&&route!=='B') throw Error('Expected Cape route A or B');
      if (run) leave(run);
      run=Object.freeze({route});return run;
    },
    get scene(){return scene;},
    get transition(){return lastTransition;},
    leave,
    // Every packet comes from a successful main frame, not a mirror pass or
    // another frame queue. frameId is a render serial, not simulation time.
    presented(ticket,input) {
      if (!run||ticket!==run) return false;
      if (!input.active||input.zone==='boat') {leave(ticket); return false;}
      if (!input.presented||input.mirrored||!(input.frameId>last)) return false;
      last=input.frameId;

      if (!input.mediaReady && scene!==null) {
        suspendedRoom=scene==='room'&&input.zone==='room';
        resetView();return false;
      }
      // Physical zone still belongs to the real player. In the room a native
      // outward request from accepted foot movement may pre-present the exit
      // with this one actual door, without manufacturing a crossing event.
      if (suspendedRoom&&input.zone==='room') return false;
      if (suspendedRoom) suspendedRoom=false;
      const intent=input.exitRequest;
      if (scene==='room'&&input.zone==='room'&&intent?.from==='room'&&intent.to==='porch'&&Number.isSafeInteger(intent.serial)) {
        const matte=screenGate(input,'door',false);
        if (matte) {
          suspendedRoom=true;
          resetView();
          lastTransition=Object.freeze({frameId:last,mode:'native-pre-exit',serial:intent.serial,coverage:matte.fraction});
          return true;
        }
      }
      const target=stage(run.route,input.zone);
      const gate=input.portal;
      const moving=scene!==target;
      let matte=null;
      if (moving) {

        const kind=portalKind(scene,target);
        matte=screenGate(input,kind);
        if (!matte) {
          // A missed visual cut must not leave a stale indoor layer outside.
          // This is a native fallback, not a successful masked transition.
          if (scene==='room'&&input.zone!=='room') {
            resetView();
            lastTransition=Object.freeze({frameId:last,mode:'native-exit-fallback'});
          }
          return false;
        }
        if (target===null) {
          resetView();
          lastTransition=Object.freeze({frameId:last,mode:'native-masked-exit',coverage:matte.fraction});
          return true;
        }
        if (!input.mediaReady) return false;
      }
      if (target===null) return false;
      const transfer=moving?{portal:gate.kind,matte}:null;
      const next=target;
      if (moving&&scene==='room') endTalk();
      try {
        if (!paint({scene:next,snapshot:input.snapshot,transfer,reducedMotion:!!input.reducedMotion})) {
          if (scene!==null) resetView(); else clear();
          return false;
        }
        if (scene===null) release=retain?.()??null;

        scene=next;
        if (moving) lastTransition=Object.freeze({frameId:last,mode:next,coverage:matte.fraction,portal:gate.kind});
        return true;
      } catch(error) {
        if (scene===null&&!release&&!talk) clear(); else resetView();
        throw error;
      }
    },
    talk(ticket,lines) {
      if (!run||ticket!==run||scene!=='room'||talk||!openTalk||!lines?.length) return false;
      const item={dispose:null};talk=item;
      try {
        const stop=openTalk(lines,()=>{if(talk===item)endTalk();});
        if(talk!==item)stop?.(); else item.dispose=stop;
      } catch(error) {if(talk===item)talk=null;throw error;}
      return true;
    },
    skipTalk(ticket) {if(ticket===run&&talk){endTalk();return true;}return false;}
  };
}
