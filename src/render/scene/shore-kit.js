import sceneLabels from '../../core/scene-identifiers.js';
import {
  Box3,BoxGeometry,BufferGeometry,Color,CylinderGeometry,Euler,Float32BufferAttribute,
  Group,Matrix3,Matrix4,Mesh,MeshStandardMaterial,Quaternion,Vector3
} from 'three';

// Bake repeated Three primitives once per detail level. Keep the window panes
// separate so dusk can light a whole street without a light per window.
const cube=new BoxGeometry(), round=new CylinderGeometry(.5,.52,1,9);
function roof(hip) {
  const shape=cube.clone(), p=shape.attributes.position;
  for(let i=0;i<p.count;i++) if(p.getY(i)>0) {
    p.setX(i,p.getX(i)*.018);
    p.setZ(i,p.getZ(i)*(hip?.36:1));
  }
  shape.computeVertexNormals();
  return shape;
}
const gable=roof(false), hipped=roof(true);
function batch() {return {positions:[],normals:[],colours:[],surface:[],woodUV:[],indices:[]};}

export function shoreKit() {
  const solid=batch(), lamps=batch(), colour=new Color();
  const base=new Matrix4(), transform=new Matrix4(), normal=new Matrix3();
  const p=new Vector3(), n=new Vector3(), scale=new Vector3(), q=new Quaternion(), angles=new Euler();
  function place(x=0,y=0,z=0,yaw=0) {
    base.makeRotationY(yaw).setPosition(x,y,z);
  }
  function stamp(shape,tint,x,y,z,w,h,d,roll=0,yaw=0,pitch=0) {
    const out=tint===null?lamps:solid, first=out.positions.length/3;
    transform.compose(p.set(x,y,z),q.setFromEuler(angles.set(pitch,yaw,roll,'YXZ')),scale.set(w,h,d)).premultiply(base);
    normal.getNormalMatrix(transform);
    colour.setHex(tint??0x7b9898);
    const {position,normal:norm}=shape.attributes;
    for(let i=0;i<position.count;i++) {
      p.fromBufferAttribute(position,i).applyMatrix4(transform);
      n.fromBufferAttribute(norm,i).applyNormalMatrix(normal);
      out.positions.push(p.x,p.y,p.z);
      out.surface.push(p.x+p.z,p.y,tint===null?3:h<.52&&w>1.9&&d>.4?2:0,0);
      out.woodUV.push(0,0);
      out.normals.push(n.x,n.y,n.z);
      // Ground contact and a darker soffit. No screen-space grain.
      const ao=n.y<-.2?.49:position.getY(i)<0?.71:1;
      out.colours.push(colour.r*ao,colour.g*ao,colour.b*ao);
    }
    for(const index of shape.index.array) out.indices.push(first+index);
  }
  // The whole town shares a pair of meshes. A sphere around both the
  // pier and the hillside reaches behind the camera even when we face out
  // to sea. Keep contiguous ranges per building, street and dock crew.
  const blocks=[];
  let firstVertex=0;
  function endBlock(actor=false) {
    const end=solid.indices.length;
    if(end===(blocks.at(-1)?.end??0))return;
    const bounds=new Box3();
    for(;firstVertex<solid.positions.length;firstVertex+=3)
      bounds.expandByPoint(p.fromArray(solid.positions,firstVertex));
    // Leave room for the crew's gestures and wind-blown washing.
    bounds.expandByScalar(actor?1:.12);
    blocks.push({bounds,end});
  }
  // Keep V6 grain and cut coordinates local even after transforming the mesh.
  function* includeBlocks(root,actor=false) {
    endBlock();
    root.updateMatrixWorld();
    const pieces=[];
    root.traverse(node=>{if(node.isMesh)pieces.push(node);});
    for(const node of pieces){
      const {geometry,material,matrixWorld}=node;
      const {position,normal:norm,color,uv,cut,opening,board}=geometry.attributes;
      const kind=material.name, lit=kind==='pane'||kind==='fire';
      const out=lit?lamps:solid, first=out.positions.length/3;
      normal.getNormalMatrix(matrixWorld);
      for(let i=0;i<position.count;i++) {
        p.fromBufferAttribute(position,i).applyMatrix4(matrixWorld);
        n.fromBufferAttribute(norm,i).applyNormalMatrix(normal);
        colour.fromBufferAttribute(color,i);
        let shade=n.y<-.3?.38:1;
        if(opening) {
          colour.setHex(0x526264).multiplyScalar(.66+opening.getY(i)*.43);
        } else if(kind==='moss') shade*=.23;
        else if(kind==='rock') shade*=.63;
        out.positions.push(p.x,p.y,p.z);
        // Negative Z records a plank length. W holds the V6 grain seed
        // on planks or the crew joint index. Slot 9 uses Y as the weight
        // from the fixed bollard (0) to the floating hull (1). Glass starts at
        // 10, timber at 20, so long beams cannot alias the crew (6).
        if(cut||board)out.woodUV.push(uv.getX(i),uv.getY(i));
        else out.woodUV.push(0,0);
        if(node.userData.hall!==undefined)
          out.surface.push(uv.getX(i),uv.getY(i),60+node.userData.hall,+node.userData.shingle);
        else if(actor)out.surface.push(cut?1:0,0,6,node.userData.joint??0);
        else if(node.userData.floating || node.userData.mooring)
          out.surface.push(cut?1:0,node.userData.mooring?1-uv.getX(i):1,9,0);
        else if(node.userData.plant){
          const [soil,stiffness]=node.userData.plant;
          out.surface.push(stiffness,Math.max(0,p.y-soil),8,node.userData.grit??0);
        }
        else if(node.userData.washing)out.surface.push(p.x,1-uv.getY(i),7,0);
        else if(kind==='fire')out.surface.push(uv.getX(i),uv.getY(i),4,0);
        else if(kind==='cloth' || node.userData.turns)
          out.surface.push(uv.getX(i),uv.getY(i),5,node.userData.turns??0);
        else if(kind==='iron')out.surface.push(p.x+p.z,p.y,1,0);
        else if(board)out.surface.push(board.getX(i),board.getY(i),-board.getZ(i),board.getW(i));
        else if(cut)out.surface.push(cut.getX(i),cut.getY(i),20+cut.getZ(i),-1-cut.getW(i));
        else if(opening)out.surface.push(opening.getX(i),opening.getY(i),10+opening.getZ(i),opening.getW(i));
        else out.surface.push(p.x+p.z,p.y,kind==='rock'?2:0,node.userData.slab?1:node.userData.grit??0);
        out.normals.push(n.x,n.y,n.z);
        out.colours.push(colour.r*shade,colour.g*shade,colour.b*shade);
      }
      const index=geometry.index;
      for(let j=0;j<(index?index.count:position.count);j++)out.indices.push(first+(index?index.array[j]:j));
      // A long jetty can straddle the view even when its far end cannot.
      geometry.dispose();
      if(solid.indices.length-(blocks.at(-1)?.end??0)>=24576){
        endBlock(actor);
        yield;
      }
    }
    endBlock(actor);
  }
  // Small lots and the initial silhouette are built synchronously.
  function include(root,actor) {
    const work=includeBlocks(root,actor);
    let step;
    do step=work.next(); while(!step.done);
  }
  function* finish(name,look,detail) {
    if(blocks.length)endBlock();
    const group=new Group();
    group.name=name;
    group.userData.look=look;
    for(const part of [solid,lamps]) {
      if(!part.indices.length)continue;
      const geometry=new BufferGeometry();
      for(const [name,values,width] of [['position',part.positions,3],['normal',part.normals,3],
        ['color',part.colours,3],['woodUV',part.woodUV,2],['surface',part.surface,4]]){
        geometry.setAttribute(name,new Float32BufferAttribute(values,width));
        values.length=0;
        if(detail)yield;
      }
      geometry.setIndex(part.indices);
      const lit=part===lamps;
      // The first visibility check would walk every vertex twice in the same frame
      // that uploads the town. Compute the very same sphere between frames.
      if(detail && !lit){
        yield;
        geometry.computeBoundingSphere();
        yield;
      }
      if(!lit && blocks.length)geometry.userData.shoreBlocks=blocks;
      if(!lit && look.localFirst!==undefined)look.caster=geometry;
      const material=new MeshStandardMaterial({vertexColors:true,roughness:lit?.24:.78,
        emissive:lit?0xffa54b:0,emissiveIntensity:0});
      material.userData.scene=look;
      const mesh=new Mesh(geometry,material);
      mesh.name=lit?sceneLabels["windows-and-lanterns"]:sceneLabels["buildings-and-streets"];

      group.add(mesh);
    }
    return group;
  }
  return {place,finish,include,includeBlocks,get indexCount(){return solid.indices.length;},box:stamp.bind(null,cube),post:stamp.bind(null,round),
    roof:stamp.bind(null,gable),hip:stamp.bind(null,hipped)};
}
