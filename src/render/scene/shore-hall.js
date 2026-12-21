import {Vector3,Matrix3,BufferGeometry,Float32BufferAttribute,Mesh,Color} from 'three';
import {pane} from './port/glazing.js';
import sceneLabels from '../../core/scene-identifiers.js';

// Tevy Medieval Tavern v1, in metres. The long side faces +Z. The asset
// recipe separates both gable ends from the projecting porch and core.
// A fitted shop replaces one end; the uphill public house uses every span.
export function fitHall(K,parent,lot,source,rise,end) {
  const {width:w,depth:d,eaves:h}=lot;
  const front=end ? (end==='west' ? 1 : -1) : 0;
  const scaleX=front?d/14:w/14, scaleZ=front?w/9.24:d/9.24;
  const fit=(x,y,z)=>{
    const height=y<5.94?y*h/5.94:h+(y-5.94)*rise/5.42;
    return front ? [front*(z-.15)*scaleZ,height,(-7-front*x)*scaleX-.095]
                 : [x*scaleX,height,(z-4.73)*scaleZ];
  };
  const paint=new Color(),vertex=new Color(),p=new Vector3(),n=new Vector3(),matrix=new Matrix3();
  source.updateMatrixWorld();
  source.traverse(node=>{
    if(!node.isMesh)return;
    const {geometry,material,matrixWorld}=node, {spans}=node.userData;
    const index=[];
    for(const [key,[first,count]] of Object.entries(spans)) {
      if(front && (key===end || key==='porch'))continue;
      for(let i=first;i<first+count;i++)index.push(geometry.index.getX(i));
    }
    if(!index.length)return;
    const {position,normal,uv,color}=geometry.attributes;
    const pos=[],norm=[],tint=[];
    const plaster=material.name==='daub', roof=material.name==='shingle';
    const finish=new Color(plaster?(end==='west'?0x458887:end?0x938575:0xb4ac95):roof?0x8395a0:0xffffff);
    finish.multiply(material.color);
    matrix.getNormalMatrix(matrixWorld);
    for(let i=0;i<position.count;i++) {
      p.fromBufferAttribute(position,i).applyMatrix4(matrixWorld);
      const fitted=fit(p.x,p.y,p.z);
      // Set the bargeboards and truss just proud of the replacement
      // weatherboards. Extend the rake with them, leaving the louvre clear.
      if(front && p.y>5.84 && -front*p.x>6.64) {
        if(roof)fitted[2]+=.29;
        else if(material.name==='oak' && (end==='west' || -front*p.x>7))fitted[2]+=.226;
      }
      pos.push(...fitted);
      n.fromBufferAttribute(normal,i).applyNormalMatrix(matrix);
      n.x/=scaleX;
      n.z/=scaleZ;
      n.y/=p.y<5.94?h/5.94:rise/5.42;
      n.normalize();
      if(front)norm.push(front*n.z,n.y,-front*n.x);
      else norm.push(n.x,n.y,n.z);
      paint.copy(finish);
      if(color)paint.multiply(vertex.fromBufferAttribute(color,i));
      tint.push(paint.r,paint.g,paint.b);
    }
    const part=new BufferGeometry();
    part.setAttribute('position',new Float32BufferAttribute(pos,3));
    part.setAttribute('normal',new Float32BufferAttribute(norm,3));
    part.setAttribute('color',new Float32BufferAttribute(tint,3));
    if(uv)part.setAttribute('uv',uv);
    part.setIndex(index);
    const mesh=new Mesh(part,material);
    mesh.userData.hall=material.userData.layer;
    mesh.userData.shingle=roof;
    parent.add(mesh);
  });
  // The five open bays on the long wall are already framed in the GLB.
  // Slip the same glass as the fish shop behind the existing mullions.
  for(const [i,x] of [-5.25,-2.65,-.05,2.55,5.15].entries()) {
    const width=.92*scaleX, height=.9*h/5.94;
    const lit=(i+Math.floor(lot.at[0]))%3!==0;
    const bay=K.group(parent,sceneLabels['latticed-window'],...fit(x,4.6,4.66),front*Math.PI/2);
    for(let j=0;j<3;j++)K.mesh(bay,pane(width,height,1,0,j,lit),
      lit?'pane':'iron',lit?0xffc386:0x374145,0,(j-1)*height/3,0);
  }
  const stack=front===1 ? [5.34,11.86,1.83] : [-6.16,12.55,-.92];
  K.anchor(parent,sceneLabels.flue,...fit(...stack));
  if(front)for(const edge of [-5.08,5.38])
    K.runoff?.(parent,fit(-front*7.39,5.43,edge),fit(-front*7.39,11.34,.15));
}
