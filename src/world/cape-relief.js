// The cape above the tide: a tilted block of bedded sandstone. The sea has cut its open
// sides back into cliffs, the landing side has worn down to a hillside, and five gullies
// drain the turf over the edge. Metres in the island's own frame, +X west, +Z north.
import { TAU, clamp, lerp, smooth } from '../core/math.js';
import { ihash, vnJ } from '../core/noise.js';

// The keeper's level ground, from the oil store to the tower.
const yard=(x,z)=>Math.hypot(Math.max(-12-x,x-19,0),Math.max(-19-z,z+3,0));
// From the head of each gully to where it breaks the cliff.
const capeGullies=[
  {line:[[4,12],[13,32],[8,50],[11,72]],depth:4.2,width:5.6},
  {line:[[27,3],[40,13],[62,17]],depth:4.6,width:5.2},
  {line:[[-13,7],[-23,25],[-27,43],[-37,60]],depth:4.4,width:6.2},
  {line:[[-13,-15],[-28,-21],[-47,-17]],depth:3.8,width:4.8},
  {line:[[-3,-31],[-9,-48],[-2,-66],[-5,-82]],depth:3.6,width:5.4},
];
const angle=(a,b)=>Math.abs(((a-b+Math.PI)%TAU+TAU)%TAU-Math.PI);
const arc=(theta,middle,half,soft)=>1-smooth(half,half+soft,angle(theta,middle));

// One value to each block, turning into the next over the last third, which the survey's grid can follow.
export function joint(a,b){
  const i=Math.floor(a),k=Math.floor(b),u=smooth(.62,1,a-i),v=smooth(.62,1,b-k);
  return lerp(lerp(ihash(i,k,607),ihash(i+1,k,607),u),lerp(ihash(i,k+1,607),ihash(i+1,k+1,607),u),v);
}

// How deep the nearest gully has cut here, 0..1 of its depth, deepening towards the sea.
export function gullyCut(x,z,gullies){
  let cut=0;
  for(const {line,depth,width} of gullies)for(let k=1;k<line.length;k++){
    const [ax,az]=line[k-1],[bx,bz]=line[k],u=bx-ax,v=bz-az;
    const t=clamp(((x-ax)*u+(z-az)*v)/(u*u+v*v),0,1),down=(k-1+t)/(line.length-1);
    const half=width*(.45+.75*down),d=Math.hypot(x-ax-t*u,z-az-t*v);
    if(d<half)cut=Math.max(cut,depth*smooth(0,.55,down)*Math.pow(1-d/half,1.25));
  }
  return cut;
}

// Hard beds stand as risers with a narrow tread above. They dip gently to the north-east. island.frag.wgsl
// colours the same planes.
export function bedded(height,x,z,amount){
  const thick=3.1,dip=.085*x-.045*z,level=(height+dip)/thick;
  const k=Math.floor(level),f=level-k,hard=.35+.65*ihash(k,3,619);
  return lerp(height,(k+smooth(.22,.80,f))*thick-dip,amount*hard);
}

// Fallen blocks, half buried and lying against each other: 0 in the gaps, 1 on the largest.
export function stones(x,z){
  const i=Math.floor(x),k=Math.floor(z);
  let top=0;
  for(let m=i-1;m<=i+1;m++)for(let n=k-1;n<=k+1;n++){
    const size=.35+.65*ihash(m,n,641),turn=TAU*ihash(m,n,643),c=Math.cos(turn),s=Math.sin(turn);
    const u=x-m-.2-.6*ihash(m,n,647),v=z-n-.2-.6*ihash(m,n,653);
    const d=Math.max(Math.abs(c*u+s*v),1.35*Math.abs(c*v-s*u))/(.72*size);
    if(d<1)top=Math.max(top,size*Math.min(1,2.6*(1-d))*(1-.3*(c*u+s*v)));
  }
  return top;
}

/** Height of the dry cape. `inset` is metres inland from the charted rim. */
export function capeUpland(x,z,inset){
  const theta=Math.atan2(z,x);
  const landing=arc(theta,-1.0,.44,.42), bay=arc(theta,2.15,1.25,.42);
  const broad=vnJ(x*.055,z*.055,601)-.5, middle=vnJ(x*.13,z*.13,603)-.5;
  const reach=Math.max(0,yard(x,z)+9*broad+5*middle);
  // Joints split the face into blocks; each has fallen back by its own amount.
  const a=(.81*x+.59*z)/5.3+.9*broad,b=(-.59*x+.81*z)/4.2+.7*middle;
  const block=joint(a,b)-.5;
  // The yard stands on a boss of the hardest bed, a step above the turf around it.
  const open=smooth(3,11,reach), boss=smooth(2.5,5.5,reach)*(1-landing);
  const top=19.38+open*(.4-.105*reach+7.5*broad+1.8*middle)-1.5*boss;
  const cut=gullyCut(x+5*middle,z-7*broad,capeGullies);

  const line=4.6+12.5*bay+9*broad+.85*cut, foot=line+3.4*block, wide=3.7+2.2*(vnJ(x*.09,z*.09,617)-.5);
  const t=(inset-foot)/wide, face=t<=0?0:t>=1?1:1-Math.pow(1-t,1.45);
  // Broken rock banks up against the foot of the wall.
  const scree=.8+(1.5+2.2*(middle+.5))*smooth(foot-7,foot+1.5,inset)+.55*cut*smooth(foot-8,foot,inset)*(1-face);
  const crest=clamp(top-5.4+7*broad,6,15);
  const back=smooth(0,1,clamp((inset-line-wide)/21,0,1));
  const cliff=scree+(lerp(crest,top,back)-scree)*face;
  const hill=.7+(top-.7)*(1-Math.pow(1-clamp((inset-1.5)/46,0,1),1.35));
  let h=lerp(cliff,hill,landing)-cut*(1-.6*landing)*smooth(.15,1,face+landing);

  // Beds show in the wall, and again where a harder one crops out through the turf.
  const wall=(1-landing)*smooth(.02,.12,t)*(1-smooth(.75,1.05,t));
  const crop=.75*smooth(.54,.70,vnJ(x*.075+9,z*.075,623))*smooth(8,14,reach);
  h=bedded(h,x,z,Math.max(wall,crop,.45*smooth(.3,2,cut)));
  // Stones lie along the landing shore and under the walls.
  const shore=landing*smooth(1,3,inset)*(1-smooth(6,11,inset+6*middle)), heap=(1-landing)*smooth(foot-9,foot-4,inset)*(1-smooth(-.1,.15,t));
  const strewn=Math.max(shore,heap);
  if(strewn>0)h+=strewn*(.6*stones(x/2.6,z/2.6)-.15);
  return h+1.3*wall*block+.45*open*(vnJ(x*.31,z*.31,629)-.5);
}
