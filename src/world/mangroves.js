// The stilts of a mangrove: each leaves the bole in an arch and comes down steeply into the bed, wherever that is.
// They run on under the lowest water, so every state of the tide finds them. The marks the tide leaves on them are
// drawn by height above the sea (stiltRoot in boat.frag.wgsl).
import { TAU, add3, clamp, cross3, lerp, norm3, scale3 } from '../core/math.js';
import { coastMaterial } from '../shaders/vessels.js';

// `points` are {p, r}: a joint and its radius in metres.
function limb(B,points,sides,pale) {
  let last, run=0;
  for(let i=0;i<points.length;i++){
    const {p,r}=points[i], a=points[Math.max(0,i-1)].p, b=points[Math.min(points.length-1,i+1)].p;
    const axis=norm3(add3(b,scale3(a,-1))), across=norm3(cross3(axis,Math.abs(axis[1])<.9?[0,1,0]:[1,0,0])), up=cross3(axis,across), ring=[];
    if(i)run+=Math.hypot(...add3(p,scale3(a,-1)));
    for(let j=0;j<=sides;j++){
      const t=j*TAU/sides, n=add3(scale3(across,Math.cos(t)),scale3(up,Math.sin(t)));
      ring.push({p:add3(p,scale3(n,r)),n,c:[Math.abs(2*j/sides-1)*Math.PI*points[0].r,run,pale*(points[i].shade??1)]});
    }
    if(last)for(let j=0;j<sides;j++)for(const [u,v,w] of [[last[j],ring[j],last[j+1]],[last[j+1],ring[j],ring[j+1]]])
      B.tri(u.p,v.p,w.p,[u.c,v.c,w.c],coastMaterial.stiltRoot,[u.n,v.n,w.n]);
    last=ring;
  }
}

// From `from` on the bole out to a foot `reach` metres away. `lift` is how far the arch rises before it falls.
function arch(r,from,bearing,reach,lift,girth,bedAt,parts) {
  const bend=(r()-.5)*.9, sway=(r()-.5)*.16*reach, x=from[0]+reach*Math.cos(bearing+.35*bend), z=from[2]+reach*Math.sin(bearing+.35*bend);
  const bed=bedAt(x,z), foot=bed+.13, steep=1.9+1.5*r(), points=[];
  for(let i=0;i<=parts;i++){
    const t=i/parts, out=Math.sin(t*Math.PI/2)**(.80+.25*bend), a=bearing+.35*bend*t, aside=sway*Math.sin(t*Math.PI);
    points.push({p:[from[0]+reach*out*Math.cos(a)-aside*Math.sin(a),
      lerp(from[1],foot,t**steep)+lift*4*t*(1-t)*(1-t),from[2]+reach*out*Math.sin(a)+aside*Math.cos(a)],
    // Thick where it leaves the bole, slender in the arch and stouter again where it takes the ground.
    r:girth*(1-.62*t+.30*t**4)});
  }
  // It swells and darkens where it takes the sand, and runs on under it.
  const {r:slender}=points[parts];
  points[parts].shade=.72;
  points.push({p:[x,bed-.03,z],r:1.4*slender+.004,shade:.30},{p:[x,bed-.6,z],r:slender,shade:.30});
  return points;
}

// `boleAt(y)` is the middle of the bole y metres above its foot. `wet` runs from 0 on dry ground to 1 in the tide.
function* stilts(B,r,{height,wet,ground,boleAt,bedAt}) {
  const count=Math.round(lerp(1.8*r(),clamp(2.5+.95*height,5,10)+3.5*r(),wet)), first=r()*TAU, crown=height*lerp(.09,.31+.15*r(),wet), pale=.8+.35*r();
  for(let i=0;i<count;i++){
    // The oldest are lowest and thickest; later ones start higher and stride farther.
    const age=(i+r())/count, y=crown*lerp(.35,1.12,age), bearing=first+i*2.4+.8*(r()-.5);
    const reach=height*lerp(.07,.19,wet)*lerp(.7,1.9,age)*(.65+.7*r()), girth=clamp(height*.0125*lerp(1.25,.55,age)*(.6+.8*r()),.022,.19);
    const points=arch(r,boleAt(y),bearing,reach,.16*y*r(),girth,bedAt,wet>.3?6:3);
    limb(B,points,girth>.09?5:girth>.045?4:3,pale*(.9+.25*r()));
    yield;
    // Some fork again on the way down.
    for(let fork=r()<.55*wet?1+(r()<.35):0;fork>0;fork--){
      const at=points[Math.min(2+Math.floor(3*r()),points.length-4)];
      limb(B,arch(r,at.p,bearing+(r()<.5?-1:1)*(.5+.8*r()),reach*(.25+.45*r()),.05*y,at.r*(.55+.25*r()),bedAt,4),3,pale);
    }
  }
  // Young roots still on their way down from the boughs, thin as rope.
  for(let i=Math.floor(3.4*wet*r());i>0;i--){
    const y=height*(.40+.12*r()), a=r()*TAU, out=height*(.06+.09*r()), [x,,z]=boleAt(y), tip=Math.max(.5+1.2*r(),height*.1);
    limb(B,[0,.4,1].map(t=>({p:[x+out*Math.cos(a)*(.75+.25*t),ground+lerp(y,tip,t),z+out*Math.sin(a)*(.75+.25*t)],r:.022*(1-.45*t)})),3,pale*.85);
  }
}

export { stilts };
