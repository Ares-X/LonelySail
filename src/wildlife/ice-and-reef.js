import { Boat } from '../vessels/boat-state.js';
import { Globe, SeaRegions, devilReef } from '../world/geography.js';
import { inView, M4, TAU, add3, angWrap, clamp, cross3, lerp, mulberry32, norm3, scale3, smooth } from '../core/math.js';
import { State, bindTexture, draw, makeMesh, setU } from '../render/gpu.js';
import { PR } from '../render/programs.js';
import { NW } from '../shaders/sky.js';
import { Waves } from '../world/waves.js';
import { Sky } from '../world/sky.js';
import { MeshBuilder } from '../vessels/geometry.js';
import { MeshGeometry } from '../vessels/mesh-geometry.js';
import { vesselMesh } from '../vessels/vessel-mesh.js';
import { Weather } from '../world/weather.js';
import { nearbyScenery, requestScenery } from '../world/coastlines.js';
import { heartSet } from '../world/currents.js';
import { seaFilm } from '../render/static-targets.js';
import { Cam } from '../voyage/camera.js';
import { common } from '../render/voyage-uniforms.js';
import { S } from '../voyage/state.js';

/* ---------------- drifting brash ice ---------------- */
const iceNorth=SeaRegions.places.find(sea=>sea.id==='polar-drift');
const iceSouth=SeaRegions.places.find(sea=>sea.id==='south-polar-drift');
const iceWater=()=>SeaRegions.weights[iceSouth.index]>SeaRegions.weights[iceNorth.index] ? iceSouth : iceNorth;
const DriftIce = {
  spacing:8, cx:NaN, cz:NaN, count:0, drawCount:0, area:null, pushed:new Map(), parcel:[0,0],
  init(){
    const sides=9, vertices=[0,0,0], indices=[];
    for(let ring=1;ring<=4;ring++)for(let i=0;i<sides;i++){
      const a=TAU*i/sides;
      vertices.push(Math.cos(a),ring,Math.sin(a));
      const lo=1+(ring-1)*sides+i, next=1+(ring-1)*sides+(i+1)%sides;
      if(ring===1)indices.push(0,next,lo);
      if(ring<4)indices.push(lo,next,next+sides,lo,next+sides,lo+sides);
    }
    // The floe's rim is one lattice; each instance is one slab (position, radius, depth) and its break pattern.
    // A run of 16-bit indices uploads in whole 32-bit words: the odd one is padded and left out of the count.
    const count=indices.length;
    if(count%2)indices.push(0);
    this.mesh=makeMesh([{loc:0,size:3,data:new Float32Array(vertices)}],new Uint16Array(indices),[{loc:1,size:4},{loc:2,size:4}]);
    this.mesh.count=count;
  },
  populate(gx,gz){
    this.cx=gx;this.cz=gz;this.count=0;this.near=[];
    // Cache two-cell steps around the ship. Even the low distant camera looks
    // back across these cells; large floes resolve over two hundred metres away.
    for(const [key,p] of this.pushed)if(Math.abs(p.gx-gx)>36||Math.abs(p.gz-gz)>36)this.pushed.delete(key);
    for(let z=gz-36;z<=gz+36;z++)for(let x=gx-36;x<=gx+36;x++){
      const r=mulberry32(Math.imul(x,199933)^Math.imul(z,68557)^9382);
      const lane=.43+.19*Math.sin(.53*z+.25*x+.94*Math.sin(.29*x));
      if(r()>lane)continue;
      const ax=(x+.12+.76*r())*this.spacing,az=(z+.12+.76*r())*this.spacing;
      const pieces=1+Math.floor(2.9*r()), span=.50+1.67*r()**1.38, yaw=r()*TAU;
      for(let i=0;i<pieces;i++){
        const radius=i?span*(.24+.40*r()):span,angle=yaw+i*2.4;
        const spread=i?span*(.94+.87*r()):0, px=ax+spread*Math.sin(angle),pz=az+spread*Math.cos(angle);
        const o=8*this.count++, key=x+','+z+','+i, pushed=this.pushed.get(key);
        this.poses.set([pushed?.x??px,pushed?.z??pz,radius,radius*(.36+.51*r()),
          angle+1.3*r(),.095+radius*(.11+.16*r()),r(),r()**2],o);
        if(Math.abs(x-gx)<6 && Math.abs(z-gz)<6)this.near.push({o,key,gx:x,gz:z});
      }
    }
  },
  update(){
    const area=iceWater();
    if(SeaRegions.weights[area.index]<.005)return;
    if(this.area!==area){this.area=area;this.cx=this.cz=NaN;this.pushed.clear();}
    if(!this.poses){
      this.poses=new Float32Array(73*73*3*8);this.visible=new Float32Array(this.poses.length);
    }
    // The whole field goes with the set at the heart of its sea.
    const [setX,setZ]=heartSet(area.id);
    this.ox=Globe.dx(area.x-Waves.originX)+setX*S.simT;this.oz=area.z-Waves.originZ+setZ*S.simT;
    const gx=2*Math.floor((Boat.x-this.ox)/(2*this.spacing)),gz=2*Math.floor((Boat.z-this.oz)/(2*this.spacing));
    if(gx!==this.cx||gz!==this.cz)this.populate(gx,gz);
    const c=Math.cos(Boat.heading),s=Math.sin(Boat.heading),ship=Boat.ship,half=ship.length*.52;
    for(const p of this.near){
      const o=p.o,r=this.poses[o+2],qx=this.poses[o]+this.ox,qz=this.poses[o+1]+this.oz;
      const dx=qx-Boat.x,dz=qz-Boat.z;
      if(Math.abs(dx)>half+r+6 || Math.abs(dz)>half+r+6)continue;
      // Use the actual horizontal Gerstner displacement before testing the
      // hull. Inverting the water at the free point keeps the shard on its wave.
      let x=qx,z=qz;
      for(let i=0;i<NW;i++){
        const d=Waves.dir[i],a=Waves.Q[i]*Waves.A[i]*Waves.nearBand[i];
        const offset=a*Math.cos(Waves.k[i]*(d[0]*qx+d[1]*qz)+Waves.ph[i]);
        x+=d[0]*offset;z+=d[1]*offset;
      }
      const fore=(x-Boat.x)*s+(z-Boat.z)*c,side=(x-Boat.x)*c-(z-Boat.z)*s;
      const wash=1-smooth(half+r,half+r+3.2,Math.abs(fore));
      const gap=(ship.beam*.55+ship.hullOffset+r*1.12+.16)*wash-Math.abs(side);
      if(gap<=0)continue;
      const push=(side<0?-1:1)*gap;
      Waves.height(x+c*push,z-s*push,this.parcel);
      this.poses[o]=this.parcel[0]-this.ox;this.poses[o+1]=this.parcel[1]-this.oz;
      this.pushed.set(p.key,{gx:p.gx,gz:p.gz,x:this.poses[o],z:this.poses[o+1]});
    }
  },
  opening(framed){
    let bank=0;
    const [fx,fz]=Boat.fwd();
    for(const {o} of this.near){
      const x=this.poses[o]+this.ox,z=this.poses[o+1]+this.oz;
      const dx=x-Boat.x,dz=z-Boat.z,fore=dx*fx+dz*fz,side=dx*fz-dz*fx;
      if(fore<12 || fore>38 || !framed(x,0,z))continue;
      const r=this.poses[o+2];
      if(Math.abs(side)<r+1 && r>1)return false;
      if(r>1 && Math.abs(side)<14)bank|=side<0?1:2;
    }
    return bank===3;
  },
  prepare(){
    this.drawCount=0;
    if(!this.poses || this.area!==iceWater() || SeaRegions.weights[this.area.index]<.005)return;
    if(!this.mesh)this.init();
    const vp=Cam.vp, margin=7+2*Waves.Hs, px=Cam.pos[0]-this.ox,pz=Cam.pos[2]-this.oz;
    for(let j=0;j<8*this.count;j+=8){
      const x=this.poses[j],z=this.poses[j+1],dx=x-px,dz=z-pz,r=this.poses[j+2];
      const range=65+165*smooth(.18,1.7,r);
      if(dx*dx+dz*dz>range*range)continue;
      const lx=x+this.ox,lz=z+this.oz,w=vp[3]*lx+vp[11]*lz+vp[15];
      if(w < -margin || Math.abs(vp[0]*lx+vp[8]*lz+vp[12])>w+3*margin)continue;
      this.visible.set(this.poses.subarray(j,j+8),8*this.drawCount++);
    }
  },
  draw(vp,eye,mirror){
    if(!this.drawCount)return;
    const P=PR.driftIce;Waves.bind(P);setU(P,'uVP',vp);setU(P,'uEye',eye);
    const W=Weather.cur, pack=SeaRegions.weights[this.area.index]*(1-.38*W.storm);
    const summerMelt=.62*smooth(.06,1,W.iceSeason);
    setU(P,'uPack',[this.ox,this.oz,pack*(1-summerMelt),S.simT]);
    setU(P,'uAmbient',Sky.ambTop);setU(P,'uDirect',Sky.sunCol);setU(P,'uSun',Sky.sunDir);
    setU(P,'uMoonlight',Sky.moonCol);setU(P,'uMoon',Sky.moonDir);setU(P,'uFog',Sky.fogCol);setU(P,'uFogDensity',Weather.cur.fog);
    bindTexture(P,'uGrain',seaFilm);
    const floes={data:this.visible,length:8*this.drawCount};
    if(!mirror){
      setU(P,'uPass',1);draw(P,this.mesh,State.submerged,0,this.mesh.count,this.drawCount,floes);
    }
    setU(P,'uPass',mirror?2:0);draw(P,this.mesh,State.opaque,0,this.mesh.count,this.drawCount,floes);
  }
};

// The grid a swimmer's wake is laid on: 17 by 26 points over the water around it.
const wakeMesh=(()=>{
  const grid=[],indices=[];
  for(let j=0;j<=25;j++)for(let i=0;i<=16;i++){
    grid.push(i/8-1,j/12.5-1);
    if(i<16 && j<25){const k=j*17+i;indices.push(k,k+1,k+17,k+17,k+1,k+18);}
  }
  return makeMesh([{loc:0,size:2,data:new Float32Array(grid)}],new Uint16Array(indices));
})();
// This animal uses its existing surface grids as its topology. Output grows
// in buckets; only the four attributes and the final Uint16 stream are kept.
const reefIndexLimit=1<<16, reefIndexCorners=6*reefIndexLimit;
const reefIndexOverflow=Symbol('reef Uint16 capacity');
const reefBucket=(count,limit)=>Math.min(limit,2**Math.ceil(Math.log2(Math.max(256,count))));
class ReefIndexedMesh extends MeshGeometry {
  constructor(){
    super();
    this.vertices=this.corners=0;
    this.position=new Float32Array(new ArrayBuffer(0,{maxByteLength:reefIndexLimit*12}));
    this.normal=new Float32Array(new ArrayBuffer(0,{maxByteLength:reefIndexLimit*12}));
    this.colour=new Float32Array(new ArrayBuffer(0,{maxByteLength:reefIndexLimit*12}));
    this.material=new Float32Array(new ArrayBuffer(0,{maxByteLength:reefIndexLimit*4}));
    this.index=new Uint16Array(new ArrayBuffer(0,{maxByteLength:reefIndexCorners*2}));
  }
  reserve(vertices,corners){
    const nv=this.vertices+vertices, ni=this.corners+corners;
    // 65,536 distinct vertices is legal: the highest encoded index is 65,535.
    if(nv>reefIndexLimit || ni>reefIndexCorners) throw reefIndexOverflow;
    if(nv>this.material.length){
      const cap=reefBucket(nv,reefIndexLimit);
      this.position.buffer.resize(cap*12);this.normal.buffer.resize(cap*12);
      this.colour.buffer.resize(cap*12);this.material.buffer.resize(cap*4);
    }
    // Uint16 uploads have to end on a whole 32-bit word; the pad is never drawn.
    const padded=ni+ni%2;
    if(padded>this.index.length)this.index.buffer.resize(reefBucket(padded,reefIndexCorners)*2);
  }
  vertex(p,n,c,m){
    const i=this.vertices++,a=i*3;
    this.position[a]=p[0];this.position[a+1]=p[1];this.position[a+2]=p[2];
    this.normal[a]=n[0];this.normal[a+1]=n[1];this.normal[a+2]=n[2];
    this.colour[a]=c[0];this.colour[a+1]=c[1];this.colour[a+2]=c[2];this.material[i]=m;
  }
  face(a,b,c){this.index[this.corners++]=a;this.index[this.corners++]=b;this.index[this.corners++]=c;}
  tri(a,b,c,col,mat,nrm){
    this.reserve(3,3);
    const n=nrm||norm3(cross3([b[0]-a[0],b[1]-a[1],b[2]-a[2]],[c[0]-a[0],c[1]-a[1],c[2]-a[2]]));
    const smooth=Array.isArray(n[0]),shaded=Array.isArray(col[0]),i=this.vertices;
    this.vertex(a,smooth?n[0]:n,shaded?col[0]:col,mat);
    this.vertex(b,smooth?n[1]:n,shaded?col[1]:col,mat);
    this.vertex(c,smooth?n[2]:n,shaded?col[2]:col,mat);
    this.face(i,i+1,i+2);
  }
  *writeIndexedGrid(P,N,C,mat,flip){
    const ni=P.length,nj=P[0].length,base=this.vertices;
    if(nj<2){for(let i=0;i<ni-1;i++)yield;return;}
    if(ni<2)return;
    this.reserve(ni*nj,6*(ni-1)*(nj-1));
    for(let i=0;i<ni-1;i++){
      yield;
      if(i===0)for(let j=0;j<nj;j++)this.vertex(P[0][j],N[0][j],C[0][j],mat);
      for(let j=0;j<nj;j++)this.vertex(P[i+1][j],N[i+1][j],C[i+1][j],mat);
      for(let j=0;j<nj-1;j++){
        const a=base+i*nj+j,b=a+nj,c=b+1,d=a+1;
        if(flip){this.face(a,c,b);this.face(a,d,c);}else{this.face(a,b,c);this.face(a,c,d);}
      }
    }
  }
  build(){
    // End the resizable backing before it reaches either native upload API.
    const attr=(loc,size,view)=>({loc,size,data:new Float32Array(view.buffer.transferToFixedLength(this.vertices*size*4))});
    const index=new Uint16Array(this.index.buffer.transferToFixedLength((this.corners+this.corners%2)*2));
    const m=vesselMesh([attr(0,3,this.position),attr(1,3,this.normal),attr(2,3,this.colour),attr(3,1,this.material)],index);
    m.count=this.corners;
    return m;
  }
}
function* reefMeshRows(rows){
  const buffers=ArrayBuffer.prototype;
  if(typeof buffers.resize==='function' && typeof buffers.transferToFixedLength==='function'){
    try{return yield* rows(new ReefIndexedMesh());}
    catch(error){if(error!==reefIndexOverflow)throw error;}
  }
  // A larger future mesh or a legacy browser keeps the exact original geometry path.
  return yield* rows(new MeshBuilder());
}


// The Devil Reef swimmers follow the outer soundings. Their eyes, gill covers
// and occasional shoulder break the water in different phases of the stroke.
const ReefSwimmers = {
  heads:[], bodies:[], night:0,
  // radius, initial bearing, metres/second, breath phase, scale
  tracks:[[66.8,.264,-1.49,.27,1.55],[48,-.23,-1.06,2.1,1.02],[41,.04,-.87,4.8,.88],
          [38,-.46,-.98,1.28,.98],[49,.40,-1.14,3.86,1.08],[42,.68,-.81,5.36,.93],[57,-.55,-.96,.80,.99]],
  *modelRows(){return yield* reefMeshRows(b=>this.emitModel(b));},
  *emitModel(b){
    const hide=[.104,.125,.107], folds=[.078,.076,.062];
    // Horizontal sections from the submerged lower back to the wedge of the snout.
    // The two masses that pierce the water are the cranial shield and the scapula.
    const stations=[[-2.01,-.22,.012,.018],[-1.82,-.12,.27,.15],[-1.63,-.035,.40,.25],
      [-1.44,.002,.49,.36],[-1.22,.043,.475,.39],[-1.02,.015,.405,.34],[-.82,-.050,.37,.235],
      [-.64,-.085,.345,.165],[-.47,-.014,.32,.219],[-.33,.039,.36,.270],[-.15,.055,.419,.345],
      [.022,.091,.453,.363],[.197,.112,.478,.390],[.327,.149,.486,.416],[.46,.157,.457,.406],
      [.56,.128,.409,.358],[.66,.051,.365,.271],[.74,-.075,.285,.145],[.798,-.131,.125,.070],[.805,-.136,.004,.009]];
    const bumps=[],rng=mulberry32(731);
    for(let i=0;i<85;i++){
      const z=lerp(-.43,.69,rng()),side=rng()<.5?-1:1;
      const a=side*(.16+rng()*.83),r=.025+.025*rng();
      bumps.push([z,a,r,.009+.024*rng()]);
    }
    const browAt=z=>.715+.73*smooth(.025,.64,z)-.08*Math.sin(z*9.);
    const gillAt=(g,t)=>-.345+.147*g-.115*Math.sin(Math.PI*t)+.058*(t-.5);
    function surface(z,a){
      let k=0;
      while(k<stations.length-2 && z>stations[k+1][0])k++;
      const p=stations[k],q=stations[k+1],prev=stations[Math.max(0,k-1)],next=stations[Math.min(k+2,stations.length-1)];
      const span=q[0]-p[0],t=clamp((z-p[0])/span,0,1);
      const [cy,w,h]=[1,2,3].map(j=>lerp(p[j],q[j],t*t*(3-2*t))+span*t*(1-t)*
        ((1-t)*(q[j]-prev[j])/(q[0]-prev[0])-t*(next[j]-p[j])/(next[0]-p[0])));
      const sn=Math.sin(a),cs=Math.cos(a),angle=Math.abs(a),crest=angle-browAt(z);
      const shield=smooth(-.17,.05,z)*(1-smooth(.56,.75,z));
      // An overhanging supraorbital shelf with an undercut, rather than a pair of domes.
      const shelf=shield*Math.exp(-((crest+.035)**2)/.036);
      const socket=shield*Math.exp(-((crest-.255)**2)/.026);
      const scute=Math.exp(-((angle-(.43+.19*Math.sin(5.8*z+.4)))**2)/.006)*shield;
      const naris=Math.exp(-((z-.63)**2)/.0018-((angle-1.05)**2)/.027);
      const gillT=clamp((angle-.64)/1.48,0,1),end=Math.sin(Math.PI*gillT);
      let slot=0;
      if(z>-.56 && z<.25)for(let g=0;g<4;g++)slot=Math.max(slot,Math.exp(-((z-gillAt(g,gillT))**2)/.0016)*end);
      let boss=0;
      if(cs>.22 && z>-.48)for(const [bz,ba,r,height] of bumps){
        if(Math.abs(z-bz)>r || Math.abs(a-ba)>r*2.8)continue;
        const d=((z-bz)/r)**2+((a-ba)*.39/r)**2;
        if(d<1)boss+=height*(1-d)*(1-d);
      }
      const shoulder=Math.exp(-((z+1.19)**2)/.10)*Math.max(0,cs)*Math.abs(sn);
      const radial=.056*shelf-.043*socket+.017*scute+boss-.084*slot-.032*naris;
      return [sn*(w+radial),cy+h*cs+cs*radial+.026*shelf-.018*socket+.088*shoulder,z];
    }
    const body=[],colors=[];
    for(let j=0;j<=92;j++){
      const z=lerp(stations[0][0],stations.at(-1)[0],j/92),row=[],tints=[];
      for(let i=0;i<=68;i++){
        const a=(i/68-.5)*TAU,p=surface(z,a);
        row.push(p);
        const dried=.89+.13*Math.cos(a)-.28*Math.exp(-((Math.abs(a)-browAt(z)-.26)**2)/.023)*smooth(.0,.26,z);
        tints.push(scale3(hide,dried*(.93+.10*Math.sin(8.9*z+3.2*Math.cos(a)))));
      }
      body.push(row);colors.push(tints);
      yield;
    }
    yield* b.gridRows(body,colors,0);
    function tube(points,col,mat,segs=12){
      const rows=[],colors=[];
      for(let i=0;i<points.length;i++){
        const p=points[i],lo=points[Math.max(0,i-1)],hi=points[Math.min(i+1,points.length-1)];
        const f=norm3([hi[0]-lo[0],hi[1]-lo[1],hi[2]-lo[2]]);
        const t=norm3(cross3(f,Math.abs(f[1])<.9?[0,1,0]:[1,0,0])),u=cross3(t,f);
        const row=[],tints=[];
        for(let j=0;j<=segs;j++){
          const a=j*TAU/segs,cs=Math.cos(a),sn=Math.sin(a);
          row.push([0,1,2].map(k=>p[k]+p[3]*cs*t[k]+(p[4]??p[3])*sn*u[k]));
          tints.push(i===points.length-1 && mat===5 ? [.058,.047,.032] : col);
        }
        rows.push(row);colors.push(tints);
      }
      b.grid(rows,colors,mat);
    }
    for(const side of [-1,1]){
      // The eyeball lies inside a hollow cut directly into the shield. Lower
      // skin folds grow into the cheek, with a thin wet lid above the small iris.
      const eye=[],tints=[];
      const eyeZ=.344;
      for(let j=0;j<=13;j++){
        const r=j/13,row=[],color=[];
        for(let i=0;i<=40;i++){
          const a=TAU*i/40,dz=.120*r*Math.cos(a),da=.153*r*Math.sin(a);
          const z=eyeZ+dz,rim=.018*Math.exp(-((r-.90)**2)/.007);
          const p=[side*(.454-.10*dz-.092*da+.027*(1-r*r)+rim),.231-.432*da-.15*dz,z];
          row.push(p);
          color.push(scale3(hide,.8+.18*Math.cos(a)));
        }
        eye.push(row);tints.push(color);
      }
      b.grid(eye,tints,1,side>0);
      const eyebrow=[];
      for(let j=0;j<=31;j++){
        const t=j/31,end=Math.sin(t*Math.PI),z=-.155+.842*t;
        const robust=Math.pow(end,.65),lobe=.014*Math.sin(31.6*t)*Math.sin(11.*t);
        eyebrow.push([side*(.258+.100*t+.205*robust),.425-.242*t+.13*end+lobe,z,
          .006+.081*robust,.006+.084*robust+lobe]);
      }
      tube(eyebrow,scale3(hide,1.13),0,14);
      // Paired irregular rows of tubercles follow the bony shelf. The base
      // sits inside it so grazing light only catches the little raised crowns.
      for(let j=3;j<29;j++){
        const p=eyebrow[j],t=j/31,outer=.32+.55*rng(),lift=Math.sqrt(1-outer*outer);
        const x=p[0]+side*p[3]*outer,y=p[1]+p[4]*lift-.007,z=p[2];
        const r=.015+.025*rng()*Math.sin(Math.PI*t);
        tube([[x,y-.015,z-.78*r,.001],[x,y-.005,z-.45*r,.80*r,.60*r],
          [x,y,z+.08*r,r,.66*r],[x,y-.004,z+.65*r,.55*r,.46*r],[x,y-.013,z+r,.001]],
          scale3(hide,1.06+.21*rng()),0,8);
      }
      for(let lid=0;lid<2;lid++){
        const ridge=[];
        for(let i=0;i<=22;i++){
          const t=i/22,z=eyeZ-.137+.274*t,end=Math.sin(Math.PI*t);
          ridge.push([side*(.415+.051*end+.008*lid),.220-.069*end-.036*lid-.16*(z-eyeZ),z,.004+.010*end]);
        }
        tube(ridge,scale3(hide,.81-.10*lid),0,8);
      }
      // The red-black branchial tissue sits down inside each cleft. A thick
      // ragged lip shadows the lamellae individually as the neck opens.
      for(let g=0;g<4;g++){
        yield;
        const plate=[],tints=[],throat=[],inside=[];
        for(let j=0;j<=7;j++){
          const q=j/7,row=[],color=[],inner=[],dark=[];
          for(let i=0;i<=43;i++){
            const t=i/43,arch=Math.sin(Math.PI*t),ang=.64+1.48*t,mid=gillAt(g,t);
            const z=mid-.103+.104*q,p=surface(z,side*ang);
            const rim=.11*arch*Math.sin(q*1.85);
            p[0]+=side*rim;p[1]+=.025*rim;p[2]+=.010*arch*Math.sin(t*45+1.4*g);
            row.push(p);
            color.push(scale3(hide,.56+.38*q-.23*Math.exp(-((q-.72)**2)/.018)));
            const under=surface(mid+.006+.092*q,side*ang);
            const rib=.5+.5*Math.cos(74*t+2.9*q+g);
            under[0]+=side*.015*(.28+.72*rib)*arch;
            inner.push(under);dark.push(scale3([.073,.046,.043],.24+.62*rib));
          }
          plate.push(row);tints.push(color);throat.push(inner);inside.push(dark);
        }
        b.grid(throat,inside,3,side<0);b.grid(plate,tints,3,side<0);
      }
      // Submerged elbow, broad wrist and four weight-bearing proximal knuckles.
      // The web sags behind the fingers; the long distal phalanges enter the water separately.
      const sh=[side*.42,-.14,-.83],el=[side*.91,-.23,-1.25],wr=[side*1.15,.045,-.91];
      tube([[...sh,.17],[side*.67,-.14,-1.07,.18],[...el,.14]],hide,2);
      tube([[...el,.14],[side*1.00,-.08,-1.10,.155],[...wr,.115]],hide,4);
      const knuckleHide=scale3(folds,1.35);
      tube([[...wr,.116,.078],[side*1.24,.112,-.92,.225,.103],
        [side*1.37,.138,-.94,.315,.095],[side*1.48,.119,-.96,.265,.060]],knuckleHide,5,18);
      const roots=[],joints=[];
      const digits=[[-.28,-.55,.44,.80],[-.094,-.20,.65,1.], [.11,.115,.61,.92],[.29,.38,.43,.77]];
      for(const [spread,ends,reach,thick] of digits){
        const root=[side*1.35,.127,-.94+spread],knuckle=[side*(1.42+.10*reach),.237*thick,-.98+spread*1.07];
        const saddle=[side*(1.42+.27*reach),.158*thick,-1.00+lerp(spread,ends,.35)];
        const mid=[side*(1.42+.47*reach),.181*thick,-1.02+lerp(spread,ends,.62)];
        const elbow=[side*(1.42+.70*reach),.074*thick,-1.05+lerp(spread,ends,.81)];
        const tip=[side*(1.42+.93*reach),-.058,-1.08+ends];
        tube([[...root,.090*thick,.066*thick],[...knuckle,.100*thick,.086*thick],
          [...saddle,.066*thick,.062*thick],[...mid,.078*thick,.072*thick],
          [...elbow,.049*thick,.050*thick],[...tip,.034*thick,.025*thick],
          [tip[0]+.038*side,tip[1]-.032,tip[2]-.02,.008]],knuckleHide,5,16);
        if(roots.length){
          const last=roots.length-1;
          const notch=[side*(Math.abs(mid[0])-.092),.004,(joints[last][2]+mid[2])*.5];
          b.tri(wr,roots[last],root,hide,5);b.quad(roots[last],joints[last],notch,root,scale3(hide,.72),5);
          b.tri(root,notch,mid,scale3(hide,.71),5);
        }
        roots.push(root);joints.push(mid);
      }
    }
    return b.build();
  },
  update(){
    this.heads.length=this.bodies.length=0;
    this.night=1-smooth(-.115,.035,Sky.sunDir[1]);
    const cx=Globe.dx(devilReef.x-Waves.originX),cz=devilReef.z-Waves.originZ;
    if(!this.night) return;
    const distance=Math.hypot(Cam.pos[0]-cx,Cam.pos[2]-cz);
    let geometry=nearbyScenery.get(devilReef.id);
    if(distance<700 && !geometry)
      geometry=requestScenery(devilReef.id,devilReef.x,devilReef.z,1100,this.modelRows());
    if(distance>320 || !geometry?.mesh) return;
    const t=S.simT;
    for(const [rad,offset,speed,phase,size] of this.tracks){
      const a=offset+t*speed/rad, stroke=t*(1.47+.052*phase)+phase;
      const x=cx+rad*Math.sin(a),z=cz+rad*Math.cos(a);
      const heading=a+Math.PI/2*(speed>0?1:-1);
      const breathPhase=(size>1.4 ? .32 : .52)*t+phase+.29*Math.sin(.24*t+phase);
      const breath=.5+.5*Math.sin(breathPhase);
      const boatSpace=M4.xform(Boat.inv,[x,Boat.y,z]);
      const hullGap=Math.hypot(boatSpace[0],Math.max(0,Math.abs(boatSpace[2])-.35*Boat.ship.length))-.5*Boat.ship.beam;
      const avoid=1-smooth(.55*size,1.38*size+.45,hullGap);
      const surface=this.night*(1-avoid),rest=[0,0],sea=Waves.height(x,z,rest);
      const y=sea+size*(-.34+.31*smooth(.23,.72,breath)-.57*(1-smooth(.01,.32,breath))-1.1*(1-surface));
      const yaw=heading+.040*Math.sin(stroke)+.12*Math.sin(.21*t+phase);
      const toBoat=Math.atan2(Boat.x-x,Boat.z-z);
      const turn=clamp(angWrap(toBoat-yaw),-.32,.32)*smooth(.34,.90,breath)*(1-smooth(16,49,Math.hypot(Boat.x-x,Boat.z-z)));
      const model=M4.trs([x,y,z],yaw,.035*Math.cos(stroke)-.018*breath,.056*Math.sin(stroke));
      for(let j=0;j<12;j++)model[j]*=size;
      if(surface<=.01)continue;
      const waveAt=(lx,lz)=>{
        const p=M4.xform(model,[lx,0,lz]);
        return Waves.height(p[0],p[2])-sea-(p[1]-model[13]);
      };
      const forwardWater=waveAt(.84*Math.sin(turn),.84*Math.cos(turn)-.26);
      const crown=M4.xform(model,[.60*Math.sin(turn),.622+.034*Math.abs(turn),.60*Math.cos(turn)-.26]);
      crown[1]+=forwardWater*smooth(0,.60,.34);
      const crownSea=Waves.height(crown[0],crown[2]);
      if(crown[1]>crownSea+.05)this.heads.push(crown);
      const wake=surface*(.29+.71*smooth(crownSea-.24,crownSea+.33,crown[1]));
      if(wake>.01){
        const arm=[smooth(.22,.81,Math.cos(breathPhase-1.40)),smooth(.12,.74,Math.cos(breathPhase-1.76)),phase<1||phase>4?1:-1];
        const reentry=Math.max(0,Math.sin(breathPhase-2.12))*4*arm[1]*(1-arm[1]);
        // A hand two metres from the cranium can be on the other face of a wave.
        // Keep the intentional dive while following that local water height.
        const handWater=[waveAt(1.02,-.80),waveAt(1.68,-.90),waveAt(-1.02,-.80),waveAt(-1.68,-.90)];
        const spineWater=[waveAt(0,-1.30),forwardWater];
        this.bodies.push({x,z,rest,sea,model,stroke,turn,arm,reentry,wake,handWater,spineWater,size,dx:Math.sin(yaw),dz:Math.cos(yaw)});
      }
    }
  },
  draw(vp,eye,mirrored){
    if(!this.bodies.length || !inView(vp,Globe.dx(devilReef.x-Waves.originX),devilReef.z-Waves.originZ,73,6))return;
    const mesh=nearbyScenery.get(devilReef.id)?.mesh;
    if(!mesh)return;
    const p=PR.reefSkin;
    common(p);setU(p,'uVP',vp);setU(p,'uEye',eye);setU(p,'uAmb',Sky.ambTop);
    setU(p,'uHorizon',Sky.hor);setU(p,'uMoon',Sky.moonDir);setU(p,'uMoonCol',Sky.moonCol);
    setU(p,'uSun',Sky.sunDir);setU(p,'uSunCol',Sky.sunCol);setU(p,'uFog',Sky.fogCol);setU(p,'uFogDensity',Weather.cur.fog);
    for(const animal of this.bodies){
      setU(p,'uModel',animal.model);setU(p,'uSea',[animal.sea,+mirrored]);setU(p,'uStroke',[animal.stroke,animal.turn]);setU(p,'uLiftArm',animal.arm);
      setU(p,'uHandWater',animal.handWater);setU(p,'uSpineWater',animal.spineWater);
      draw(p,mesh,State.opaque,0,mesh.count);
    }
    if(mirrored)return;
    const w=PR.reefWake;Waves.bind(w);setU(w,'uVP',vp);
    setU(w,'uLight',add3(scale3(Sky.ambTop,1.55),scale3(add3(Sky.hor,Sky.moonCol),.83)));
    for(const animal of this.bodies){
      setU(w,'uDirection',[animal.x,animal.z,animal.dx,animal.dz]);setU(w,'uRest',animal.rest);
      setU(w,'uStroke',[animal.stroke,animal.wake]);
      const exposed=smooth(-.11,.18,(animal.model[13]-animal.sea)/animal.size+.19);
      setU(w,'uLength',animal.size);setU(w,'uPalm',[animal.arm[2],animal.reentry,animal.arm[1],exposed]);
      draw(w,wakeMesh,State.blended,0,wakeMesh.count);
    }
  },
};

export { DriftIce, ReefSwimmers };
