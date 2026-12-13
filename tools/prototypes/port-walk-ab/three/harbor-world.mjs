import * as T from 'three';
export const PLAN=Object.freeze({bounds:[-8,8,-6,6],spawn:[-2,-2.5],sea:[-6,-3],pier:[-3,3,-4,1],room:[1,6,1,5],entry:[1.64,2.76,1],table:[3.15,2.75,4.75,3.70],radius:.20,speed:2.40,interact:1.25,playerX:[-7.50,7.50]});
const TAU=2*Math.PI, R=PLAN.radius, HINGE=1.64, LEAF=1.12, DZ=1.04, TURN=Math.PI*.482;
const lerp=(a,b,t)=>a+(b-a)*t, clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const near=(x,z,otherX,otherZ,range)=>Math.hypot(x-otherX,z-otherZ)<=range;
const blockers=[
  [1,.91,1.64,1.12],[2.76,.91,6,1.12],[1,1,1.19,5],[5.81,1,6,5],[1,4.81,6,5],PLAN.table,
  [3.54,4.37,4.21,4.70],[1.20,3.53,1.66,4.67],[-2.54,-1.64,-1.43,-.67],[-2.69,-.56,-1.95,.11],
  [2.27,-2.85,2.82,-1.68],[-3.04,-3.72,-2.89,.72],[2.90,-3.78,3.05,-2.90],
  [-3.02,-3.86,-.58,-3.68],[.45,-3.86,3.04,-3.68],[-7.41,-1.4,-5.7,.1],[6.07,-.1,7.29,3.25]
];
function circleBox(x,z,b){const dx=x-clamp(x,b[0],b[2]),dz=z-clamp(z,b[1],b[3]);return dx*dx+dz*dz<R*R;}
function leafHit(x,z,angle){
  const dx=x-HINGE,dz=z-DZ,c=Math.cos(angle),s=Math.sin(angle);
  return circleBox(c*dx-s*dz,s*dx+c*dz,[.015,-.043,LEAF-.025,.043]);
}
function land(x,z){return x>=-8&&x<=8&&z>=-3&&z<=6 || x>=-3&&x<=3&&z>=-4&&z<=-3;}
function blocked(x,z,door){
  for(const [dx,dz] of [[0,0],[R,0],[-R,0],[0,R],[0,-R]]) if(!land(x+dx,z+dz)) return true;
  return blockers.some(b=>circleBox(x,z,b)) || leafHit(x,z,door);
}
export function createState(seed={}){
  return {x:PLAN.spawn[0],z:PLAN.spawn[1],door:0,desired:0,inside:false,arrived:false,visited:false,returned:false,
    angle:0,angleTarget:0,heading:0,moving:0,walk:0,time:0,warning:'',tipTime:0,...seed};
}
export const doorInReach=s=>near(s.x,s.z,2.2,DZ,PLAN.interact);
export function useDoor(s){
  if(!doorInReach(s)) return false;
  const next=s.desired===0?-TURN:0;
  for(let i=1;i<=12;i++){
    if(leafHit(s.x,s.z,lerp(s.door,next,i/12))){
      s.warning='门边让一步。';s.tipTime=1.5;return false;
    }
  }
  s.desired=next; return true;
}
export function inputVector(keys){
  return [Number(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft')),
    Number(keys.has('KeyW')||keys.has('ArrowUp'))-Number(keys.has('KeyS')||keys.has('ArrowDown'))];
}
export function advance(s,dt,ix,iz){
  const t=Math.min(Math.max(dt,0),.05);s.time+=t;s.tipTime=Math.max(0,s.tipTime-t);
  s.angle+=(s.angleTarget-s.angle)*(1-Math.exp(-t*8));
  const next=s.door+(s.desired-s.door)*Math.min(1,t*12);
  if(!leafHit(s.x,s.z,next)) s.door=Math.abs(s.desired-next)<.002?s.desired:next;
  let distance=0;
  if(ix||iz){
    const rate=t*PLAN.speed/Math.hypot(ix,iz),dx=ix*rate,dz=iz*rate,n=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.04));
    for(let i=0;i<n;i++){
      const x=s.x,z=s.z;
      const candidateX=clamp(x+dx/n,...PLAN.playerX);
      if(!blocked(candidateX,z,s.door))s.x=candidateX;
      if(!blocked(s.x,z+dz/n,s.door))s.z+=dz/n;
      distance+=Math.hypot(s.x-x,s.z-z);
    }
    if(distance>1e-5)s.heading=Math.atan2(ix,iz);
  }
  s.moving+=(Number(distance>1e-5)-s.moving)*Math.min(1,t*11);
  s.walk+=distance*9;
  s.arrived ||= near(s.x,s.z,2.2,.64,.92);
  s.inside=s.x>1.17&&s.x<5.83&&s.z>1.16&&s.z<4.84;
  s.visited ||= s.inside&&s.z>2;
  s.returned ||= s.visited&&s.z<-.45&&Math.abs(s.x)<3;
}
export function adjustView(s,direction){s.angleTarget=clamp(s.angleTarget+direction*.155,-.46,.46);}
export function cameraFor(s,c,width,height,settle=false){
  const inner=s.inside, a=s.angle;
  const inspection=inner?0:clamp((2.25-Math.hypot(s.x-2.2,s.z-1.04))/1.52,0,1);
  const center=inner?new T.Vector3(3.22,1.20,2.65):new T.Vector3(.28+.65*inspection,.75+.33*inspection,-.16+.29*inspection);
  center.x+=(s.x-(inner?3.2:-.7))*(inner?.12:.11);center.z+=(s.z-(inner?2.6:-1.35))*.11;
  const dx=inner?4.0:8.8,dz=inner?-6.0:-13.5,dy=inner?6.2:10.8;
  const eye=new T.Vector3(-(center.x+dx*Math.cos(a)+dz*Math.sin(a)),center.y+dy,center.z+dz*Math.cos(a)-dx*Math.sin(a));
  center.x*=-1; // right-handed Three basis: present logical +X east on the screen's right
  const full=inner?8.3:lerp(16.15,12.9,inspection),r=width/Math.max(height,1);
  const k=settle?1:.20;
  c.position.lerp(eye,k);c.userData.aim??=center.clone();c.userData.aim.lerp(center,k);c.lookAt(c.userData.aim);
  c.userData.span=lerp(c.userData.span??full,full,k);
  const w=c.userData.span*Math.max(1/1.36,r/1.36),h=w/r;
  c.left=-w/2;c.right=w/2;c.top=h/2;c.bottom=-h/2;c.updateProjectionMatrix();c.updateMatrixWorld();
}
function random(seed){let a=seed>>>0;return()=>{a=(Math.imul(1664525,a)+1013904223)>>>0;return a/4294967296;};}
function pigment(kind,base,seed){
  const noise=random(seed),n=64,data=new Uint8Array(n*n*4);
  const colors=new T.Color(base).convertLinearToSRGB();
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const o=(j*n+i)*4;
    let m;
    if(kind==='wood'){
      const fine=Math.sin((i+Math.sin(j*.19)*1.3)*2.2),coarse=Math.sin(i*.63+j*.095);
      const grain=Math.pow(.5+.5*Math.sin(i*.95+Math.sin(j*.094)*1.5),11);
      const salt=Math.max(0,Math.sin(i*.21+j*.2)*Math.sin(j*.18));
      m=.88+fine*.035+coarse*.085-grain*.1+salt*.09+(noise()-.5)*.12;
    } else m=.88+(noise()-.5)*.24+Math.sin(i*.27)*Math.sin(j*.34)*.10;
    data[o]=clamp(colors.r*255*m,0,255);data[o+1]=clamp(colors.g*255*m,0,255);data[o+2]=clamp(colors.b*255*m,0,255);data[o+3]=255;
  }
  const tex=new T.DataTexture(data,n,n,T.RGBAFormat);tex.wrapS=tex.wrapT=T.RepeatWrapping;
  tex.colorSpace=T.SRGBColorSpace;tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;
  tex.generateMipmaps=true;tex.needsUpdate=true;return tex;
}
const palettes={dock:[0x5f5446,0x645c4e,0x56504b,0x655741,0x726752,0x5b564e],interior:[0x5c4b3d,0x695748,0x705b46,0x604c40,0x514338],wall:[0x656e64,0x6c756b,0x768071,0x7d8172,0x666a5a,0x555e56],stone:[0x454f53,0x505951,0x58615b,0x495858,0x5f665e,0x363d42],roof:[0x39464b,0x415159,0x485358,0x34424c,0x505b5e]};
export function makeScene(){
  const scene=new T.Scene(),stage=new T.Group(),r=random(9848);
  // Logical plan x=East,z=North remains unchanged. Reflect only the Three presentation.
  stage.name='shore presentation';stage.scale.x=-1;scene.add(stage);
  scene.background=new T.Color(0x253d50);scene.fog=new T.FogExp2(0x344e60,.040);
  const pick=list=>list[Math.floor(r()*list.length)];
  const project={scene,lights:[],water:[],lamps:[],roof:null,front:null,door:null,player:null};
  function plain(color,roughness=.77,opt={}){return new T.MeshStandardMaterial({color,roughness,...opt});}
  function textureSet(colors,kind,roughness,seed){return colors.map((c,i)=>{
    const mat=plain(0xffffff,roughness,{map:pigment(kind,c,seed+i)});
    mat.userData.previewColor=c;return mat;
  });}
  const dock=textureSet(palettes.dock,'wood',.45,1),floor=textureSet(palettes.interior,'wood',.69,19);
  const wall=textureSet(palettes.wall,'wood',.86,31),roofMat=textureSet(palettes.roof,'stone',.69,41);
  const stone=textureSet(palettes.stone,'stone',.62,53);
  const trim=plain(0x363937,.66),lightTrim=plain(0x83785b,.61),oak=plain(0x513b29,.52),edge=plain(0x785539,.53);
  const slate=plain(0x2e3c44,.65),iron=plain(0x292e31,.38,{metalness:.57}),copper=plain(0x8b5b33,.5,{metalness:.25});
  const plaster=plain(0x837b60,.9),seam=plain(0x293439),moss=[plain(0x535b3d),plain(0x3d523e),plain(0x4c674b)];
  const waterMarks=[plain(0x5b8090,.42),plain(0x73919b,.42)],wetStone=plain(0x384f5d,.18,{metalness:.27});
  const rope=plain(0x847352),black=plain(0x211911),paper=plain(0xc3aa77,.89),ink=plain(0x6b5946);
  const linen=plain(0x8a7660,.93),bottle=plain(0x48655d,.27),amber=plain(0xffbc5d,.4,{emissive:0xffa63c,emissiveIntensity:1.35});
  const dimAmber=plain(0xbb7940,.42,{emissive:0xc58140,emissiveIntensity:.44});
  const silver=plain(0x778687,.31,{metalness:.48});
  const cache=new Map();
  const geometry=(key,fn)=>{if(!cache.has(key))cache.set(key,fn());return cache.get(key);};
  function mesh(parent,g,mat,x=0,y=0,z=0){
    const m=new T.Mesh(g,mat);m.position.set(x,y,z);m.castShadow=m.receiveShadow=true;parent.add(m);return m;
  }
  function group(p,x=0,y=0,z=0){const g=new T.Group();g.position.set(x,y,z);p.add(g);return g;}
  function box(p,x,y,z,w,h,d,mat){
    const m=mesh(p,geometry('unit-box',()=>new T.BoxGeometry()),mat,x,y,z);m.scale.set(w,h,d);return m;
  }
  function oval(p,x,y,z,a,b,c,mat,detail=1){
    const m=mesh(p,geometry('ico'+detail,()=>new T.IcosahedronGeometry(1,detail)),mat,x,y,z);m.scale.set(a,b,c);return m;
  }
  function tube(p,points,radius,mat,segments=12){
    const g=new T.TubeGeometry(new T.CatmullRomCurve3(points.map(v=>new T.Vector3(...v))),segments,radius,5,false);
    return mesh(p,g,mat);
  }
  function cyl(p,x,y,z,rt,rb,h,mat,n=10){return mesh(p,geometry('c'+[rt,rb,h,n],()=>new T.CylinderGeometry(rt,rb,h,n)),mat,x,y,z);}
  function strut(p,a,b,r,mat,n=7){
    const x=new T.Vector3(...a),y=new T.Vector3(...b),v=y.clone().sub(x);
    const m=mesh(p,geometry('unit-strut'+n,()=>new T.CylinderGeometry(1,1,1,n)),mat);
    m.position.copy(x.add(y).multiplyScalar(.5));m.scale.set(r,v.length(),r);
    m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),v.normalize());return m;
  }
  const water=plain(0x29485c,.32,{metalness:.13});
  water.onBeforeCompile=sh=>{
    sh.uniforms.clockT={value:0};project.water.push(sh.uniforms.clockT);
    sh.vertexShader='varying vec3 surfP;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nsurfP=(modelMatrix*vec4(position,1.)).xyz;');
    sh.fragmentShader='varying vec3 surfP;\nuniform float clockT;\n'+sh.fragmentShader.replace('#include <color_fragment>',String.raw`#include <color_fragment>
      float a=sin(surfP.z*14.5+sin(surfP.x*4.3+clockT*.63)*.7+clockT*1.7);
      float b=sin(surfP.x*11.7+surfP.z*7.0-clockT*1.2);
      float fleck=pow(max(0.,a*.72+b*.28),8.);
      float reach=exp(-pow((surfP.x-2.45)*.86,2.))*exp((min(surfP.z, -3.)+3.)*.55);
      diffuseColor.rgb*=.83+.17*a+.12*b;
      diffuseColor.rgb+=vec3(.052,.083,.116)*fleck+vec3(.17,.073,.02)*reach*fleck;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.255,.326,.354),(1.-smoothstep(0.,.26,abs(surfP.z+3.10)))*.23*fleck);
    `);
  };
  const sea=box(stage,0,-.43,-13.5,62,.08,21.5,water);sea.castShadow=false;
  box(stage,0,-.56,1.64,16,.78,9.27,stone[0]);
  for(let row=0;row<2;row++)for(let i=0;i<33;i++){
    const x=-7.88+i*.49+(row?.12:0),len=.43+r()*.12;
    box(stage,x,-.27+row*.31,-3.05+(r()-.5)*.12,len,.29,.48,pick(stone)).rotation.z=(r()-.5)*.11;
    if(i%4===0)oval(stage,x,.10,-3.13,.24,.028,.12,pick(moss),0);
  }
  for(let j=0;j<10;j++)for(let i=0;i<18;i++){
    const x=-7.6+i*.89+(j%2?.20:0),z=-2.74+j*.86;
    const s=box(stage,x,.066+r()*.015,z,.86+r()*.07,.15,.78+r()*.06,pick(stone));
    s.rotation.y=(r()-.5)*.12;
    if(r()<.22 && !(x>-.6&&x<6.2&&z>-.2&&z<5.3)){
      for(let k=0;k<3;k++)oval(stage,x+(r()-.5)*.52,.149,z+(r()-.5)*.52,.10+r()*.08,.006,.07,pick(moss),0);
    }
  }
  for(let i=0;i<82;i++){
    const x=-7.8+r()*15.6,z=-2.8+r()*8.6;
    if(x>-3&&x<3&&z<1.08||x>.7&&x<6.1&&z>.85&&z<5.2)continue;
    const m=oval(stage,x,.153+r()*.006,z,.13+r()*.24,.005,.09+r()*.11,wetStone,0);
    m.castShadow=false;
  }
  for(let j=0;j<3;j++)box(stage,0,-.05,-3.50+j*2.16,6.12,.24,.18,trim);
  for(let i=0;i<24;i++){
    const x=-2.88+i*.25;
    const p=box(stage,x,.127+r()*.012,-1.51,.237,.145,4.99,pick(dock));p.rotation.y=(r()-.5)*.004;
    for(const z of [-3.66,-1.56,.72]) for(const xi of [-.072,.079]) cyl(stage,x+xi,.204,z,.011,.011,.007,iron,5);
    if(i%3===0)box(stage,x+.086,.207,-2.3+r()*.40,.007,.002,.21,lightTrim).castShadow=false;
  }
  for(const x of [-2.99,2.99])for(const z of [-3.82,-2.83,-1.35,.47]){
    box(stage,x,.03,z,.22,1.57,.23,pick(dock));box(stage,x,.835,z,.28,.07,.29,trim);
    box(stage,x,-.18,z,.245,.10,.25,pick(moss));
  }
  for(const z of [-3.80,-2.71,-1.42,.30]){
    if(z>.4)continue;
    box(stage,-2.96,.69,z+.45,.09,.145,.99,pick(dock));
    box(stage,-2.96,.31,z+.45,.055,.065,.99,trim);
  }
  for(const [x,z,w] of [[-1.79,-3.77,2.35],[1.72,-3.77,2.55],[2.97,-3.28,.08]]){
    box(stage,x,.68,z,w,.14,w<1?1.08:.075,pick(dock));box(stage,x,.32,z,w,.067,w<1?1.08:.056,trim);
  }
  for(const x of [-1.07,1.02]){
    cyl(stage,x,.31,-3.70,.115,.144,.53,oak);
    cyl(stage,x,.577,-3.70,.167,.145,.08,trim);
    for(let q=0;q<3;q++){
      const coil=mesh(stage,new T.TorusGeometry(.131,.026,5,24),rope,x,.40+q*.028,-3.70);coil.rotation.x=Math.PI/2;
    }
  }
  function crate(p,x,z,w=.86,h=.65,d=.64){
    const g=group(p,x,.19,z);
    box(g,0,h*.50,0,w,h,d,pick(floor));
    for(const side of [-1,1])for(let i=0;i<4;i++){
      box(g,0,h*(i+.50)/4,side*(d*.5+.009),w-.009,h/4-.011,.02,pick(dock));
      box(g,side*(w*.5+.006),h*(i+.5)/4,0,.024,h/4-.011,d-.015,pick(dock));
    }
    for(const side of [-1,1]){
      for(const z of [-d*.43,d*.43])box(g,side*w*.458,h*.5,z,.055,h+.018,.059,edge);
      for(const y of [.065,h-.040])box(g,0,y,side*(d*.5+.026),w+.041,.073,.051,oak);
      strut(g,[-w*.42,.110,side*(d*.5+.030)],[w*.42,h-.09,side*(d*.5+.030)],.032,edge,4);
    }
    for(let i=0;i<5;i++)box(g,0,h+.014,(i-2)*d*.18,w-.05,.029,d*.17,pick(floor));
    return g;
  }
  const cargo=crate(stage,-1.99,-1.16,1.04,.72,.77);
  const upper=crate(cargo,.15,-.04,.64,.38,.47);upper.position.y=.735;upper.rotation.y=.13;
  crate(stage,-2.32,-.24,.53,.45,.63);
  function barrel(p,x,y,z,d=.66,height=.86){
    const g=group(p,x,y,z),g2=new T.LatheGeometry([[.82,0],[1,.22],[1.04,.5],[1,.8],[.82,1]].map(([a,b])=>new T.Vector2(a*d*.5,b*height)),14);
    mesh(g,g2,pick(floor));
    for(const q of [.16,.78])cyl(g,0,height*q,0,d*.516,d*.514,.054,iron,14);
    cyl(g,0,height-.014,0,d*.407,d*.407,.037,pick(dock),14);
    for(let i=0;i<11;i++){const a=i*TAU/11;strut(g,[Math.cos(a)*d*.456,height*.20,Math.sin(a)*d*.456],[Math.cos(a)*d*.493,height*.79,Math.sin(a)*d*.493],.007,edge,4);}
    return g;
  }
  barrel(stage,2.55,.19,-2.45,.50,.74);barrel(stage,2.56,.19,-1.87,.45,.61);
  for(let i=0;i<43;i++){
    const z=-2.9+r()*9.0,sgn=i%2?1:-1,x=sgn*(6.4+r()*3.0);
    const m=oval(stage,x,.07+r()*.42,z,.22+r()*.61,.23+r()*.65,.23+r()*.57,pick(stone),0);
    m.rotation.set(r()*.7,r()*6,r()*.3);
    if(i%3===0)oval(stage,x-.1,m.position.y+m.scale.y*.61,z,.15+r()*.3,.026,.13,pick(moss),0);
  }
  for(let i=0;i<32;i++){
    const x=-8+r()*16,z=-5.6+r()*2.4;
    const y=-.406,a=.14+r()*.43;
    const m=box(stage,x,y,z,a,.003,.014,waterMarks[Number(i%3===0)]);
    m.rotation.y=(r()-.5)*.24;m.castShadow=false;
  }
  // Remote breakwater above water: scenery only, outside the playable plan.
  for(let i=0;i<15;i++){
    const x=-13.4+i*.60,z=-8.3-(i/8)*.7;
    oval(stage,x,-.15+r()*.17,z,.48+r()*.9,.24+r()*.42,.34+r()*.43,pick(stone),0).rotation.y=r()*3;
  }

  // The facade, jamb and over-door lintel use PLAN.entry. The opening is not a decal.
  const hut=group(stage),front=group(hut),east=group(hut),roof=group(hut);
  project.front=front;project.east=east;project.roof=roof;
  front.name='south wall';east.name='east wall';roof.name='roof';
  box(hut,3.50,.19,3.0,5.06,.24,4.06,stone[1]);
  for(let i=0;i<22;i++){
    box(hut,1.16+i*.223,.312,3.0,.216,.068,3.81,pick(floor));
  }
  for(let i=0;i<9;i++)box(hut,2.21,.229,.86+i*.02,1.14,.06,.021,pick(stone));
  const horizontalWall=(p,x1,x2,z,y0,y1)=>{
    if(x2<=x1||y1<=y0)return;
    box(p,(x1+x2)*.5,(y0+y1)*.5,z,x2-x1,y1-y0,.195,plaster);
    for(let y=y0+.073;y<y1;y+=.157){
      const h=Math.min(.152,(y1-y)*1.9);
      box(p,(x1+x2)*.5,y,z-.119,x2-x1+.012,h,.058,pick(wall));
    }
  };
  horizontalWall(front,1,1.64,1.015,.33,2.66);
  horizontalWall(front,2.76,3.18,1.015,.33,2.66);
  horizontalWall(front,4.67,6,1.015,.33,2.66);
  horizontalWall(front,1.64,2.76,1.015,2.25,2.66);
  horizontalWall(front,3.18,4.67,1.015,.33,1.24);
  horizontalWall(front,3.18,4.67,1.015,2.04,2.66);
  horizontalWall(hut,1,3.2,4.92,.33,2.66);
  horizontalWall(hut,4.68,6,4.92,.33,2.66);
  horizontalWall(hut,3.2,4.68,4.92,.33,1.19);
  horizontalWall(hut,3.2,4.68,4.92,2.01,2.66);
  for(const [p,x] of [[hut,1.08],[east,5.91]]){
    box(p,x,1.49,3,.168,2.33,3.92,plaster);
    for(let i=0;i<15;i++)box(p,x+(x<3?-.10:.10),.41+i*.151,3,.067,.141,3.93,pick(wall));
  }
  for(const z of [1.04,4.94])for(const x of [1.05,5.94])box(hut,x,1.50,z,.15,2.41,.17,trim);
  for(const x of [1.62,2.78])box(front,x,1.27,.903,.094,1.92,.095,oak);
  box(front,2.20,2.24,.905,1.245,.13,.093,oak);
  box(front,2.20,2.36,.871,1.73,.19,.093,trim).rotation.z=-.013;
  for(let j=0;j<10;j++){
    const w=[.057,.071,.068,.061,.069,.06,.073,.063,.065,.048][j];
    box(front,1.63+j*.126,2.36,.815,w,.013,.009,lightTrim).rotation.z=(j%3-1)*.12;
  }
  function windowGrid(p,x,z,y,w,h,direction){
    const side=.08*direction,g=group(p,x,y,z);
    for(const sx of [-1,1]){
      box(g,sx*w/2,0,side,.078,h+.142,.11,oak);
      box(g,sx*(w/2+.17),0,side+.032*direction,.23,h+.10,.065,pick(wall)).rotation.y=sx*.14;
      for(let j=0;j<6;j++)box(g,sx*(w/2+.17),-.32+j*.128,side+.073*direction,.18,.054,.023,pick(wall));
    }
    for(const y of [-h/2,h/2])box(g,0,y,side,w+.16,.071,.13,edge);
    box(g,0,-h/2-.035,side+.012*direction,w+.24,.064,.22,lightTrim);
    for(let j=0;j<3;j++)for(let i=0;i<2;i++){
      const sx=(j-1)*w/3,sy=(i-.5)*h/2,mat=(j+i)%3?dimAmber:amber;
      box(g,sx,sy,0,w/3-.057,h/2-.054,.026,mat);
    }
    for(const sx of [-1/6,1/6])box(g,sx*w,0,side*.33,.041,h,.065,trim);
    box(g,0,0,side*.33,w,.042,.061,trim);
  }
  windowGrid(front,3.925,1,1.64,1.47,.80,-1);
  windowGrid(hut,3.94,4.92,1.60,1.43,.81,1);
  const door=group(hut,HINGE,.33,DZ);project.door=door;door.name='door';
  for(let i=0;i<7;i++){
    const y=.94,h=1.87;
    box(door,.076+i*.159,y,0,.153,h,.075,floor[i%floor.length]);
  }
  for(const y of [.18,1.65]){
    box(door,LEAF*.49,y,-.047,1.06,.111,.045,edge);
    box(door,.12,y+.025,.045,.21,.048,.021,iron);
  }
  strut(door,[.14,.20,-.066],[.98,1.61,-.066],.034,oak,4);
  for(const z of [-.076,.076])oval(door,.973,1.00,z,.057,.041,.038,copper,1);
  for(const y of [.22,1.61])cyl(door,.02,y,0,.028,.024,.16,iron,8);
  // Slate roof, two overhanging slopes, ridge and individual weathered shingles.
  const roofX=3.48, rise=1.27, ridgeZ=2.98, rafter=2.18,pitch=Math.atan2(rise,rafter);
  for(const side of [-1,1]){
    const g=group(roof,roofX,3.89,ridgeZ);g.rotation.x=side*pitch;
    const L=Math.hypot(rise,rafter);
    box(g,0,-.062,side*L/2,5.63,.16,L+.09,slate);
    for(let line=0;line<10;line++)for(let i=0;i<15;i++){
      const x=-2.64+i*.377+(line%2?.078:0);
      const m=box(g,x,.033-r()*.022,side*(.16+(line+.5)*(L-.16)/10),.354+r()*.036,.046,.265,pick(roofMat));
      m.rotation.y=(r()-.5)*.024;
    }
    box(g,0,-.053,side*(L+.029),5.68,.106,.115,trim);
    for(const x of [-2.77,2.77])box(g,x,.014,side*L*.50,.075,.114,L+.18,edge);
  }
  box(roof,3.48,3.927,2.98,5.59,.105,.21,slate);
  for(let i=0;i<13;i++)box(roof,.97+i*.414,3.98,2.98,.404,.089,.149,pick(roofMat));
  for(const x of [1.09,5.89]){
    const tri=new T.BufferGeometry();
    tri.setAttribute('position',new T.Float32BufferAttribute([x,2.62,.86,x,2.62,5.10,x,3.87,2.98],3));tri.computeVertexNormals();
    mesh(roof,tri,plain(0x61655b,.89,{side:T.DoubleSide}));
  }
  for(let i=0;i<6;i++){
    const y=3.22+i*.168;
    box(roof,5.02,y,3.60,.43+(i%2)*.035,.157,.41,pick(stone));
  }
  box(roof,5.02,4.26,3.60,.57,.107,.51,stone[4]);box(roof,5.02,4.32,3.60,.38,.043,.30,black);
  const canopy=group(roof,2.21,2.29,.55);canopy.rotation.x=-.19;
  for(let i=0;i<10;i++)box(canopy,-.91+i*.203,.035,0,.205,.071,.71,pick(roofMat));
  box(canopy,0,-.04,-.36,2.02,.13,.094,trim);
  for(const x of [1.31,3.11]){
    box(front,x,1.90,.88,.059,.52,.11,trim);
    strut(front,[x,1.87,.84],[x,2.19,.24],.041,edge,4);
  }
  function lantern(p,x,y,z,scale=1,bright=3.8){
    const g=group(p,x,y,z);g.scale.setScalar(scale);
    cyl(g,0,.10,0,.127,.17,.080,iron,8);cyl(g,0,-.136,0,.17,.123,.062,iron,8);
    cyl(g,0,-.014,0,.110,.112,.218,amber,8);
    for(let k=0;k<8;k++){const a=k*TAU/8;strut(g,[.134*Math.cos(a),-.115,.134*Math.sin(a)],[.117*Math.cos(a),.085,.117*Math.sin(a)],.011,copper);}
    const ring=mesh(g,new T.TorusGeometry(.069,.017,5,14),iron,0,.174,0);
    const lamp=new T.PointLight(0xffbc6d,bright*scale,5,2);lamp.position.set(0,-.04,0);g.add(lamp);project.lamps.push([lamp,bright*scale]);
    const glowMat=new T.SpriteMaterial({map:glowTexture(T),color:0xffa951,transparent:true,opacity:.22,depthWrite:false,blending:T.AdditiveBlending});
    const glow=new T.Sprite(glowMat);glow.scale.setScalar(1.34);g.add(glow);
    return g;
  }
  const wallLamp=lantern(hut,2.95,1.89,.715,.76,4.9);
  strut(hut,[2.95,2.09,.715],[2.95,2.09,.91],.029,iron);
  const desk=group(hut,3.95,.34,3.225);
  for(const [x,z] of [[-.67,-.34],[-.67,.34],[.67,-.34],[.67,.34]])box(desk,x,.376,z,.105,.765,.106,oak);
  box(desk,0,.635,0,1.45,.117,.75,oak);
  for(let j=0;j<4;j++)box(desk,0,.75,-.35+j*.235,1.595,.098,.226,pick(floor));
  for(const x of [-.37,.37]){
    box(desk,x,.623,-.398,.64,.114,.057,edge);
    oval(desk,x,.627,-.443,.046,.025,.019,iron,0);
  }
  const tableLamp=lantern(desk,.56,.992,.14,.62,8.4);
  cyl(desk,.56,.825,.14,.112,.107,.031,copper,10);
  const chart=box(desk,-.23,.805,-.05,.60,.007,.40,paper);chart.rotation.y=.08;
  for(let i=0;i<11;i++)box(desk,-.46+i*.039,.809,-.05+.08*Math.sin(i*.72),.04,.002,.009,ink).rotation.y=-Math.sin(i*.45)*.52;
  for(let i=0;i<4;i++){
    box(desk,.24,.82+i*.029,.28,.24,.031,.15,pick(wall)).rotation.y=i*.04;
    box(desk,.24,.824+i*.029,.199,.222,.018,.015,paper);
  }
  cyl(desk,-.55,.861,.18,.060,.044,.129,bottle,9);
  cyl(desk,-.55,.928,.18,.026,.028,.053,copper,8);
  const chair=group(hut,3.88,.34,4.535);
  for(const x of [-.25,.25])for(const z of [-.12,.12])box(chair,x,.22,z,.067,.44,.061,oak);
  box(chair,0,.43,0,.62,.085,.34,pick(floor));
  box(chair,0,.483,0,.54,.038,.28,linen);
  for(const x of [-.26,.26])box(chair,x,.65,.13,.075,.50,.075,edge);
  box(chair,0,.842,.126,.63,.11,.09,oak);
  // West wall's narrow shelves and desk props: none are navigation blockers except their feet.
  const rack=group(hut,1.43,.34,4.06);
  for(const z of [-.46,.46])for(const x of [-.16,.16])box(rack,x,.83,z,.068,1.66,.071,oak);
  for(let y=.16;y<1.5;y+=.38){
    box(rack,0,y,0,.44,.054,1.02,edge);
    for(let j=0;j<5;j++){
      const z=-.37+j*.17;
      if(j%2){cyl(rack,0,y+.095,z,.067,.058,.147,bottle,8);cyl(rack,0,y+.19,z,.023,.028,.061,copper,8);}
      else box(rack,0,y+.095,z,.20,.149,.086,pick(wall)).rotation.x=(j-1)*.11;
    }
  }
  for(let i=0;i<12;i++){
    box(hut,2.42+i*.092,.351,3.72,.087,.008,1.29,i%3===0?trim:linen);
  }
  const landLamp=lantern(stage,-2.85,1.73,-1.23,.82,6.1);
  box(stage,-2.88,.83,-1.35,.137,1.30,.138,trim);
  strut(stage,[-2.88,1.92,-1.35],[-2.85,1.92,-1.23],.035,iron);
  const ropeCoil=[];
  for(let i=0;i<76;i++){const a=i/75*TAU*3.3,q=.075+i*.0044;ropeCoil.push([-2.06+q*Math.cos(a),.208+.009*Math.sin(a*.7),-2.35+q*.83*Math.sin(a)]);}
  tube(stage,ropeCoil,.017,rope,76);
  // Harbour bearer: real silhouette, independent hands/boots, no textures or character rig dependency.
  const person=group(stage);person.name='player';
  const cloth=plain(0x495852),coat=plain(0x3c4746),trouser=plain(0x2d3336),boot=plain(0x262729),skin=plain(0xa1805d);
  const leftLeg=group(person,-.095,.69,0),rightLeg=group(person,.095,.69,0);
  const leftArm=group(person,-.245,1.385,0),rightArm=group(person,.245,1.385,0);
  for(const l of [leftLeg,rightLeg]){
    cyl(l,0,-.29,0,.081,.068,.575,trouser,8);
    oval(l,0,-.602,.044,.075,.065,.137,boot,1);
  }
  cyl(person,0,1.057,0,.249,.244,.654,coat,9).scale.z=.67;
  box(person,0,.908,0,.394,.071,.315,boot);box(person,.04,.915,.164,.071,.054,.018,copper);
  oval(person,0,1.405,-.015,.213,.122,.145,cloth,1);
  oval(person,0,1.589,.026,.121,.165,.128,skin,1);
  oval(person,0,1.714,-.013,.170,.127,.158,cloth,1);
  oval(person,0,1.647,.098,.169,.043,.165,coat,1);
  oval(person,0,1.574,.145,.036,.043,.043,skin,1);
  for(const a of [leftArm,rightArm]){
    cyl(a,0,-.200,0,.081,.060,.367,coat,8);
    oval(a,0,-.424,.017,.056,.069,.051,skin,1);
  }
  const hemi=new T.HemisphereLight(0xa6c9e4,0x655b44,1.60);stage.add(hemi);
  const moon=new T.DirectionalLight(0xc5dafa,2.03);moon.position.set(-5,8,-6);moon.target.position.set(0,0,0);
  moon.castShadow=true;moon.shadow.mapSize.set(1024,1024);
  Object.assign(moon.shadow.camera,{left:-9,right:9,top:9,bottom:-9,near:1,far:26});
  moon.shadow.bias=-.0005;moon.shadow.normalBias=.036;stage.add(moon,moon.target);
  project.lights=[hemi,moon];project.player=person;
  project.pose=(s)=>{
    person.position.set(s.x,.204+(s.inside?.143:0),s.z);person.rotation.y=s.heading;
    const stride=Math.sin(s.walk)*s.moving;
    leftLeg.rotation.x=stride*.51;rightLeg.rotation.x=-stride*.51;leftArm.rotation.x=-stride*.37;rightArm.rotation.x=stride*.37;
    person.position.y+=Math.abs(stride)*.023;
    door.rotation.y=s.door;roof.visible=front.visible=east.visible=!s.inside;
    for(const u of project.water)u.value=s.time;
    for(let i=0;i<project.lamps.length;i++){const [light,mag]=project.lamps[i];light.intensity=mag*(.97+.06*Math.sin(s.time*7+i)+.027*Math.sin(s.time*13+2*i));}
  };
  project.references={wallLamp,tableLamp,landLamp};
  scene.updateMatrixWorld(true);
  batchStatic([stage,front,east,roof],new Set([front,east,roof,door,person]));
  scene.updateMatrixWorld(true);
  return project;
}
// Bake authored static geometry per material + visibility zone; keep door, actor and lamps independent.
function batchStatic(scopes,separate){
  const p=new T.Vector3(),n=new T.Vector3(),matrix=new T.Matrix4(),normal=new T.Matrix3();
  for(const scope of scopes){
    const sets=new Map(),forward=scope.matrixWorld.clone().invert();
    function visit(o){
      if(o!==scope&&separate.has(o))return;
      for(const child of o.children)visit(child);
      if(!o.isMesh||Array.isArray(o.material))return;
      const id=[o.material.id,Number(o.castShadow),Number(o.receiveShadow)].join('/');
      if(!sets.has(id))sets.set(id,[]);
      sets.get(id).push(o);
    }
    visit(scope);
    for(const batch of sets.values()){
      if(batch.length<2)continue;
      const orig=batch[0],nn=batch.reduce((a,o)=>a+(o.geometry.index?.count??o.geometry.attributes.position.count),0);
      const pos=new Float32Array(nn*3),nor=new Float32Array(nn*3),uv=new Float32Array(nn*2);
      let q=0;
      for(const o of batch){
        const {index,attributes}=o.geometry,m=index?.count??attributes.position.count;
        matrix.multiplyMatrices(forward,o.matrixWorld);normal.getNormalMatrix(matrix);
        for(let j=0;j<m;j++,q++){
          const i=index?index.getX(j):j;
          p.fromBufferAttribute(attributes.position,i).applyMatrix4(matrix).toArray(pos,q*3);
          n.fromBufferAttribute(attributes.normal,i).applyNormalMatrix(normal).toArray(nor,q*3);
          if(attributes.uv){uv[q*2]=attributes.uv.getX(i);uv[q*2+1]=attributes.uv.getY(i);}
        }
        o.removeFromParent();
      }
      const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(pos,3));g.setAttribute('normal',new T.BufferAttribute(nor,3));g.setAttribute('uv',new T.BufferAttribute(uv,2));
      const merged=new T.Mesh(g,orig.material);merged.castShadow=orig.castShadow;merged.receiveShadow=orig.receiveShadow;scope.add(merged);
    }
  }
}
function glowTexture(){
  const n=48,bytes=new Uint8Array(n*n*4);
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const a=Math.hypot((i+.5)/n-.5,(j+.5)/n-.5)*2,o=(j*n+i)*4;
    bytes[o]=bytes[o+1]=bytes[o+2]=255;bytes[o+3]=Math.round(Math.max(0,1-a)**2.9*255);
  }
  const tex=new T.DataTexture(bytes,n,n,T.RGBAFormat);tex.needsUpdate=true;tex.minFilter=T.LinearFilter;tex.magFilter=T.LinearFilter;return tex;
}
export {T};
