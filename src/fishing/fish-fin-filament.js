import { TAU } from '../core/math.js';

// One real indexed fin ray tip, extended in the fish's sagittal plane.
// Both LODs bind the same source edge; only tessellation changes. There is
// no camera-facing line, extra draw or independent time/motion.
export function appendFinFilament(anchor,origin,{curve:[control,end],radius},near,vertex,triangle){
 const rings=near?8:4,sides=near?6:4;
 let prev=null;
 for(let j=1;j<rings;j++){
  const t=j/rings,a=1-t,y=2*a*t*control[0]+t*t*end[0],z=2*a*t*control[1]+t*t*end[1];
  const dy=a*control[0]+t*(end[0]-control[0]),dz=a*control[1]+t*(end[1]-control[1]);
  const mag=Math.hypot(dy,dz),r=radius*a**.81,row=[];
  for(let k=0;k<sides;k++){
   const angle=TAU*k/sides,d=r*Math.sin(angle)/mag;
   row.push(vertex([origin[0]+r*Math.cos(angle),origin[1]+y-dz*d,origin[2]+z+dy*d],t));
  }
  for(let k=0;k<sides;k++){
   const n=(k+1)%sides;
   if(!prev)triangle(anchor,row[k],row[n]);
   else{triangle(prev[k],row[k],prev[n]);triangle(row[k],row[n],prev[n]);}
  }
  prev=row;
 }
 const tip=vertex([origin[0],origin[1]+end[0],origin[2]+end[1]],1);
 for(let k=0;k<sides;k++)triangle(prev[k],tip,prev[(k+1)%sides]);
}
