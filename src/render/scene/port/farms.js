// What the hill households grow and keep outdoors. Where it all stands is in world/home-farms.js.
import * as T from 'three';
import {fields,fromLane,tillable,yards} from '../../../world/home-farms.js';
import {ground} from '../../../world/port-shores.js';
import {mossBanks,shakes,uprights} from './decay.js';
import {cargo,dark,hemp,timber} from './fittings.js';
import {fishRack} from './harvest.js';
import {pi} from './kit.js';

const at=(x,z)=>ground('home',x,z);
const straw=0x625a42, dried=0x8f7f57;

// Triangles that carry their own colours, for ground and leaves.
function sheet() {
  const pos=[],col=[],nor=[],idx=[],c=new T.Color();
  return {
    vertex(x,y,z,hex,shade,n=[0,1,0]) {
      c.setHex(hex).multiplyScalar(shade);
      pos.push(x,y,z);nor.push(...n);col.push(c.r,c.g,c.b);
      return pos.length/3-1;
    },
    face:(...v)=>idx.push(...v),
    lay(K,g,kind,smooth) {
      if(!idx.length)return;
      const geo=new T.BufferGeometry();
      geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
      geo.setAttribute('normal',new T.Float32BufferAttribute(nor,3));
      geo.setIndex(idx);
      if(smooth)geo.computeVertexNormals();
      K.mesh(g,geo,kind,0xffffff).userData.grit=.9;
      geo.setAttribute('color',new T.Float32BufferAttribute(col,3));
    },
  };
}

const soil={oats:0x4b442f,kale:0x3b342a,tilled:0x39332b,hay:0x4b4c30};
const spacing=.8;

// Ridges follow the slope's contour, so rain does not carry the soil away down the furrows.
function furrows(K,g,{crop,x:[x0,x1],d:[d0,d1]}) {
  const earth=sheet(), rows=Math.round((d1-d0)/spacing)*2, runs=Math.round((x1-x0)/(crop==='tilled'?.5:1)), high={hay:.05,oats:.1,kale:.17,tilled:.14}[crop];
  const loose=crop==='tilled'?.06:.028;
  const bend=x=>.7*Math.sin(x*.21+d0);
  let below=[];
  const ridges=[];
  for(let j=0;j<=rows;j++) {
    const line=[], ridge=[];
    for(let i=0;i<=runs;i++) {
      const x=x0+(x1-x0)*i/runs+K.rand(-.12,.12),z=-(d0+j*spacing/2+bend(x));
      if(!tillable(x,z)){line.push(-1);ridge.push(null);continue;}
      // The worked earth runs out under the turf on every side.
      const top=j%2, edge=j===0||j===rows||i===0||i===runs||[-1.1,1.1].some(q=>!tillable(x+q,z)||!tillable(x,z+q)), y=at(x,z)+(edge?-.16:.07+top*high+K.rand(-loose,loose));
      line.push(earth.vertex(x,y,z,soil[crop],(top?1:crop==='hay'?.86:.52)*K.rand(.78,1.16)));
      ridge.push(top&&!edge?[x,y,z]:null);
    }
    for(let i=1;i<line.length && below.length;i++) {
      const [a,b,c,d]=[below[i-1],below[i],line[i],line[i-1]];
      if(Math.min(a,b,c,d)>=0)earth.face(a,b,c,a,c,d);
    }
    if(j%2)ridges.push(ridge);
    below=line;
  }
  earth.lay(K,g,'plain',true);
  return ridges;
}

// Five folded leaves round a stalk.
function rosette(K,leaves,x,y,z,size) {
  const turn=K.rand(0,6),hue=K.rand()<.25?0x5e6f45:0x44593b;
  for(let k=0;k<5;k++) {
    const a=turn+k*2.45,r=size*K.rand(.7,1.1),co=Math.cos(a),si=Math.sin(a),up=size*K.rand(.45,.95),w=r*.42,n=[co*.4,.9,si*.4];
    const root=leaves.vertex(x,y,z,hue,.45,n),tip=leaves.vertex(x+r*co,y+up*.72,z+r*si,hue,1.25,n);
    const s=[-1,1].map(q=>leaves.vertex(x+.6*r*co-q*w*si,y+up,z+.6*r*si+q*w*co,hue,q<0?.8:1.05,n));
    leaves.face(root,s[0],tip,root,tip,s[1]);
  }
}

function tuft(K,blades,x,y,z,h) {
  for(let k=0;k<4;k++) {
    const u=x+K.rand(-.13,.13),v=z+K.rand(-.07,.07),w=K.rand(.012,.024),t=h*K.rand(.6,1.15),n=[K.rand(-.3,.3),.8,K.rand(0,.5)];
    const shade=K.rand(.7,1.15);
    blades.face(blades.vertex(u-w,y-.03,v,straw,.45,n),blades.vertex(u+w,y-.03,v,straw,.45,n),blades.vertex(u+K.rand(-.07,.07),y+t,v+K.rand(-.05,.05),straw,shade,n));
  }
}

// Hay raked into a cock, thatched by its own fall and held down with two stoned ropes.
function haycock(K,g,x,z,size) {
  const y=at(x,z)-.12,lean=K.rand(-.1,.1);
  const profile=[[.86,0],[1.02,.24],[1,.62],[.8,1.12],[.48,1.55],[.16,1.82],[0,1.86]];
  const body=new T.LatheGeometry(profile.map(([r,h])=>new T.Vector2(r*size,h*size)),13);
  const {position:p}=body.attributes, reach=(a,h)=>1+.07*Math.sin(a*3+x)+.05*Math.sin(a*7+h*5+z);
  for(let i=0;i<p.count;i++) {
    const h=p.getY(i),k=reach(Math.atan2(p.getZ(i),p.getX(i)),h);
    p.setXYZ(i,p.getX(i)*k+lean*h,h,p.getZ(i)*k);
  }
  body.computeVertexNormals();
  const heap=K.mesh(g,body,'plain',dried,x,y,z);
  heap.userData.grit=.9;
  const {color}=body.attributes;
  for(let i=0;i<p.count;i++) {
    const a=Math.atan2(p.getZ(i),p.getX(i)),k=(.62+.2*Math.sin(a*5+x)+.16*Math.sin(a*11))*(.72+.28*Math.min(1,p.getY(i)));
    color.setXYZ(i,color.getX(i)*k,color.getY(i)*k,color.getZ(i)*k);
  }
  // Loose stalks hang down all over it and spread at the foot.
  const stalks=sheet();
  for(let i=0;i<150;i++) {
    const t=1-Math.sqrt(K.rand(0,.97)),k=Math.min(profile.length-2,Math.floor(t*(profile.length-1))),f=t*(profile.length-1)-k;
    const [r0,h0]=profile[k],[r1,h1]=profile[k+1],h=(h0+(h1-h0)*f)*size+.05,a=K.rand(0,2*pi),q=(r0+(r1-r0)*f)*size*reach(a,h);
    const co=Math.cos(a),si=Math.sin(a),w=K.rand(.02,.05),l=K.rand(.16,.4),turn=K.rand(-.12,.12),n=[co*.7,.6,si*.7],shade=K.rand(.6,1.15);
    const px=x+q*co+lean*h,pz=z+q*si;
    stalks.face(stalks.vertex(px-w*si,y+h,pz+w*co,dried,shade*.8,n),stalks.vertex(px+w*si,y+h,pz-w*co,dried,shade*.8,n),
      stalks.vertex(px+(.07+l*.3)*co-turn*si,y+h-l*.8,pz+(.07+l*.3)*si+turn*co,dried,shade,n));
  }
  stalks.lay(K,g,'plain',false);
  for(const a of [.4,.4+pi/2]) {
    const line=[-1,-.72,-.4,0,.4,.72,1].map(t=>{
      const r=Math.abs(t)*1.06*size,h=size*(t===0?1.88:1.9*Math.sqrt(Math.max(0,1-Math.abs(t)**1.7))+.04);
      return [x+Math.cos(a)*r*Math.sign(t)+lean*h,y+Math.max(h,.42),z+Math.sin(a)*r*Math.sign(t)];
    });
    K.rope(g,hemp,line,.018,14,'plain',4);
    for(const [u,v,w] of [line[0],line.at(-1)])
      K.mesh(g,new T.DodecahedronGeometry(.15),'rock',0x847d70,u,v-.12,w,[a,u,0]).userData.slab=true;
  }
}

// Sheaves of oats stood head to head to dry.
function stook(K,g,x,z) {
  const turn=K.rand(0,3);
  for(let i=0;i<6;i++) {
    const s=i%2?1:-1,along=(Math.floor(i/2)-1)*.36,h=K.rand(.95,1.15);
    const px=x+along*Math.cos(turn)-s*.24*Math.sin(turn),pz=z-along*Math.sin(turn)-s*.24*Math.cos(turn);
    const sheaf=new T.CylinderGeometry(.21,.17,h,7,2),p=sheaf.attributes.position;
    for(let j=0;j<p.count;j++)if(Math.abs(p.getY(j))<.01){p.setX(j,p.getX(j)*.6);p.setZ(j,p.getZ(j)*.6);}
    sheaf.computeVertexNormals();
    K.mesh(g,sheaf,'plain',straw,px,at(px,pz)+h*.48,pz,[-s*.23,turn,K.rand(-.07,.07),'YXZ'],K.rand(.55,.9)).userData.grit=.9;
  }
}

function field(K,g,plot) {
  const ridges=furrows(K,g,plot), growth=sheet(), {crop}=plot;
  for(const ridge of ridges)for(let i=1;i<ridge.length;i++) {
    const a=ridge[i-1],b=ridge[i];
    if(!a||!b||crop==='tilled')continue;
    const n=crop==='kale'?2:3;
    for(let k=0;k<n;k++) {
      if(K.rand()<.1)continue;
      const t=(k+K.rand(.2,.8))/n,[x,y,z]=a.map((q,j)=>q+(b[j]-q)*t);
      if(crop==='kale')rosette(K,growth,x,y,z,K.rand(.24,.42));
      else tuft(K,growth,x,y,z,crop==='oats'?.26:.14);
    }
  }
  growth.lay(K,g,crop==='kale'?'moss':'plain',false);
  const [x0,x1]=plot.x,[d0,d1]=plot.d;
  if(crop==='hay')for(const [u,v] of [[.24,.3],[.66,.24],[.45,.7],[.84,.66]]) {
    const x=x0+(x1-x0)*u,z=-d0-(d1-d0)*v;
    if(tillable(x,z))haycock(K,g,x,z,K.rand(.82,1.12));
  }
  if(crop==='oats')for(let i=0;i<9;i++) {
    const x=x0+(x1-x0)*(.2+.3*(i%3))+K.rand(-.4,.4),z=-d0-(d1-d0)*(.2+.3*Math.floor(i/3))-.7*Math.sin(x*.21+d0);
    if(tillable(x,z))stook(K,g,x,z);
  }
}

// Split boards and shakes where a lane passes; farther off a shed has wide boards under a plank roof.
function shed(K,g,{x,z,yaw},near) {
  const w=2.5,d=2,y=Math.min(at(x,z),at(x+1,z),at(x-1,z),at(x,z-1.6)),h=K.rand(1.75,2.1),hut=K.group(g,'shed',x,y,z,yaw);
  hut.position.x+=d/2*Math.sin(yaw);hut.position.z+=d/2*Math.cos(yaw);
  hut.userData.siding=true;
  K.box(hut,'oak',0x1e1a16,0,h/2-.3,-d/2,w-.1,h+.6,d-.1);
  const wall=(frame,half,top)=>{
    const step=near?.22:.41,n=Math.round(2*half/step),pitch=2*half/n;
    for(let i=0;i<n;i++) {
      const u=-half+(i+.5)*pitch;
      if(near)uprights(K,frame,timber,u,0,pitch-.01,-.4,top,1);
      else K.box(frame,'oak',timber,u,top/2-.2+K.rand(-.05,.05),0,pitch-.02,top+.4,.05,[0,0,K.rand(-.012,.012)],K.rand(.7,1.25));
    }
  };
  wall(hut,w/2,h);
  for(const s of [-1,1]) {
    const side=K.group(hut,'side',s*w/2,0,-d/2,s*pi/2);
    side.userData.siding=true;
    wall(side,d/2,h+.1);
  }
  const roof=K.group(hut,'roof',0,h+.62,-d-.15,-pi/2);
  roof.rotation.order='YXZ';roof.rotation.z=-.24;roof.userData.siding=true;
  K.box(roof,'oak',0x241f1a,(d+.5)/2,-.03,0,d+.5,.05,w+.35);
  if(near) {
    shakes(K,roof,1,{from:0,to:d+.55,back:-w/2-.2,front:w/2+.2,course:.25});
    mossBanks(K,roof,1,.4,d,-w/2,w/2,.05,3,Math.round(x*7+z));
  } else for(let i=0;i<8;i++)
    K.box(roof,'oak',dark,(d+.55)/2+K.rand(-.06,.08),.03+.02*(i%2),(i-3.5)*(w+.4)/8,d+.6,.035,(w+.4)/8+.03,[0,K.rand(-.015,.015),0],K.rand(.6,1.2));
  K.box(hut,'oak',dark,.2,h*.44,.06,.78,h*.88,.05);
  K.box(hut,'oak',timber,.2,h*.68,.095,.76,.11,.03);
  K.box(hut,'oak',timber,.2,h*.2,.095,.76,.11,.03);
}

// Rows run across the slope, each at its own height, inside a low fence of driven stakes.
function garden(K,g,{x,z,yaw,w,d}) {
  const co=Math.cos(yaw),si=Math.sin(yaw),world=(u,v)=>[x+u*co+v*si,z+v*co-u*si],leaves=sheet();
  for(let v=-d/2+.5;v<d/2-.3;v+=.78)for(let u=-w/2+.6;u<w/2-.4;u+=1) {
    const [px,pz]=world(u,v),y=at(px,pz),[ax,az]=world(u-.5,v),[bx,bz]=world(u+.5,v);
    K.box(g,'plain',0x40372b,px,y-.06,pz,1.06,.3,.52,[0,yaw,Math.atan2(at(bx,bz)-at(ax,az),1)],K.rand(.75,1.15)).userData.grit=.9;
    for(const s of [-.28,.24])if(K.rand()>.14) {
      const [qx,qz]=world(u+s+K.rand(-.05,.05),v+K.rand(-.05,.05));
      rosette(K,leaves,qx,at(qx,qz)+.1,qz,K.rand(.2,.36));
    }
  }
  leaves.lay(K,g,'moss',false);
  // Open at one corner for the gate.
  const ring=[[-w/2,d/2],[-w/2,-d/2],[w/2,-d/2],[w/2,d/2],[w*.12,d/2]];
  let last=null;
  for(let i=1;i<ring.length;i++) {
    const [a,b]=ring[i-1],[c,e]=ring[i],n=Math.ceil(Math.hypot(c-a,e-b)/.95);
    for(let j=i>1?1:0;j<=n;j++) {
      const [px,pz]=world(a+(c-a)*j/n,b+(e-b)*j/n),y=at(px,pz),h=K.rand(.72,1);
      K.box(g,'oak',dark,px,y+h/2-.15,pz,.075,h+.3,.075,[K.rand(-.09,.09),K.rand(0,1),K.rand(-.09,.09)]);
      const rails=[[px,y+h*.82,pz],[px,y+h*.38,pz]];
      if(last && K.rand()>.07)rails.forEach((p,k)=>K.beam(g,timber,last[k],p,.045,.06));
      last=rails;
    }
  }
}

function washing(K,g,{x,z,yaw}) {
  const co=Math.cos(yaw),si=Math.sin(yaw);
  const [a,b]=[-1,1].map(s=>{
    const px=x+s*1.9*co,pz=z-s*1.9*si,y=at(px,pz);
    K.box(g,'oak',dark,px,y+.95,pz,.09,2.1,.09,[0,0,K.rand(-.06,.06)]);
    return [px,y+1.95,pz];
  });
  const line=t=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t-.6*t*(1-t),a[2]+(b[2]-a[2])*t];
  K.rope(g,hemp,[a,line(.33),line(.66),b],.014,12,'plain',4);
  for(const [i,dye] of [0xb0a68f,0x6d4a3c,0x596467,0x9c9079].entries()) {
    const p=line(.18+.21*i),w=K.rand(.5,.76),h=K.rand(.6,1);
    const cloth=new T.PlaneGeometry(w,h,4,3),q=cloth.attributes.position;
    for(let j=0;j<q.count;j++)q.setZ(j,.05*Math.sin(q.getX(j)*13+i)*(.5-q.getY(j)/h));
    cloth.computeVertexNormals();
    K.mesh(g,cloth,'cloth',dye,p[0],p[1]-h/2,p[2],[K.rand(-.1,.1),yaw,0]);
  }
}

function woodpile(K,g,{x,z,yaw}) {
  const stack=K.group(g,'woodpile',x,at(x,z)-.05,z,yaw);
  for(let r=0;r<5;r++)for(let u=-1.05+(r%2)*.09;u<1.05-r*.05;u+=.19)
    K.cyl(stack,'oak',K.rand()<.5?dark:timber,u,.09+r*.165,K.rand(-.04,.04),.088,.092,K.rand(.75,.95),6,[pi/2,0,0]);
}

export function* farms(kit,K) {
  for(const plot of fields) {
    const g=K.group(null,'field');
    field(K,g,plot);
    kit.include(g);
    yield;
  }
  let g=K.group(null,'yards');
  for(const [i,yard] of yards().entries()) {
    if(i && i%12===0) {
      kit.include(g);
      g=K.group(null,'yards');
      yield;
    }
    if(yard.kind==='garden')garden(K,g,yard);
    else if(yard.kind==='shed')shed(K,g,yard,fromLane(yard.x,yard.z)<16);
    else if(yard.kind==='washing')washing(K,g,yard);
    else if(yard.kind==='woodpile')woodpile(K,g,yard);
    else if(yard.kind==='rack')fishRack(K,g,yard.x,at(yard.x,yard.z),yard.z);
    else cargo(K,g,yard.x,at(yard.x,yard.z),yard.z,yard.yaw,'code','barrel');
  }
  kit.include(g);
}

/** Each field as a patch of its own colour, for the town seen from out at sea. */
export function farmSilhouette(K,g) {
  for(const {crop,x:[x0,x1],d:[d0,d1]} of fields) {
    const patch=sheet(),line=[],n=5,hue={oats:0x4a4229,kale:0x2e3a24,tilled:0x2f2922,hay:0x434528}[crop];
    for(let j=0;j<=n;j++)for(let i=0;i<=n;i++) {
      const x=x0+(x1-x0)*i/n,z=-d0-(d1-d0)*j/n;
      line.push(tillable(x,z)?patch.vertex(x,at(x,z)+.22,z,hue,.8+.1*(j%2)):-1);
      if(!i||!j)continue;
      const k=line.length-1,[a,b,c,d]=[line[k-n-2],line[k-n-1],line[k],line[k-1]];
      if(Math.min(a,b,c,d)>=0)patch.face(a,b,c,a,c,d);
    }
    patch.lay(K,g,'plain',true);
  }
}
