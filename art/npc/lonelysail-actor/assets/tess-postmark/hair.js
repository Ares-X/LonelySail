import {stroke} from '../amos/film/paint.js';
export function locks(p,yaw,pitch,roll){
 const point=(x,y,z)=>[x*Math.cos(yaw)+z*Math.sin(yaw),y*Math.cos(pitch)+(z*Math.cos(yaw)-x*Math.sin(yaw))*Math.sin(pitch)];
 p.save();p.rotate(roll);
 for(const side of [-1,1]){
  const see=side*Math.sin(yaw)<.7;
  if(!see)continue;
  for(let i=0;i<10;i++){
   const r=i/10,x=side*(28+4*r),y=-23+17*r,z=11-8*r;
   stroke(p,[point(x,y,z),point(x+side*3,y+6,z-1),point(x+side*(1.8+2.6*r),y+14,z-4)],
    i%3?'#33323bd4':'#83685998',.56);
  }
 }
 p.restore();
}
