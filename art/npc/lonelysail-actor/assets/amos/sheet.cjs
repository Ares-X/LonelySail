const {chromium}=require('playwright-core'),fs=require('node:fs');
const js=require('esbuild').buildSync({stdin:{resolveDir:process.cwd(),contents:`
 import {express} from './film/expression.js';
 import {direct} from './director.js';
 import {sculpt,stats} from './film/sculpt.js';
 import {lightAt} from './film/light.js';
 import {makeRenderer} from './film/film.js';
 const canvas=document.createElement('canvas'),p=canvas.getContext('2d');
 const stamp=(label,x,y)=>{p.fillStyle='#cbb395';p.font='14px monospace';p.fillText(label,x+12,y+24)};
 function head(yaw,x,y,lid=0,mood=''){
  p.save();p.translate(x,y);p.beginPath();p.rect(0,0,320,320);p.clip();
  const grad=p.createRadialGradient(146,155,22,154,155,210);
  grad.addColorStop(0,'#40322d');grad.addColorStop(1,'#121318');p.fillStyle=grad;p.fillRect(0,0,320,320);
  const s=mood?express(direct(4),mood):direct(4);
  s.tilt=0;s.modelYaw=yaw*Math.PI/180;if(lid)s.blink=lid;s.light=lightAt(4);
  p.save();p.translate(158,163);p.scale(2.22,2.22);
  sculpt(p,0,0,s);p.restore();stamp(mood||(lid?'blink':yaw+'°'),0,0);p.restore()
 }
 window.sample=()=>{
   canvas.width=960;canvas.height=1280;
   [0,25,45,60,73,90,115,145,180].forEach((a,i)=>head(a,i%3*320,Math.floor(i/3)*320,0));
   ['calm','avert','tired'].forEach((m,i)=>head(0,i*320,960,0,m));
   const heads=canvas.toDataURL();
   canvas.width=1280;canvas.height=320;
   [0,45,90,180].forEach((angle,i)=>head(angle,i*320,0));
   const four=canvas.toDataURL();
   const c=document.createElement('canvas');c.width=1280;c.height=720;
   const paint=makeRenderer(c,null,true);
   canvas.width=960;canvas.height=540;
   const flow=[58,96,184,197,203,207,211,216,232];
   flow.forEach((f,i)=>{
     const t=f/24;paint(direct(t),t);
     const x=i%3*320,y=Math.floor(i/3)*180;
     p.drawImage(c,0,0,1280,720,x,y,320,180);stamp(f,x,y);
   });
   return {heads,four,scene:canvas.toDataURL(),stats};
 };
`},bundle:true,write:false}).outputFiles[0].text;
(async()=>{
 const browser=await chromium.launch({channel:'chrome',args:['--disable-gpu']});
 try{
  const page=await browser.newPage({offline:true});const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addScriptTag({content:js});
  if(errors.length)throw Error(errors.join(', '));
  const {heads,four,scene,stats}=await page.evaluate(()=>window.sample());
  fs.mkdirSync('qa',{recursive:true});
  for(const [key,value] of Object.entries({heads,four,scene}))fs.writeFileSync('qa/'+key+'.png',Buffer.from(value.split(',')[1],'base64'));
  console.log(JSON.stringify(stats),'qa/four.png qa/heads.png qa/scene.png');
 }finally{await browser.close()}
})().catch(e=>{console.error(e.message.slice(0,360));process.exitCode=1});
