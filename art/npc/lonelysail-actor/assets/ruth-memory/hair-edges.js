import {stroke,seed} from '../amos/film/paint.js';
// Only a few genuine silhouette strands in child-local head coordinates.
// Crown shape, temple and back of hair are on the same projected mesh.
export function locks(p,yaw,pitch,roll){
 const rand=seed(614);
 const c=Math.cos(yaw),s=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch);
 const pt=(x,y,z)=>[x*c+z*s,y*cp+(z*c-x*s)*sp];
 p.save();p.rotate(roll);
 for(const side of [-1,1]){
  for(let a=0;a<11;a++){
   const v=a/10,x=side*(24+9*v),y=-34+28*v,z=-1+17*v;
   if(z*c-x*s< -8&&Math.abs(yaw)<1.18)continue;
   const h=2+rand()*5.5;
   stroke(p,[pt(x,y,z),pt(x+side*3,y+3,z-1),pt(x+side*h,y+6+rand()*4,z-3)],a%4===0?'#b47851a0':a%3===0?'#6a4f4eaa':'#332d3bd0',.46+rand()*.38);
  }
 }
 for(let j=0;j<7;j++){
  const h=rand(),x=-11+h*23,y=-51+h*7,z=16+h*3;
  stroke(p,[pt(x,y,z),pt(x-3,y-4,z-2),pt(x-7-h*2,y-1,z-4)],j%3?'#624941b0':'#a87657b3',.62+j*.013);
 }
 p.restore();
}
