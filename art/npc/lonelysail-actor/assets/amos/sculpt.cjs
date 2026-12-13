// Offline fitting only. No texture coordinates or raster are shipped.
// Build closed horizontal sections from the face silhouette and skull profile.
// Each point has a position in head space and a pigment, including the occiput.
const fs=require('node:fs'),{execFileSync}=require('node:child_process');
const {origin,size,points}=require('./anchors.json');
const {rows,outline,depth}=require('./skull.json');
const {strict:assert}=require('node:assert');
const [l,m]=points['左瞳'],[r,s]=points['右瞳'],cx=(l+r)/2,cy=(m+s)/2;
const dx=(r-l)/30.8,dy=(s-m)/30.8;
const source=process.argv[2];
if(!process.argv[3] && fs.existsSync('views.json'))throw Error('Pass the calibrated four-view PNG as the second input to preserve the side and rear views.');
const views=process.argv[3]?require('./views.cjs')(process.argv[3]):null;
const profiles=[],occiput=[];
if(!source)throw new Error('Pass the original 04-amos-hut-closeup.png');
const check=require('./anchors.json').sourceSha256;
if(check && require('node:crypto').createHash('sha256').update(fs.readFileSync(source)).digest('hex')!==check)throw Error('Original changed. Recheck landmarks and input SHA-256.');
const pixels=execFileSync('ffmpeg',['-loglevel','error','-i',source,'-vf','crop='+[...size,...origin].join(':'),'-pix_fmt','rgb24','-f','rawvideo','-']);
const profile=outline.map(([u,v])=>[((u-cx)*dx+(v-cy)*dy)/(dx*dx+dy*dy),((v-cy)*dx-(u-cx)*dy)/(dx*dx+dy*dy)]);
const lerp=(x,y,t)=>x+(y-x)*t;
function section(y){
 const n=Math.max(1,rows.findIndex(r=>r[0]>=y)),a=rows[n-1],b=rows[n];
 // Continuous slopes along the temple and jaw keep the profile round.
 const prev=rows[Math.max(0,n-2)],next=rows[Math.min(rows.length-1,n+1)];
 const h=b[0]-a[0],t=(y-a[0])/h;
 const p=a.map((v,j)=>{
   const u=h*(b[j]-prev[j])/(b[0]-prev[0]),w=h*(next[j]-a[j])/(next[0]-a[0]);
   return lerp(v,b[j],t*t*(3-2*t))+t*(1-t)*((1-t)*u-t*w);
 });
 const cuts=[];
 for(let i=0;i<profile.length;i++){
   const [x1,y1]=profile[i],[x2,y2]=profile[(i+1)%profile.length];
   if((y1>y)!==(y2>y))cuts.push(lerp(x1,x2,(y-y1)/(y2-y1)));
 }
 cuts.sort((a,b)=>a-b);
 let low=p[1],high=p[2];
 for(let i=0;i<cuts.length;i+=2)if(cuts[i]<=p[1]*.5+p[2]*.5&&cuts[i+1]>=p[1]*.5+p[2]*.5){
   low=cuts[i];high=cuts[i+1];break;
 }
 return [low,high,...p.slice(1)];
}
function sample(x,y){
 const u=Math.round(cx+x*dx-y*dy),v=Math.round(cy+x*dy+y*dx),i=(u+v*size[0])*3;
 assert(u>=0&&v>=0&&v<size[1]&&u<size[0]);return [pixels[i],pixels[i+1],pixels[i+2]];
}
let state=88133;
const rand=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296);
const count=[],verts=[],palette=[],dict=new Map();
function encode(color){
 const c=color.map((v,k)=>Math.min(255,Math.max(0,Math.round(v/(k===0?6:5))*(k===0?6:5))));
 const id=c[0]*65536+c[1]*256+c[2];
 if(!dict.has(id)){dict.set(id,dict.size);palette.push(...c)}
 return dict.get(id);
}
function emit(x,y,z,color,posterior=false){
 let value=color;
 if(views){
   const [main,side,rear]=views.pigment(x,y,z,color,posterior);
   value=main;profiles.push(encode(side));occiput.push(encode(rear));
 }
 verts.push(Math.round(x*64),Math.round(y*64),Math.round(z*64),encode(value));
}
let triangles=0;
for(let j=0;j<=221;j++){
 const y=-67.5+j*131/221;
 let [low,high,left,right,front,back]=section(y);
 const profile=views?.section(y);
 if(profile){
  const [,radius,tip,nape]=profile;
  const mix=.54-.23*Math.min(1,Math.max(0,(y-22)/17));
  left=lerp(left,-radius,mix);right=lerp(right,radius,mix);back=nape;
 }
 const centre=(left+right)*.5,rx=(right-left)*.5;
 const start=verts.length/4;
 const bias=Math.max(0,Math.min(1,(y-31)/29))*24;
 const half=(x,y,w,h)=>Math.exp(-.5*(x*x/(w*w)+y*y/(h*h)));
 const rawZ=x=>{
   const t=(x-centre)/(rx*1.045);
   let z=bias+(front-bias)*Math.sqrt(Math.max(.004,1-t*t));
   for(const [u,v,w,h,amount] of depth)z+=amount*half(x-u,y-v,w,h);
   return z;
 };

 let delta=0;
 if(views){
   let max=-100;
   for(let x=left;x<=right;x+=.25)max=Math.max(max,rawZ(x));
   delta=profile[2]-max;
 }
 const zAt=x=>rawZ(x)+delta*Math.max(0,1-((x-centre)/rx)**2);
 const a=left,b=right;
 const N=Math.max(5,Math.ceil((b-a)/.59));
 for(let i=0;i<=N;i++){
    const x=lerp(a,b,i/N);
    const u=Math.min(high-.64,Math.max(low+.64,x));
    const col=sample(u,y),same=u===x;
    const tint=sample(u+.65,y-.72),shade=sample(u-.65,y+.72);
    const darkening=1-Math.min(.48,Math.abs(u-x)*.064);
    // Continue the colour of the hair beyond the visible outline. Never
    // keep sampling a single border texel across the width of the cheek.
    const edge=Math.min(1,Math.abs(u-x)/3);
    const hair=y>23?[64,46,42]:[59,46,45];
    const wave=1+.14*Math.sin(x*3.62+y*.6)+.12*Math.sin(2.11*x+y*.12);
    emit(x,y,zAt(x),col.map((v,k)=>same?v+.22*(v-(tint[k]+shade[k])*.5):lerp(darkening*v,hair[k]*wave,edge)));
 }
 const fore=N+1;
 const edgeColor=index=>{
   const offset=verts[4*(start+index)+3]*3;
   return palette.slice(offset,offset+3);
 };
 const ends=[edgeColor(0),edgeColor(N)];
 // Back of the skull and jaw underside. Strands sweep down from the crown.
 const M=Math.max(7,Math.round((b-a)*(views?1.95:.77)));
 for(let i=1;i<M;i++){
    const th=i*Math.PI/M,cs=Math.cos(th),sn=Math.sin(th);
    const x=lerp(a,b,(1+cs)*.5),z=lerp(zAt(a),zAt(b),(cs+1)*.5)*(1-sn)-back*sn;
    const wave=th*21+.041*y+.42*Math.sin(y*.117+th*7);
    const light=1+.13*Math.sin(wave*2.65)+.07*Math.cos(wave*6.2)+.09*Math.sin(y*.3+th*3)+.19*(rand()-.5);
    const col=(y>21?[38,28,28]:[56,48,51]).map(v=>v*light);
    const k=Math.min(1,sn*6);
    emit(x,y,z,ends[+(cs>0)].map((v,c)=>lerp(v,col[c],k)),true);
 }
 const total=verts.length/4-start;
 if(count.length)triangles+=count.at(-1)[0]+total;
 count.push([total,fore]);
}
if(views){
 // The nape and scarf sit behind the beard. Their own connected bands
 // occlude the lower face on rear views without a billboard or cut.
 const steps=102;
 for(let k=0;k<=49;k++){
   const y=21+k,flow=Math.min(1,Math.max(0,(y-38)/27));
   const r=26+flow*14,deep=24+flow*12;
   for(let i=0;i<steps;i++){
     const a=Math.PI*2*i/steps;
     const x=r*Math.sin(a),z=deep*Math.cos(a)-9;
     emit(x,y,z,[47,29,32],true);
   }
   if(k)triangles+=2*steps;
   count.push(k?[steps,52]:[steps,52,1]);
 }
}
const {pack,unpack}=require('./film/mesh.cjs');
const [pos,colors]=pack(verts,count);
assert(unpack(pos,colors,count).every((v,i)=>v===verts[i]),'lossy vertex encoding');
const b64=data=>Buffer.from(data).toString('base64');
const asset={count,palette:b64(palette),positions:b64(pos),colors:b64(colors)};
if(views){
 assert(dict.size<32768 && verts.length/4<65536);
 asset.side=Buffer.from(Uint16Array.from(profiles).buffer).toString('base64');
 asset.rear=Buffer.from(Uint16Array.from(occiput).buffer).toString('base64');
}
fs.writeFileSync('film/head-geometry.json',JSON.stringify(asset));
console.log({vertices:verts.length/4,triangles,colors:dict.size,bytes:JSON.stringify(asset).length});
