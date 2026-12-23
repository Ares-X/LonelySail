// The hill behind Setsail: a tilted block of the same bedded sandstone as the cape. Two spurs carry the
// houses, with a gully between them. A crag stands under the summit, and the sea has cut the open sides
// back into cliffs. Metres from the berth, +X west, `d` south of it.
import { clamp, lerp, smooth } from '../core/math.js';
import { vnJ } from '../core/noise.js';
import { bedded, gullyCut, joint, stones } from './cape-relief.js';

// From the island's own centre to the berth.
const centre=195;
// In x and d, from the head of each gully to its mouth.
const gullies=[
  {line:[[9,127],[1,110],[-3,92],[3,77]],depth:2.2,width:11},
  {line:[[-61,170],[-68,150],[-62,128],[-68,106],[-80,90]],depth:5,width:11},
  {line:[[44,170],[56,148],[53,126],[63,104]],depth:4.4,width:10},
  {line:[[-14,216],[-30,234],[-25,256],[-38,276],[-31,300],[-40,336]],depth:7,width:14},
  {line:[[-58,262],[-44,270],[-38,276]],depth:4,width:9},
  {line:[[20,224],[36,240],[37,258],[58,276],[74,306]],depth:6,width:13},
  {line:[[4,268],[22,270],[37,258]],depth:3.4,width:9},
  {line:[[-84,194],[-103,208],[-118,206],[-150,221]],depth:5.5,width:12},
];
const peak=(x,d,a,b,w,l)=>Math.exp(-(((x-a)/w)**2)-((d-b)/l)**2);

/** Where the shore turns back from each end of the quay, in metres south of the berth. */
export const homeBank=x=>55+Math.max(0,Math.abs(x)-60)*(.72+.14*Math.sin(x*.09));

/** Height of the hill before the town was dug into it. */
export function homeHill(x,d){
  const broad=vnJ(x*.021,d*.021,701)-.5, middle=vnJ(x*.062,d*.062,703)-.5;
  // The western slope comes down lower, to the spit.
  const run=d+17*broad+8*middle-10*smooth(48,78,x)*(1-smooth(120,165,d));
  let h=2+5*smooth(70,102,run)+9*smooth(92,142,run)+10*smooth(130,184,run)+8*smooth(186,246,run);
  h+=11*peak(x,d,-54,244,40,33)+7*peak(x,d,38,226,28,25)+7*smooth(60,102,-x)*smooth(76,142,run);
  // Under the summit the hardest bed stands clear of the slope.
  const crag=smooth(-122,-92,x+18*middle)*(1-smooth(-34,-8,x+22*broad));
  h+=5.5*crag*(smooth(203,208.5,run+4*joint(x/7,d/9))-smooth(208,262,run));
  const open=smooth(74,96,d), rough=smooth(14,30,h);
  h-=gullyCut(x+13*middle,d+11*middle+5*broad,gullies)*smooth(3,11,h);
  h+=open*(3.4*middle+(1+rough)*(vnJ(x*.17,d*.17,709)-.5));
  const crop=.8*smooth(.46,.63,vnJ(x*.047+5,d*.047,711))*open;
  return bedded(h,x,centre-d,Math.max(crop,.85*crag*smooth(198,206,run)*(1-smooth(214,226,run))));
}

/** The open coast, where the sea has cut into ground of height `hill`. `inset` is metres inland from the charted rim. */
export function homeCliff(hill,x,d,inset){
  const strand=d-homeBank(x);
  if(inset>52 && strand>12)return hill;
  const z=centre-d, broad=vnJ(x*.031,d*.031,717)-.5, middle=vnJ(x*.11,d*.11,719)-.5;
  const block=joint((.81*x+.59*z)/7.1+.9*broad,(-.59*x+.81*z)/5.6+.7*middle)-.5;
  const line=8+13*broad+4*middle, foot=line+3.6*block, wide=5+3*middle;
  const t=(inset-foot)/wide, face=t<=0?0:t>=1?1:1-Math.pow(1-t,1.4);
  const scree=Math.min(hill,.8+(1.9+2.4*middle)*smooth(foot-7,foot+1.5,inset));
  const crest=Math.min(hill,12+18*broad+9*middle), back=smooth(0,1,clamp((inset-line-wide)/36,0,1));
  const wall=smooth(.02,.12,t)*(1-smooth(.75,1.05,t))*smooth(3,8,crest);
  const h=bedded(scree+(lerp(crest,hill,back)-scree)*face,x,z,wall);
  const heap=smooth(foot-9,foot-4,inset)*(1-smooth(-.1,.15,t));
  // Beside the quay the ground runs down to a stony strand.
  return lerp(Math.min(hill,.12+.09*Math.max(0,strand)),h+1.3*wall*block+heap*(.6*stones(x/2.6,z/2.6)-.15),smooth(1.5,12,strand));
}
