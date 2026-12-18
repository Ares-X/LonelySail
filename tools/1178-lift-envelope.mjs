// #1178 research only. The lifted fish is integrated, not placed at its reference.
// The renderer supplies the actual bent tip; the command, line, air travel and initial wet seed are synthetic.
 // No natural bite, float force, human joint closure, vessel motion or complete solid-body CCD here.
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {M4, add3, cross3, dot3, mix3, norm3, scale3} from '../src/core/math.js';
import {buildSloopGeometry,sloopSpecification} from '../src/vessels/sloop-geometry.js';
import {hullData} from '../src/vessels/hull-data.js';
import {buildFightingWhiting} from '../src/fishing/sand-whiting-visual.js';
import {MeshGeometry} from '../src/vessels/mesh-geometry.js';
import {addFishingFloat} from '../src/vessels/parts/rod-float.js';
import {fishingSpecies} from '../src/fishing/species.js';

const model=buildSloopGeometry(), hull=hullData(sloopSpecification), natural=model.attach['fishing.hand'];
const fixture={station:{...natural, grip:natural.at, bearing:natural.yaw, chaseActive:()=>false}};
globalThis.fixture1178=fixture;
const stubs={
  'vessels/boat-state.js':'Boat', 'world/geography.js':'Globe', 'render/gpu.js':'State bindTexture draw setU updateBuffer',
  'render/programs.js':'PR', 'render/static-targets.js':'reflectionTex', 'world/waves.js':'Waves',
  'world/coastlines.js':'Islands', 'world/sky.js':'Sky', 'vessels/geometry.js':'MeshBuilder',
  'vessels/vessel-mesh.js':'vesselMesh', 'world/weather.js':'Weather', 'wildlife/flying-fish.js':'Fish',
  'wildlife/schools.js':'Schools', 'render/scene-resources.js':'vessel', 'render/targets.js':'RT renderProfiles',
  'fishing/landed-fish-models.js':'landedFishFor landedFishMesh', 'render/mirror-target.js':'MirrorView',
  'fishing/angling.js':"export const Fishing={rod:{length:1.85}};",
  'fishing/station-and-sound.js':"export const FishingStation=globalThis.fixture1178.station,FishingSound={},fishingSplash=()=>{};",
  'fishing/grounds-and-gear.js':'FLOAT_HOOK_DROP FLOAT_TRIM WIDE_HOOK_OPENING', 'fishing/catch-journal.js':'FishingLead', 'voyage/state.js':'S',
};
const sourceRoot=new URL('../src/', import.meta.url).href;
const hooks=registerHooks({load(url,context,next){
  const found=url.startsWith(sourceRoot) && stubs[url.slice(sourceRoot.length)];
  return found ? {format:'module',shortCircuit:true,source:found.startsWith('export') ? found :
    ['export const ',found.split(' ').map(n=>n+'='+ (n==='Boat' ? '{roll:0}' : '{}')).join(','),';'].join('')} : next(url,context);
}});
const {FishingRodMotion:rod}=await import('../src/fishing/tackle-renderer.js');
hooks.deregister();

const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const mag=a=>Math.hypot(...a);
const bounds=(a,b)=>[a.map((v,i)=>Math.min(v,b[i])),a.map((v,i)=>Math.max(v,b[i]))];
const overlaps=(a,b)=>a[0].every((v,i)=>v<=b[1][i] && a[1][i]>=b[0][i]);
const end=[.36,.46,-2.318], high=1.16;
const near=buildFightingWhiting(true,true), far=buildFightingWhiting(false,true);
const fishLength=.28, mass=fishingSpecies.find(f=>f.id==='sand-whiting').mass*fishLength**3;
const gravity=[0,9.81,0], k=160, friction=.21;

const groups=[
  ['hull-and-crew',model.hull,M4.ident()],
  ...model.staticParts.map(part=>[Object.entries(model.attach).find(([,v])=>v===part)[0],part.mesh,M4.ident()]),
  ...model.helmParts.map(part=>['helm',part.mesh,M4.ident()]),
 
];
function boatTriangles(boom) {
 const posed=[...groups,...model.sails.flatMap(sail=>[['sail',sail.mesh,M4.trs([0,0,sail.z],boom,0,0)],
   ['spars',sail.mast.mesh.spars,M4.trs([0,0,sail.z],boom,0,0)]])];
 return posed.flatMap(([kind,mesh,m])=>{
  const faces=[];
  for(let j=0;j<mesh.p.length;j+=9){
    const [a,b,c]=[0,3,6].map(k=>M4.xform(m,mesh.p.slice(j+k,j+k+3)));
    const e=sub(b,a), f=sub(c,a), n=norm3(cross3(e,f));
    const box=[a.map((v,i)=>Math.min(v,b[i],c[i])),a.map((v,i)=>Math.max(v,b[i],c[i]))];
    if(!overlaps(box,[[-.85,-.30,-3.25],[3.4,4.0,-1.50]]))continue;
    // The old example requires the real aft cockpit sole, not any upward-facing fitting.
    const deck=kind==='sloop.deck' && Math.abs(a[1]-hull.cockpit.sole(a[2]))<.005 && Math.abs(n[1])>.85;
    faces.push({kind,deck,index:j/9,box,a,e,f});
  }
  return faces;
 });
}
const neutral=boatTriangles(0);
function firstContact(from,to,triangles){
  const points=from.flatMap((a,i)=>{
    const b=to[i];
    return mag(sub(b,a))>1e-7 ? [{a,b,d:sub(b,a),box:bounds(a,b),i}] : [];
  });
  if(!points.length)return null;
  const domain=points.reduce((box,v)=>[
    box[0].map((n,i)=>Math.min(n,v.box[0][i])),box[1].map((n,i)=>Math.max(n,v.box[1][i]))
  ],points[0].box);
  let hit=null;
  for(const t of triangles){
    if(!overlaps(domain,t.box))continue;
    for(const {a,d,box,i} of points){
      if(!overlaps(box,t.box))continue;
      const p=cross3(d,t.f), determinant=dot3(t.e,p);
      if(Math.abs(determinant)<1e-13)continue;
      const v=sub(a,t.a), u=dot3(v,p)/determinant;
      if(u<0||u>1)continue;
      const q=cross3(v,t.e), w=dot3(d,q)/determinant;
      if(w<0||w+u>1)continue;
      const s=dot3(t.f,q)/determinant;
      if(s>=0&&s<=1&&(!hit||s<hit.s))
        hit={s,kind:t.kind,index:t.index,deck:t.deck,vertex:i,point:add3(a,scale3(d,s))};
    }
  }
  return hit;
}
function contour(mesh,p,up,t){
  const drive={stamina:.12,burst:.05,tailPhase:t*8,strikeBlend:0,looseLine:0,rail:null};
  mesh.pose(t*7,.07,mesh.poseSurface(drive,t*7,.07));
  const source=mesh.mouth.positions, ref=mesh.mouth.vertices[0]*3;
  // Local Z is the direction toward the mouth. The suspended tail follows below.
  const side=norm3(cross3([0,0,1],up)), back=cross3(up,side);
  return Array.from({length:source.length/3},(_,i)=>{
    const q=3*i;
    return add3(p,[0,1,2].map(j=>fishLength*((source[q]-source[ref])*side[j]+
      (source[q+1]-source[ref+1])*back[j]+(source[q+2]-source[ref+2])*up[j])));
  });
}
function curve(t,points,times){
  const next=times.findIndex(x=>x>t), i=next<0 ? times.length-2 : next-1;
  const span=times[i+1]-times[i],s=Math.max(0,Math.min(1,(t-times[i])/span)),d=sub(points[i+1],points[i]);
  return {p:add3(points[i],scale3(d,s**3*(10+s*(-15+6*s)))),
    v:scale3(d,30*s*s*(s-1)**2/span),a:scale3(d,60*s*(1-s)*(1-2*s)/span**2)};
}
const baseT=[0,1.7,2.85,4.35], path=[[1.25,-.08,-2.10],[1.25,high,-2.318],[end[0],high,end[2]],end];
const nominalFloatDepth=1.5;
const rawFloat=new MeshGeometry();addFishingFloat(rawFloat);
const floatVertices=Array.from({length:rawFloat.p.length/3},(_,i)=>rawFloat.p.slice(3*i,3*i+3));
function solveTip(q,axis,guess,force){
  const h=.0004;
  const basis=[norm3(cross3(axis,[0,0,1])),norm3(cross3(axis,cross3(axis,[0,0,1])))];
  const pose=([yaw,pitch])=>{
    Object.assign(rod,{active:true});
    rod.pitch.x=pitch; rod.yaw.x=yaw; rod.bend.x=-.065-.085*force;rod.side.x=rod.quiver.x=0;
    return rod.pose();
  };
  const err=a=>basis.map(b=>dot3(sub(pose(a).tip,q),b));
  const a=guess.slice();
  for(let j=0;j<12;j++){
    const [x,y]=err(a);
    if(Math.hypot(x,y)<.00001)break;
    const v=err([a[0]+h,a[1]]),w=err([a[0],a[1]+h]);
    const [aa,bb,cc,dd]=[(v[0]-x)/h,(w[0]-x)/h,(v[1]-y)/h,(w[1]-y)/h];
    const det=aa*dd-bb*cc;if(Math.abs(det)<1e-8)break;
    a[0]-=Math.max(-.35,Math.min(.35,(dd*x-bb*y)/det)); a[1]-=Math.max(-.35,Math.min(.35,(aa*y-cc*x)/det));
  }
  const arm=pose(a),guide=arm.tip,line=sub(guide,q);
  const m=M4.trs(arm.grip,arm.yaw,arm.pitch,arm.roll);
  const nodes=[arm.grip,...Array.from({length:17},(_,i)=>M4.xform(m,rod.blank.subarray(i*3,i*3+3)))];
  return {angles:a,guide,nodes,along:dot3(line,axis),miss:mag(cross3(line,axis)),force};
}
function run(hz,grip,verifyGeometry,speed=1,boom=0){
  const triangles=boom ? boatTriangles(boom) : neutral;
  const T=baseT.map(t=>t*speed);
  const reposition=!!grip;
  const dt=1/hz, controls=[], windLimit=1.32;
  // Fixed station in hull coordinates. An inboard station is experimental, and
  // the legacy angler still has no independently anchored shoulder solver.
  const g=fixture.station.grip=grip ?? natural.at;
  let p=path[0].slice(),v=[0,0,0],up=[0,1,0],prior=null,first=null,firstRig=null,firstFloat=null,priorFloat=null,priorNodes=null;
  let minimumSpan=Infinity,positivePayout=0,maxWinding=0,maxPay=0,maxWrist=0,maxTipSpeed=0,maxAxisSpeed=0,maxPull=0,maxError=0,maxMiss=0,firstAir=null,cross=null;
  for(let j=0;j<=Math.ceil(T.at(-1)/dt);j++){
    const t=j*dt, ref=curve(t,path,T);
    const support=add3(add3(ref.a,gravity),scale3(ref.v,friction/mass));
    const axis=norm3(support);
    const last=controls.at(-1);
    const aim=sub(ref.p,g);
    const candidates=last ? [last.angles] : [[Math.atan2(aim[0],aim[2]),1.24],[Math.atan2(-aim[0],-aim[2]),1.88]];
    const cmd=candidates.map(guess=>solveTip(ref.p,axis,guess,mag(support)*mass))
      .filter(c=>c.along>0).sort((a,b)=>a.miss-b.miss)[0];
    if(!cmd || cmd.miss>.01) return {hz,reposition,maxMiss,blockedAt:t,reason:'no continuous bend-tip ray',air:firstAir,cross,guide:cmd?.guide??null};
    cmd.line=cmd.along-cmd.force/k;
    minimumSpan=Math.min(minimumSpan,cmd.along);
    if(last){
      maxPay=Math.max(maxPay,(cmd.line-last.line)/dt);
      positivePayout+=Math.max(0,cmd.line-last.line);
      maxWinding=Math.max(maxWinding,(last.line-cmd.line)/dt);
      maxWrist=Math.max(maxWrist,Math.abs(Math.atan2(Math.sin(cmd.angles[0]-last.angles[0]),Math.cos(cmd.angles[0]-last.angles[0])))/dt,Math.abs(cmd.angles[1]-last.angles[1])/dt);
      maxTipSpeed=Math.max(maxTipSpeed,mag(sub(cmd.guide,last.guide))/dt);
      const d=([yaw,pitch])=>[Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)];
      maxAxisSpeed=Math.max(maxAxisSpeed,mag(sub(d(cmd.angles),d(last.angles)))/dt);
    }
    maxMiss=Math.max(maxMiss,cmd.miss);
    controls.push(cmd);
    // Only rod/watch line commands are applied. No assignment from reference to fish or hook.
    const line=sub(cmd.guide,p), stretch=Math.max(0,mag(line)-cmd.line), tension=k*stretch;
    maxPull=Math.max(maxPull,tension);
    maxError=Math.max(maxError,mag(sub(ref.p,p)));
    up=norm3(mix3(up,norm3(line),-Math.expm1(-dt*7)));
    if(verifyGeometry){
      const span=mag(line), centre=mix3(p,cmd.guide,Math.min(.92,nominalFloatDepth/span));
      const f=M4.trs(centre,Math.atan2(p[0]-g[0],p[2]-g[2]),-.75,0);
      const eye=M4.xform(f,[0,-.179,0]);
      if(!firstRig){
        const a=[...cmd.nodes.slice(0,-1),cmd.guide,eye],b=[...cmd.nodes.slice(1),centre,p];
        const hit=firstContact(a,b,triangles);
        const sweep=priorNodes&&firstContact(priorNodes,cmd.nodes,triangles);
        if(sweep)firstRig={t,segment:'moving-rod',hit:sweep};
        else if(hit)firstRig={t,segment:hit.vertex<17?'rod':hit.vertex===17?'mainline':'leader',hit};
        priorNodes=cmd.nodes;
      }
      if(!firstFloat){
        const now=floatVertices.map(v=>M4.xform(f,v));
        const hit=priorFloat && firstContact(priorFloat,now,triangles);
        if(hit)firstFloat={t,hit};
        priorFloat=now;
      }
    }
    const meshes=verifyGeometry ? [near,far].map(mesh=>contour(mesh,p,up,t)) : null;
    if(firstAir===null && (meshes ? meshes.every(points=>points.every(point=>point[1]>0)) : p[1]>fishLength))
      firstAir=t;
    if(cross===null && p[0]<hull.halfBeam(p[2])){
      cross={t,mouth:p,bodyCleared:!!meshes&&meshes.every(points=>points.every(q=>q[1]>hull.deck(q[2])))};
    }
    if(meshes&&prior){
      const hits=meshes.map((points,i)=>firstContact(prior[i],points,triangles));
      if(hits.some(Boolean)){
        first={t,meshes:hits};
        break;
      }
    }
    prior=meshes;
    const a=sub(scale3(norm3(line),tension/mass),add3(gravity,scale3(v,friction/mass)));
    v=add3(v,scale3(a,dt));p=add3(p,scale3(v,dt));
  }
  return {hz,reposition,g,speed,boom,firstRig,firstFloat,positivePayout,minSpan:minimumSpan,nominalFloatDepth,maxWinding,maxPay,maxWrist,maxTipSpeed,maxAxisSpeed,windLimit,maxPull,maxError,maxMiss,firstAir,cross,first,end:p};
}


const candidate=[.87,1.53,-2.64];
const baseline=run(120,null,false), calm=[60,120,240].map(hz=>run(hz,candidate,true,1.45));
const realSailAcross=run(120,candidate,true,1.45,-.42);
assert.ok(neutral.length>10000 && near.mouth.positions.length>far.mouth.positions.length);
function clearInProbe(clock) {
  const face=clock.first?.meshes;
  return !!(clock.firstAir<clock.cross?.t && clock.cross.bodyCleared && clock.cross.t<clock.first?.t &&
    face.every(hit=>hit?.deck) && !clock.firstRig && !clock.firstFloat && clock.maxWinding<clock.windLimit &&
    clock.minSpan>nominalFloatDepth);
}
assert.ok(baseline.blockedAt>1.5 && !baseline.cross,'old station is not an accepted control');
for(const trial of calm) {
  assert.ok(clearInProbe(trial),JSON.stringify(trial));
  assert.ok(trial.first.meshes.every(hit=>hit.index===3073));
}

const subRelease=calm[1].maxPull/k;
// angling.js: no stock passive release below .19 m even at minimum lift, not
// a cap in m/s. We cannot treat the probe's freely commanded payout as native.
const nativeAdmission={admit:false,reason:'new grip and controlled payout not available in native wet fight',
  retainStockWetFight:true,peakProbeElasticStretch:subRelease,minStockFreeClutchOverrun:.19};
assert.ok(calm[1].maxPay>0 && subRelease<.19 && !nativeAdmission.admit);
console.log(JSON.stringify({triangles:neutral.length,vertices:[near.mouth.positions.length/3,far.mouth.positions.length/3],
  naturalGrip:natural.at,mass,baseline,calm,realSailAcross,sailAcrossClearInProbe:clearInProbe(realSailAcross), nativeAdmission},null,2));

