// What joins the canoes and rides between them: three beams, a floor of bamboo, and the little the steersman travels with.
import { CylinderGeometry, LatheGeometry, Vector2 } from 'three';
import { TAU, add3, lerp, norm3, scale3 } from '../../core/math.js';
import { vesselMaterial } from '../materials.js';
import { addSpar, agedCord, bamboo, bentPole, chance, grown, lashing, sawn, wander } from './aged-timber.js';
import { drift, dulled, sennit } from './double-canoe-hulls.js';
import { coil } from './ship-gear.js';
import { addGeometry } from './to-mesh.js';

const white=[1,1,1], pith=[.013,.010,.007];
const {agedTimber,reedMat}=vesselMaterial;
export const beams=[-2.90,-.36,2.20];

function crossbeams(mesh,hull,width,beamY) {
  for(const [i,z] of beams.entries()){
    addSpar(mesh,{from:[-width-.47,beamY-.01,z],to:[width+.47,beamY+.024,z-.022],radius:t=>lerp(.128,.108,t)*(1-.10*Math.abs(2*t-1)**6),seed:31000+i*4,sides:13,steps:16,crook:.014,finish:t=>[0,.22+.3*wander(t*7,i),drift(.12+.1*i)]});
    for(const side of [-1,1])for(const edge of [-1,1]){
      const gunwale=side*width+edge*hull.halfBeam(z), x=gunwale-edge*.03, hole=canted=>hull.canoeRim(z)-.13+canted;
      lashing(mesh,{at:[x,beamY,z],along:[1,0,0],radius:.124,turns:5,rope:.015,tint:side*edge*(i-1)>0?dulled:sennit,round:12});
      // Three frapping turns go down through holes in the washstrake and draw beam and canoe together.
      for(let j=-1;j<=1;j++){
        const a=x+j*.052, slack=.008*wander(j*3+i,side+edge), out=gunwale+edge*.030;
        agedCord(mesh,{points:[[out,hole(slack),z-.21+.02*j],[lerp(a,out,.45),beamY-.02,z-.146],[a,beamY+.142,z-.02],[a+.02,beamY+.138,z+.05],[lerp(a,out,.45),beamY-.02,z+.146],[out,hole(-slack),z+.21-.02*j]],radius:.0145,segments:12,sides:5,tint:j?sennit:dulled});
      }
    }
  }
}

function bambooFloor(mesh,beamY) {
  const [aft,,fore]=beams;
  for(let i=0;i<19;i++){
    const x=(i-9)*.133, y=beamY+.174+.009*Math.sin(1.72*i), from=aft-.15+.043*Math.sin(3.1*i), to=fore+.14+.057*Math.cos(i*2.6), seed=31100+i*7;
    const trod=Math.max(0,1-Math.abs(i-11)/8), newer=chance(i*3.7)>.86;
    bentPole(mesh,{points:[[x,y,from],[x+.010*wander(i,2),y+.004*wander(i,5),lerp(from,to,.35)],[x+.012*wander(i,8),y,lerp(from,to,.7)],[x,y,to]],radius:t=>lerp(.0655,.0605,t),seed,history:[0,.10+.3*trod,grown(bamboo,newer?.95:.35+.35*chance(i))],sides:9,spacing:.9,nodes:.31});
    for(const [z,r] of [[from-.001,.043],[to+.001,.040]])addGeometry(mesh,new CylinderGeometry(r,r,.004,9).rotateX(Math.PI/2).translate(x,y,z),pith,0);
  }
  // One long line laces the floor to each beam, over a culm and under the next.
  for(const [k,z] of beams.entries())for(let i=0;i<19;i++){
    const x=(i-9)*.133, y=beamY+.174+.009*Math.sin(1.72*i), lean=i%2?-1:1;
    agedCord(mesh,{points:[[x-.069,y-.03,z-.055*lean],[x-.045,y+.052,z-.032*lean],[x,y+.076,z],[x+.045,y+.052,z+.032*lean],[x+.069,y-.03,z+.055*lean]],radius:.0115,segments:6,sides:5,tint:(i*5+k)%7<2?dulled:sennit});
    if(chance(i*2.3+k)>.35)agedCord(mesh,{points:[[x-.069,y-.03,z+.050*lean],[x,y+.074,z+.016*lean],[x+.069,y-.03,z-.018*lean]],radius:.0115,segments:5,sides:5,tint:sennit});
  }
}

/** A lidded basket and the mat he sleeps on, rolled and tied. */
function stowBasket(hull,cargoY) {
  // The belly is one fair woven skin. The reed shader follows the circumference
  // so the slender wefts keep continuous light as they turn around the basket.
  const basketX=.55, basketZ=.76, straw=[.42,.30,.154];
  const basketSkin=[], bodyUV=[], lid=[], lidUV=[], basketRim=[], bindingUV=[];
  const mouth=.270, rimSteps=56;
  for(let k=0;k<=rimSteps;k++){
    const u=k/rimSteps, a=TAU*u, at=(r,y)=>[basketX+1.05*r*Math.sin(a),cargoY+y,basketZ+.91*r*Math.cos(a)];
    const rows=[], uv=[];
    for(let j=0;j<=15;j++){
      const h=j/15;
      rows.push(at(.192+.120*Math.sin(Math.PI*.78*h),.425*h));
      uv.push([u*1.75,h*.51,-.64]);
    }
    basketSkin.push(rows);bodyUV.push(uv);
    // A split hoop wraps the rim and a second bead under the lid sits into
    // its shoulder. Rounded sections give the edge a narrow, continuous glint.
    const lip=[[.267,.410],[.273,.412],[.276,.417],[.276,.422],[.272,.427],
      [.267,.429],[.266,.432],[.275,.435],[.277,.440],[.275,.446],[mouth,.450]];
    basketRim.push(lip.map(([r,y])=>at(r,y)));
    bindingUV.push(lip.map(([,y])=>[u*1.75,(y-.410)*.7,-.94]));
    const cover=[[mouth,.450],[.266,.453],[.240,.460],[.18,.470],[.08,.479],[.002,.481]];
    const coverRow=cover.map(([r,y])=>at(r,y));
    lid.push(coverRow);lidUV.push(coverRow.map(v=>[v[0]-basketX+.31,v[2]-basketZ+.31,-.42]));
  }
  hull.grid(basketSkin,bodyUV,reedMat,false);
  hull.grid(basketRim,bindingUV,reedMat,false);
  hull.grid(lid,lidUV,reedMat,false);
  // One bent split cane: the broad face curves over the hand, and flares
  // as each end passes through the cover. The two roots emerge from slots.
  const handle=[], handleUV=[];
  for(let i=0;i<=24;i++){
    const t=lerp(-.11,Math.PI+.11,i/24), c=Math.cos(t), s=Math.sin(t);
    const centre=[basketX+.158*c,cargoY+.467+.115*s,basketZ+.026*c];
    const outward=norm3([.115*c,.160*s,.019*c]), side=[-.162,0,.987];
    const width=.011+.004*(1-s), ring=[], uv=[];
    for(let k=0;k<=10;k++){
      const a=TAU*k/10, w=width*Math.cos(a), d=.0055*Math.sin(a);
      ring.push(add3(centre,add3(scale3(side,w),scale3(outward,d))));
      uv.push([.49*i/24,.063*k/10,-.96]);
    }
    handle.push(ring);handleUV.push(uv);
  }
  hull.grid(handle,handleUV,reedMat,false);
  // The rolled mat exposes its spiral at the cut ends. The outside wrap
  // is pinched under its two ties and opens slightly along the free edge.
  const matZ=[.37,.50,.55,.61,.80,1.16,1.22,1.28,1.42];
  const mat=(turn,z)=>{
    const a=TAU*turn-.65, tie=Math.max(0,1-Math.min(Math.abs(z-.55),Math.abs(z-1.22))/.060);
    const r=.032+.030*turn-.013*tie*turn/4;
    return [-.61+r*Math.cos(a),cargoY+.157+.94*r*Math.sin(a),z+.007*Math.sin(3*a+z)];
  };
  for(const [first,last,stations] of [[0,3,[matZ[0],matZ[matZ.length-1]]],[3,4,matZ]]){
    // Only the outer winding needs stations at the cinched ties. Deep in
    // the roll the reeds run straight between the two exposed end cuts.
    const roll=[],rollUV=[];
    for(let i=first*24;i<=last*24;i++){
      const turn=i/24, ring=stations.map(z=>mat(turn,z));
      const previous=roll[roll.length-1];
      roll.push(ring);
      rollUV.push(stations.map(z=>[z-.37,TAU*turn*(.032+.015*turn),.63]));
      if(!previous) continue;
      for(const k of [0,stations.length-1]){
        const a=previous[k],b=ring[k];
        const cut=v=>[-.61+.93*(v[0]+.61),cargoY+.157+.93*(v[1]-cargoY-.157),v[2]];
        hull.quad(a,b,cut(b),cut(a),straw,0);
      }
    }
    hull.grid(roll,rollUV,reedMat,false);
  }
  for(const z of [.55,1.22])lashing(hull,{at:[-.61,cargoY+.157,z],along:[0,.05,1],radius:.136,turns:3,rope:.009,tint:sennit,round:18});
}

/** Two gourds of water, the stone she anchors by, and her line. */
function stores(mesh,floor) {
  for(const [k,[x,z,s]] of [[-1.02,1.62,1],[-.80,1.86,.82]].entries()){
    const rows=[[.001,0],[.075,.004],[.128,.055],[.142,.115],[.120,.185],[.072,.235],[.040,.275],[.034,.330],[.041,.345],[.001,.348]].map(([r,y])=>new Vector2(r*s,y*s));
    addGeometry(mesh,sawn(new LatheGeometry(rows,14),{seed:31500+k*3,grain:'y',coat:0,rub:.55,stock:drift(k?.72:.85)}).translate(x,floor,z),white,agedTimber);
    for(let j=0;j<5;j++){
      const a=j*TAU/5, at=(r,y,b)=>[x+s*r*Math.sin(b),floor+s*y,z+s*r*Math.cos(b)];
      for(const e of [-1,1])agedCord(mesh,{points:[at(.050,.262,a),at(.128,.185,a+e*.32),at(.148,.105,a+e*.63),at(.118,.030,a+e*.95)],radius:.0055,segments:7,sides:4,tint:dulled});
    }
    agedCord(mesh,{points:Array.from({length:9},(_,i)=>{ const a=i*TAU/9; return [x+s*.047*Math.sin(a),floor+s*.268,z+s*.047*Math.cos(a)]; }),radius:.009,segments:16,sides:5,tint:sennit,closed:true});
  }
  const x=.98, z=1.72;
  const stone=new LatheGeometry([[.001,-.165],[.060,-.155],[.104,-.115],[.122,-.050],[.098,-.012],[.098,.012],[.112,.045],[.096,.110],[.055,.148],[.001,.155]].map(([r,h])=>new Vector2(r,h)),13), p=stone.attributes.position;
  for(let i=0;i<p.count;i++){ const k=1+.09*wander(9*p.getX(i)+7*p.getY(i),31); p.setX(i,p.getX(i)*k); p.setZ(i,p.getZ(i)*k*.84); }
  stone.computeVertexNormals();
  addGeometry(mesh,stone.rotateZ(1.42).rotateY(.5).translate(x,floor+.115,z),[.118,.112,.103],0);
  lashing(mesh,{at:[x,floor+.115,z],along:[Math.cos(.5),.12,-Math.sin(.5)],radius:.098,turns:3,rope:.015,tint:dulled,round:12});
  coil(mesh,[.86,floor,1.30],.15,7,.014);
}

/** The oil cup by the steersman's shoulder, in a guard of split cane. Returns the middle of its flame. */
function lamp(mesh,width,beamY) {
  const [x,y,z]=[width-.08,beamY+.62,-2.32];
  addSpar(mesh,{from:[x,beamY+.12,z],to:[x,y-.14,z],radius:t=>lerp(.042,.036,t),seed:31600,sides:9,steps:5,crook:.008,finish:()=>[0,.35,drift(.3)]});
  lashing(mesh,{at:[x,y-.19,z],along:[0,1,0],radius:.038,turns:4,rope:.010,tint:sennit,round:9});
  const cup=rows=>sawn(new LatheGeometry(rows.map(([r,h])=>new Vector2(r,h)),14),{seed:31610,grain:'y',coat:0,rub:.65,stock:drift(.8)}).translate(x,y,z);
  addGeometry(mesh,cup([[.001,-.165],[.060,-.155],[.112,-.115],[.140,-.060],[.128,-.056],[.090,-.075],[.001,-.080]]),white,agedTimber);
  addGeometry(mesh,cup([[.150,.100],[.142,.112],[.105,.135],[.060,.150],[.001,.155]]),white,agedTimber);
  mesh.cyl([x,y-.055,z],[x,y+.085,z],.088,.065,10,[.65,.42,.20],3,true);
  for(let i=0;i<7;i++){
    const a=TAU*i/7, on=(r,h,b=a)=>[x+r*Math.cos(b),y+h,z+r*Math.sin(b)];
    bentPole(mesh,{points:[on(.128,-.075),on(.152,.02,a+.08),on(.138,.108,a+.16)],radius:()=>.0085,seed:31620+i,history:[0,.15,drift(.5)],sides:5,spacing:.09});
  }
  for(const [r,h] of [[.143,-.055],[.153,.025],[.144,.100]])agedCord(mesh,{points:Array.from({length:10},(_,i)=>[x+r*Math.cos(i*TAU/10),y+h,z+r*Math.sin(i*TAU/10)]),radius:.0075,segments:20,sides:4,tint:sennit,closed:true});
  return [x,y,z];
}

/** Beams, floor and stores. Returns the lamp's place. */
export function buildPlatform(mesh,hull,{width,beamY}) {
  crossbeams(mesh,hull,width,beamY);
  bambooFloor(mesh,beamY);
  stowBasket(mesh,beamY+.24);
  stores(mesh,beamY+.236);
  return lamp(mesh,width,beamY);
}
