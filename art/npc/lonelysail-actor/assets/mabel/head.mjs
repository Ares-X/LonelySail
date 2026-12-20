import path from 'node:path';
import {createRequire} from 'node:module';
// Original provisional study. Mabel's wide angular lower jaw, high cheek and
// banded knot are not derived from either Maud's vertices or rendered pixels.
const cuts=[
 [-55,.9,1.8,2,-.5],[-53,12,9,15,-.5],[-49,21,17,22,-.52],[-43,28,22,28,-.22],[-36,32,27,30,.35],
 [-26,33.8,28.5,31.4,.32],[-15,34,30,31.1,.25],[-6,34,32.3,32.2,.15],
 [3,34.3,31.8,31.4,.11],[11,34,30.6,28.9,.05],[19,33.0,29,26.7,-.15],
 [27,30.5,27.5,22.7,-.27],[34,27.0,26.1,18.65,-.38],[41,20.2,24.9,13.0,-.48],
 [46,11.2,22.0,7.5,-.63],[49,1.4,17.0,2.2,-.7]
];
const cl=t=>Math.min(1,Math.max(0,t));
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*cl(t));
const sm=(t,a,b)=>{const s=cl((t-a)/(b-a));return s*s*(3-2*s);};
const g=(x,y,w,h)=>Math.exp(-((x/w)**2+(y/h)**2));
function section(y){
 y=Math.min(49,Math.max(-55,y));const i=cuts.findIndex(r=>r[0]>=y),a=cuts[Math.max(0,i-1)],b=cuts[i];
 return a.slice(1).map((x,j)=>x+(b[j+1]-x)*(y-a[0])/(b[0]-a[0]||1));
}
function surface(y,phi){
 const [rx,front,back,off]=section(y),c=Math.cos(phi),si=Math.sin(phi),f=Math.max(c,0);
 const temp=g(c+.078,y-5,.147,7.5),rim=g(c+.080,y-4.18,.057,5.3),bowl=g(c+.053,y-7.93,.038,3.3);
 const asym=.66*Math.sin(1.3*phi+.5)+.28*Math.cos(2.43*phi-.3);
 const root=-24.6+43*(1-f)+4.2*asym+2.6*g(phi+.81,0,.31,1)-18.7*temp+2.37*g(phi-.44,0,.39,1);
 const scalp=1-sm(y,root-1,root+1.63),sweep=phi+.026*y+.27*Math.cos(2.09*phi+.054*y);
 const wave=.44+.25*Math.sin(sweep*14.3+.68*Math.sin(phi*4-y*.1))+.104*Math.cos(sweep*24+.061*y);
 const cluster=.48+.36*Math.sin(sweep*7-.08*y)+.15*Math.cos(sweep*11+.04*y);
 const volume=(.87+1.03*wave+1.15*cluster+1.32*g(phi+.42,y+30,.34,9.6))*scalp*sm(y,-55,-49);
 const x=off+(rx+3.41*temp+1.26*rim-1.10*bowl+volume)*si,ax=Math.abs(x);
 const eye=-2.76*g(ax-15.7,y-.06,7.50,5.68)+1.60*g(ax-15.0,y+6.4,8.65,3.3)
  +.64*g(ax-15.4,y-2.61,7.6,1.23)-.47*g(ax-16.2,y-4.37,8.2,1.46);
 const nose=3.79*g(x-.41,y+2.9,4.53,11.6)+8.14*g(x-1.07,y-10.33,5.1,6.37)
  +2.62*g(x-5.84,y-14.1,2.74,2.54)+2.13*g(x+5.31,y-13.8,2.76,2.56)
  -.82*g(ax-5.43,y-16.31,1.80,1.17)+.72*g(ax-5.45,y-12.71,2.16,1.91);
 const cheek=4.21*g(ax-22.3,y-8.96,7.76,5.80)-1.36*g(ax-17.9,y-19.28,6.2,4.8)
  +1.57*g(ax-22.4,y-24.1,6.66,4.95)-1.05*g(ax-11.4-.35*(y-20),y-22.5,1.99,5.3);
 const z=c*(c>0?front:back)+c*volume+f*(eye+nose+cheek+1.71*g(x+.84,y-35.9,10.4,6.13)
  +1.09*g(x+.54,y-27.1,10.4,2.79)-.87*g(x+.40,y-30.77,10.14,.96));
 return {x,z,c,f,temp,rim,bowl,scalp,root,sweep,wave,cluster};
}
function vertex(y,phi){
 const out=surface(y,phi),l=surface(y,phi-.015),r=surface(y,phi+.015),a=surface(y-.63,phi),b=surface(y+.63,phi);
 const {x,z,c,f,temp,rim,bowl,scalp,root,sweep,wave,cluster}=out;
 const dx=r.x-l.x,dz=r.z-l.z,n=[-dz,(dz*(b.x-a.x)-dx*(b.z-a.z))/1.26,dx],nn=Math.hypot(...n)||1,ax=Math.abs(x);
 let rgb=mix([125,87,75],[205,156,117],.58+.27*f+.08*Math.sin(phi+.65));
 rgb=mix(rgb,[176,108,91],.39*f*g(ax-24.7,y-12.6,7.5,7.08));
 rgb=mix(rgb,[216,160,122],.49*f*g(ax-22.9,y-7.8,8.2,2.7));
 rgb=mix(rgb,[123,84,74],.47*f*g(ax-17.2,y-.93,8.8,6.6));
 rgb=mix(rgb,[163,100,83],.43*f*g(ax-19.2,y-23,6.33,6.08));
 rgb=mix(rgb,[122,85,80],f*.35*g(ax-22.4,y-9.8,4.8,1.38));
 rgb=mix(rgb,[149,92,81],.38*f*g(ax-12.3-.26*(y-22),y-24.5,2.01,5.33));
 rgb=mix(rgb,[114,77,67],.61*f*g(ax-5.48,y-16.13,1.67,1.14));
 rgb=mix(rgb,[201,151,115],.35*f*g(ax-6.58,y-13.63,2.19,1.25));
 rgb=mix(rgb,[211,163,128],.40*f*g(x-1.4,y-9.43,3.28,6.68));
 for(const i of [-1,1]){
  const u=x-i*15.1,v=y-.03+i*u*.078,q=1-(u/6.74)**2-(v/1.77)**2,mask=sm(f,.57,.86),s1=x=>1-.42*sm(Math.abs(x),3.4,8.3);
  rgb=mix(rgb,[49,37,35],.95*mask*sm(q,-.23,.45));
  rgb=mix(rgb,[167,151,126],.93*mask*sm(q,.10,.65));
  rgb=mix(rgb,[79,57,42],mask*g(u-i*.7,v,2.3,1.54));
  rgb=mix(rgb,[34,27,25],mask*g(u-i*.7,v,1.15,1.10));
  rgb=mix(rgb,[214,196,160],.60*mask*g(u-.74,v+.58,.6,.46));
  rgb=mix(rgb,[91,66,57],.79*f*g(u+i*.84,y+7.32+i*u*.066,7.4,.93));
  rgb=mix(rgb,[158,102,86],.44*f*g(u+i*.51,y-4.7+i*u*.057,7.6,1.09));
  rgb=mix(rgb,[113,79,73],.43*f*g(u+.1,y+.56+i*u*.062,7.38,.61)*s1(u));
  rgb=mix(rgb,[203,153,119],.38*f*g(u+.2,y-2.18+i*u*.061,6.9,.74)*s1(u));
  rgb=mix(rgb,[202,145,109],.33*f*g(u+i*.19,y-6.65,6.74,1.65));
  rgb=mix(rgb,[132,87,76],.45*f*g(i*u-6,y-5.1-(i*u-5)*.253,5.8,.82));
 }
 rgb=mix(rgb,[166,98,87],.72*f*g(x-.51,y-28.45,9.6,1.96));
 rgb=mix(rgb,[94,53,49],.86*f*g(x-.62,y-28.75+.007*(x-.62)**2,10.73,.68));
 rgb=mix(rgb,[200,138,111],.55*f*g(x-.47,y-31.56,7.83,1.10));
 rgb=mix(rgb,[133,80,69],.44*f*g(x-.58,y-34.56,7.3,1.68));
 rgb=mix(rgb,[180,123,98],.39*rim+.26*temp);
 rgb=mix(rgb,[108,73,65],.50*bowl);
 const silver=(.11+.19*wave+.11*cluster+.52*g(Math.abs(phi)-1.07,y-root-.9,.56,7.9)+.28*g(sweep-.75,y+28,.17,13)+.36*g(sweep+.31,y+40,.22,10));
 const glint=.48+.32*Math.sin(34*sweep+.14*y+.72*Math.sin(phi*7))+.14*Math.cos(48*sweep-.173*y);
 const hair=mix(mix([39,33,33],[107,84,75],.23*cluster+.46*glint),[157,141,117],silver);
 rgb=mix(rgb,hair,scalp);
 return [x,z,rgb,n.map(v=>v/nn)];
}
export function mabelHead(root){
 const req=createRequire(path.join(root,'package.json'));
 const {pack,unpack}=req('./art/npc/lonelysail-actor/assets/amos/film/mesh.cjs');
 const P=[],V=[],N=[],seen=new Map(),count=[],ring=120;
 const add=(x,y,z,rgb,n)=>{
  const c=rgb.map(x=>2*Math.round(Math.max(0,Math.min(254,x))/2)),k=c.join(',');
  if(!seen.has(k)){seen.set(k,P.length/3);P.push(...c);}
  V.push(Math.round(x*64),Math.round(y*64),Math.round(z*64),seen.get(k));N.push(...n.map(x=>Math.round(127+126*Math.max(-1,Math.min(1,x)))));
 };
 for(let y=-55;y<=49;y++){
  count.push([ring,61,0]);
  for(let i=0;i<ring;i++){
   const [x,z,c,n]=vertex(y,2*Math.PI*i/ring-Math.PI/2);add(x,y,z,c,n);
  }
 }
 // Low bound knot, real rear silhouette, not a painted cyan cap.
 for(let j=0;j<=26;j++){
  const t=(j-13)/13,y=-16+j*1.51,r=Math.sqrt(Math.max(.001,1-t*t));
  count.push([48,25,j===0?1:0]);
  for(let i=0;i<48;i++){
   const a=2*Math.PI*i/48-Math.PI/2,s=Math.sin(a),c=Math.cos(a),strand=.48+.32*Math.cos(10.4*a-.28*y)+.13*Math.sin(a*19+y*.3);
   const cloth=g(y-3,c,.98,2.0);
   add(5.1+13.9*s*r,y,-30.7+13.7*c*r,mix(mix([46,37,36],[128,103,88],strand),[122,73,67],cloth*.8),[s*r,t,c*r]);
  }
 }
 const [g1,g2]=pack(V,count);if(!unpack(g1,g2,count).every((x,i)=>x===V[i]))throw Error('Mabel packed mesh changed');
 return {vertices:V.length/4,triangles:count.reduce((sum,r,i)=>sum+(i&&!r[2]?r[0]+count[i-1][0]:0),0),
  model:{count,palette:Buffer.from(P).toString('base64'),positions:Buffer.from(g1).toString('base64'),colors:Buffer.from(g2).toString('base64'),normals:Buffer.from(N).toString('base64')}};
}
