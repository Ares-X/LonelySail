// The needles: three basalt stacks on one low shelf. The heights are the grounding surface
// the keel feels; the mesh drawn over them follows each wall instead of a plan grid.
import { TAU, clamp, smooth } from '../core/math.js';
import { ihash, vnJ } from '../core/noise.js';

// Three remnants of the same basalt dyke. The weathered end is a stepped
// stump, the middle still carries a fractured headwall, and the seaward end
// has worn down to a narrow, leaning fin. Heights are shared with the keel.
const needleSpires = [[-35,27,55,1.10],[4,-9,70,1.20],[33,-43,44,.90]];
function spireHeight(k,lx,lz){
  const [cx,cz,rise,scale]=needleSpires[k], x=(lx-cx)/scale, z=(lz-cz)/scale;
  if(Math.abs(x)>32 || Math.abs(z)>33)return 0;
  const u=.82*x+.57*z, v=-.57*x+.82*z;
  const seam=.57*Math.sin(.24*u+.14*v+k)+.34*Math.sin(.48*v-.09*u);
  let top;
  if(k===0){
    // A broad, tilted table broke away on one side, leaving two benches
    // at different heights and a small notch in the back of the cap.
    const rim=Math.max(Math.abs(u+.18*v)/19.2,Math.abs(v-.17*u)/12.2,
      (u+.73*v)/21.,(-u-.62*v)/20.);
    const bed=smooth(0,.32,1-rim)*(.34+.045*Math.sin(u*.14));
    const back=Math.max(Math.abs(u+2.3+.16*v)/15.8,Math.abs(v-.60+.09*u)/12.5);
    const scarp=smooth(-.035,.19,1-back+.043*seam);
    const cap=.598+.072*Math.sin(.105*u+.54)+.034*Math.sin(.21*v+.14*u);
    const missing=.164*(1-smooth(1.9,5.7,Math.abs(u+5.6+.31*v)))*smooth(-1.3,4.,v);
    top=Math.max(bed,scarp*(cap-missing));
  }else if(k===1){
    // The tall headwall cleaves along the bedding. A slanting knife edge
    // climbs above its attached, truncated column on the sheltered flank.
    const flank=Math.max(Math.abs(u+1.5+.22*v)/15.8,Math.abs(v+.10*u)/9.1);
    const back=.57*smooth(-.10,.47,1-flank+.025*seam);
    const wall=Math.max((u-1.8)/11.4,-(u-1.8)/8.3,(v+.16*u)/5.8,-(v+.16*u)/6.5);
    const rib=smooth(-.055,.235,1-wall+.045*seam);
    const crest=.92+.078*Math.sin(.20*u+.65)-.091*smooth(.6,4.6,v+.32*u);
    const nick=.072*(1-smooth(.6,2.8,Math.abs(z-1.3+.10*x)))*(.75+.25*smooth(-6.,6.,x));
    top=Math.max(back,Math.min(1.01,rib*(crest-nick)));
  }else{
    // The last fin retains one resistant, off-centre tooth. Its oblique
    // dip runs out into a long low apron on the opposite side.
    const bed=Math.max((u+1.4)/19.5,-(u+1.4)/16.,Math.abs(v-.22*u)/9.4);
    const apron=Math.pow(Math.max(0,1-bed),.62)*(.49-.013*u);
    const toothEdge=Math.max((u-2.8)/13.,-(u-2.8)/7.8,Math.abs(v-.30*u-.9)/4.7);
    const tooth=Math.pow(Math.max(0,1-toothEdge+.026*seam),.68);
    const lip=.83+.15*smooth(-3.,5.,u)-.10*smooth(.0,3.8,Math.abs(v-1.));
    top=Math.max(apron,Math.min(tooth,lip));
  }
  return rise*Math.max(0,top);
}
const jointedFoot=(lx,lz)=>.85+.74*Math.abs(Math.sin(.17*lx+.085*lz))+.59*Math.sin(.23*lz-.11*lx);
function needleHeight(lx,lz,edge) {
  let summit=0;
  for(let k=0;k<needleSpires.length;k++)summit=Math.max(summit,spireHeight(k,lx,lz));
  return smooth(0,.17,edge)*(jointedFoot(lx,lz)+summit)-.30;
}

// Bearings are drawn out along each remnant's long axis: [centre x, centre z, axis u, axis v, half length : half width].
const spireAxes=[[-35,27,.82,.57,1.4],[5.8,-7.8,.82,.57,1.5],[34.9,-39.4,.72,.70,2.1]];
// Rays and rows per stack, then sectors and rings of the shelf.
const rockLevels=[[132,72,176,[50,20,3]],[68,34,72,[18,9,2]],[30,15,40,[8,5,2]]];

// Basalt parts along two joint sets and broken beds. Every block has worn back by its own
// amount, so the wall steps at joints and ledges. Distances in metres along the local normal.
const wallJoints=[[8.6,13,1.15,3],[3.3,4.6,.62,19]], shelfJoints=[[13,2.2,1.5,29],[5.6,1.6,.9,37]];
function fractured(x,y,z,joints){
  let worn=0;
  for(const [span,bed,depth,salt] of joints){
    const bend=1.3*vnJ(x/11+salt,z/11+y/23,41+salt)+.7*vnJ(x/5-y/9,z/5+salt,53+salt);
    const a=(.88*x+.47*z)/span+bend, b=(-.43*x+.90*z)/span+.8*bend+.6;
    const column=ihash(Math.floor(a),Math.floor(b),salt);
    const c=y/bed+.10*a-.07*b+.9*column+.45*bend;
    const block=ihash(Math.floor(a)+31*Math.floor(c),Math.floor(b)-17*Math.floor(c),salt+7);
    const open=Math.min(Math.abs(a-Math.round(a)),Math.abs(b-Math.round(b)))*span;
    worn+=depth*(.55*block+.35*column+.38*(1-smooth(.1,.75,open))-.45);
  }
  return worn;
}

function* needleRockTriangles(I,shape,level){
  const [rays,rows,sectors,rings]=rockLevels[level], walls=wallJoints.slice(0,level?1:2);
  const count=needleSpires.length*rays*rows+sectors*(rings[0]+rings[1]+rings[2]+1);
  const positions=new Float32Array(count*3), normals=new Float32Array(count*3), indices=[];
  const edgeAt=(x,z)=>1-Math.hypot(x,z)/(I.R*shape(I,Math.atan2(z,x)));
  let at=0;
  const grid=(first,wide,deep)=>{
    for(let row=0;row<deep-1;row++)for(let j=0;j<wide;j++){
      const a=first+row*wide+j,b=first+row*wide+(j+1)%wide,c=a+wide,d=b+wide;
      indices.push(a,c,b,b,c,d);
    }
  };
  for(let k=0;k<needleSpires.length;k++){
    const [cx,cz,ux,uz,stretch]=spireAxes[k], first=at;
    for(let j=0;j<rays;j++){
      yield;
      const a=j/rays*TAU, p=stretch*Math.cos(a), q=Math.sin(a), l=Math.hypot(p,q);
      const dx=(p*ux-q*uz)/l, dz=(p*uz+q*ux)/l;
      // Walk the wall outward to where the shelf begins, then space the rows evenly along it.
      const step=.16, line=[];
      let end=0;
      for(let i=0;i<=256;i++){
        const x=cx+dx*i*step,z=cz+dz*i*step,own=spireHeight(k,x,z);
        line.push(smooth(0,.17,edgeAt(x,z))*(jointedFoot(x,z)+own)-.30);
        if(own>0)end=i+1;
      }
      line[end]-=.6;
      const along=[0];
      for(let i=1;i<=end;i++)along.push(along[i-1]+Math.hypot(step,line[i]-line[i-1]));
      for(let row=0,i=1;row<rows;row++){
        const s=along[end]*row/(rows-1);
        while(i<end && along[i]<s)i++;
        const t=clamp((s-along[i-1])/(along[i]-along[i-1]),0,1), r=(i-1+t)*step, v=first+row*rays+j;
        positions.set([cx+dx*r,line[i-1]+(line[i]-line[i-1])*t,cz+dz*r],3*v);
      }
    }
    grid(first,rays,rows);
    at+=rays*rows;
  }
  const shelf=at, rho=[];
  for(let i=0;i<=rings[0];i++)rho.push(.8*i/rings[0]);
  for(let i=1;i<=rings[1];i++)rho.push(.8+.36*i/rings[1]);
  for(let i=1;i<=rings[2];i++)rho.push(1.16+.42*i/rings[2]);
  for(const r of rho){
    yield;
    for(let j=0;j<sectors;j++,at++){
      const a=j/sectors*TAU, d=r*I.R*shape(I,a), x=d*Math.cos(a), z=d*Math.sin(a);
      positions.set([x,r<1?smooth(0,.17,1-r)*jointedFoot(x,z)-.30:-(r-1)*I.R*.18-.30,z],3*at);
    }
  }
  grid(shelf,sectors,rho.length);
  yield* faceNormals(positions,normals,indices);
  // Break the walls back along those normals. The foot keeps its line at the water.
  for(let i=0;i<count;i++){
    if((i&127)===0)yield;
    const o=3*i,x=positions[o],y=positions[o+1],z=positions[o+2];
    const worn=i<shelf?fractured(x,y,z,walls)*smooth(-.1,1.6,y):fractured(x,y,z,shelfJoints)*smooth(-.1,1.1,y);
    positions[o]-=worn*normals[o]; positions[o+1]-=worn*normals[o+1]*(i<shelf?.7:1); positions[o+2]-=worn*normals[o+2];
  }
  yield* faceNormals(positions,normals.fill(0),indices);
  return {positions,normals,indices:new Uint16Array(indices)};
}
// Area-weighted vertex normals. The island grids wind clockwise seen from above.
function* faceNormals(p,n,indices){
  for(let i=0;i<indices.length;i+=3){
    if(i%1536===0)yield;
    const a=3*indices[i],b=3*indices[i+1],c=3*indices[i+2];
    const ux=p[b]-p[a],uy=p[b+1]-p[a+1],uz=p[b+2]-p[a+2],vx=p[c]-p[a],vy=p[c+1]-p[a+1],vz=p[c+2]-p[a+2];
    const x=vy*uz-vz*uy,y=vz*ux-vx*uz,z=vx*uy-vy*ux;
    for(const o of [a,b,c]){n[o]+=x;n[o+1]+=y;n[o+2]+=z;}
  }
  for(let o=0;o<n.length;o+=3){
    const l=Math.hypot(n[o],n[o+1],n[o+2]) || 1;
    n[o]/=l; n[o+1]/=l; n[o+2]/=l;
  }
}

export { needleHeight, needleRockTriangles, needleSpires };
