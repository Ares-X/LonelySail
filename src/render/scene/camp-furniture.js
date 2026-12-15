// Campsite metres: x runs along the beach, +z goes inland. Every foot and
// stake uses the same island survey as the walkable ground.
import {BufferGeometry,Color,CylinderGeometry,Float32BufferAttribute,IcosahedronGeometry,
  Matrix4,Mesh,MeshStandardMaterial,Quaternion,Vector3,DoubleSide} from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {campBenchSeat,campCanopyPosts,campCanvasHeight} from '../../world/camp-canopy-layout.js';

function canvasGeometry(ground,roof) {
  const positions=[],colours=[],uvs=[],indices=[];
  const columns=32,rows=32,height=campCanvasHeight(roof,ground);
  const colour=new Color(), base=new Color(0xa08451), hem=new Color(0x554e36);
  for (let j=0;j<=rows;j++) for (let i=0;i<=columns;i++) {
    const u=i/columns,v=j/rows;
    const x=roof.uMin+(roof.uMax-roof.uMin)*u, z=roof.vMin+(roof.vMax-roof.vMin)*v;
    positions.push(x,height(u,v),z);
    const border=Math.min(i,j,columns-i,rows-j), seam=i===11||i===22;
    colour.copy(base).lerp(hem,border===0?.80:seam?.29:0);
    colour.multiplyScalar(.90+.10*Math.sin(u*5.2+v*.8)+.035*Math.cos(14*u-2*v));
    colours.push(colour.r,colour.g,colour.b); uvs.push(x,z);
    if(i===columns || j===rows) continue;
    const a=j*(columns+1)+i, b=a+1,c=a+columns+1;
    indices.push(a,c,b,c,c+1,b);
  }
  const g=new BufferGeometry();
  g.setAttribute('position',new Float32BufferAttribute(positions,3));
  g.setAttribute('color',new Float32BufferAttribute(colours,3));
  g.setAttribute('uv',new Float32BufferAttribute(uvs,2));
  g.setIndex(indices);g.computeVertexNormals();
  const flat=g.toNonIndexed();g.dispose();return flat;
}

export function makeCampFurniture(ground,roof) {
  const parts=[],logEnds=[], axis=new Vector3(0,1,0), transform=new Matrix4(), rotation=new Quaternion();
  function rod(a,b,r0,r1,tint,sides=9) {
    const delta=b.clone().sub(a), geometry=new CylinderGeometry(r1,r0,delta.length(),sides,3).toNonIndexed();
    rotation.setFromUnitVectors(axis,delta.normalize());
    transform.compose(a.clone().lerp(b,.5),rotation,new Vector3(1,1,1));
    const {position:attr,normal:norm,uv}=geometry.attributes,colors=[],color=new Color(),bark=new Color(tint),heartwood=new Color(0x9f744b);
    for(let i=0;i<attr.count;i++) {
      const x=attr.getX(i),z=attr.getZ(i), angle=Math.atan2(z,x);
      const cut=Math.abs(norm.getY(i))>.93 && r0>.09;
      color.copy(bark);
      // Use the same grain and end-ring UV ranges as the cut billets.
      if(cut) {
        color.lerp(heartwood,.53);
        uv.setXY(i,6+x*.38/r0,z*.38/r0);
      } else if(r0>.025) {
        uv.setXY(i,2+uv.getX(i)*.91,attr.getY(i));
      }
      color.multiplyScalar(.87+.19*Math.cos(5*angle+.7)+.05*Math.sin(11*angle+attr.getY(i)*2.7));
      colors.push(color.r,color.g,color.b);
    }
    geometry.setAttribute('color',new Float32BufferAttribute(colors,3));
    geometry.applyMatrix4(transform);parts.push(geometry);
  }
  // Split billets retain a curved bark face and two torn, planar faces.
  // Each chopping blow leaves a different shoulder and a sloping end.
  function billet(a,b,radius,scorched,seed) {
    const along=b.clone().sub(a).normalize(),side=new Vector3(0,1,0).cross(along).normalize();
    const up=along.clone().cross(side),section=[],rows=[],positions=[],colors=[],uvs=[];
    const perimeter=9,levels=[0,.32,.68,1];
    const twist=.8*Math.sin(seed*2.7),width=1.07+.18*Math.cos(seed);
    for(let i=0;i<perimeter-1;i++) {
      const angle=twist+(-.14+i*.205)*Math.PI,rough=.90+.11*Math.sin(i*2.54+seed);
      section.push([Math.cos(angle)*width*rough,Math.sin(angle)*rough]);
    }
    section.push([.19*Math.cos(twist),-.06+.16*Math.sin(seed)]);
    for(const t of levels) {
      rows.push(section.map(([x,y],i)=>{
        const taper=radius*(1-.20*t)*(1+.035*Math.sin(10*t+i*.7+seed));
        const end=(t===0 || t===1)?radius*(.32*Math.sin(i*2.21+seed)+.20*x):0;
        return a.clone().lerp(b,t).addScaledVector(along,end)
          .addScaledVector(side,taper*x+.05*radius*Math.sin(t*7+seed)).addScaledVector(up,taper*y);
      }));
    }
    function point(pos,uv,color) {positions.push(pos.x,pos.y,pos.z);uvs.push(...uv);colors.push(color.r,color.g,color.b);}
    const charcoal=new Color(0x211e1c),bark=new Color(0x69513a),grain=new Color(0xb18751);
    for(let i=0;i<perimeter;i++) {
      const next=(i+1)%perimeter,isBark=i<perimeter-2,start=isBark?2:4;
      const color=(isBark?bark:grain).clone().multiplyScalar(.88+.21*Math.cos(2.1*i+seed));
      for(let j=0;j<levels.length-1;j++) {
        for(const [k,edge] of [[j,0],[j,1],[j+1,1],[j,0],[j+1,1],[j+1,0]]){
          const t=levels[k],burn=scorched?(.31+.39*(1-t)+.19*Math.sin(seed+t*8+i)):.04;
          point(rows[k][edge?next:i],[start+.90*(i+edge)/perimeter,t],color.clone().lerp(charcoal,burn));
        }
      }
    }
    for(const [end,row] of [[0,rows[0]],[1,rows.at(-1)]]) {
      const centre=a.clone().lerp(b,end).addScaledVector(side,-radius*.12);
      const color=grain.clone().lerp(charcoal,scorched?.48:.12);
      for(let k=0;k<perimeter;k++){
        const next=(k+1)%perimeter;
        point(centre,[6,0],color);
        for(const i of end?[k,next]:[next,k]){
          const [x,y]=section[i],edge=color.clone().lerp(charcoal,scorched?.78:.30);
          point(row[i],[6+x*.39,y*.39],edge);
        }
      }
    }
    const g=new BufferGeometry();
    g.setAttribute('position',new Float32BufferAttribute(positions,3));
    g.setAttribute('uv',new Float32BufferAttribute(uvs,2));
    g.setAttribute('color',new Float32BufferAttribute(colors,3));
    g.computeVertexNormals();parts.push(g);
  }
  const foot=(x,z,h)=>new Vector3(x,ground(x,z)+h,z);
  const rope=(a,b,r=.009)=>rod(a,b,r,r,0xb2a389,5);
  parts.push(canvasGeometry(ground,roof));
  for(const {u:x,v:z,footU,footV,front,side,radius,tipRadius} of campCanopyPosts(roof)) {
    const top=foot(x,z,front?roof.frontHeight:roof.backHeight),post=foot(footU,footV,-.06);
    rod(post,top.clone().add(new Vector3(0,.085,0)),radius,tipRadius,0x64533c);
    const peg=foot(x+side*.9,z+(front?-.74:.92),.11);
    rod(foot(peg.x+.035*side,peg.z,-.08),peg,.026,.021,0x5f422a);
    const mid=top.clone().lerp(peg,.55);mid.y-=.038;rope(top,mid);rope(mid,peg);
    for(let j=0;j<3;j++){const a=top.clone();a.y-=j*.019;rod(a,a.clone().add(new Vector3(0,.016,0)),.046,.046,0x978867,9);}
  }
  // Twigs, gravel and salt-rounded chips interrupt the compacted track.
  // The scatter is fixed in site coordinates and thins near the fire basin.
  let seed=25467;
  const random=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;};
  for(let i=0;i<114;i++){
    const bed=i>=68,angle=i*2.4,dist=.53+.32*random();
    const x=bed?dist*Math.cos(angle):(random()-.5)*12,z=bed?dist*Math.sin(angle):-5.8+11*random();
    const r=bed?.046+.10*random()**2:.021+.064*random()**2;
    if(!bed && Math.hypot(x,z)<.85) continue;
    const g=new IcosahedronGeometry(r,1);
    g.scale(1.20+random()*.32,.51+random()*.26,.74+random()*.26);g.rotateY(random()*6.28);
    g.translate(x,ground(x,z)-r*.23-.008,z);
    const c=new Color(bed?0x53463e:random()>.37?0x807869:0x9b8e78).multiplyScalar(.68+.52*random());
    const colours=new Float32Array(g.attributes.position.count*3);
    for(let k=0;k<colours.length;k+=3) c.toArray(colours,k);
    g.setAttribute('color',new Float32BufferAttribute(colours,3));parts.push(g);
  }
  for(let i=0;i<8;i++){
    const x=(random()-.5)*9,z=-4+8.8*random(),a=random()*6.28,len=.21+.39*random();
    if(Math.hypot(x,z)<1.45) continue;
    const fork=foot(x+len*.49*Math.cos(a),z+len*.49*Math.sin(a),.012);
    rod(foot(x,z,.005),fork,.011+.008*random(),.009,0x796651,6);
    for(const turn of [-.21,.53]){
      const end=foot(fork.x+len*.49*Math.cos(a+turn),fork.z+len*.49*Math.sin(a+turn),.006);
      rod(fork,end,.008,.002,0x796651,6);
    }
  }
  // Bent dune grass grows in pockets beside the path. Keep the dry sand
  // around the embers and the worn approach clear, including under the tarp.
  const blades=[],shades=[],stems=[];
  const leaf=(x,y,z,color,shade)=>{
    blades.push(x,y,z);shades.push(color.r*shade,color.g*shade,color.b*shade);stems.push(0,0);
  };
  for(let i=0;i<148;i++) {
    const x=(random()-.5)*18,z=random()*12-4;
    if(Math.hypot(x,z)<2 || Math.abs(x+.37*z)<1.25 ||
      (x>roof.uMin-.3 && x<roof.uMax+.3 && z>roof.vMin-.3 && z<roof.vMax+.3))continue;
    const size=.10+.31*random(), c=new Color(random()>.33?0x707142:0x987844);
    for(let j=0;j<36;j++){
      const a=random()*6.28,dx=Math.sin(a),dz=Math.cos(a),reach=random()*.19;
      const u=x+dx*reach,v=z+dz*reach,y=ground(u,v)-.018,h=size*(.48+random()*.55);
      const bend=h*(.34+.86*random()),w=.006+.011*random();
      const mx=u+dx*bend*.32,my=y+h*.62,mz=v+dz*bend*.32;
      const root=sign=>leaf(u+sign*w*dz,y,v-sign*w*dx,c,.25);
      const mid=sign=>leaf(mx+sign*w*.65*dz,my,mz-sign*w*.65*dx,c,.76);
      root(-1);root(1);mid(-1);mid(-1);root(1);mid(1);
      mid(-1);mid(1);leaf(u+dx*bend+h*.28,y+h,v+dz*bend,c,1.38);
    }
  }
  const tussocks=new BufferGeometry();
  tussocks.setAttribute('position',new Float32BufferAttribute(blades,3));
  tussocks.setAttribute('color',new Float32BufferAttribute(shades,3));
  tussocks.setAttribute('uv',new Float32BufferAttribute(stems,2));
  tussocks.computeVertexNormals();parts.push(tussocks);
  const outside=parts.length;
  // A split, bark-edged pine bench on two sleepers. The sitting height is
  // measured at the centre of the registered seat, facing the beach.
  const {u:seatX,v:seatZ,boards}=campBenchSeat;
  for(const x of [seatX-.70,seatX+.70]) rod(foot(x,seatZ-.30,.08),foot(x,seatZ+.30,.09),.14,.13,0x594b3b,11);
  for(const {u,v,endU,endV,y,radius,tipRadius} of boards) {
    rod(foot(u,v,y),foot(endU,endV,y),radius,tipRadius,0x897450,14);
  }
  // The wood pile is under the low eave; rough diameters and end grain stay
  // visible beside the seat. Only the four hearth billets change with feeding.
  for(let k=0;k<9;k++){
    const x=-3.12+(k%4)*.137,z=3.49+(k%3)*.07,y=.012+Math.floor(k/4)*.072;
    billet(foot(x,z,y),foot(x+.039*Math.sin(k),z+.61+.09*Math.sin(3*k),y+.018),.075,false,k+10);
  }
  const dryParts=parts.splice(outside);
  const sheltered=new Mesh(mergeGeometries(dryParts),new MeshStandardMaterial({vertexColors:true,roughness:.91,side:DoubleSide}));
  sheltered.name='棚下座木与柴垛';
  for(const part of dryParts) part.dispose();
  for(let k=0;k<5;k++){
    const angle=k*2.19,dx=.31*Math.cos(angle),dz=.31*Math.sin(angle);
    billet(foot(-dx,-dz,.07+.018*k),foot(dx,dz,.08+.021*k),.068,true,k*3);
  }
  const vertexCount=()=>parts.reduce((n,g)=>n+g.attributes.position.count,0);
  const initialCount=vertexCount();
  for(let i=0;i<4;i++) {
    const angle=.43+i*1.94,dx=.32*Math.cos(angle),dz=.32*Math.sin(angle);
    billet(foot(-dx,-dz,.12+i*.028),foot(dx+.055,dz,.16+i*.033),.076,false,i+23);
    logEnds.push(vertexCount());
  }
  const geometry=mergeGeometries(parts);for(const part of parts) part.dispose();
  geometry.setDrawRange(0,initialCount);
  const material=new MeshStandardMaterial({vertexColors:true,roughness:.91,side:DoubleSide});
  const furniture=new Mesh(geometry,material);furniture.name='林边天幕与火塘';furniture.add(sheltered);
  return {furniture,sheltered,setLogCount(count){geometry.setDrawRange(0,logEnds[count-1]??initialCount);}};
}

export function makeHearthFallback(ground) {
  const material=new MeshStandardMaterial({roughness:.95,vertexColors:true}),parts=[];
  for(let i=0;i<12;i++) {
    const a=i*.5236+.04*Math.sin(i*6.4), x=.57*Math.cos(a), z=.57*Math.sin(a);
    const g=new IcosahedronGeometry(.21,1);
    g.scale(1.04+.2*Math.cos(3*i),.64+.09*Math.sin(i),.8);
    g.rotateY(a+.2*i);g.translate(x,ground(x,z)+.055,z);
    const c=new Color(0x675e54).multiplyScalar(.8+.25*Math.cos(i*2));
    const col=new Float32Array(g.attributes.position.count*3);
    for(let j=0;j<col.length;j+=3) c.toArray(col,j);
    g.setAttribute('color',new Float32BufferAttribute(col,3));parts.push(g);
  }
  const mesh=new Mesh(mergeGeometries(parts),material);parts.forEach(g=>g.dispose());
  mesh.name='石圈火塘 · 备体';return mesh;
}
