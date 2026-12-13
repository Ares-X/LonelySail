// Native scene units, dark to light. Shared tools do not depend on media or a renderer.
export function poly(p,pts,color) {
  p.beginPath();
  for (const [x,y] of pts) p.lineTo(x,y);
  p.closePath(); p.fillStyle=color; p.fill();
}
export function stroke(p,pts,color,width=1) {
  p.beginPath();
  for (const [x,y] of pts) p.lineTo(x,y);
  p.lineWidth=width; p.strokeStyle=color; p.stroke();
}
export function oval(p,x,y,rx,ry,color,angle=0) {
  p.beginPath(); p.ellipse(x,y,Math.abs(rx),Math.abs(ry),angle,0,Math.PI*2);
  p.fillStyle=color; p.fill();
}
export function rect(p,x,y,w,h,color) { p.fillStyle=color; p.fillRect(x,y,w,h); }
export function path(p,d,color,outline=null,width=1) {
  const g=new Path2D(d);
  if (color) { p.fillStyle=color; p.fill(g); }
  if (outline) {p.lineWidth=width; p.strokeStyle=outline; p.stroke(g);}
}
export function seed(n) {
  return ()=>((n=Math.imul(1664525,n)+1013904223>>>0)/4294967296);
}
export function ramp(p,x1,y1,x2,y2,colors) {
  const g=p.createLinearGradient(x1,y1,x2,y2);
  colors.forEach((c,i)=>Array.isArray(c)?g.addColorStop(...c):g.addColorStop(i/(colors.length-1),c));
  return g;
}
export function halo(p,x,y,r,color) {
  const a=p.createRadialGradient(x,y,0,x,y,r);
  a.addColorStop(0,color);a.addColorStop(1,'rgba(0,0,0,0)');
  oval(p,x,y,r,r,a);
}
