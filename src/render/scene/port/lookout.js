// The old lookout over the harbour: a round dry-stone tower with its western side down, and the mast beside it.
import {lookout as site} from '../../../world/home-farms.js';
import {ground} from '../../../world/port-shores.js';
import {dark,hemp} from './fittings.js';

const at=(x,z)=>ground('home',x,z);
const {x,z}=site,radius=3.1,course=.52,round=15;
const mast=[x+7,z+2];

export function lookout(K,g) {
  const base=at(x,z)-.6;
  for(let c=0;c<17;c++)for(let i=0;i<round;i++) {
    const a=(i+(c%2)*.5)/round*Math.PI*2,standing=12-6.4*Math.cos(a-.45)-K.rand(0,1.6);
    // The doorway looks north to the harbour.
    if(c>standing || Math.abs(a-1.55)<.2&&c<5)continue;
    const r=radius-c*.045;
    K.box(g,'rock',[0x8b8372,0x736c5f,0x9a917e][i%3],x+r*Math.cos(a),base+c*course+.26,z+r*Math.sin(a),.78,.5,1.36,
      [K.rand(-.03,.03),-a+K.rand(-.05,.05),K.rand(-.03,.03)],K.rand(.6,1.05)).userData.slab=true;
  }
  for(let i=0;i<34;i++) {
    const a=K.rand(-.7,1.6),r=K.rand(3.6,8),u=x+r*Math.cos(a),v=z+r*Math.sin(a);
    K.box(g,'rock',0x7d7667,u,at(u,v)+.1,v,K.rand(.4,.9),K.rand(.3,.5),K.rand(.5,1),[K.rand(-.6,.6),K.rand(0,3),K.rand(-.6,.6)],K.rand(.6,1)).userData.slab=true;
  }
  const [u,v]=mast,y=at(u,v);
  K.beam(g,dark,[u,y-.5,v],[u+.5,y+9.4,v+.2],.26,.24);
  // A gaff to hoist signals on, and the iron basket for a night fire.
  K.beam(g,dark,[u+.35,y+6.3,v+.15],[u+3.5,y+9.1,v+.2],.13,.12);
  K.rope(g,hemp,[[u+.48,y+9.2,v+.2],[u+2,y+8.95,v+.2],[u+3.4,y+9,v+.2]],.02,8);
  K.rope(g,hemp,[[u+3.45,y+9.05,v+.2],[u+3.4,y+8.7,v+.2],[u+3.45,y+8.25,v+.2]],.018,6);
  for(const [h,r] of [[7.55,.24],[7.85,.33],[8.15,.36]])K.hoop(g,'iron',0x3d342e,u+3.45,y+h,v+.2,r,.035,[Math.PI/2,0,0],10);
  for(let i=0;i<6;i++)K.beam(g,0x3d342e,[u+3.45+.23*Math.cos(i*1.047),y+7.5,v+.2+.23*Math.sin(i*1.047)],[u+3.45+.36*Math.cos(i*1.047),y+8.2,v+.2+.36*Math.sin(i*1.047)],.03,.03,'iron');
  for(const [a,b] of [[-3,3],[4,2],[1,-4]])
    K.rope(g,hemp,[[u+.4,y+8.3,v+.2],[u+a*.6,y+4,v+b*.6],[u+a,at(u+a,v+b),v+b]],.025,10);
}

/** The same outline for the town seen from out at sea. */
export function lookoutSilhouette({box,post}) {
  const y=at(x,z)-.6,[u,v]=mast,foot=at(u,v);
  post(0x565146,x,y+1.7,z,6.6,3.4,6.6);
  box(0x565146,x-1,y+4.4,z-.2,4.2,2.2,5.2);
  box(0x565146,x-1.8,y+7,z-.4,2.5,3.2,3.8,.06);
  box(0x3a302a,u+.25,foot+4.5,v+.1,.26,9.8,.25,-.05);
  box(0x3a302a,u+1.9,foot+7.7,v+.15,4.2,.14,.14,.73);
  box(0x3a302a,u+3.45,foot+7.85,v+.2,.6,.65,.6);
}
