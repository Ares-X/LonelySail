// The two dugouts: each hewn from one trunk, raised with sewn planks and finished with carved ends. No nail in either of them.
import { CylinderGeometry, ExtrudeGeometry, Shape, Vector2 } from 'three';
import { clamp, lerp, smooth } from '../../core/math.js';
import { vesselMaterial } from '../materials.js';
import { addBoard, addSpar, agedCord, bentPole, bleached, chalk, chance, grown, lampblack, lashing, sawn, wander } from './aged-timber.js';
import { bothSides, volute } from './carving.js';
import { layDeck, runPlank } from './planking.js';
import { addGeometry } from './to-mesh.js';

const white=[1,1,1];
const {agedTimber,agedPaint}=vesselMaterial;
/** Breadfruit wood left in the sun until it is the colour of a bone. */
export const drift=newness=>grown(bleached,newness);
/** Sennit: plaited coconut fibre, polished where it is handled and dark where the salt sits in it. */
export const sennit=[.330,.212,.100], dulled=[.205,.140,.078];

const levels=[0,.20,.38,.53,.66,.78,.89,1];
const hewn=[[-.026,0],[0,0],[0,.25],[0,.5],[0,.75],[0,1],[-.026,1]];
const strake=[[-.045,0],[0,0],[.007,.08],[.007,.92],[0,1],[-.045,1]];
const lid=[[-.022,0],[0,0],[0,.5],[0,1],[-.022,1]];

function dugout(mesh,hull,x0,edge,half,name) {
  const fine=z=>smooth(0,.16,hull.halfBeam(z));
  for(let band=0;band<levels.length-1;band++)runPlank(mesh,hewn,{from:-half,to:half-.01,side:edge,seed:30000+name+(edge>0?40:0),spacing:.24,butts:[false,false]},(offset,f,z)=>{
    const s=lerp(levels[band],levels[band+1],f);
    // Adze work: shallow scallops, never the same twice, and none where the next cut meets them.
    const scallop=-.006*Math.abs(wander(z*4.3,band+name))*Math.sin(Math.PI*f), line=.86+.035*wander(z*1.1,name)+.02*wander(z*3.7,name+edge);
    return {point:hull.section(x0,z,s,edge,(offset+scallop)*fine(z)),
      // Soot and breadfruit sap, painted up to the load line and scoured thin along it.
      history:[clamp(smooth(line+.03,line-.05,s)-.30*smooth(.35,.95,wander(z*1.9,name+7))*smooth(.45,.8,s),0,1),.28*smooth(.62,.9,s)*smooth(-.2,.7,wander(z*1.6,name+3)),drift(.10)],across:s};
  });
  const thick=z=>Math.min(1,hull.halfBeam(z)/.10), side=(z,t)=>hull.halfBeam(z)*(.99+.025*t), y=(z,t)=>lerp(hull.deck(z)-.025,hull.canoeRim(z),t);
  for(const row of [0,1]){
    const joint=(row?-.6:1.1)+.35*wander(name,edge);
    for(const [k,[from,to]] of [[-half,joint],[joint,half-.01]].entries()){
      const seed=30200+name+row*26+k*13+(edge>0?52:0), newer=chance(seed*.77)>.80;
      runPlank(mesh,strake,{from,to,side:edge,seed,spacing:.30,butts:[k>0,k<1]},(offset,f,z)=>{
        const t=(row+f)/2;
        return {point:[x0+edge*(side(z,t)+offset*thick(z)),y(z,t),z],
          history:[newer?0:.10,(f===0||f===1?-.55:.30*smooth(.1,.9,wander(z*1.2,seed))),newer?drift(.8):drift(.08+.2*chance(seed))]};
      });
    }
  }
  // A split cane is laid over each seam and the planks are sewn through under it.
  for(const [row,t] of [[0,0],[1,.5]]){
    const at=(z,dt,out)=>[x0+edge*(side(z,t+dt)+out),y(z,t+dt),z], ends=half-.35;
    bentPole(mesh,{points:Array.from({length:15},(_,i)=>at(lerp(-half+.02,ends,i/14),0,.012)),radius:()=>.014,seed:30400+name+row*5+edge,history:[.05,.1,drift(.35)],sides:6,spacing:.5});
    for(let k=0,z=-half+.12+.12*row;z<ends;k++,z+=.245+.03*wander(k,name+row)){
      if(chance(k*1.9+name+edge+row)<.04)continue;
      const lean=.030+.012*wander(k,3);
      agedCord(mesh,{points:[at(z-lean,-.17,-.004),at(z-.3*lean,0,.034),at(z+lean,.17,-.004)],radius:.0085,segments:4,sides:4,tint:chance(k+row*7+name)>.8?sennit:dulled});
    }
  }
  bentPole(mesh,{points:Array.from({length:19},(_,i)=>{ const z=lerp(-half,half-.06,i/18); return [x0+edge*Math.max(0,side(z,1)-.012),y(z,1),z]; }),radius:t=>.031-.006*Math.abs(2*t-1),seed:30500+name+edge,history:[0,.55,drift(.25)],sides:8,spacing:.30});
}

/** A flat carving in the ship's middle plane of a canoe, from an outline of [z, y]. */
function carved(mesh,x0,outline,thick,finish) {
  const shape=new Shape(outline.map(([z,y])=>new Vector2(-z,y)));
  const slab=new ExtrudeGeometry(shape,{depth:thick-.02,bevelSize:.012,bevelOffset:-.012,bevelThickness:.010,bevelSegments:2}).translate(0,0,.01-thick/2);
  addGeometry(mesh,sawn(slab,{grain:'x',...finish}).rotateY(Math.PI/2).translate(x0,0,0),white,agedTimber);
}

function ends(mesh,hull,x0,half,name) {
  const {canoeRim}=hull;
  for(const end of [1,-1]){
    const curve=t=>[end*(half-.4+.92*t-.30*t*t+(end<0?.33*t:0)),canoeRim(half)-.34+t*(end>0?.93:.52)];
    const back=[],face=[], n=11;
    for(let i=0;i<n;i++){
      const t=lerp(-.38,1,i/(n-1)), [z,y]=curve(t), [za,ya]=curve(t+.02), l=Math.hypot(za-z,ya-y), h=lerp(.19,.036,clamp(t,0,1)**.75);
      face.push([z+h*(ya-y)/l*end,y-h*Math.abs(za-z)/l]); back.push([z-h*(ya-y)/l*end,y+h*Math.abs(za-z)/l]);
    }
    carved(mesh,x0,[...back,...face.reverse()],.115,{seed:30600+name+end*4,coat:.05,rub:.28,stock:drift(.2)});
    const [tz,ty]=curve(1);
    if(end>0){
      // The prow ends in a scroll, worn smooth by every hand that has hauled on it.
      const scroll=volute({at:[tz-.03,ty-.03],heading:1.25,hand:-1,length:.62,turns:1.15,tight:.72,steps:13});
      bentPole(mesh,{points:scroll.map(([z,y])=>[x0,y,z]),radius:t=>lerp(.052,.022,t),seed:30640+name,history:[0,.6,drift(.3)],sides:9,spacing:.05});
      for(const e of [-1,1]){
        const z=half-.62, x=x0+e*(hull.halfBeam(z)*1.01+.012), y=lerp(hull.deck(z),canoeRim(z),.42), turn=Math.atan(6*(hull.halfBeam(z+.08)-hull.halfBeam(z-.08)))*e;
        for(const [r,out,paint] of [[.078,0,chalk],[.034,.012,lampblack]])
          addGeometry(mesh,sawn(new CylinderGeometry(r*.9,r,.018,18).rotateZ(-e*Math.PI/2),{seed:30660+name+e,grain:'z',coat:1,rub:.05,stock:grown(paint,.2)}).rotateY(turn).translate(x+e*out,y,z),white,agedPaint);
      }
    }else carved(mesh,x0,[[tz+.05,ty-.07],[tz-.10,ty-.01],[tz-.19,ty+.13],[tz-.22,ty+.30],[tz-.19,ty+.45],[tz-.14,ty+.36],[tz-.06,ty+.20],[tz+.04,ty+.08]],.052,{seed:30670+name,coat:.05,rub:.35,stock:drift(.3)});
    for(const t of [.06,.17,.66]){
      const [z,y]=curve(t), [zb,yb]=curve(t+.03);
      lashing(mesh,{at:[x0,y,z],along:[0,yb-y,zb-z],radius:lerp(.17,.052,clamp(t,0,1)),turns:t>.5?6:4,rope:.012,tint:t>.5?sennit:dulled,round:12});
    }
  }
}

// Behind the load line the trunk is carried on and drawn in to a raised sternpost.
function counter(mesh,hull,x0,half,name) {
  const stern=-half, beam=hull.halfBeam(stern), top=hull.deck(stern), keel=hull.keelAtStation(-.5), rim=hull.canoeRim(stern);
  const at=(edge,t,v,out)=>{
    const below=Math.min(v/.77,1), full=Math.sin(below*Math.PI/2)**.6, y=lerp(keel,top,(1-Math.cos(below*Math.PI/2))**.85)+Math.max(0,(v-.77)/.23)*(rim-top);
    return [x0+edge*Math.max(.003,lerp(beam*full,.018,t)+out),lerp(y,rim+.11+.09*v,t),stern-.58*t];
  };
  const cuts=[0,.24,.5,.77,1];
  for(const edge of [-1,1])for(let k=0;k<4;k++)runPlank(mesh,hewn,{from:stern-.58,to:stern,side:edge,seed:30000+name+(edge>0?40:0),spacing:.12,butts:[false,false]},(offset,f,z)=>{
    const v=lerp(cuts[k],cuts[k+1],f), t=(stern-z)/.58;
    return {point:at(edge,t,v,offset*(1-t)),history:[smooth(.74,.66,v+.16*t),.15,drift(.12)],across:v};
  });
  runPlank(mesh,lid,{from:stern-.56,to:stern+.02,side:1,seed:30700+name,spacing:.14,butts:[false,false]},(offset,f,z)=>{
    const t=clamp((stern-z)/.58,0,1);
    return {point:[x0+(1-2*f)*lerp(beam,.018,t),rim+.20*t+offset,z],history:[0,.30,drift(.2)]};
  });
}

function inside(mesh,hull,x0,name) {
  layDeck(mesh,{from:-3.98,to:3.62,beam:z=>hull.halfBeam(z)*.84,level:hull.deckSurface,lanes:3,seed:30800+name,spacing:.5,wood:drift,newer:drift(.8),centre:x0,walked:()=>.35});
  for(const z of [-3.42,2.72])addBoard(mesh,[x0-hull.halfBeam(z)*.96,hull.canoeRim(z)-.12,z-.10],[x0+hull.halfBeam(z)*.96,hull.canoeRim(z)-.080,z+.10],{seed:30850+name+Math.round(z),grain:'x',coat:0,rub:.55,stock:drift(.3),bevel:.012});
  // Half a coconut for bailing, left where it was last used.
  const z=2.95;
  addSpar(mesh,{from:[x0-.08,hull.deckSurface(z)+.01,z],to:[x0-.08,hull.deckSurface(z)+.075,z],radius:t=>lerp(.040,.070,t),seed:30870+name,sides:12,steps:3,crook:0,finish:t=>[.85-.5*t,.25,drift(.4)]});
}

/** Both canoes, `offset` metres to either side of the middle line. */
export function buildCanoes(mesh,hull,{length,hullOffset}) {
  const half=length/2;
  bothSides(mesh,(part,side)=>{
    const name=side>0?0:120;
    for(const edge of [-1,1])dugout(part,hull,hullOffset,edge,half,name);
    counter(part,hull,hullOffset,half,name); ends(part,hull,hullOffset,half,name); inside(part,hull,hullOffset,name);
  });
}
