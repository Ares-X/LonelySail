// Working hands, grown over their bones: knuckles, sinews on the back, the web of the thumb and broad short nails.
import { add3, clamp, dot3, lerp, mix3, norm3, scale3, smooth } from '../../core/math.js';
import { vesselMaterial } from '../materials.js';
import { blend, bone, layField, meshField, mottle, strut } from './sculpt.js';

const minus=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
// Little finger last. Radius at the root and the length of each segment, in metres.
const fingers=[{r:.0112,long:[.044,.027,.021]},{r:.0114,long:[.047,.030,.022]},{r:.0108,long:[.043,.028,.022]},{r:.0096,long:[.035,.022,.019]}];

/** Bones, field and colour of a hand from its joints: heel of the palm, wrist, four finger chains and the thumb. back(p) is the way the back of the hand faces. */
function* buildHand(mesh,{heel,wrist,chains,thumb,back,look,keepOut}) {
  const palm=[], sinew=[], digits=[...chains,thumb].map((joints,k)=>{
    const r=k===4?.0134:fingers[k].r;
    return joints.slice(1).map((b,i)=>strut(joints[i],b,r*[1.06,.97,.90][i],r*[.99,.92,.76][i]));
  });
  const knuckles=[...chains,thumb].map((joints,k)=>joints.slice(0,3).map((p,i)=>[p,(k===4?.0134:fingers[k].r)*[1.20,1.15,1.04][i]*(look.age?1.03:.98)-(i?0:.002)]));
  const reach=[...chains,thumb].map(joints=>{ const mid=mix3(joints[0],joints[3],.5); return [mid,Math.max(...joints.map(p=>Math.hypot(...minus(p,mid))))+.017]; });
  for(const [k,[root]] of chains.entries()){
    const from=add3(heel,scale3(minus(root,heel),.05)), lift=scale3(back(root),.0028);
    palm.push(strut(from,add3(root,scale3(back(root),-.0045)),.0203,fingers[k].r*1.18+.0012));
    sinew.push(strut(add3(mix3(heel,root,.35),scale3(back(root),.0164)),add3(root,lift),.0036,.0052));
  }
  // Veins stand up between the sinews of an old hand.
  if(look.age)for(const [a,b,along] of [[0,1,.30],[1,2,.22],[2,3,.34]]){
    const top=(p,out)=>add3(p,scale3(back(p),out)), near=top(mix3(heel,mix3(chains[a][0],chains[b][0],.2),along),.0178), mid=top(mix3(heel,mix3(chains[a][0],chains[b][0],.75),.62),.0128);
    sinew.push(strut(near,mid,.0024),strut(mid,top(mix3(chains[a][0],chains[b][0],.45),.0050),.0024,.0016));
  }
  palm.push(strut(heel,thumb[0],.0200,.0160),strut(mix3(heel,thumb[0],.4),mix3(thumb[1],chains[0][0],.25),.0170,.0125));
  const arm=strut(heel,wrist,.0225,.0280);
  const middle=mix3(heel,chains[1][0],.45), round=Math.max(...[...palm,arm].flatMap(b=>[0,1].map(t=>Math.hypot(b[0]+t*b[3]-middle[0],b[1]+t*b[4]-middle[1],b[2]+t*b[5]-middle[2])+b[7]+t*b[8])))+.006;
  const field=(x,y,z)=>{
    // Out along the fingers the palm is only something far off.
    let body=Math.sqrt((x-middle[0])**2+(y-middle[1])**2+(z-middle[2])**2)-round;
    if(body<.030){
      body=Infinity;
      for(const b of palm)body=blend(body,bone(x,y,z,b),.014);
      body=blend(body,bone(x,y,z,arm),.020);
      // Nothing below stands more than a few millimetres off the palm, so far from it there is no skin to find.
      if(body<.016)for(const b of sinew)body=blend(body,bone(x,y,z,b),.004);
    }
    let d=body;
    for(const [k,chain] of digits.entries()){
      const [mid,far]=reach[k], web=k===4?.012:.008, off=Math.sqrt((x-mid[0])**2+(y-mid[1])**2+(z-mid[2])**2)-far;
      if(off>Math.min(body+web,.020)){ d=Math.min(d,off); continue; }
      let one=Infinity;
      for(const b of chain)one=blend(one,bone(x,y,z,b),.004);
      for(const [p,r] of knuckles[k])one=blend(one,Math.sqrt((x-p[0])**2+(y-p[1])**2+(z-p[2])**2)-r,.006);
      // Neighbouring fingers touch in a soft crease; on the palm there is nothing to fill.
      const joined=blend(body,one,web);
      d=blend(d,joined,.0002+.0030*smooth(0,.004,body-joined));
    }
    return keepOut?Math.max(d,-keepOut(x,y,z)-.004):d;
  };
  const all=[...palm,arm,...digits.flat()], ends=all.flatMap(s=>[[s[0],s[1],s[2]],[s[0]+s[3],s[1]+s[4],s[2]+s[5]]]);
  const lo=[0,1,2].map(d=>Math.min(...ends.map(p=>p[d]))-.034), hi=[0,1,2].map(d=>Math.max(...ends.map(p=>p[d]))+.034);
  const skin=look.age?[look.skin[0]*.86,look.skin[1]*.80,look.skin[2]*.74]:look.skin, nail=mix3(skin,[.50,.36,.27],look.age?.34:.45), rub=[.50,.20,.12];
  const shade=(p,n)=>{
    let near=Infinity,along=0,joint=null;
    for(const chain of digits)for(const [i,b] of chain.entries()){
      const gap=bone(...p,b);
      if(gap>=near)continue;
      near=gap; joint=b;
      along=i+clamp(((p[0]-b[0])*b[3]+(p[1]-b[1])*b[4]+(p[2]-b[2])*b[5])*b[6],0,1.25);
    }
    const outward=back(p), facing=dot3(n,outward), tipward=norm3([joint[3],joint[4],joint[5]]);
    let colour=scale3(skin,.80+.34*mottle(p[0]*90,p[1]*90,p[2]*90));
    if(near<.006){
      // Skin creases across the back of each joint, and the red it takes from salt and cold.
      const crease=Math.max(...[1,2].map(j=>Math.exp(-(((along-j)/.085)**2))));
      colour=mix3(colour,rub,.40*crease+.12*smooth(1.6,2.8,along));
      colour=scale3(colour,1-.42*crease*smooth(.1,.7,facing)*(.5+.5*Math.cos((along%1)*46)));
      const cross=Math.abs(dot3(n,norm3([outward[1]*tipward[2]-outward[2]*tipward[1],outward[2]*tipward[0]-outward[0]*tipward[2],outward[0]*tipward[1]-outward[1]*tipward[0]])));
      const bed=smooth(2.34,2.46,along)*(1-smooth(2.98,3.10,along))*(1-smooth(.50,.66,cross))*smooth(.35,.6,facing);
      const rim=Math.max(smooth(2.26,2.38,along)*(1-smooth(2.42,2.52,along)),smooth(.50,.6,cross)*(1-smooth(.68,.8,cross))*smooth(2.3,2.45,along))*smooth(.3,.6,facing);
      colour=mix3(scale3(colour,1-.34*rim),nail,bed);
    }else if(look.age){
      const spot=smooth(.70,.80,mottle(p[0]*150+7,p[1]*150,p[2]*150))*smooth(.2,.7,facing);
      colour=mix3(colour,[.20,.095,.050],.42*spot);
      const vein=smooth(.80,.97,1-Math.abs(2*mottle(p[0]*62+3,p[1]*62,p[2]*40)-1))*smooth(.3,.8,facing);
      colour=mix3(colour,[.24,.17,.15],.28*vein);
    }
    // Dirt stays where the fingers meet.
    return scale3(colour,1-.36*smooth(.3,-.6,facing));
  };
  yield* layField(mesh,yield* meshField(field,lo,hi,look.near?.0039:.0066),shade,vesselMaterial.skin);
}

/**
 * A hand closed on a round bar. The bar runs along w; the back of the hand faces +v, the fingers go over towards +u and
 * the forefinger lies at +w. With u, v, w right-handed it is a left hand. wrist is in the same frame. Like restHand, it goes in short steps.
 */
export function* closeHand(mesh,{radius,wrist,look}) {
  const ring=(angle,r,w)=>[Math.sin(angle)*r,Math.cos(angle)*r,w];
  const lean=wrist[2]<-.07?-.014:0, heel=mix3(wrist,[0,radius+.024,lean],.26);
  const chains=fingers.map(({r,long},i)=>{
    const w=.032-.0215*i+lean, lie=radius+r+.0005;
    let angle=.52+.05*i;
    const joints=[ring(angle,lie+.007,w)];
    // The segments go round as far as their length lets them, so a thin rope is held in a fist.
    for(const [k,step] of long.entries()){ angle+=2*Math.asin(Math.min(.85,step/(2*(lie+[.0055,.003,.001][k])))); joints.push(ring(angle,lie+[.0045,.0018,-.0005][k],w+.004*(k+1)*(1-i*.45))); }
    return joints;
  });
  const lie=radius+.0128, reach=Math.min(2.2,.052/lie);
  const thumb=[ring(-.62,lie+.010,lerp(heel[2],.030,.40)),ring(-.62-.40*reach,lie+.003,.026+lean),ring(-.62-.80*reach,lie+.001,.040+lean),ring(-.62-1.18*reach,lie-.001,.047+lean)];
  const back=p=>{ const l=Math.hypot(p[0],p[1])||1; return [p[0]/l,p[1]/l,0]; };
  yield* buildHand(mesh,{heel,wrist,chains,thumb,back,look,keepOut:(x,y)=>Math.hypot(x,y)-radius});
}

/** An open right hand, lying on whatever is under it. ground(x,y,z) is the distance to that. */
export function* restHand(mesh,{wrist,knuckle,ground,look}) {
  const settle=(p,r)=>{
    let q=p;
    for(let i=0;i<3;i++){
      const h=.002, d=ground(...q)-r, g=norm3([0,1,2].map(k=>{ const a=[...q],b=[...q]; a[k]+=h; b[k]-=h; return ground(...a)-ground(...b); }));
      q=add3(q,scale3(g,-d));
    }
    return q;
  };
  const heel=mix3(wrist,knuckle,.24);
  const chains=fingers.map(({r,long},i)=>{
    const root=settle(add3(knuckle,[(1.5-i)*.0215,0,-.007*Math.abs(i-1)]),r+.014);
    const fan=(1.4-i)*.13, joints=[root]; let way=norm3([fan,-.12,1]), p=root;
    for(const [k,step] of long.entries()){
      const q=settle(add3(p,scale3(way,step)),r+[.0085,.002,.0005][k]); way=norm3(add3(minus(q,p),[0,-.012,0])); joints.push(q); p=q;
    }
    return joints;
  });
  const start=add3(heel,[.026,-.004,.014]);
  let p=start; const thumb=[start];
  for(const [k,step] of [.040,.030,.023].entries()){ p=settle(add3(p,scale3(norm3([.62-.16*k,-.10,.82]),step)),.0135+[.004,.001,0][k]); thumb.push(p); }
  const back=q=>{ const h=.003; return norm3([ground(q[0]+h,q[1],q[2])-ground(q[0]-h,q[1],q[2]),ground(q[0],q[1]+h,q[2])-ground(q[0],q[1]-h,q[2]),ground(q[0],q[1],q[2]+h)-ground(q[0],q[1],q[2]-h)]); };
  yield* buildHand(mesh,{heel,wrist,chains,thumb,back,look});
}

/** The axes of a hand closed on a bar, from the bar's direction and the way the back of the hand faces, and frame(), which reads a point along them. */
export function handFrame(centre,bar,knuckles,mirrored) {
  const w=norm3(bar), v=norm3(add3(knuckles,scale3(w,-dot3(knuckles,w))));
  const u=scale3([v[1]*w[2]-v[2]*w[1],v[2]*w[0]-v[0]*w[2],v[0]*w[1]-v[1]*w[0]],mirrored?-1:1);
  return {centre,axes:[u,v,w],frame:([a,b,c])=>[0,1,2].map(i=>centre[i]+u[i]*a+v[i]*b+w[i]*c)};
}
