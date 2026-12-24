import sceneLabels from '../../core/scene-identifiers.js';
// Beach metres, with one stable socket per plant, twig or stone. Only a visit
// ashore owns these meshes. The island retains the trunks and main boughs.
import {BufferGeometry,Color,DoubleSide,Float32BufferAttribute,Group,Mesh,MeshBasicMaterial,MeshStandardMaterial,Vector3} from 'three';
import {mulberry32,smooth,TAU} from '../../core/math.js';
import {campRoof} from '../../world/camp-canopy-layout.js';

function patch() {
  const positions=[],colours=[],sockets=[],indices=[];
  let base,range,tint,kind;
  function start(point,far,colour,surface=1) {
    base=point;range=far;tint=colour;kind=surface;
  }
  function vertex(p,light) {
    positions.push(p.x,p.y,p.z);
    sockets.push(base.x,base.y,base.z,range);
    colours.push(light*tint.r,light*tint.g,light*tint.b,kind);
    return positions.length/3-1;
  }
  // Fold a blade around its midrib to separate the lit and shaded sides.
  function blade(a,b,width,side,light) {
    const mid=a.clone().lerp(b,.48), ridge=mid.clone();
    ridge.y+=width*.45;
    const root=vertex(a,.48*light), left=vertex(mid.clone().addScaledVector(side,-width),light);
    const spine=vertex(ridge,light*1.17), right=vertex(mid.addScaledVector(side,width),.76*light);
    const tip=vertex(b,light*1.44);
    indices.push(root,left,spine,spine,left,tip,root,spine,right,spine,tip,right);
  }
  function branch(a,b,r0,r1,sides=5) {
    const axis=b.clone().sub(a).normalize();
    const across=new Vector3(axis.z,0,-axis.x).normalize(), up=axis.clone().cross(across);
    const first=positions.length/3;
    for(let i=0;i<sides;i++){
      const t=i*TAU/sides, arm=across.clone().multiplyScalar(Math.cos(t)).addScaledVector(up,Math.sin(t));
      const light=.75+.28*arm.y+.11*Math.sin(4*t);
      vertex(a.clone().addScaledVector(arm,r0),light*.86);
      vertex(b.clone().addScaledVector(arm,r1),light);
      const m=first+2*i, n=first+2*((i+1)%sides);
      indices.push(m,n,m+1,m+1,n,n+1);
    }
  }
  function mesh(material) {
    const g=new BufferGeometry();
    g.setAttribute('position',new Float32BufferAttribute(positions,3));
    g.setAttribute('color',new Float32BufferAttribute(colours,4));
    g.setAttribute('socket',new Float32BufferAttribute(sockets,4));
    g.setIndex(indices);g.computeVertexNormals();
    return new Mesh(g,material);
  }
  return {start,vertex,blade,branch,mesh,indices};
}

const bark=new Color(0x594435), wood=new Color(0x987659), nut=new Color(0x643c20);
const direction=a=>new Vector3(Math.cos(a),0,Math.sin(a));
function pineTree(g,tree,foot,level,r) {
  const {u,v,h}=tree;
  const root=foot(u,v,0);
  g.start(root,19,bark,3);
  for(let i=0;i<7;i++){
    let a=i*TAU/7+r()*.61, p=foot(u,v,.27), radius=h*(.024+.019*r());
    for(let j=0;j<6;j++){
      a+=1.28*(r()-.5);
      const run=.16+.24*r(), next=foot(p.x+run*Math.cos(a),p.z+run*Math.sin(a),radius*(.56-r()));
      g.branch(p.clone().lerp(next,-.11),next,radius,radius*.77,8);
      if(j===2)g.branch(p,foot(p.x+.58*Math.cos(a+1),p.z+.58*Math.sin(a+1),-.03),radius*.66,.009);
      p=next;radius*=.77;
    }
  }
  for(const b of tree.sprigs){
    const joint=new Vector3(b.u,b.y-level,b.v);
    // Flattened wind-pruned fans, with older needles darker inside.
    const colour=new Color(r()<.5?0x536852:0x536b59);
    const phase=r()*TAU;
    for(let k=0;k<7;k++){
      const angle=phase+k*2.4, axis=direction(angle);
      const reach=b.width*(.49+.42*r());
      const tip=joint.clone().addScaledVector(axis,reach);
      tip.y+=b.height*(1.42*r()-.44);
      const fork=joint.clone().lerp(tip,.48);fork.y-=.14*b.height;
      g.start(joint,18,bark);
      g.branch(joint,fork,.017,.01,4);g.branch(fork,tip,.011,.003,4);
      for(let j=0;j<6;j++){
        const t=(j+.75)/6, stem=fork.clone().lerp(tip,t);
        const a=angle+(j%2?1:-1)*(.49+r()*.96);
        const end=stem.clone().addScaledVector(direction(a),(.17+.27*r())*b.width);
        end.y+=b.height*(.23+.4*r());
        g.start(joint,18,bark);
        g.branch(stem,end,.008,.001,3);
        g.start(joint,18,colour,2);
        // Upright fascicles share a bud near the last growth of each shoot.
        const light=(.71+.34*t)*(.85+.42*r());
        for(let cluster=0;cluster<4;cluster++){
          const bud=stem.clone().lerp(end,1-.21*cluster);
          for(let l=0;l<13;l++){
            const az=l*2.4+a, side=direction(az+Math.PI/2);
            const point=bud.clone().addScaledVector(direction(az),(.059+.155*r())*b.width)
              .addScaledVector(direction(a),.026+.053*r());
            point.y+=.084+.157*r();
            const blade=.0041+.0034*r();
            const m=g.vertex(bud.clone().addScaledVector(side,-blade),light*.65);
            const n=g.vertex(bud.clone().addScaledVector(side,blade),light*.97);
            g.indices.push(m,n,g.vertex(point,light*1.65));
          }
        }
      }
    }
  }
}

function fern(g,p,size,r){
  g.start(p,15,new Color(r()<.5?0x334936:0x414f34),.5);
  for(let j=0;j<8;j++){
    const a=2.4*j+r()*.68, along=direction(a), side=direction(a+Math.PI/2);
    const span=size*(.43+.76*r()),rise=size*(.25+.59*r());
    const at=t=>{
      const point=p.clone().addScaledVector(along,span*t);
      point.y+=rise*t*(3.1-2.89*t);
      return point;
    };
    let stem=p;
    for(let k=1;k<=9;k++){
      const t=k/9, q=at(t);
      g.blade(stem,q,.006,side,.95);
      if(k>=2)for(const sign of [-1,1]){
        const l=span*(.19+.12*r())*Math.sin(2.92*t);
        const end=q.clone().addScaledVector(side,l*sign).addScaledVector(along,l*(.6+.52*t));
        end.y+=.055*(r()-.63)+(.48-t)*l*.45;
        // Roll the two sides down from the central vein and let the tip sag.
        const arch=q.clone().lerp(end,.5);
        arch.y+=l*.18;
        end.y-=l*(.16+.27*t);
        end.addScaledVector(along,l*.21);
        const w=(.009+.031*size)*(1-.42*t), light=.41+.46*t;
        const i=g.vertex(q,.56*light);
        const a1=g.vertex(arch.clone().addScaledVector(along,-w),light);
        arch.y+=.38*w;
        const mid=g.vertex(arch,light*1.18);
        arch.y-=.82*w;
        const a2=g.vertex(arch.addScaledVector(along,w),light*.72);
        const tip=g.vertex(end,light*.85);
        g.indices.push(i,a1,mid,a1,tip,mid,i,mid,a2,mid,tip,a2);
      }
      stem=q;
    }
  }
}

function tuft(g,p,size,r){
  g.start(p,13,new Color(r()<.25?0x84764f:0x444e36),.5);
  for(let j=0;j<15;j++){
    const a=r()*TAU, along=direction(a), side=direction(a+Math.PI/2);
    const start=p.clone().addScaledVector(along,.07*r()),h=size*(.45+.63*r());
    const end=start.clone().addScaledVector(along,h*(.25+r()));
    end.y+=h;
    const mid=start.clone().lerp(end,.46);mid.y+=h*.25;
    const w=.006+r()*.012;
    const left=g.vertex(start.clone().addScaledVector(side,-w),.21), right=g.vertex(start.addScaledVector(side,w),.21);
    const m=g.vertex(mid.clone().addScaledVector(side,-w*.7),.68), n=g.vertex(mid.addScaledVector(side,w*.7),.82);
    g.indices.push(left,right,m,m,right,n,m,n,g.vertex(end,1.46));
  }
}

function cone(g,p,r){
  const a=r()*TAU,axis=direction(a),side=direction(a+Math.PI/2);
  const len=.103+.061*r();
  const start=p.clone().addScaledVector(axis,-len*.48),end=p.clone().addScaledVector(axis,len*.46);
  g.start(p,8,nut);g.branch(start,end,.027,.012,7);
  for(let j=0;j<30;j++){
    const t=j/30,angle=j*2.4;
    const outward=side.clone().multiplyScalar(Math.cos(angle));outward.y=Math.sin(angle);
    const base=start.clone().lerp(end,t);
    const scale=base.clone().addScaledVector(axis,.035).addScaledVector(outward,.02+.024*Math.sin(3*t+.4));
    g.blade(base,scale,.014,axis.clone().cross(outward),.75+.78*r());
  }
}

function stone(g,p,r,size){
  g.start(p,10,new Color(r()<.6?0x544b40:0x393837));
  const top=g.vertex(new Vector3(p.x+.19*size,p.y+size*.63,p.z),.91);
  const base=g.vertex(new Vector3(p.x,p.y-size*.72,p.z),.32);
  for(let j=0;j<6;j++){
    const q=p.clone().addScaledVector(direction(j*TAU/6),size*(.76+.47*r()));
    q.x=p.x+(q.x-p.x)*1.27;q.y+=size*(r()-.41)*.62;
    const light=r(),m=g.vertex(q,.28+.31*light),n=j===5?base+1:m+2;
    const shoulder=q.lerp(p,.27+.31*light);
    shoulder.y=p.y+size*(.29+.32*light);
    g.vertex(shoulder,.46+.57*light);
    g.indices.push(m,m+1,n,m+1,n+1,n,m+1,top,n+1,m,n,base);
  }
}

// A stone the sea has rolled, a nut or a lump of old ice: rounded, a little lopsided, sunk to its foot in the ground.
function rounded(g,p,r,size,colour) {
  const sides=size>.05 ? 11 : 7, rings=size>.05 ? 4 : 2, turn=r()*TAU, long=1+.45*r(), high=.55+.3*r(), knob=r()*TAU;
  g.start(p,size>.05 ? 26 : 11,colour);
  let last=0;
  for(let j=0;j<=rings;j++){
    const lift=-.35+j/rings*(Math.PI/2+.35), first=g.vertex(p.clone(),0);
    for(let k=0;k<sides;k++){
      const a=k*TAU/sides, lump=1+.13*Math.cos(2*a+knob)+.07*Math.cos(3*a-knob+j), reach=size*Math.max(.04,Math.cos(lift))*lump;
      const u=reach*long*Math.cos(a), v=reach*Math.sin(a);
      g.vertex(new Vector3(p.x+u*Math.cos(turn)-v*Math.sin(turn),p.y+size*high*Math.sin(lift),p.z+u*Math.sin(turn)+v*Math.cos(turn)),.42+.58*j/rings);
    }
    if(j)for(let k=0;k<sides;k++){const a=last+1+k,b=last+1+(k+1)%sides,c=first+1+k,d=first+1+(k+1)%sides;g.indices.push(a,c,b,b,c,d);}
    last=first;
  }
}
const pick=(r,...colours)=>new Color(colours[Math.floor(r()*colours.length)]);
// A rope of weed or a stalk lying along the ground.
function trail(g,foot,r,x,z,turn,length,thick,colour) {
  let a=turn, from=foot(x,z,thick*.6);
  g.start(from,14,colour);
  for(let i=0;i<5;i++){
    a+=(r()-.5)*.9;
    const to=foot(from.x+length/5*Math.cos(a),from.z+length/5*Math.sin(a),thick*(.6+.8*r()));
    g.branch(from,to,thick*(1-.12*i),thick*(.86-.12*i),4);
    from=to;
  }
}
// A leaf fallen from a palm: the stalk, and the leaflets lying flat to both sides of it.
function fallenFrond(g,foot,r,x,z) {
  const turn=r()*TAU, along=direction(turn), side=direction(turn+Math.PI/2), length=1.5+1.1*r(), dry=pick(r,0x7d6238,0x8a7146,0x5f4a2d);
  const at=t=>foot(x+along.x*length*t,z+along.z*length*t,.03+.05*Math.sin(3*t));
  g.start(at(0),22,dry);g.branch(at(0),at(.55),.024,.014,5);g.branch(at(.55),at(1),.014,.004,4);
  for(let i=2;i<19;i++)for(const sign of [-1,1]){
    if(r()<.15)continue;
    const t=i/19, base=at(t), span=length*(.10+.22*Math.sin(Math.PI*t)), end=base.clone().addScaledVector(side,sign*span).addScaledVector(along,span*(.5+.3*r()));
    const ground=foot(end.x,end.z,.008+.05*r()*r());
    g.start(at(0),22,dry);g.blade(base,ground,.017,along,.75+.5*r());
  }
}
// What lies about on the other beaches. One call stands for one small thing at a point, or for none.
const strew={
  palm(g,{foot,r,x,z,altitude,contact,i}) {
    if(i<2 && altitude>1.5 && z>3 && r()<.42){fallenFrond(g,foot,r,x,z);return;}
    if(i<5 && altitude>1.1 && r()<.16){const p=foot(x,z,.07);rounded(g,p,r,.095,pick(r,0x5b4028,0x6e5638,0x4a3a2a));contact(x,z,.17);return;}
    if(altitude<1.05 && altitude>.62 && r()<.5){trail(g,foot,r,x,z,.5*r()-.25,.18+.35*r(),.007+.006*r(),pick(r,0x3a3020,0x2c2a1c,0x4a3d25));return;}
    if(i<44 && r()<.4)rounded(g,foot(x,z,.002),r,.008+.022*r()**2,pick(r,0xcfc3ad,0xb9a78c,0xd8cdbb,0x9c8a78));
    if(altitude>1.75 && z>3 && r()<.10)tuft(g,foot(x,z,-.02),.16+.24*r(),r);
  },
  basalt(g,{foot,r,x,z,altitude,contact,i}) {
    if(i<20){const size=.03+.17*r()**5;rounded(g,foot(x,z,size*.12),r,size,pick(r,0x24262a,0x2c2b2b,0x1b1d20,0x35302c));if(size>.05)contact(x,z,1.6*size);return;}
    if(altitude<.95 && altitude>.62 && r()<.09){trail(g,foot,r,x,z,.8*r()-.4,.25+.5*r(),.008+.008*r(),pick(r,0x2b2113,0x3a2a12,0x1f1c10));return;}
    if(altitude>1.8 && r()<.13*smooth(1.8,2.8,altitude)){const h=.15+.26*r();tuft(g,foot(x,z,-.02),h,r);contact(x,z,.09+.34*h);}
  },
  mangrove(g,{foot,r,x,z,altitude,trees,i}) {
    // Breathing roots come up through the sand round the nearest trunks.
    const reach=trees.reduce((least,t)=>Math.min(least,Math.hypot(x-t.u,z-t.v)),99);
    if(reach<4.2 && r()<.34*(1-reach/4.6)){const p=foot(x,z,-.02),h=.05+.15*r();g.start(p,14,pick(r,0x5a4a38,0x6b5a45,0x463a2e));g.branch(p,p.clone().add(new Vector3(.02*(r()-.5),h,.02*(r()-.5))),.0085,.003,5);return;}
    if(r()<.24+.3*smooth(0,9,z)){
      const a=r()*TAU, length=.055+.045*r(), p=foot(x,z,.006), end=foot(x+length*Math.cos(a),z+length*Math.sin(a),.006+.02*r());
      g.start(p,10,pick(r,0xa07a24,0x7a4a1c,0x59331a,0x8d8a35));g.blade(p,end,.019+.008*r(),direction(a+Math.PI/2),.8+.4*r());return;
    }
    if(altitude<1.15 && i<26 && r()<.4){const a=r()*TAU,p=foot(x,z,.012);g.start(p,12,pick(r,0x5b5a2a,0x4c3d20));g.branch(p,foot(x+.2*Math.cos(a),z+.2*Math.sin(a),.01),.010,.003,5);}
  },
  ice(g,{foot,r,x,z,contact,i}) {
    if(i<15 && r()<.34){const size=.04+.3*r()**4;rounded(g,foot(x,z,size*.18),r,size,pick(r,0xb9d2de,0xa3c3d4,0xd3e0e6));contact(x,z,1.5*size);return;}
    if(i<60 && r()<.45)rounded(g,foot(x,z,0),r,.010+.055*r()**3,pick(r,0x3b3b3c,0x4d4844,0x2c2d30));
  }
};

const CELL_U=6, CELL_V=5;
export function beachGround(beach) {
  const group=new Group(), material=new MeshStandardMaterial({vertexColors:true,roughness:.94,side:DoubleSide});
  const shade=new MeshBasicMaterial({side:DoubleSide,transparent:true,depthWrite:false});
  group.name=sceneLabels["camping-beach-ground"];
  const level=beach.ground(0,0), treeSeed=mulberry32(13);
  const foot=(x,z,lift)=>new Vector3(x,beach.ground(x,z)-level+lift,z);
  const pines=beach.name==='pine', {uMin,uMax,vMin,vMax}=pines ? {uMin:-12,uMax:12,vMin:-8,vMax:12} : beach.walk;
  if(pines)for(const tree of beach.trees){
    const g=patch();
    pineTree(g,tree,foot,level,treeSeed);
    const crown=g.mesh(material);
    crown.userData.rootY=tree.baseY;
    group.add(crown);
  }
  // The trees shelter pockets of fern. Leave bare mineral sand at the
  // upper wash line and a worn path from the landing to the hearth.
  const straw=new Color(0x7c6244), old=new Color(0x48392d);
  let camp=null;
  function grow(cell){
    const {x0,z0}=cell, g=patch(), r=mulberry32(78642+97*x0+13*z0), gravel=mulberry32(1651+31*x0+7*z0);
    // One soft ground contact per tussock or larger stone. Follow the slope
    // around the foot as well as at its centre, using the prop contact pass.
    const feet=[],opacity=[],indices=[];
    function contact(x,z,radius){
      const centre=opacity.length;
      foot(x,z,.012).toArray(feet,feet.length);opacity.push(.48);
      for(let i=0;i<8;i++){
        const a=i*TAU/8;
        foot(x+radius*Math.cos(a),z+radius*Math.sin(a),.012).toArray(feet,feet.length);
        opacity.push(0);
        indices.push(centre,centre+1+i,centre+1+(i+1)%8);
      }
    }
    for(let i=0;i<460;i++){
      const x=x0+r()*CELL_U,z=z0+r()*CELL_V,point=foot(x,z,0),altitude=point.y+level;
      const du=x-camp?.u,dv=z-camp?.v;
      if(altitude<(pines ? .72 : .5) || camp && Math.hypot(du,dv)<1.22)continue;
      if(!pines){
        if(!(camp && du>campRoof.uMin-.1 && du<campRoof.uMax+.1 && dv>campRoof.vMin-.2 && dv<campRoof.vMax+.1))
          strew[beach.name](g,{foot,r,x,z,altitude,contact,i,trees:beach.trees});
        continue;
      }
      if(i<42 && r()<.62){
        const size=.015+.124*r()**3;
        stone(g,point,r,size);
        if(size>.04)contact(x,z,1.65*size);
        // Fragments collect in small fans below the larger stones.
        // Sample each foot on the slope; keep the vegetation seed unchanged.
        for(let j=0;j<60*size;j++){
          const dx=x+(gravel()-.5)*.82,dz=z-gravel()*.46;
          stone(g,foot(dx,dz,0),gravel,.009+.032*gravel()**2);
        }
      }
      if(camp && du>campRoof.uMin-.2 && du<campRoof.uMax+.2 && dv>campRoof.vMin-.42 && dv<campRoof.vMax+.22)continue;
      const dry=(1-beach.sand(x,z))*smooth(1.52,2.41,altitude);
      if(!dry)continue;
      let shelter=0,lee=0;
      for(const tree of beach.trees){
        // The exposed shore is towards negative v. Keep the litter under
        // the crown but stretch the sheltered growth inland behind each tree.
        const du=x-tree.u,dv=z-tree.v,d=Math.hypot(du,dv);
        shelter=Math.max(shelter,1-smooth(.42,tree.h,d));
        lee=Math.max(lee,1-smooth(.45,tree.h,Math.hypot(du*1.46,dv-tree.h*.39)));
      }
      const hollow=.5+.27*Math.sin(2.16*x+Math.sin(3*z))+.23*Math.cos(2.75*z-.54*x);
      const cover=dry*(.14+.68*shelter+.35*smooth(-2,7,z)+hollow*.33);
      if(i<245 && r()<cover*(.09+.94*hollow*hollow+.6*lee)){
        if(r()<.16+.15*lee && z>-.9)fern(g,point,.34+.58*r(),r);
        else {
          const height=.14+(.22+.23*shelter)*r();
          tuft(g,foot(x,z,-.02),height,r);
          contact(x,z,.09+.36*height);
        }
      }
      if(r()>cover)continue;
      if(i<13)cone(g,foot(x,z,.035),r);
      if(i>=13 && i<24){
        g.start(point,12,r()<.7?bark:wood);
        const a=r()*TAU, len=.16+.55*r(), b=foot(x+len*.58*Math.cos(a),z+len*.58*Math.sin(a),.023);
        g.branch(point,b,.018,.013);
        for(const turn of [r()*.45-.22,.52+r()]){
          g.branch(b,foot(b.x+len*(.25+.27*r())*Math.cos(a+turn),b.z+len*(.25+.27*r())*Math.sin(a+turn),.008),.013,.003);
        }
      }
      const angle=r()*TAU;
      g.start(point,8.5,r()<.65?old:straw);
      for(let j=0;j<4+5*shelter;j++){
        const dx=x+.23*(r()-.5),dz=z+.23*(r()-.5),a=angle+2*r(),len=.08+.14*r();
        const s=foot(dx,dz,.006),e=foot(dx+Math.cos(a)*len,dz+Math.sin(a)*len,.008);
        g.blade(s,e,.0028+r()*.002,direction(a+Math.PI/2),.62+.53*r());
      }
    }
    if(!g.indices.length)return [];
    const plants=g.mesh(material);
    if(!indices.length)return [plants];
    const ground=new BufferGeometry();
    ground.setAttribute('position',new Float32BufferAttribute(feet,3));
    ground.setAttribute('contactOpacity',new Float32BufferAttribute(opacity,1));
    ground.setIndex(indices);
    return [plants,new Mesh(ground,shade)];
  }
  const cells=[];
  for(let x0=uMin;x0<uMax;x0+=CELL_U)for(let z0=vMin;z0<vMax;z0+=CELL_V)cells.push({x0,z0,meshes:null});
  // Whether a camp with its fire at the point lies over any of a cell.
  const under=(plot,{x0,z0})=>!!plot && x0<plot.u+1.3 && x0+CELL_U>plot.u+campRoof.uMin-.2 && z0<plot.v+campRoof.vMax+.3 && z0+CELL_V>plot.v-1.3;
  return {group,
    // Tread down what grows where the camp stands, and only there.
    clear(plot){
      const before=camp;
      camp=plot && {u:plot.u,v:plot.v};
      return cells.filter(cell=>!cell.meshes || under(before,cell) || under(camp,cell)).flatMap(cell=>{
        for(const mesh of cell.meshes || []){group.remove(mesh);mesh.geometry.dispose();}
        cell.meshes=grow(cell);
        if(cell.meshes.length)group.add(...cell.meshes);
        return cell.meshes;
      });
    }
  };
}

