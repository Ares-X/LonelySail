import { TAU, lerp, smooth } from '../../core/math.js';
import { MeshGeometry } from '../mesh-geometry.js';
import { addPennant } from '../hull-geometry.js';
import { measureCanvas } from '../sail-plan.js';
import { addBoard, addSpar, agedCord, bamboo, bentPole, chance, grown, lashing, wander } from './aged-timber.js';
import { oiled } from './junk-hull.js';

const manila=[.140,.108,.066], tarred=[.030,.026,.020], rag=[.150,.062,.040];
const rows=6, across=24;

/**
 * One fully battened lugsail and its mast. deck is the planking at the mast, sheet where its sheets are belayed.
 * Battens fan out toward the peaked yard; only the matting between them bellies in the wind.
 */
export function rigJunkMast(hull,{z,base,scale,color,deck,sheet}) {
  const cloth=new MeshGeometry(), mastTop=base+5.53*scale, seed=Math.round(6000+z*40);
  addBoard(hull,[-.19,deck-.024,z-.21],[.19,deck+.14,z+.21],{seed:seed+1,grain:'z',coat:.4,rub:.1,stock:oiled(.2),bevel:.014});
  // The parrels have rubbed the mast bright wherever the battens lie against it.
  addSpar(hull,{from:[0,deck,z],to:[0,mastTop,z],radius:t=>lerp(.106,.051,t)*scale,seed:seed+2,sides:16,steps:22,crook:.012*scale,finish:t=>{
    const y=deck+t*(mastTop-deck), row=(y-base)/(3.65*scale)*rows, near=Math.exp(-(((row-Math.round(row))*3.2)**2));
    return [.42-.3*t,(row>-.3&&row<rows+.3?.55*near:0)-.4*smooth(.03,0,t),oiled(.18)];
  }});
  // Rope wooldings hold the old shakes shut.
  for(const [y,turns] of [[deck+.21,6],[deck+.62,5],[base-.22*scale,6],[mastTop-.30*scale,5]]){
    const t=(y-deck)/(mastTop-deck);
    lashing(hull,{at:[0,y,z],along:[0,1,0],radius:lerp(.106,.051,t)*scale+.002,turns,rope:.013*scale,tint:tarred,round:10});
  }
  const width=t=>3.16+.58*Math.sin(t*Math.PI)-1.01*t*t;
  const luff=t=>.30-.27*t;
  const rise=t=>.11+1.68*Math.pow(t,1.47);
  const point=(u,t)=>{
    const camber=Math.sin(u*Math.PI), between=Math.abs(Math.sin(t*rows*Math.PI));
    return [scale*(.115+.052*camber+.095*camber*between),
      base+scale*(3.65*t+rise(t)*u-.048*camber),
      scale*(luff(t)-width(t)*u+.068*between*u*u*u)];
  };
  // A bay stretches where the wind has always leaned on it, and the leech has frayed back between the battens.
  const worn=(u,j)=>{
    const t=j/(rows*4), bay=Math.floor(Math.min(t,.999)*rows), free=Math.abs(Math.sin(t*rows*Math.PI));
    const [x,y,back]=point(u,t), slack=scale*free*Math.sin(u*Math.PI);
    return [x+slack*.030*wander(u*3.1+bay*5,seed), y-slack*.028*(1+wander(u*2.3+bay*3,seed+1)),
      back+scale*free*(.075*smooth(.9,1,u)*Math.max(0,wander(j*1.37,seed+2))-.030*smooth(.1,0,u)*Math.max(0,wander(j*1.13,seed+3)))];
  };
  const points=[], uv=[], cut=new MeshGeometry();
  for(let i=0;i<=across;i++){
    const u=i/across;
    points[i]=[]; uv[i]=[];
    for(let j=0;j<=rows*4;j++){
      points[i].push(worn(u,j)); uv[i].push([u,j/(rows*4),0]);
    }
  }
  // Wind acts on the sail as it was cut. Its age is only in the drawing.
  const panel=(...corners)=>{
    const share=corners.map(([i,j])=>uv[i][j]);
    cloth.tri(...corners.map(([i,j])=>points[i][j]),share,1);
    cut.tri(...share.map(([u,t])=>point(u,t)),share,1);
  };
  for(let i=0;i<across;i++)for(let j=0;j<4*rows;j++){
    panel([i,j],[i+1,j],[i+1,j+1]); panel([i,j],[i+1,j+1],[i,j+1]);
  }
  // Whatever is tied to a batten rises, falls and tilts with it. The rest of the sail follows its own height.
  const held=[], onBatten=(row,build)=>{ const first=cloth.count; build(); for(let i=first;i<cloth.count;i++)held[i]=row; };
  for(let j=0;j<=rows;j++){
    const t=j/rows, girth=(j===0||j===rows?.056:.040)*scale;
    onBatten(t,()=>{
      bentPole(cloth,{points:[-.026,.12,.3,.5,.7,.88,1.023].map(u=>point(u,t)),radius:u=>girth*(1-.24*u),seed:seed+20+j*9,
        history:[0,.05+.2*chance(seed+j),grown(bamboo,j===2||j===5?.75:.12*chance(seed+j*3))],nodes:.31,sides:9});
      // Marline ties through the matting. A few have been replaced with whatever line was about.
      for(let k=0;k<7;k++){
        const u=.07+.143*k+.012*wander(k*2.3,seed+j), [x,y,at]=point(u,t), r=girth*(1-.24*u);
        lashing(cloth,{at:[x,y,at],along:[0,.4,-1],radius:r*1.02,turns:2,rope:.0085*scale,tint:k===(j*4)%7?rag:manila,sides:4,round:8});
      }
      const lash=point(luff(t)/width(t),t), r=.115*scale*(1-.45*t);
      agedCord(cloth,{points:[[lash[0]+.03,lash[1],lash[2]-.05],[-.2*r,lash[1]+.01,-1.15*r],[-1.15*r,lash[1]+.02,0],[-.2*r,lash[1],1.15*r],[lash[0]+.03,lash[1]-.01,lash[2]+.05]],
        radius:.015*scale,segments:14,sides:5,tint:manila});
    });
    if(j<rows)for(const u of [0,1])
      agedCord(cloth,{points:[0,1,2,3,4].map(k=>worn(u,4*j+k)),radius:.015*scale,segments:8,sides:5,tint:manila});
  }
  // Halyard belayed at the mast partners, with the spare line coiled beside it.
  const pin=[.21,deck+.45,z+.28];
  hull.stay([.03,mastTop-.11,z],pin,.018,.018,6,manila,7);
  addSpar(hull,{from:[.21,deck+.02,z+.22],to:pin,radius:()=>.029,seed:seed+4,sides:8,steps:2,finish:()=>[.2,.45,oiled(.3)]});
  lashing(hull,{at:[.21,deck+.35,z+.267],along:[0,.33,.05],radius:.032,turns:5,rope:.016,tint:manila});
  agedCord(hull,{points:Array.from({length:49},(_,i)=>{
    const turn=i/14, a=TAU*turn, r=.135+.018*wander(turn*1.9,seed)-.018*(turn%2);
    return [.36+.8*r*Math.cos(a),deck+.018+.017*Math.floor(turn)+.006*wander(turn*3,seed+1),z+.45+1.2*r*Math.sin(a)];
  }),radius:.0135,segments:64,sides:5,tint:manila});
  addPennant(hull,z,mastTop,.37*scale,.105*scale,rag,.28);

  // A batten keeps its diameter and length as it lowers. Bind its centre height and rake once, to avoid deriving
  // sail coordinates every frame.
  const data=new Float32Array(cloth.count*2);
  const height=(row,u)=>base+scale*(3.65*row+rise(row)*u-.048*Math.sin(u*Math.PI));
  for(let i=0;i<cloth.count;i++){
    const y=cloth.p[i*3+1], localZ=cloth.p[i*3+2]/scale;
    let t=cloth.c[i*3+1], centre=y;
    if(held[i]!==undefined){ t=held[i]; centre=height(t,(luff(t)-localZ)/width(t)); }
    else if(cloth.m[i]!==1){
      let nearest=Infinity;
      for(let j=0;j<=rows;j++){
        const row=j/rows, off=Math.abs(height(row,(luff(row)-localZ)/width(row))-y);
        if(off<nearest){ nearest=off; t=row; }
      }
    }
    data[2*i]=centre; data[2*i+1]=rise(t)/width(t);
  }
  cloth.battens=data;
  // The middle and end battens share a sheet through a common euphroe.
  const sheetRows=[0,.5,1], rake=t=>rise(t)/width(t);
  const sheetLeads=[{spars:sheetRows.map(t=>point(1.012,t)),battenRakes:sheetRows.map(rake),deck:sheet},
    {spars:[point(.43,1)],battenRakes:[rake(1)],deck:[0,mastTop-.065,z]}];
  return {mesh:cloth,z,footY:base,rig:'main',color,sheetLeads,plan:measureCanvas(false,cut)};
}
