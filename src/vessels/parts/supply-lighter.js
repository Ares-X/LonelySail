// The stores lighter at the home berth: tarred oak that has carried cargo for longer than anyone remembers, replanked,
// tingled and re-rigged with whatever was to hand. Metres from the middle of her deck plan, bow to +Z, the sea at y=0.
import { CylinderGeometry, SphereGeometry } from 'three';
import { TAU, clamp, lerp, scale3, smooth } from '../../core/math.js';
import { shoreCanvas } from '../../shaders/vessels.js';
import { vesselMaterial } from '../materials.js';
import { addSpar, agedCord, boardCut, buttedStations, chance, lashing, sawn, wander } from './aged-timber.js';
import { bevelledBeam, shapedTimber } from './timber.js';
import { addGeometry } from './to-mesh.js';

const white=[1,1,1], hemp=[.205,.163,.108], tarred=[.070,.056,.040], rust=[.055,.043,.036], dark=[.012,.010,.008];
const {agedPlanking,agedDeck,agedTimber,agedPaint,rustedIron}=vesselMaterial;

/** One squared piece: size [x,y,z] in metres, turned about its middle and set at `at`. */
function piece(mesh,size,at,{turn,material=agedTimber,bevel=.007,...finish}) {
  const [width,height,length]=size;
  const part=sawn(bevelledBeam({width,height,length,bevel:Math.min(bevel,.3*Math.min(...size))}),{grain:'z',...finish});
  if(turn)part.rotateX(turn[0]).rotateZ(turn[2]).rotateY(turn[1]);
  addGeometry(mesh,part.translate(...at),white,material);
}
const iron=(mesh,[width,height,length],[x,y,z],turn=0)=>
  addGeometry(mesh,bevelledBeam({width,height,length,bevel:.2*Math.min(width,height,length)}).rotateY(turn).translate(x,y,z),rust,rustedIron);

const band=(mesh,[x,y,z],low,high,r0,r1=r0)=>
  addGeometry(mesh,new CylinderGeometry(r1,r0,high-low,14).translate(x,y+(low+high)/2,z),rust,rustedIron);

// The surveyed deck plan as shares of the half beam, faired through its stations.
function deckPlan(beam,length) {
  const plan=[[-1,.44],[-.87,.87],[-.55,1],[.52,1],[.87,.71],[1,.08]].map(([z,share])=>[z*length,share*beam]);
  const slope=plan.slice(1).map(([z,x],i)=>(x-plan[i][1])/(z-plan[i][0]));
  const tangent=plan.map((_,i)=>{
    const a=slope[i-1]??slope[0], b=slope[i]??slope.at(-1);
    return i===0||i===plan.length-1 ? (i?a:b) : a*b>0 ? 2*a*b/(a+b) : 0;
  });
  return z=>{
    const at=clamp(z,-length,length), i=Math.min(plan.length-2,Math.max(0,plan.findIndex(([end],k)=>k>0&&at<=end)-1));
    const [a,p]=plan[i], [b,q]=plan[i+1], d=b-a, t=(at-a)/d, k=t*(1-t);
    return lerp(p,q,t*t*(3-2*t))+d*k*((1-t)*tangent[i]-t*tangent[i+1]);
  };
}
// How far the side has come out at each height, as a share of the deck.
const flare=[[-.58,.68],[.18,.94],[.43,.975],[.65,.996],[.72,1],[2,1]];
const sideAt=y=>{
  const i=Math.max(1,flare.findIndex(([h])=>y<=h)), [a,p]=flare[i-1], [b,q]=flare[i];
  return lerp(p,q,clamp((y-a)/(b-a),0,1));
};

/** A member bent along the side from station `from` to `to`. at(u,v,z) gives [outboard, height, history, share across]. */
function bent(mesh,half,side,{section,from,to,seed,material,spacing=.27,at}) {
  const knots=buttedStations(to-from,to>6?.6*spacing:spacing), last=knots.length-1;
  addGeometry(mesh,shapedTimber({section,steps:last,frame:(u,v,t)=>{
    // Stations run aft on the port side, which keeps the section the right way out.
    const n=Math.round((side>0?t:1-t)*last), z=lerp(from,to,knots[n]), end=n===0||n===last;
    const [out,y,history,f]=at(u,v,z);
    return {point:[side*Math.max(.012,half(z)*sideAt(y)+out-(end?.005:0)),y,z],
      tint:end?[history[0],-.7,history[2]]:history,cut:boardCut(seed,z,f,u)};
  }}),white,material);
}

const strakes=[-.58,-.32,-.08,.14,.34,.53,.71,.89,1.10];
const strakeSection=[[-.024,0],[.004,0],[.013,.05],[.013,.95],[.004,1],[-.024,1]];
// Side, strake and length counted from the stern: boards that are not as old as the rest.
const renewed=new Set(['1,6,1','-1,5,2','-1,3,1','1,4,3','-1,7,0']);

function planking(mesh,half,length) {
  for(const side of [-1,1])for(let band=0;band<strakes.length-1;band++){
    const cuts=[-length+.01];
    while(length-cuts.at(-1)>5.2)cuts.push(cuts.at(-1)+3.1+1.7*chance(band*7+cuts.length*3+(side>0?40:0))-(cuts.length===1&&band%2?1.6:0));
    cuts.push(length-.01);
    for(let k=1;k<cuts.length;k++){
      const seed=600+band*31+k*5+(side>0?300:0), fresh=renewed.has([side,band,k-1].join()), painted=band===7;
      const proud=(fresh?.006:0)+.004*wander(seed*.37,5);
      bent(mesh,half,side,{section:strakeSection,from:cuts[k-1],to:cuts[k],seed,material:painted?agedPaint:agedPlanking,at:(u,f,z)=>{
        // Quays and other hulls have chewed the lower edges and rubbed her shoulders bare.
        const lip=f<.02?.02*Math.max(0,wander(z*2.9,seed)):0, y=lerp(strakes[band],strakes[band+1],f-lip);
        const shoulder=smooth(4.4,7.4,z)*smooth(.3,.9,y), scrape=smooth(.25,.8,wander(z*1.1,band+side*9))*smooth(.25,.6,y);
        const coat=fresh?.2:clamp((painted?.72:lerp(1,.55,smooth(.2,1,y)))+.18*wander(seed*.71,2)-.4*shoulder,0,1);
        const seam=f===0||f===1?.6:0;
        return [u+proud+.004*wander(z*1.3,seed+2),y,[coat,.5*shoulder+.55*scrape-seam,fresh?.86:.08+.26*chance(seed)],f];
      }});
    }
  }
  // The end planks of the square stern, and the heavy frame they are spiked to.
  for(let band=0;band<strakes.length-1;band++){
    const low=strakes[band],high=strakes[band+1],width=2*half(-length)*sideAt((low+high)/2);
    piece(mesh,[width+.03,high-low-.006,.05],[0,(low+high)/2,-length-.006],{seed:940+band*3,grain:'x',coat:band>5?.35:.9,rub:band>5?.3:0,
      stock:band===4?.85:.15,material:band>5?agedTimber:agedPlanking});
  }
  // Her stem was hewn square and has been chewed round by a lifetime of hawsers.
  const foot=-.56, high=2.26, section=[[-.205,-.13],[.205,-.13],[.165,.02],[.055,.13],[-.055,.13],[-.165,.02]];
  addGeometry(mesh,shapedTimber({section,steps:11,frame:(u,v,t)=>{
    const y=foot+high*t, taper=lerp(1,.62,smooth(.62,.86,t)), chafe=.022*smooth(.2,.9,wander(t*9,6))*smooth(0,.1,v), nose=1-.16*smooth(.93,1,t);
    return {point:[u*taper*nose*(1-chafe*3),y,length-.03+.17*smooth(-.2,1,t)*t+(v-chafe)*nose],
      tint:[lerp(.9,.15,smooth(.25,.6,t)),t===1?-.3:.15+.6*smooth(.02,.12,v)*smooth(.4,.8,t),.2],cut:boardCut(77,y,clamp(.5+u*1.1+.4*v,0,1))};
  }}),white,agedTimber);
  for(const [y,z] of [[.60,.035],[1.40,.115]])iron(mesh,[y>1?.29:.375,.05,.30],[0,y,length+z-.02]);
}

// Wales take the knocks: scarfed lengths, bitten and shod with iron where they were worst.
const wale=[[0,0],[.045,.02],[.072,.22],[.072,.78],[.045,.98],[0,1]];
function wales(mesh,half,length) {
  for(const side of [-1,1])for(const [low,high,seed] of [[.69,.83,1100],[1.0,1.11,1160]]){
    const joints=[-length+.02,-2.7+side*.8,3.1+side*.6,length-.06];
    for(let k=1;k<joints.length;k++)bent(mesh,half,side,{section:wale,from:joints[k-1],to:joints[k],seed:seed+k*7+(side>0?20:0),material:agedTimber,at:(u,f,z)=>{
      const nose=smooth(.03,.07,u), bite=nose*(.022*smooth(.2,.9,wander(z*1.7,seed+side))+.007*wander(z*7,seed+3));
      return [u-bite,lerp(low,high,f),[.5-.4*nose,nose*(.5+.4*wander(z*1.2,seed+6))-(f<.01?.6:0),.16+.1*k],f];
    }});
    if(low<.9)for(const z of [-5.6,-2.7+side*.8,.9,3.1+side*.6,5.8]){
      const x=side*(half(z)+.068), lean=-Math.atan(side*(half(z+.2)-half(z-.2))/.4);
      iron(mesh,[.018,.17,.09],[x,.76,z],-lean);
    }
  }
}

function deck(mesh,half,length,y) {
  // Deck boards run fore and aft. A margin plank bent round the edge covers their snaped ends.
  const width=.196, count=Math.floor(2*half(0)/width);
  for(let i=0;i<count;i++){
    const x=(i-(count-1)/2)*width, reach=Math.abs(x)+width*.5+.13;
    let from=-length+.04,to=length-.04;
    while(half(from)<reach&&from<0)from+=.05;
    while(half(to)<reach&&to>0)to-=.05;
    from=Math.max(-length+.03,from-.1);to+=.1;
    for(let a=from,k=0;a<to-.01;k++){
      const seed=1300+i*7+k, long=to-a<4.4?to-a:2.4+1.9*chance(seed+.3), z=a+long/2;
      const fresh=chance(seed*1.7)>.93, walked=1-smooth(.5,1.5,Math.abs(x+.5*wander(z*.4,3)));
      piece(mesh,[width-.007,.05,long-.006],[x,y-.026+.0035*wander(seed*.9,1),z],{seed:seed*13,material:agedDeck,bevel:.005,
        coat:fresh?0:.10+.42*chance(seed*3.1)*(1-.6*walked),rub:.04+.34*walked*(fresh?.4:1)-.25*(chance(seed*4.7)>.8?1:0),stock:fresh?.85:.12+.36*chance(seed*2.3)});
      a+=long;
    }
  }
  for(const side of [-1,1]){
    const joints=[-length+.03,-3.2,1.4,5.2,length-.03];
    for(let k=1;k<joints.length;k++)bent(mesh,half,side,{section:[[-.27,-.05],[-.02,-.05],[-.02,.016],[-.262,.016],[-.27,.008]],
      from:joints[k-1],to:joints[k],seed:1500+k*5+(side>0?30:0),material:agedDeck,at:(u,v,z)=>
        [Math.max(u,.02-half(z)),y+v,[.25,u<-.26?-.4:.15+.3*wander(z*1.6,k+side),.2],clamp((u+.27)/.25,0,1)]});
    // Nothing shows between the boards but the dark of the hold.
    for(let z=-length+.05;z<length-.1;z+=.41){
      const a=z,b=Math.min(length-.05,z+.41), p=side*(half(a)-.02),q=side*(half(b)-.02), h=y-.055;
      if(side>0)mesh.quad([0,h,a],[0,h,b],[q,h,b],[p,h,a],dark,0); else mesh.quad([0,h,a],[p,h,a],[q,h,b],[0,h,b],dark,0);
    }
  }
}

// The low bulwark rises to the bow. It stops short of the stern, where the gangway comes aboard.
const railHeight=z=>.19+.27*smooth(3.2,8,z)+.05*smooth(-5,-7,z);
function bulwark(mesh,half,length,y) {
  for(const side of [-1,1]){
    const joints=[-7.05,-2.1+side*.5,2.6-side*.4,length-.1];
    for(let k=1;k<joints.length;k++){
      const seed=1700+k*9+(side>0?40:0), gone=side<0&&k===2;
      bent(mesh,half,side,{section:[[-.055,0],[-.018,0],[-.018,1],[-.055,1]],from:joints[k-1],to:joints[k],seed,material:gone?agedTimber:agedPaint,at:(u,f,z)=>
        [u,y+lerp(.045,railHeight(z)-.01,f),[gone?.05:.62+.2*wander(z*.7,seed),f<.01?-.5:.25*wander(z*1.4,seed+1),gone?.88:.2],f]});
      bent(mesh,half,side,{section:[[-.12,0],[.035,0],[.05,.016],[.05,.043],[.034,.056],[-.108,.056],[-.12,.044]],from:joints[k-1],to:joints[k],seed:seed+4,
        material:agedTimber,at:(u,v,z)=>[u-.012*nick(z,seed)*smooth(0,.04,u),y+railHeight(z)+v+.006*wander(z*.8,seed),
          [.28,.35+.45*wander(z*1.3,seed+2)-(v<.01?.7:0),.22],clamp((u+.12)/.17,0,1)]});
    }
    for(let z=-6.95;z<length-.5;z+=1.03){
      const x=side*(half(z)-.085);
      piece(mesh,[.062,railHeight(z)+.02,.082],[x,y+railHeight(z)/2,z],{seed:1800+Math.round(z*9),grain:'y',coat:.4,rub:.15});
    }
  }
}
const nick=(z,seed)=>smooth(.35,.9,wander(z*3.7,seed));

/** Coir wound round a core and hung over the side: flattened, frayed and never two alike. */
function ropeFender(mesh,half,side,z,y,n) {
  const x=side*(half(z)+.125), turns=6+n%2, slip=.05*wander(n*3.1,2), tint=scale3(hemp,.78+.3*chance(n*5.1));
  const coil=Array.from({length:turns*8+1},(_,j)=>{
    const t=j/(turns*8), a=TAU*turns*t+n, r=(.050+.045*Math.sin(Math.PI*t))*(1+.10*wander(j*.7,n));
    return [x+r*.82*Math.cos(a),y+.02-t*.52+slip,z+r*1.12*Math.sin(a)+.03*wander(t*3,n)];
  });
  agedCord(mesh,{points:coil,radius:.034,segments:turns*11,sides:5,tint});
  agedCord(mesh,{points:[[x,y-.02+slip,z],[side*(half(z)+.075),y+.10,z+.02],[side*half(z),y+.33,z+.04],[side*(half(z)-.09),y+.24,z+.06],[side*(half(z)-.085),y+.10,z+.10]],
    radius:.014,segments:14,sides:5,tint});
  for(let i=0;i<3;i++)agedCord(mesh,{points:[[x,y-.5+slip,z],[x+.03*Math.cos(i*2+n),y-.58+slip,z+.04*Math.sin(i*2+n)],[x+.045*Math.cos(i*2+n),y-.66-.05*chance(i+n)+slip,z+.05*Math.sin(i*2+n)]],
    radius:.009,segments:4,sides:4,tint});
}
/** A length of old spar slung level along the side. */
function logFender(mesh,half,side,z,y,n) {
  const x=side*(half(z)+.155);
  addSpar(mesh,{from:[x,y,z-.52],to:[x,y-.03,z+.55],radius:t=>.082-.02*t,seed:1900+n,sides:9,steps:6,crook:.012,finish:(t,a)=>[.2,.45+.4*wander(3*t+a,n),.25]});
  for(const e of [-.38,.4]){
    lashing(mesh,{at:[x,y-.012,z+e],along:[0,0,1],radius:.078,turns:3,rope:.012,tint:hemp});
    agedCord(mesh,{points:[[x,y+.08,z+e],[side*(half(z)+.07),y+.32,z+e],[side*(half(z)+.02),y+.46,z+e],[side*(half(z)-.10),y+.40,z+e+.02]],radius:.012,segments:9,sides:5,tint:hemp});
  }
}

// Where the awning lies: across the ship from -1 to 1, along her from 0 at the after hem to 1.
const awningAft=-5.32, awningFore=.98, eave=2.16;
function awningPoint(s,t) {
  const u=Math.abs(s), z=lerp(awningAft,awningFore,t), bays=Math.sin(Math.PI*clamp((z+4.9)/5.45,0,1));
  // It hangs between the ridge and the hem line, and rainwater has bagged each cloth a little more every year.
  const belly=Math.sin(Math.PI*u)*(.10+.05*wander(t*5,s>0?3:8)), hem=.10*bays*u*u+.035*Math.sin(t*TAU*4.5+s)*u*u;
  const crease=.012*wander(t*17+u*2,4)*u+.010*Math.sin(23*t+9*s);
  return [s*eave*(1-.012*bays),3.855-.66*u-belly-hem-.10*bays*(1-u)-crease,z+.05*(u*u)*wander(s*3,6)*(t>.5?1:-1)];
}
const sailcloth=[.262,.218,.148];
function awningTint(s,t) {
  const x=s*eave,z=t*6.3,u=Math.abs(s);
  const patch=.5+.5*wander(x*1.1+3*wander(z*.7,2),Math.floor(z*1.3)+50), cloud=.5+.5*wander(z*1.9+wander(x*1.4,7),31), mould=smooth(.35,.95,wander(x*2.3+z*1.7,12)*.6+.7*u*cloud);
  const strip=1+.20*wander(Math.floor(z/.54+.24)*3.3,9), grime=1-.34*smooth(.72,1,u)-.24*smooth(.93,1,Math.max(t,1-t));
  let ink=scale3(sailcloth,(.56+.46*patch+.20*cloud)*strip*grime);
  ink=ink.map((v,i)=>lerp(v,v*[.42,.50,.33][i],.75*mould));
  // The lashings have wept rust and tar down from every eyelet.
  const eyelet=Math.exp(-((((t*6.3+.35)%1.05-.52)/.05)**2))*smooth(.45,1,u);
  return ink.map((v,i)=>lerp(v,v*[.72,.44,.25][i],.75*eyelet));
}
function awning(mesh,deckY) {
  const across=30,along=46, rows=[],inks=[],seams=[];
  for(let j=0;j<=along;j++){
    const row=[],ink=[],uv=[];
    for(let i=0;i<=across;i++){ const s=2*i/across-1,t=j/along; row.push(awningPoint(s,t));ink.push(awningTint(s,t));uv.push([t*6.3+.02,s*eave+3]); }
    rows.push(row);inks.push(ink);seams.push(uv);
  }
  mesh.grid(rows,inks,shoreCanvas,true);
  // The hem hangs in tails where the gales have had it.
  for(const side of [-1,1]){
    const top=[],low=[],inkTop=[],inkLow=[];
    for(let j=0;j<=92;j++){
      const t=j/92,[x,y,z]=awningPoint(side,t), rip=smooth(.45,.9,wander(t*21,side+4)), drop=.19-.15*rip-.03*chance(j*3.3+side);
      top.push([x,y,z]);low.push([x+side*.02+.02*wander(t*31,2),y-drop,z+.02*wander(t*27,side)]);
      inkTop.push(scale3(awningTint(side,t),.86));inkLow.push(scale3(awningTint(side,t),.55+.2*rip));
    }
    mesh.grid([top,low],[inkTop,inkLow],shoreCanvas,side>0);
  }
  // Squares of whatever cloth was aboard, laid over the worst of it with long stitches.
  for(const [s,t,ds,dt,tint,turn] of [[-.52,.70,.17,.075,[.135,.088,.050],.12],[-.70,.30,.13,.055,[.085,.112,.122],-.1],[-.28,.36,.10,.085,[.40,.36,.275],.05],
    [.45,.62,.16,.07,[.150,.112,.066],-.08],[.62,.22,.12,.09,[.125,.070,.046],.09]]){
    const face=[],ink=[], n=8, at=(a,b,lift)=>{
      const p=awningPoint(s+a*ds-turn*b*ds,t+b*dt+turn*a*dt*.6);return [p[0],p[1]+lift,p[2]];
    };
    for(let j=0;j<=n;j++){
      const row=[],tone=[];
      for(let i=0;i<=n;i++){
        const a=2*i/n-1,b=2*j/n-1,edge=Math.max(Math.abs(a),Math.abs(b))===1, fray=edge?1+.07*wander(i*1.9+j*2.7,s*9):1;
        row.push(at(a*fray,b*fray,edge?.006:.012));tone.push(scale3(tint,(.86+.22*chance(i*3+j*7+s))*(edge?.7:1)));
      }
      face.push(row);ink.push(tone);
    }
    mesh.grid(face,ink,shoreCanvas,true);
    for(let k=0;k<44;k++){
      const e=(k%11+.5)/5.5-1, q=Math.floor(k/11), [a,b]=[[e,1],[1,e],[e,-1],[-1,e]][q], over=q%2?[.13,.02]:[.02,.13];
      const p=at(a-over[0]*.7,b-over[1]*.7,.018),r=at(a+over[0]*.7,b+over[1]*.7,.016), w=q%2?[0,0,.008]:[.008,0,0];
      mesh.quad(p,r,r.map((v,i)=>v+w[i]),p.map((v,i)=>v+w[i]),[.045,.034,.022],0);
    }
  }
  // Its frame: two pairs of poles, no two from the same tree.
  let n=0;
  for(const z of [-4.9,.55]){
    for(const x of [-1.73,1.73]){
      addSpar(mesh,{from:[x,deckY-.02,z],to:[x+.02*wander(n,3),3.17,z+.03*wander(n,7)],radius:t=>.066-.012*t,seed:2000+n*4,sides:10,steps:7,crook:.018,
        finish:t=>[.12,.1+.75*Math.exp(-(((t-.42)/.18)**2)),.2+.18*n]});
      piece(mesh,[.24,.07,.24],[x,deckY+.03,z],{seed:2040+n,coat:.3,rub:.2,grain:'x'});
      lashing(mesh,{at:[x,3.04,z],along:[0,1,0],radius:.056,turns:5,rope:.012,tint:hemp});
      n++;
    }
    addSpar(mesh,{from:[-1.98,3.09,z+.03],to:[1.97,3.11,z-.02],radius:t=>.058-.01*t,seed:2050+n,sides:9,steps:7,crook:.02,finish:()=>[.1,.15,.25]});
    addSpar(mesh,{from:[0,3.09,z],to:[0,3.67,z],radius:()=>.042,seed:2060+n,sides:8,steps:2,finish:()=>[.2,0,.3]});
  }
  addSpar(mesh,{from:[0,3.77,awningAft-.12],to:[.01,3.74,awningFore+.14],radius:t=>.050-.012*t,seed:2070,sides:9,steps:10,crook:.02,finish:()=>[.12,.1,.25]});
  for(const side of [-1,1])for(const [t,z] of [[.01,-5.75],[.25,-3.4],[.5,-2.1],[.75,-.35],[.99,1.32]]){
    const [x,y,at]=awningPoint(side,t), rail=1.30;
    agedCord(mesh,{points:[[x,y-.02,at],[side*2.31,lerp(y,rail,.52)-.04,lerp(at,z,.5)],[side*2.38,rail,z]],radius:.0105,segments:9,sides:5,tint:scale3(hemp,.7+.4*chance(t*9+side))});
  }
}

/** A slatted crate on two bearers. The slats have dried apart; one or two have been put back with odd ones. */
function crate(mesh,[x,z],[w,h,d],yaw,y,seed) {
  const c=Math.cos(yaw),s=Math.sin(yaw), set=(size,[u,v,q],finish)=>piece(mesh,size,[x+u*c+q*s,y+v,z-u*s+q*c],{turn:[0,yaw,0],...finish});
  const odd=Math.floor(4*chance(seed)), rows=5, step=(h-.09)/rows;
  for(const e of [-1,1]){
    set([.11,.08,d-.04],[e*w*.33,.04,0],{seed:seed+1,coat:.3,rub:-.2});
    for(const q of [-1,1])set([.075,h-.09,.075],[e*(w/2-.055),.08+(h-.09)/2,q*(d/2-.055)],{seed:seed+5+e+q,grain:'y',coat:.1,rub:.2,stock:.3});
  }
  for(let r=0;r<rows;r++){
    const v=.09+step*(r+.5), high=step-.012-.014*chance(seed+r);
    for(const e of [-1,1]){
      const stock=(r+e+4)%5===odd?.85:.22+.42*chance(seed+r*3+e), rub=.25*wander(r*1.7+e,seed);
      set([w,high,.022],[0,v,e*(d/2-.006)],{seed:seed*3+r*7+e,grain:'x',coat:.06,rub,stock});
      set([.022,high,d-.03],[e*(w/2-.006),v,0],{seed:seed*3+r*9+e+50,coat:.06,rub,stock:stock*.8});
    }
  }
  const lid=Math.round(d/.17);
  for(let r=0;r<lid;r++)set([w+.03,.024,d/lid-.01],[0,h+.012,(r+.5)*d/lid-d/2],{seed:seed*5+r*3,grain:'x',coat:.04,rub:.1+.25*chance(seed+r),stock:r===odd?.8:.25+.2*chance(seed-r)});
  for(const e of [-.36,.36]){
    set([.085,.022,d+.03],[e*w,h+.035,0],{seed:seed*5+40+e*9,coat:.15,rub:.35});
    for(const q of [-1,1]){
      const p=[e*w,h*.5,q*(d/2+.012)];
      iron(mesh,[.045,h*.94,.006],[x+p[0]*c+p[2]*s,y+p[1],z-p[0]*s+p[2]*c],yaw);
    }
  }
  const inside=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>[x+a*(w/2-.03)*c+b*(d/2-.03)*s,z-a*(w/2-.03)*s+b*(d/2-.03)*c]);
  for(let i=0;i<4;i++){ const a=inside[(i+1)%4],b=inside[i]; mesh.quad([b[0],y+.05,b[1]],[b[0],y+h,b[1]],[a[0],y+h,a[1]],[a[0],y+.05,a[1]],dark,0); }
}

/** Goods under an old tarpaulin, girthed with rope. */
function sheeted(mesh,[x,z],[w,h,d],yaw,y) {
  const n=30, c=Math.cos(yaw),s=Math.sin(yaw), rows=[],inks=[], reach=h+.16;
  const place=(px,pz)=>{
    // Lay the cloth flat over the load, then let what overhangs fall and gather in folds.
    const ox=Math.max(0,Math.abs(px)-w/2), oz=Math.max(0,Math.abs(pz)-d/2), fall=Math.hypot(ox,oz), run=ox>oz?pz:px;
    const fold=.055*Math.sin(run*9.5+1.3*Math.sin(run*4))*smooth(.05,.5,fall), spread=.02+.09*smooth(0,h,fall)+fold;
    const flat=1-smooth(0,.12,fall), lump=.05*wander(px*2.1,3)+.05*wander(pz*2.4,8)+.07*Math.exp(-((px+.2)**2+(pz-.1)**2)*5);
    const u=clamp(px,-w/2,w/2)+Math.sign(px)*(ox>0?spread*ox/Math.max(fall,.01):0), q=clamp(pz,-d/2,d/2)+Math.sign(pz)*(oz>0?spread*oz/Math.max(fall,.01):0);
    return [x+u*c+q*s,y+Math.max(.012+.012*chance(px*7+pz*3),h+lump*flat-fall),z-u*s+q*c];
  };
  for(let j=0;j<=n;j++){
    const row=[],ink=[];
    for(let i=0;i<=n;i++){
      const a=2*i/n-1,b=2*j/n-1, px=a*(w/2+reach),pz=b*(d/2+reach*.94);
      row.push(place(px,pz));
      const low=Math.max(Math.abs(px)-w/2,Math.abs(pz)-d/2), worn=.5+.5*wander(px*2.3+pz*1.1,14), oil=.5+.5*wander(pz*2.7-px,19);
      ink.push([.108,.098,.066].map((v,k)=>lerp(v*(.62+.55*worn),v*[1.9,1.75,1.7][k],.55*Math.exp(-((low/.05)**2)))*(.78+.35*oil)*(1-.45*smooth(.6,1,low/h))));
    }
    rows.push(row);inks.push(ink);
  }
  mesh.grid(rows,inks,shoreCanvas,false);
  for(const across of [true,false])for(const at of across?[-.3,.34]:[.04]){
    const span=(across?d:w)/2+h*.9, points=Array.from({length:23},(_,i)=>{
      const v=lerp(-span,span,i/22), p=across?place(at*w,v):place(v,at*d);
      const out=Math.abs(v)>(across?d:w)/2 ? .016:0, way=Math.sign(v)*out;
      return [p[0]+(across?way*s:way*c),p[1]+(out?0:.018),p[2]+(across?way*c:-way*s)];
    });
    agedCord(mesh,{points,radius:.013,segments:44,sides:5,tint:hemp});
  }
}

function sack(mesh,[x,y,z],turn,n) {
  const bag=new SphereGeometry(1,14,9), p=bag.attributes.position;
  for(let i=0;i<p.count;i++){
    const u=p.getX(i),v=p.getY(i),q=p.getZ(i), box=v=>Math.sign(v)*Math.abs(v)**.62;
    const sag=v<0?.7:1, dent=1+.09*wander(u*3+n,2)*wander(q*3,n+5);
    p.setXYZ(i,.34*box(u)*dent,.145*box(v)*sag*dent+.02*wander(u*4,n),.215*box(q)*dent);
  }
  bag.computeVertexNormals();
  addGeometry(mesh,bag.rotateY(turn).translate(x,y+.10,z),scale3([.205,.158,.098],.75+.4*chance(n)),shoreCanvas);
}

/** Rope flaked down on deck, each turn where the last one let it lie. */
function coil(mesh,[x,y,z],radius,rope,turns,seed) {
  const points=Array.from({length:turns*15},(_,i)=>{
    const a=i*TAU/15, k=Math.floor(i/15), layer=Math.floor(k/3), r=radius-(k%3)*rope*2.1+.02*wander(i*.21,seed);
    return [x+r*Math.cos(a),y+rope+layer*rope*1.8+.004*wander(i*.6,1),z+.94*r*Math.sin(a)];
  });
  points.push([x+radius*1.1,y+rope,z+.12],[x+radius*1.5,y+rope,z+.02],[x+radius*1.7,y+rope,z-.2]);
  agedCord(mesh,{points,radius:rope,segments:turns*19,sides:5,tint:scale3(hemp,.65+.3*chance(seed))});
}

/** Timber bitts with the turns of a mooring line on them. */
function bitts(mesh,x,y,z,seed) {
  for(const e of [-.17,.17])piece(mesh,[.135,.56,.135],[x,y+.24,z+e],{seed:seed+e*10,grain:'y',coat:.35,rub:.3,bevel:.02});
  piece(mesh,[.10,.095,.70],[x,y+.29,z],{seed:seed+9,coat:.2,rub:.55});
  for(const e of [-.17,.17])iron(mesh,[.15,.03,.15],[x,y+.51,z+e]);
  const points=Array.from({length:53},(_,i)=>{
    const a=i*TAU/13, side=Math.sin(a/2)>0?1:-1, r=.096+.006*(i%5);
    return [x+r*Math.sin(a)*1.05,y+.12+.0036*i,z+side*.17+r*Math.cos(a)*-side];
  });
  agedCord(mesh,{points,radius:.018,segments:104,sides:5,tint:hemp});
}

function rig(mesh,half,y,z) {
  addSpar(mesh,{from:[0,y-.03,z],to:[.03,5.18,z-.05],radius:t=>lerp(.112,.058,t)*(1+.12*smooth(.06,0,t)),seed:2200,sides:14,steps:16,crook:.03,
    finish:t=>[.25*smooth(.3,0,t),.2+.55*smooth(.30,.16,t)*smooth(.02,.1,t)-.3*smooth(.9,1,t),.22]});
  band(mesh,[.03,5.17,z-.05],0,.055,.084,.076);
  for(const h of [y+.07,1.78,4.42])band(mesh,[.006*h,h,z-.01*h],0,.05,lerp(.126,.077,(h-y)/4.1));
  for(let i=0;i<4;i++){ const a=i*TAU/4+.6; piece(mesh,[.09,.12,.24],[.17*Math.sin(a),y+.05,z+.17*Math.cos(a)],{seed:2230+i,turn:[0,a,0],coat:.3,rub:.3}); }
  // A short boom for swinging casks ashore, topped up out of the way with its hook made fast.
  const heel=[.13,1.93,z-.02], head=[1.62,4.18,z-1.12];
  addSpar(mesh,{from:heel,to:head,radius:t=>.040+.022*Math.sin(Math.PI*(.15+.75*t)),seed:2240,sides:10,steps:9,crook:.015,finish:t=>[.15,.25+.3*smooth(.15,0,t),.42]});
  agedCord(mesh,{points:[head,[.86,4.44,z-.62],[.06,4.50,z-.05]],radius:.012,segments:8,sides:5,tint:tarred});
  agedCord(mesh,{points:[[head[0],head[1]-.04,head[2]],[head[0]+.02,3.3,head[2]+.05],[1.72,2.42,z-.75],[2.02,y+.32,z-.42]],radius:.011,segments:12,sides:5,tint:hemp});
  addSpar(mesh,{from:[head[0],head[1]-.06,head[2]],to:[head[0],head[1]-.24,head[2]],radius:()=>.055,seed:2250,sides:9,steps:1,finish:()=>[.5,.2,.2]});
  for(const side of [-1,1])for(const aft of [-.95,.55]){
    const foot=z+aft, x=side*(half(foot)-.03);
    agedCord(mesh,{points:[[.03,4.40,z-.05],[side*half(foot)*.5+.01,lerp(4.40,1.4,.5)-.03,z+aft*.5],[x,y+railHeight(foot)+.10,foot]],radius:.0115,segments:9,sides:5,tint:tarred});
    lashing(mesh,{at:[x,y+railHeight(foot)+.13,foot],along:[side*-.5,1,0],radius:.012,turns:5,rope:.009,tint:tarred});
  }
  // Halyard of the flag, frapped round the mast and coiled on its pin.
  agedCord(mesh,{points:[[.10,5.02,z-.06],[.115,3.6,z-.04],[.14,2.5,z+.01],[.125,2.12,z+.03]],radius:.006,segments:10,sides:4,tint:hemp});
  coilOnPin(mesh,[.135,2.05,z+.04]);
}
function coilOnPin(mesh,[x,y,z]) {
  piece(mesh,[.05,.035,.20],[x-.02,y,z],{seed:2261,coat:.1,rub:.6,stock:.6});
  const points=Array.from({length:49},(_,i)=>{ const a=i*TAU/12; return [x+.018+.008*wander(i*.4,3),y-.15+.17*Math.cos(a)*(1+.05*wander(i*.3,1)),z+.055*Math.sin(a)]; });
  agedCord(mesh,{points,radius:.008,segments:74,sides:4,tint:hemp});
}

/** A faded swallowtail that streams with the wind. Its fly has been whipped to threads. */
function flag(mesh,[x,top,z],long,high) {
  const columns=22,rows=12, point=(i,j)=>{
    const hem=j/rows, notch=.26*(1-Math.abs(2*hem-1)), fray=i===columns?.075*chance(j*5.7)+.05*(j%2):0;
    const t=i/columns*(1-notch-fray), taper=high*(1-.22*i/columns), y=top-.5*(high-taper)-taper*hem;
    // Sun and salt have taken the dye from the fly; the hoist and one mended square have kept theirs.
    const worn=.5+.5*wander(t*6+hem*2,3), patch=Math.abs(t-.33)<.10&&Math.abs(hem-.62)<.17;
    const ink=patch?[.205,.150,.092]:[lerp(.300,.335,t),lerp(.050,.128,t),lerp(.036,.086,t)].map(v=>v*(.72+.42*worn)*(j===0||j===rows?.72:1));
    return {p:[x,y,z-long*t],cloth:[t,long,hem],ink:i<1?[.24,.20,.14]:ink};
  };
  for(let i=0;i<columns;i++)for(let j=0;j<rows;j++){
    const a=point(i,j),b=point(i+1,j),c=point(i+1,j+1),d=point(i,j+1);
    mesh.tri(a.p,b.p,c.p,[a.ink,b.ink,c.ink],14,[a.cloth,b.cloth,c.cloth]);
    mesh.tri(a.p,c.p,d.p,[a.ink,c.ink,d.ink],14,[a.cloth,c.cloth,d.cloth]);
  }
}

/** The lamp post by the gangway. The caller fits the burner; this is the timber and the cage. */
function lampPost(mesh,[x,y,z],wickY) {
  addSpar(mesh,{from:[x,y-.02,z],to:[x+.01,wickY-.46,z],radius:t=>.085-.018*t,seed:2300,sides:10,steps:8,crook:.02,finish:t=>[.2,.55*Math.exp(-(((t-.4)/.2)**2)),.2]});
  const collar=(...form)=>band(mesh,[x,wickY,z],...form);
  collar(-.47,-.32,.10,.25);collar(-.32,-.28,.27,.27);
  collar(.27,.31,.29,.29);collar(.31,.50,.27,.09);collar(.50,.58,.06,.075);
  for(let i=0;i<4;i++){
    const a=(i+.5)*Math.PI/2, px=x+.215*Math.sin(a), pz=z+.215*Math.cos(a);
    iron(mesh,[.024,.62,.024],[px,wickY,pz],a);
  }
  for(const h of [-.09,.1])for(let i=0;i<4;i++){ const a=i*Math.PI/2; iron(mesh,[.30,.010,.010],[x+.158*Math.sin(a),wickY+h,z+.158*Math.cos(a)],a); }
}

function gear(mesh,half,length,y) {
  // A spare sweep along the after deck, on two chocks.
  addSpar(mesh,{from:[1.52,y+.10,-2.62],to:[1.40,y+.115,-5.55],radius:t=>.034+.012*t,seed:2400,sides:9,steps:9,crook:.02,finish:t=>[.05,.7*smooth(.16,.05,t)+.15,.3]});
  piece(mesh,[.17,.024,1.18],[1.375,y+.112,-6.08],{seed:2410,turn:[0,.05,0],coat:.12,rub:.3,stock:.35,bevel:.01});
  for(const z of [-3.3,-5.2])piece(mesh,[.34,.07,.09],[1.46,y+.035,z],{seed:2420-z,grain:'x',coat:.3});
  coil(mesh,[-1.15,y,-6.35],.25,.019,7,4);
  coil(mesh,[.95,y,6.35],.27,.021,8,9);
  for(const [x,h,z,turn,n] of [[1.38,0,.72,.2,1],[1.55,0,1.24,-.35,2],[1.44,.20,.98,.55,3],[1.86,0,.86,1.4,4]])sack(mesh,[x,y+h,z],turn,n);
  // Her anchor cable leads over a worn fairlead and away under the water.
  agedCord(mesh,{points:[[1.0,y+.03,6.1],[.62,y+.05,6.75],[.52,y+.13,7.3],[.50,y+.40,7.66],[.52,y+.36,7.86],[.62,.75,8.35],[.86,.02,9.15],[1.2,-.9,10.3]],radius:.026,segments:44,sides:6,tint:scale3(hemp,.7)});
  piece(mesh,[.34,.10,.15],[.50,y+.405,7.70],{seed:2440,turn:[0,.55,0],coat:.2,rub:.7});
  // Sheet lead and iron over old wounds.
  for(const [side,z,h,w,tall] of [[-1,2.15,.46,.62,.26],[-1,-3.35,.60,.40,.20],[1,-.6,.42,.7,.24]])
    iron(mesh,[.012,tall,w],[side*(half(z)*sideAt(h)+.022),h,z],0);
}

/** Build her into the mesh. deckY is where cargo and boots stand. */
export function addSupplyLighter(mesh,{halfWidth,halfLength:length,deck:y}) {
  const half=deckPlan(halfWidth,length);
  planking(mesh,half,length);
  wales(mesh,half,length);
  deck(mesh,half,length,y);
  bulwark(mesh,half,length,y);
  let n=0;
  for(const side of [-1,1]){
    for(const z of [-4.9,-.6,3.5])ropeFender(mesh,half,side,z+.2*wander(n,2),y-.16,++n);
    for(const z of [-2.7,1.5])logFender(mesh,half,side,z,y-.42,++n);
  }
  awning(mesh,y);
  crate(mesh,[-.86,-3.15],[1.22,.86,.92],.05,y,31);crate(mesh,[.50,-3.95],[1.12,.80,.88],-.07,y,42);
  crate(mesh,[.42,-2.42],[1.04,.74,.86],.12,y,57);crate(mesh,[-.84,-3.1],[.74,.52,.62],-.2,y+.91,63);
  crate(mesh,[-.52,1.62],[1.16,.84,.94],-.04,y,71);
  sheeted(mesh,[.50,3.28],[1.24,.92,1.02],.06,y);
  bitts(mesh,1.62,y,-5.86,2500);bitts(mesh,1.38,y,5.62,2520);bitts(mesh,-1.62,y,5.72,2540);
  rig(mesh,half,y,4.75);
  flag(mesh,[.03,5.06,4.66],1.62,.66);
  gear(mesh,half,length,y);
  lampPost(mesh,[-1.42,y,-5.89],3.5);
}

/** The hinged gangway: its hinge at the origin, its foot on a roller at +Z, the walk along y=0. */
export function addBrow(mesh,length,width=1.42) {
  for(const side of [-1,1]){
    const x=side*(width/2-.06);
    piece(mesh,[.10,.19,length],[x,-.135,length/2],{seed:2600+side,coat:.55,rub:.15,stock:side>0?.7:.18});
    for(let z=.35,i=0;z<length-.1;z+=1.27,i++){
      const lean=.04*wander(i,side+4);
      piece(mesh,[.055,1.02,.06],[x+side*.075,.40,z],{seed:2620+i*3+side,grain:'y',turn:[lean,0,.4*lean],coat:.15,rub:.25,stock:i===2?.85:.25});
    }
    const line=Array.from({length:23},(_,i)=>{ const z=.35+i*1.27/4, sag=Math.sin(Math.PI*(i%4)/4); return [x+side*.075,.875-.10*sag,Math.min(z,length)]; });
    agedCord(mesh,{points:line,radius:.016,segments:66,sides:5,tint:hemp});
    iron(mesh,[.03,.10,.42],[x,-.03,.12]);
  }
  for(let z=.02,i=0;z<length-.02;i++){
    const w=.20+.07*chance(i*3.7), fresh=chance(i*2.1)>.88;
    piece(mesh,[width-.03*chance(i),.042,Math.min(w,length-z)-.012],[.012*wander(i*1.7,2),-.021+.003*wander(i,5),z+w/2],{seed:2700+i*7,grain:'x',coat:.05,
      rub:.22+.2*chance(i*5.3),stock:fresh?.85:.2+.3*chance(i),material:agedDeck,turn:[0,.012*wander(i,8),0]});
    // Cleats, worn round in the middle, for the days when the tide has dropped away.
    if(i%2)piece(mesh,[width-.32,.026,.045],[0,.012,z+w/2],{seed:2800+i,grain:'x',coat:.1,rub:.7,stock:.3});
    z+=w;
  }
  addGeometry(mesh,new CylinderGeometry(.052,.052,width-.04,10).rotateZ(Math.PI/2).translate(0,-.20,length-.16),rust,rustedIron);
}
