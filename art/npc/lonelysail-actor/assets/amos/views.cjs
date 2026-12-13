// Offline only. Calibrated projected pigment is attached to vertices, never UVs or frames.
const fs=require('node:fs'),{execFileSync}=require('node:child_process');
const {createHash}=require('node:crypto');
const cfg=require('./views.json');
const limit=t=>Math.min(1,Math.max(0,t));
const ease=(x,a,b)=>{const u=limit((x-a)/(b-a));return u*u*(3-2*u)};
const mix=(a,b,s)=>a.map((v,i)=>v+(b[i]-v)*s);
module.exports=function load(file){
 if(createHash('sha256').update(fs.readFileSync(file)).digest('hex')!==cfg.sha256)throw Error('New views need registration. Check views.json');
 const [w,h]=cfg.size;
 const rgb=execFileSync('ffmpeg',['-v','error','-i',file,'-pix_fmt','rgb24','-f','rawvideo','-'],{maxBuffer:w*h*4});
 if(rgb.length!==w*h*3)throw Error('Sheet size');
 function sample(id,x,y){
  const [cx,cy,sx,sy]=cfg.views[id];
  const u=Math.round(cx+sx*x),v=Math.round(cy+sy*y),k=(u+w*v)*3;
  if(u<0||v<0||u>=w||v>=h)throw Error('View outside sheet');
  const col=[rgb[k],rgb[k+1],rgb[k+2]];
  if(col.reduce((s,c,i)=>s+(c-cfg.background[i])**2,0)<23**2)return null;
  return col;
 }
 function section(y){
   const a=cfg.profiles,i=Math.max(1,a.findIndex(r=>r[0]>=y));
   const p=a[i-1],q=a[i],s=a[Math.max(0,i-2)],t=a[Math.min(a.length-1,i+1)];
   const h=q[0]-p[0],f=(y-p[0])/h;
   return p.map((v,j)=>v+(q[j]-v)*f*f*(3-2*f)+f*(1-f)*h*((1-f)*(q[j]-s[j])/(q[0]-s[0])-f*(t[j]-v)/(t[0]-p[0])));
 }
 function pigment(x,y,z,base,posterior){
   // Shoulder and nape can occlude the chin only from behind.
   const near=Math.abs(x),fade=ease(near,23,42),hair=1-ease(y,-35,-12);
   const side=sample(2,z,y);
   const rear=sample(3,-x,y);
   const front=sample(0,x,y);
   const quarter=sample(1,(z-near)*.7071,y);
   const roll=ease(-z,0,41);
   const sideInfluence=posterior ? 1-ease(-z,5,45) : ease(near,36,48)*.14;
   let c=base;
   if(front)c=mix(c,front,Math.max(.2*hair, ease(near,24,35)));
   if(quarter)c=mix(c,quarter,.74*fade*ease(z,4,18)*(1-ease(y,-34,-12)));
   if(side)c=mix(c,side,sideInfluence);
   if(rear)c=mix(c,rear,Math.max(roll,ease(-z,-4,19)*(1-ease(near,16,39))));
   // One baked pigment per vertex plus a profile correction for grazing surfaces.
   const behind=rear??c;
   const lateral=side??c;
   return [c,lateral,behind];
 }
 return {section,pigment};
}
