// Pines and spruces for near-trees.js, as branch centre lines like the broadleaf ones of tree-skeletons.js. Whorls follow
// a rule short enough to grow here instead of being stored. Heights are one, and growth in the wind bends towards +x.
// [boles, boughs, branchlets, leafy shoots], each a run of joints {p, r}. A shoot also knows how open it is to the light.
import { TAU, add3, clamp, cross3, lerp, mulberry32, norm3, scale3, smooth } from '../core/math.js';

const pines={
  // Sheltered: a bare bole, some forked high up, under a broad layered head.
  tallPine:{seed:5113,wind:0,crook:.035,girth:.026,crown:.50,boughs:12,reach:.36},
  bentPine:{seed:20771,wind:0,crook:.085,girth:.029,crown:.42,boughs:11,reach:.39},
  // Exposed: short crooked boles, and all the plates carried downwind.
  windPine:{seed:3067,wind:1,crook:.10,girth:.033,crown:.42,boughs:11,reach:.43},
  brokenPine:{seed:9413,wind:1,crook:.13,girth:.036,crown:.34,boughs:10,reach:.46}
};
const spruces={
  spruce:{seed:811,wind:0,reach:.215,skirt:.13,sag:.46},
  oldSpruce:{seed:6337,wind:0,reach:.235,skirt:.20,sag:.62},
  windSpruce:{seed:4457,wind:1,reach:.20,skirt:.16,sag:.40}
};
const coniferNames=[...Object.keys(pines),...Object.keys(spruces)];

const between=(a,b,t)=>a.map((v,i)=>lerp(v,b[i],t));
// The place, girth and heading at a share of the way along a branch.
function along(branch,t) {
  const u=clamp(t,0,1)*(branch.length-1), i=Math.min(branch.length-2,Math.floor(u)), a=branch[i], b=branch[i+1];
  return {p:between(a.p,b.p,u-i),r:lerp(a.r,b.r,u-i),to:norm3(add3(b.p,scale3(a.p,-1)))};
}
const level=v=>norm3([v[0],0,v[2]]);

function growPine({seed,wind,crook,girth,crown,boughs,reach}) {
  const r=mulberry32(seed), levels=[[],[],[],[]], phase=r()*TAU, JOINTS=15;
  // Two slow bends, a kink where a leader was lost, and the last third turned downwind.
  const lost=crown*(.75+.3*r()), kink=TAU*r();
  const at=y=>{
    const bend=crook*Math.sin(Math.PI*Math.min(1,y*1.1)), jog=.55*crook*smooth(lost-.20,lost+.14,y);
    return [bend*Math.cos(phase+2.2*y)+jog*Math.cos(kink)+.10*wind*smooth(.45,1,y),y,bend*Math.sin(phase+2.2*y)+jog*Math.sin(kink)];
  };
  const bole=Array.from({length:JOINTS},(_,i)=>{
    const y=.90*i/(JOINTS-1), from=at(0), p=at(y);
    return {p:[p[0]-from[0],y,p[2]-from[2]],r:girth*(1-.80*(y/.90)**1.25)*(1+.07*(r()-.5))};
  });
  levels[0].push(bole);
  const stand=y=>along(bole,y/.90);
  const bough=(y,a,length,rise,thick,joints=5)=>{
    const from=stand(y), points=[{p:from.p,r:thick}], step=length/(joints-1);
    let heading=a, climb=rise;
    for(let i=1;i<joints;i++){
      heading+=.55*(r()-.5)-.22*wind*Math.sin(heading); climb+=.40*(r()-.5)-.12*i*rise;
      points.push({p:add3(points[i-1].p,[step*Math.cos(heading),step*climb,step*Math.sin(heading)]),r:thick*(1-.72*i/(joints-1))});
    }
    return points;
  };
  // Dead boughs and snapped stubs stay on the bole below the living ones.
  for(let i=0;i<5;i++){
    const y=lerp(.16,crown,(i+r())/5), long=r()<.45;
    levels[1].push(Object.assign(bough(y,phase+2.4*i+r(),long?.10+.12*r():.025+.03*r(),.1-.3*r(),.0065+.003*r(),3),{dead:true}));
  }
  for(let i=0;i<boughs;i++){
    // Two or three come from one year's height, with clear bole and sky to the next.
    const tiers=Math.ceil(boughs/2.4), t=Math.floor(i/2.4)/(tiers-1), y=lerp(crown,.87,t)+.022*(r()-.5), a=phase+i*2.40+.5*(r()-.5);
    // To windward a crown is pruned back; to leeward it streams.
    const favour=1+wind*(.42*Math.cos(a)-.10), length=reach*(1-.52*t*t)*(.72+.5*r())*favour;
    const limb=bough(y,a,length,.16+.30*t+.10*r()-.08*wind,lerp(.0125,.0060,t)*(.8+.4*r()));
    levels[1].push(limb);
    const plate=limb[4].p[1]+.010;
    const arms=4+Math.round(2.4*length/reach);
    for(let j=0;j<=arms;j++){
      const end=j===arms, u=end?.97:lerp(.38,.93,j/(arms-1)), root=along(limb,u), side=(j%2?1:-1)*(.62+.45*r()), out=level(root.to);
      const c=Math.cos(end?0:side), s=Math.sin(end?0:side), run=length*(end?.20:lerp(.42,.24,u))*(.75+.5*r());
      const dir=[c*out[0]-s*out[2],0,s*out[0]+c*out[2]], mid=add3(root.p,add3(scale3(dir,.55*run),[0,.10*run,0]));
      const tip=add3(root.p,scale3(dir,run)); tip[1]=lerp(tip[1]+.16*run,plate,.78);
      const branch=[{p:root.p,r:root.r*.62},{p:mid,r:root.r*.42},{p:tip,r:.0013}];
      levels[2].push(branch);
      // Shoots stand in a plate over the end of the bough: spread wide, and turned up to the light.
      for(let k=0;k<4;k++){
        const v=k===3?1:lerp(.42,.95,k/2.4), foot=along(branch,v), turn=k===3?.3*(r()-.5):(k%2?1:-1)*(.7+.5*r()), head=level(foot.to);
        const cs=Math.cos(turn), sn=Math.sin(turn), l=.034+.022*r();
        const to=add3(foot.p,[l*(cs*head[0]-sn*head[2]),l*(.22+.42*r()),l*(sn*head[0]+cs*head[2])]);
        levels[3].push(Object.assign([{p:foot.p,r:.0016},{p:to,r:.0008}],{light:clamp(.30+.45*v*u+16*(to[1]-plate+.012),.12,1),out:norm3([.55*dir[0],1,.55*dir[2]])}));
      }
    }
  }
  // The leader ends in a tuft of its own over the last tier.
  const top=bole[JOINTS-1].p;
  for(let k=0;k<11;k++){
    const a=k*2.4, out=.012*k, to=add3(top,[out*Math.cos(a),.085-.05*k/11+.02*r(),out*Math.sin(a)]);
    levels[3].push(Object.assign([{p:top,r:.0022},{p:to,r:.0008}],{light:.85,out:norm3([.4*Math.cos(a),1,.4*Math.sin(a)])}));
  }
  return levels;
}

function growSpruce({seed,wind,reach,skirt,sag}) {
  const r=mulberry32(seed), levels=[[],[],[],[]], phase=r()*TAU;
  const at=y=>[.012*Math.sin(5*y+phase)+.05*wind*y*y,y,.010*Math.cos(4*y+phase)-.010*Math.cos(phase)];
  const bole=Array.from({length:9},(_,i)=>({p:add3(at(i/8),[-at(0)[0],0,0]),r:.0165*(1-.95*(i/8)**.92)}));
  levels[0].push(bole);
  let turn=phase;
  for(let y=.055;y<.955;y+=lerp(.047,.030,y)){
    const count=y>.86?4:5+Math.floor(1.6*r()), dying=smooth(skirt+.10,skirt-.03,y+.05*(r()-.5));
    turn+=.63;
    for(let i=0;i<count;i++){
      const a=turn+i*TAU/count+.45*(r()-.5), from=along(bole,y+.012*(r()-.5)), gone=r();
      // The lowest boughs die in the shade of those above. Wind takes the buds of the weather side.
      const dead=gone<dying || wind && Math.cos(a)<-.55 && y>.35 && gone<.45;
      const favour=1+wind*(.34*Math.cos(a)-.06), length=((reach*(1-y)**.86+.012)*(.74+.46*r()))*favour*(dead?.30+.35*r():1);
      const rise=lerp(.02,.95,smooth(.25,1,y)), droop=sag*(1-y*.92), heading=a-.35*wind*Math.sin(a)*y;
      const limb=Array.from({length:5},(_,k)=>{
        const t=k/4, h=length*(rise*t-droop*t*t+.36*droop*t**3.2), b=heading+.10*Math.sin(3*t+9*gone);
        return {p:add3(from.p,[length*t*Math.cos(b),h,length*t*Math.sin(b)]),r:lerp(.0044,.0024,y)*(length/reach*.6+.45)*(1-.80*t)};
      });
      levels[1].push(Object.assign(limb,{dead}));
      if(dead)continue;
      const pairs=Math.max(1,Math.round(5.2*length/reach));
      const shoot=(p,to,light)=>levels[3].push(Object.assign([{p,r:.0014},{p:to,r:.0005}],{light,out:norm3([Math.cos(a),.75,Math.sin(a)])}));
      for(let j=0;j<pairs;j++){
        const t=lerp(.24,.86,pairs>1?j/(pairs-1):.6), root=along(limb,t), out=level(root.to), run=length*lerp(.50,.26,t)*(.75+.5*r());
        for(const side of [-1,1]){
          const c=Math.cos(.80), s=side*Math.sin(.80), hang=.16+.34*droop*r()+.10*j/pairs;
          shoot(root.p,add3(root.p,[run*(c*out[0]-s*out[2]),-run*hang+run*root.to[1]*.6,run*(s*out[0]+c*out[2])]),clamp(.12+.86*t,0,1));
        }
      }
      const root=along(limb,.70), tip=limb[4].p;
      shoot(root.p,add3(tip,scale3(root.to,.12*length)),1);
    }
  }
  const top=along(bole,.93);
  levels[3].push(Object.assign([{p:top.p,r:.0014},{p:add3(top.p,[0,.075,0]),r:.0005}],{light:1,out:[0,1,0]}));
  return levels;
}

const growConifer=name=>pines[name] ? growPine(pines[name]) : growSpruce(spruces[name]);

// Clothe a skeleton. `near` stands within a stone's throw; the other keeps the outline and the masses for the rest of the wood.
function clothe(mesh,levels,name,near) {
  // Even sides: the bark is laid out both ways round from one edge to the edge opposite.
  const pine=name in pines, r=mulberry32(levels[3].length*31+name.length);
  const sides=near?[12,6,4,4]:[6,4,4];
  for(let i=0;i<sides.length;i++)for(const [k,limb] of levels[i].entries()){
    if(!near && (i===2 || limb.dead))continue;
    let points=near || !i ? limb : [limb[0],limb[2],limb[limb.length-1]];
    if(!i){
      // The bole spreads into the ground, and its foot is below it on a slope.
      const {p,r:girth}=limb[0];
      points=[{p:[p[0],-.09,p[2]],r:girth*(pine?1.9:2.1)},{p:[p[0],.010,p[2]],r:girth*(pine?1.42:1.55)},{p:between(p,limb[1].p,.38),r:girth*1.06},...points.slice(1)];
    }
    // Dead wood bleaches.
    mesh.limb(points,sides[i],limb.dead?1.45:.88+.05*i+.16*((k*.618)%1));
  }
  for(const [i,shoot] of levels[3].entries()){
    const {p:from}=shoot[0], {p:to}=shoot[1], span=add3(to,scale3(from,-1)), length=Math.hypot(...span), heading=scale3(span,1/length), {light,out}=shoot;
    if(pine){
      if(!near && i%2)continue;
      // Tufts spring from the end of the shoot and lean every way out of it, the middle one upright.
      const count=near?3:1, turn=r()*TAU;
      for(let j=0;j<count;j++){
        const a=turn+j*TAU/count, axis=norm3(add3(scale3(heading,near?.75:1),[(near?.62:.25)*Math.cos(a),near?.40:.16,(near?.62:.25)*Math.sin(a)]));
        const lit=near?norm3([Math.cos(a+1.1),.9,Math.sin(a+1.1)]):norm3([.8*Math.cos(a),1,.8*Math.sin(a)]), size=near?.38+.13*r():.72+.20*r();
        mesh.sprig(add3(from,scale3(span,near?.35+.3*j:.2)),axis,lit,size,size*(near?.50:.62),out,light,r());
      }
    }else{
      // Flat sprays along the shoot, the outer over the inner, rolled a little to either side of it.
      if(!near && (length<.02 || i%3===1))continue;
      const count=near?2:1, metres=length*(near?5.6:9.4)+(near?.10:.16);
      for(let j=0;j<count;j++){
        const roll=.95*(r()-.5), across=norm3(cross3(heading,[0,1,.02])), lit=add3(scale3(norm3(cross3(across,heading)),Math.cos(roll)),scale3(across,Math.sin(roll)));
        mesh.sprig(add3(from,scale3(span,j*.42)),heading,lit,metres*(j?.82:1),metres*(near?.40:.52),out,clamp(light+.12*(j-.5),.1,1),r());
      }
    }
  }
  return mesh.build();
}

export { clothe, coniferNames, growConifer };
