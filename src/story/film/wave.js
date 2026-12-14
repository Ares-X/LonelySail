export const ash=['#251d26','#3c3134','#574345','#795f55','#977667','#bb9781','#d9b69a'];
export const salt=['#302631','#524346','#74584b','#997662','#ba977d','#d5b598','#ffd2a1'];
export const rim=['#211e2c','#3c3441','#524751','#736672','#998887','#a3a9bf','#bbe0ff'];
// Reuse the seven scratch arrays across successive curls.
const colours=[[],[],[],[],[],[],[]];
export function wave(p,r,curve,w,palette,light=0) {
  const [x,y,a,b,c,d,u,v]=curve;
  const steps=Math.max(1,Math.ceil((Math.hypot(a-x,b-y)+Math.hypot(c-a,d-b)+Math.hypot(u-c,v-d))*.58));
  // A broad base strand with flecks of reflected light. Batch similar shades.
  p.beginPath();p.moveTo(x,y);p.bezierCurveTo(a,b,c,d,u,v);
  p.strokeStyle=palette[1];p.lineWidth=w*1.07;p.stroke();
  for(const bucket of colours)bucket.length=0;
  for(let i=0;i<=steps;i++){
    const t=i/steps,s=1-t,m=s*s,n=t*t;
    const X=x*m*s+3*a*m*t+3*c*s*n+u*n*t,Y=y*m*s+3*b*m*t+3*d*s*n+v*n*t;
    const dx=(a-x)*m+2*s*t*(c-a)+(u-c)*n,dy=(b-y)*m+2*s*t*(d-b)+(v-d)*n;
    const l=Math.hypot(dx,dy)||1,nx=dy/l,ny=-dx/l;
    const rad=w*(.3*s+.73*Math.sin(Math.PI*t)**.7)+.22;

    const sheen=Math.sin(t*5+.5)*.8+light;
    for(let h=-1;h<=1;h+=.39){
      const offset=(h+r()*.22)*rad;
      const tone=Math.min(6,Math.max(0,Math.floor(2.08+sheen+1.4*Math.sin(h*5)+r()*1.7-1)));
      colours[tone].push(Math.round(X+nx*offset),Math.round(Y+ny*offset),1+r()*1.25,1+r()*.94);
    }
  }
  for(let j=0;j<7;j++){
    const pixels=colours[j];
    if(!pixels.length)continue;
    p.fillStyle=palette[j];
    for(let k=0;k<pixels.length;k+=4)p.fillRect(pixels[k],pixels[k+1],pixels[k+2],pixels[k+3]);
  }
}
