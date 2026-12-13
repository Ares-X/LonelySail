import {seed} from './paint.js';
export const ash=['#191620','#32232a','#4e3836','#76574c','#98745d','#c49776','#f8c696'];
export const salt=['#251920','#432c2a','#62453a','#886453','#b88d70','#e8b787','#ffcf9a'];
export const rim=['#11131d','#251f29','#3b3036','#53434a','#766368','#9c979f','#a6c1d8'];

// Pigment follows a cubic centreline. A fixed per-lock random stream keeps
// broken highlights attached to their roots when neighbouring locks occlude.
export function lock(p,key,curve,width,palette,light) {
  const r=seed(Math.imul(key,13771)+932);
  const [x,y,a,b,c,d,u,v]=curve;
  const dx=u-x,dy=v-y,length=Math.hypot(dx,dy)||1;
  const nx=-dy/length,ny=dx/length;
  const tone=k=>palette[Math.max(0,Math.min(6,Math.round(k+light)))];
  function taper(offset,w,color,fray) {
    const mid=offset+fray;
    p.beginPath();
    p.moveTo(x+nx*offset*.46,y+ny*offset*.46);
    p.bezierCurveTo(a+nx*(mid+w),b+ny*(mid+w),c+nx*(offset+w*.56),d+ny*(offset+w*.56),u+nx*mid*.7,v+ny*mid*.7);
    p.bezierCurveTo(c+nx*(offset-w*.55),d+ny*(offset-w*.55),a+nx*(mid-w),b+ny*(mid-w),x+nx*offset*.46,y+ny*offset*.46);
    p.fillStyle=color;p.fill();
  }
  taper(0,width*1.22,tone(1.55),0);
  taper(-width*.14,width*.9,tone(2.56),0);
  const count=width>3?9:4;
  for(let j=0;j<count;j++){
    const offset=(r()-.5)*width*2.15;
    taper(offset,r()*.56+.29,tone(1.5+r()*3),width*(r()-.5)*.58);
  }
  p.fillStyle=tone(4.42);
  const band=(r()-.5)*width*1.7, t0=r()*.37+.12;
  for(let i=0;i<(width>3?14:4);i++){
    const t=t0+r()*.33,m=1-t,l=band+r()*.68;
    const X=m*m*m*x+3*m*m*t*a+3*m*t*t*c+t*t*t*u+nx*l;
    const Y=m*m*m*y+3*m*m*t*b+3*m*t*t*d+t*t*t*v+ny*l;
    p.fillRect(Math.round(X*2)*.5,Math.round(Y*2)*.5,.5+r()*.83,.51+r()*.59);
  }
}
