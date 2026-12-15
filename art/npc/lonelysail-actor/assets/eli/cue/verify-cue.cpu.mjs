import fs from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const [checkout,actorSource,actorProof,report]=process.argv.slice(2);
const chrome=process.env.CHROME_BIN;
if(!checkout||!actorSource||!actorProof||!report||!chrome)throw Error('Checkout, actor sources, verified frames, output JSON and CHROME_BIN required.');
const root=path.resolve(checkout),req=createRequire(path.join(root,'package.json'));
const {build}=req('esbuild'),{chromium}=req('playwright-core');
const actorModule=await import(pathToFileURL(path.resolve(actorSource,'compile.mjs')).href);
const original=await actorModule.compileEli(root),old=JSON.parse(await fs.readFile(path.resolve(actorProof,'receipt.json'),'utf8'));
const cue=await build({entryPoints:[fileURLToPath(new URL('case-cue.mjs',import.meta.url))],bundle:true,format:'iife',write:false,globalName:'EliAuthorCue'});
const browser=await chromium.launch({executablePath:chrome,args:['--disable-gpu','--disable-webgl','--disable-accelerated-2d-canvas','--disable-gpu-compositing','--no-sandbox']});
try{
 const ctx=await browser.newContext({offline:true}),requests=[],errors=[];
 await ctx.route(/^https?:/,r=>{requests.push(r.request().url());return r.abort()});
 const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));
 await page.addScriptTag({content:original.source});await page.addScriptTag({content:cue.outputFiles[0].text});
 const out=await page.evaluate(()=>{
  const host=EliAuthorCue.createEliCaseCue(EliSpecimen,{at:3.25}),k=host.schedule;
  const canvas=()=>Object.assign(document.createElement('canvas'),{width:880,height:664});
  const a=canvas(),b=canvas(),png=c=>c.toDataURL('image/png').split(',')[1],records=[];
  function record(label,fn,prior){
   const state=fn(b),frame=state.frame??state,opts=state.options??{};
   EliSpecimen.drawEli(a,frame.local,opts);const A=png(a),B=png(b);
   if(A!==B)throw Error('Direct and cue pixels differ: '+label);
   records.push({label,local:frame.local,phase:frame.phase,mode:state.mode??null,
    angle:frame.lidAngle,prior:prior??null,png:B});
  }
  const hostDraw=t=>c=>host.draw(c,t);
  const at=x=>x+k.start;
  for(const [name,t] of [['open-inspect',k.look],['closed-rest',k.start],['closing',at(3.18)],
    ['opened-contact',at(1.22)],['closed-contact',k.shut],['loading',at(.82)],
    ['latch',k.touch],['closed-settled',k.end],['open-inspect',k.look]]){
   record('seek-'+name,hostDraw(t),name+'.png');
  }
  for(const group of [
   {name:'closed preload',t:at(.82),yaw:-43},
   {name:'active lift',t:at(1.22),yaw:43}
  ]){
   const s=host.session({yaw:group.yaw});s.seek(group.t);
   const draw=c=>({...s.draw(c),options:{yaw:group.yaw}});
   const before=s.state().frame.pose;
   record(group.name+' before cancel',draw);
   const v=s.cancel();
   if(JSON.stringify(v.frame.pose)!==JSON.stringify(before))throw Error('Cancel punched a new pose');
   record(group.name+' at cancel',draw);
   s.recover(.28);
   record(group.name+' +0.28 seconds',draw);
   const end=s.recover(v.recoveryDuration);
   if(end.mode!=='settled'||end.markers.length!==0||end.frame.lidAngle!==0)throw Error('Cancel did not settle the case');
   record(group.name+' recovered',draw);
   // Historical PNGs used the original animated yaw, not these oblique
   // overrides. Test recovery against a true rest rendered at the same yaw.
   EliSpecimen.drawEli(a,0,{yaw:group.yaw});
   if(png(a)!==records.at(-1).png)throw Error('Recovery raster differs from same-yaw rest');
  }
  return records;
 });
 assert.deepEqual(requests,[]);assert.deepEqual(errors,[]);
 const records=out.map(({png,...x})=>{
  const digest=createHash('sha256').update(Buffer.from(png,'base64')).digest('hex');
  if(x.prior)assert.equal(digest,old.hashes[x.prior],x.label);
  return {...x,sha256:digest};
 });
 for(const i of [9,13])assert.equal(records[i].sha256,records[i+1].sha256,'First cancel image is not identical to preceding image');
 const result={renderer:'same-page offline Chromium Canvas2D, existing V2 author actor',browser:browser.version(),
   cases:records.length,requests:requests.length,errors:errors.length,fullImageIdentityToDirect:true,
   preCancelAndAtCancelIdentical:2,recoveredSameYawRest:2,matchedOld:records.filter(m=>m.prior).length,records};
 await fs.writeFile(path.resolve(report),JSON.stringify(result,null,2)+'\n',{flag:'wx'});
 console.log(JSON.stringify({cases:records.length,matchedOld:result.matchedOld,preCancelAndAtCancelIdentical:2},null,2));
 await ctx.close();
}finally{await browser.close();}
