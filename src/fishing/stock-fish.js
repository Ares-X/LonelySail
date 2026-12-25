import { TAU, add3, clamp, lerp, mix3, scale3, smooth } from '../core/math.js';
import { fishBuild } from './fish-builds.js';

/* One lofted body for every fish without a model of its own. Lengths are fractions of the
   recorded length, nose at +z. The head forward of z=.26 stays rigid in the swimming stroke. */
const profiles={
  silver:[[-.345,.12,.15],[-.29,.18,.20],[-.21,.44,.47],[-.09,.78,.82],[.055,1,.99],[.18,1,1],[.285,.88,.84],[.375,.67,.60],[.435,.46,.385],[.475,.28,.205],[.495,.06,.045]],
  mahi:[[-.345,.12,.15],[-.29,.18,.20],[-.21,.44,.47],[-.09,.78,.82],[.055,1,.99],[.18,1,1],[.285,.90,.97],[.375,.80,.87],[.435,.68,.72],[.465,.52,.55],[.484,.33,.35],[.492,.19,.20],[.495,.03,.03]],
  ribbon:[[-.47,.03,.045],[-.38,.15,.23],[-.26,.34,.43],[-.12,.69,.71],[.055,1,.99],[.18,1,1],[.285,.86,.84],[.375,.63,.61],[.438,.41,.42],[.478,.25,.22],[.495,.045,.055]],
  gurnard:[[-.345,.12,.15],[-.29,.18,.20],[-.21,.44,.47],[-.09,.78,.82],[.055,1,.99],[.18,1,1],[.285,.94,.86],[.375,.84,.69],[.438,.68,.47],[.478,.47,.27],[.495,.09,.06]],
  deep:[[-.345,.13,.16],[-.29,.20,.22],[-.21,.46,.49],[-.09,.80,.83],[.055,1,.99],[.18,1,1],[.285,.91,.87],[.375,.76,.69],[.438,.55,.46],[.478,.33,.245],[.495,.07,.05]],
  // Deep and thin with a short face.
  disc:[[-.345,.13,.12],[-.29,.19,.17],[-.21,.42,.45],[-.09,.78,.88],[.055,1,1],[.18,1,.95],[.285,.88,.77],[.375,.66,.54],[.435,.45,.35],[.475,.28,.20],[.495,.06,.05]],
  // A steep forehead over a heavy shoulder.
  steep:[[-.345,.13,.10],[-.29,.17,.15],[-.21,.40,.42],[-.09,.76,.80],[.055,1,.97],[.18,1,1],[.285,.90,.94],[.375,.74,.76],[.435,.54,.52],[.475,.34,.29],[.495,.07,.06]],
  // Mostly head, then a long taper.
  tadpole:[[-.345,.14,.24],[-.29,.21,.32],[-.21,.34,.48],[-.09,.56,.70],[.055,.80,.89],[.18,.97,1],[.285,1,.97],[.375,.90,.84],[.438,.72,.62],[.478,.48,.36],[.495,.10,.08]]
};

/* Height of a fin from its front edge to its back one, how far its rays lean, and how deep the skin sags
   between their tips. Spines stand proud of the web, soft rays round off behind. */
const lobe=(front=.16,tail=.62)=>t=>smooth(0,front,t)*(1-.80*smooth(tail*.4,1,t));
const finKinds={
  spiny:{high:t=>smooth(-.04,.20,t)*(1-.42*smooth(.3,1,t)),rake:.42,sag:.36},
  web:{high:t=>smooth(-.04,.20,t)*(1-.42*smooth(.3,1,t)),rake:.42},
  soft:{high:lobe(.22,.9),rake:.65},
  lobe:{high:lobe(.3)},
  peak:{high:t=>smooth(0,.30,t)*(1-.92*smooth(.28,1,t)),rake:.7},
  falcate:{high:t=>smooth(0,.13,t)*(.20+.80*(1-smooth(.08,.48,t)))*(1-.5*smooth(.9,1,t)),rake:.80,sag:.08},
  blade:{high:t=>smooth(0,.35,t)*(1-.95*smooth(.3,1,t)),rake:1},
  crest:{high:t=>smooth(0,.10,t)*(1-.86*smooth(.05,.95,t)),rake:.55,sag:.16},
  low:{high:t=>smooth(0,.07,t)*(1-.24*t)*(1-.8*smooth(.90,1,t)),rake:.5,sag:.16},
  round:{high:t=>smooth(-.25,.45,t)*(1-.62*smooth(.72,1,t)),rake:.75,sag:.08},
  // A long membrane on fine swept rays, from nape to tail.
  mane:{high:t=>(.716+.284*(1-t))*smooth(0,.07,t)*(1-smooth(.80,1,t)),rake:.55,sag:.06},
  ribbon:{high:t=>(.588+.412*(1-t))*smooth(0,.07,t)*(1-smooth(.86,1,t)),rake:.6},
  bill:{high:t=>(.79*Math.exp(-5.2*t)+.21)*smooth(0,.07,t)*(1-smooth(.86,1,t)),rake:.6},
  sail:{high:t=>smooth(-.08,.22,t)*(.80+.20*Math.sin(Math.PI*t))*(1-smooth(.60,1,t)),rake:.35,sag:.07},
  spine:{high:t=>1-.9*t,rake:.45,sag:.5}
};

// Cubic through the stations that never overshoots them, so a flank has no ripples.
function curve(points,column) {
  const n=points.length, slope=points.slice(1).map((p,i)=>(p[column]-points[i][column])/(p[0]-points[i][0]));
  const tangent=points.map((_,i)=>i===0?slope[0]:i===n-1?slope[n-2]:slope[i-1]*slope[i]<=0?0:2*slope[i-1]*slope[i]/(slope[i-1]+slope[i]));
  return z=>{
    let i=0; while(i<n-2 && points[i+1][0]<z)i++;
    const [z0]=points[i], h=points[i+1][0]-z0, t=clamp((z-z0)/h,0,1), u=1-t;
    return u*u*(1+2*t)*points[i][column]+t*t*(3-2*t)*points[i+1][column]+h*t*u*(u*tangent[i]-t*tangent[i+1]);
  };
}

export function buildStockFish(b,species,{back,belly,fin},hinged) {
  const {shape}=species, build=fishBuild(species), [width,height,fan,fork]=build.form, billed=shape==='swordfish'||shape==='marlin', slim=shape==='ribbon'||shape==='needle';
  const hairtailLip=species.id==='cutlassfish'?[0,0,.475]:null;
  const stations=profiles[build.profile];
  const girth=curve(stations,1), depth=curve(stations,2), first=stations[0][0];
  const snout=billed||slim ? 0 : .13*height*build.snout;
  const center=z=>(shape==='mahi'?.034:.014)*Math.sin((z+.345)/.84*Math.PI)+.008*(1-z)-snout*smooth(.27,.495,z);
  const section=(z,side,h)=>[side*width*girth(z)*Math.sqrt(Math.max(0,1-h*h)),center(z)+height*depth(z)*h,z];
  const rows=[], colors=[], flank=mix3(back,belly,.22), around=44;
  const ring=point=>{
    const row=[],tints=[];
    for(let j=0;j<=around;j++){
      const a=TAU*j/around, up=Math.cos(a), p=point(a,up);
      row.push(p);
      const pigment=mix3(belly,mix3(flank,back,smooth(.01,.72,up)),smooth(-.60,-.02,up));
      // The gill cover and the wrist of the tail are a shade darker than the flank.
      const shade=1-.13*Math.exp(-(((p[2]-.262)/.012)**2))*smooth(-.7,.1,up)-.10*smooth(-.20,-.34,p[2]);
      tints.push(scale3(mix3(pigment,belly,.30*(1-smooth(.01,.12,Math.abs(up+.11)))),shade));
    }
    rows.push(row);colors.push(tints);
  };
  const end=hairtailLip ? .438 : .495, count=46;
  for(let i=0;i<=count;i++){
    // Closer rings where the tail wrist and, above all, the blunt end of the snout turn quickest.
    const t=i/count, z=lerp(first,end,hairtailLip ? t : t+.035*Math.sin(TAU*t)+.16*t**3*(1-t));
    ring((a,up)=>[width*girth(z)*Math.sin(a),height*depth(z)*up+center(z),z]);
  }
  if(hairtailLip){
    // Finish the head with the ribbonfish model's three foremost cross-sections; the upper lip is a real cap vertex.
    for(const [u,w,backY,bellyY] of [[.030,.0054,.009,-.007],[.012,.0032,.006,-.004],[.004,.001,.001,-.002]])
      ring((a,up)=>[Math.sin(a)*w,lerp(bellyY,backY,(1+up)/2),hairtailLip[2]-u]);
  }
  b.grid(rows,colors,1);
  if(hairtailLip){
    const front=rows.at(-1),tints=colors.at(-1);
    b.mouthVertices=[b.p.length/3];
    for(let j=0;j<around;j++)b.tri(hairtailLip,front[j+1],front[j],[flank,tints[j+1],tints[j]],1);
  }

  /* Fins are thin webs between rays. Each web is a narrow ray and a paler skin that sags at its free edge. */
  const finColor=fin ? mix3(back,fin,.75) : mix3(back,belly,.11), rayColor=mix3(finColor,belly,.17);
  const web=(root,tip,rays,skin,sag=.12)=>{
    const pale=mix3(skin,belly,.05);
    for(let k=0;k<rays;k++){
      const a=k/rays,c=(k+1)/rays,r0=root(a),r1=root(c),t0=tip(a),t1=tip(c);
      const foot=mix3(r0,r1,.14),head=mix3(t0,t1,.10),low=mix3(mix3(t0,t1,.55),mix3(r0,r1,.55),sag);
      b.quad(r0,t0,head,foot,rayColor,2);
      b.tri(foot,head,low,[skin,pale,pale],2); b.tri(foot,low,r1,[skin,pale,skin],2); b.tri(low,t1,r1,[pale,pale,skin],2);
    }
  };
  // A fin along the back, or along the belly, between two stations.
  const sail=(z0,z1,high,{rays=clamp(Math.round((z0-z1)/.0165),2,46),below=false,rake=.45,sag=.12,skin=finColor}={})=>{
    const root=t=>{ const z=lerp(z0,z1,t), p=section(z,1,below?-1:1); return [0,p[1]+(below?.007:-.007),z]; };
    web(root,t=>{ const p=root(t), h=high(t)+.007; return [0,p[1]+(below?-h:h),p[2]-rake*h]; },rays,skin,sag);
  };
  // The tail fan spreads from the wrist to its two tips.
  const wrist=height*depth(-.325)*.82, lower=shape==='flying'?1.26:.96, tailY=.012;
  const tailEdge=u=>[0,tailY+fan*(u<0?lower:1)*Math.sign(u)*Math.abs(u)**.86,-.512-Math.min(0,fork)+fork*(1-Math.abs(u)**1.35)+.012*Math.abs(u)**6];
  if(first>-.46){
    const rays=18, at=(u,s)=>{
      const tip=tailEdge(u), from=[0,center(-.325)+wrist*u,-.318];
      // The outer rays leave the wrist flat and then sweep out.
      return [0,lerp(from[1],tip[1],s**(1+.35*Math.abs(u))),lerp(from[2],tip[2],s)];
    };
    for(const [s0,s1] of [[0,.38],[.38,.72],[.72,1]])
      web(t=>at(2*t-1,s0),t=>at(2*t-1,s1),rays,scale3(finColor,lerp(1,.82,s1)),s1===1?.05:0);
  }
  if(species.id==='bluefin')b.railTail=tailEdge(1);

  if(billed||shape==='needle'){
    const blade=shape==='swordfish',jaw=shape==='needle';
    const baseY=center(.48)+(jaw?-.014:.006),reach=jaw?.64:blade?.82:.73;
    const rows=[],tints=[];
    for(const [z,w,h] of [[.442,blade?.029:.020,.019],[.50,blade?.026:.014,.013],[(reach+.50)/2,blade?.019:.009,.007],[reach,.0008,.0009]]){
      const row=[],colors=[];
      for(let j=0;j<=16;j++){
        const angle=j*TAU/16,up=Math.cos(angle);
        row.push([Math.sin(angle)*w,baseY+up*h+.022*(z-.44),z]);
        colors.push(mix3(back,belly,.32-.22*up));
      }
      rows.push(row);tints.push(colors);
    }
    b.grid(rows,tints,1);
  }
  const ribbonSkin=mix3(finColor,[.13,.103,.066],.38);
  for(const below of [false,true])for(const [kind,front,rear,peak] of below ? build.under : build.over){
    const {high,rake,sag}=finKinds[kind];
    sail(front,rear,t=>peak*high(t),{below,rake,sag,skin:kind==='ribbon'?ribbonSkin:kind==='bill'||kind==='sail'?scale3(back,1.12):finColor});
  }
  // Finlets run from the last soft rays to the wrist of the tail.
  for(let i=0,n=build.finlets;i<n;i++)for(const below of [false,true]){
    const z=n>2 ? lerp(-.185,-.2925,i/(n-1)) : -.280-.02*i;
    sail(z+.007,z-.007,t=>.015*(1-.75*t),{rays:1,below,rake:1.1,sag:0});
  }
  if(build.barbels){
    const goat=build.barbels==='goat', lip=section(goat?.425:.405,1,-1);
    for(const s of goat ? [-1,1] : [0]){
      const root=[.010*s,lip[1],lip[2]], mid=add3(root,[.003+.006*s,-.027,goat?-.030:.005]), tip=add3(mid,goat ? [.004*s,-.010,-.075] : [.002,-.025,-.007]);
      b.cyl(root,mid,.0045,.003,7,belly,1);b.cyl(mid,tip,.003,.0006,6,belly,1);
    }
  }

  const outside=(p,side,amount=.002)=>[p[0]+side*amount,p[1],p[2]];
  // A paired fin opens from one joint. Its rays sweep from the leading edge to the trailing one.
  const paddle=(root,s,{length,out,from,to,skin=finColor,rays=11,seat=.014})=>{
    const ray=t=>{
      const a=lerp(from,to,t), reach=length*(.62+.38*Math.sin(Math.PI*(.32+.62*t)))*(1-.22*t);
      return [root[0]+s*out*reach,root[1]-reach*Math.sin(a),root[2]-reach*Math.cos(a)];
    };
    const joint=t=>[root[0],root[1]-.014*t*(seat===.014),root[2]-(seat===.014?.004:seat)*t];
    const middle=t=>mix3(joint(t),ray(t),.52);
    web(joint,middle,rays,skin,0); web(middle,ray,rays,scale3(skin,.90),.10);
  };
  for(const s of [-1,1]){
    // Seat the hinge inside the triangulated flank, not on the paint layer.
    const root=outside(section(.185,s,-.13),s,hinged?-.004:.002);
    if(shape==='flying'){
      // Folded for landing: a translucent, tapered fan with extended leading ray and a scalloped trailing edge.
      const scallop=[[.081,-.019,.128],[.155,-.012,.077],[.231,.003,-.006],[.275,.010,-.102],[.283,.006,-.177],[.258,-.004,-.206],
        [.225,-.008,-.210],[.182,-.010,-.198],[.143,-.015,-.162],[.103,-.021,-.129],[.070,-.025,-.077],[.048,-.026,.025]];
      const wing=scallop.map(([x,y,z])=>[s*x,root[1]+y,z]), at=t=>{
        const k=Math.min(wing.length-2,Math.floor(t*(wing.length-1)));
        return mix3(wing[k],wing[k+1],t*(wing.length-1)-k);
      };
      web(()=>root,t=>at(t),22,mix3(finColor,[.080,.115,.134],.55),.05);
    }else if(species.id.endsWith('gurnard')){
      paddle(root,s,{length:.25,out:.72,from:-.85,to:.95,rays:16,skin:mix3(finColor,[.027,.13,.16],.75)});
      for(let j=0;j<3;j++){
        const from=[root[0],root[1]-.021,root[2]+.015*j],to=[s*(.125+.014*j),-.101,.08+.047*j];
        b.cyl(from,to,.004,.0023,6,rayColor,2);
      }
    }else{
      const begin=b.p.length;
      paddle(root,s,{length:build.pectoral,out:.34,from:-.10,to:build.pectoral>.3?.12:build.pectoral>.2?.30:.80});
      if(hinged)(b.pectoralBands??=[]).push({first:begin,end:b.p.length,root:root.map(Math.fround),side:s});
    }
    if(build.pelvic)paddle(section(build.pelvic,s,-.86),s,{length:build.pelvicSize,out:.22,from:.20,to:.95,rays:7,seat:.024});
    if(build.scutes)for(let i=0;i<11;i++){
      // Keeled plates along the wrist of a jack.
      const z=lerp(-.105,-.315,i/11), y=center(z)-.004, a=outside([section(z,s,0)[0],y,z],s,.0005), c=outside([section(z-.018,s,0)[0],y,z-.018],s,.0045);
      for(const k of [-1,1])b.tri(a,c,[a[0],y+k*.0085,z-.012],mix3(flank,belly,.45),1);
    }

    const stroke=(z,h)=>outside(section(z,s,h),s,.0024);
    // Edge of the gill cover and the preopercle ahead of it, fitted to the local cross section.
    for(const [face,sweep,wide,tone] of [[.262,.030,.0052,.72],[.312,.022,.0030,.45]]){
      let last=null;
      for(let i=0;i<=16;i++){
        const h=lerp(.56,-.74,i/16), z=face-sweep*Math.cos((h+.05)*1.75)+.034*smooth(-.25,-.75,h), next=stroke(z,h);
        if(last)b.quad(last,next,[next[0],next[1],next[2]+wide],[last[0],last[1],last[2]+wide],mix3(flank,scale3(back,.7),tone),1);
        last=next;
      }
    }
    if(!hairtailLip){
      // The bill is part of the recorded length. Its mouth is at the root, beyond the flexing body.
      const lip=stroke(billed?.403:.476,-.16),lipTip=stroke(billed?.502:.489,-.15);
      (b.mouthVertices??=[]).push(b.p.length/3+1);
      b.tri(lip,lipTip,stroke(billed?.446:.481,billed?-.26:-.19),scale3(back,.37),2);
      if(!billed && !slim){
        // The jaw line runs back and down from the lip to a pale maxilla.
        let last=null;
        for(let i=0;i<=32;i++){
          const t=i/32, z=lerp(.489,.418,t), h=-.16-.36*t**1.4, a=stroke(z,h), c=stroke(z,h-(.05+.10*t)*(1-smooth(.80,1,t)));
          if(last)b.quad(last[0],a,c,last[1],mix3(scale3(back,.30),mix3(flank,belly,.5),smooth(.62,1,t)),1);
          last=[a,c];
        }
      }
    }
    // A wet eye: a shallow dome with a dark pupil, a metallic iris and a rim set into the cheek.
    const eyeZ=build.eyeAt, size=Math.min(build.eye,.42*height*depth(build.eyeAt)), at=center(eyeZ)+height*depth(eyeZ)*.27;
    const gold=mix3([.215,.150,.050],belly,.10), rings=[[0,[.004,.007,.008]],[.30,[.004,.007,.008]],[.50,[.005,.009,.010]],[.56,gold],[.76,scale3(gold,.72)],[.84,[.030,.034,.028]],[1,mix3(flank,[.03,.03,.03],.55)]];
    const dome=[],tones=[];
    for(const [r,tint] of rings){
      const row=[];
      for(let j=0;j<=20;j++){
        const a=TAU*j/20*s, y=at+size*r*Math.sin(a), z=eyeZ+size*r*Math.cos(a);
        const h=clamp((y-center(z))/(height*depth(z)),-.95,.95);
        row.push(outside(section(z,s,h),s,.0012+.0062*Math.sqrt(Math.max(0,1-r*r))));
      }
      dome.push(row);tones.push(Array(21).fill(tint));
    }
    b.grid(dome,tones,3);
  }
  // Recorded length includes the bill. Centre the finished animal and keep metre scale at the net.
  if(billed||shape==='needle'){
    const front=shape==='swordfish'?.82:shape==='marlin'?.73:.64;
    const span=front+.51,mid=(front-.51)/2;
    for(let i=0;i<b.p.length;i+=3){
      b.p[i]/=span;b.p[i+1]/=span;b.p[i+2]=(b.p[i+2]-mid)/span;
    }
  }
  return b;
}
