import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {compileInk} from './compile-ink.mjs';
const [checkout,actorSource,actorProof,cueSource,cueReceipt,outArg]=process.argv.slice(2);
const chrome=process.env.CHROME_BIN, verifyRelease=process.env.ELI_PROBE_RELEASE==='1';
if(!checkout||!actorSource||!actorProof||!cueSource||!cueReceipt||!outArg||!chrome)throw Error('Checkout, V2 code, exact V2 render set, case-cue source folder, generated cue JSON, new output and CHROME_BIN required.');
const root=path.resolve(checkout),req=createRequire(path.join(root,'package.json')),
 out=path.resolve(outArg),{build}=req('esbuild'),{chromium}=req('playwright-core');
const bytes=async file=>await fs.readFile(path.resolve(file),'utf8');
const sha=data=>createHash('sha256').update(data).digest('hex');
const old=JSON.parse(await bytes(path.join(actorProof,'receipt.json')));
const cueBaseline=await bytes(cueReceipt),cueSrc=await bytes(path.join(cueSource,'case-cue.mjs'));
// Compare with locally generated frames in the same Chromium. PNG
// bytes from another browser version are not an authoring dependency.
assert.equal(Object.keys(old.hashes).length,20);
for(const [filename,hash] of Object.entries(old.hashes)){
 assert.match(filename,/^[\w-]+\.png$/);
 assert.equal(sha(await fs.readFile(path.join(actorProof,filename))),hash);
}
assert.equal(sha(cueSrc),'a29430491a9d8fea3e2aea45aee709924e77528c82e87e7abd02c9b8e2247580');
const historical=JSON.parse(cueBaseline);
assert.equal(historical.records.length,17);
assert.equal(historical.browser,old.browser);
assert.equal(historical.requests+historical.errors+old.requests+old.errors,0);
const ink=await compileInk(root,actorSource),wireOff=await compileInk(root,actorSource,{frames:false});
const cue=await build({stdin:{contents:cueSrc,loader:'js'},bundle:true,write:false,format:'iife',globalName:'EliCaseCue'});
const browser=await chromium.launch({executablePath:chrome,args:['--disable-gpu','--disable-webgl','--disable-accelerated-2d-canvas','--disable-gpu-compositing','--no-sandbox']});
try{
 assert.equal(browser.version(),old.browser,'Use the same Chromium for all three author verifiers');
 const ctx=await browser.newContext({offline:true}),requests=[],errors=[];
 await ctx.route(/^https?:/,r=>{requests.push(r.request().url());return r.abort()});
 const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));
 await page.addScriptTag({content:wireOff.source});await page.evaluate(()=>{globalThis.EliWireOff=EliInk});
 await page.addScriptTag({content:ink.source});await page.addScriptTag({content:cue.outputFiles[0].text});
 const proof=await page.evaluate(({oldStages,verifyRelease})=>{
  const make=(width,height)=>Object.assign(document.createElement('canvas'),{width,height});
  const c=make(880,664),h=make(320,320),png=c=>c.toDataURL('image/png').split(',')[1],a={},geom={},caseFrames={},cueFrames=[];
  const state=EliInk,gate=state.marks;

  // Entering the well may hide part of the pen, but must not repaint the
  // distant sides of the same fixed bottle lip.
  const lipRim=[];
  const p=c.getContext('2d'),rimX=684,rimY=472;
  const mouthFrame=(t,yaw)=>{
   const m=state.drawEliInk(c,t,{yaw});
   return {inside:m.touch.withinMouth,pixels:p.getImageData(rimX-16,rimY-6,31,13).data};
  };
  for(const yaw of [-43,0,43])for(const at of [.56,.89858557]){
   const a=mouthFrame(at-.00035,yaw),b=mouthFrame(at+.00035,yaw);
   if(a.inside===b.inside)throw Error('Mouth gate was not sampled: '+at);
   let distant=0;
   for(let i=0;i<31*13;i++){
    if(Math.abs(i%31-15.5)<6)continue;
    const at=i*4;
    if([0,1,2].some(rgb=>a.pixels[at+rgb]!==b.pixels[at+rgb]))distant++;
   }
   if(distant!==0)throw Error('Bottle lip repainted away from the nib: '+distant);
   lipRim.push({yaw,at,distant});
  }
  const events=[
   ['approach',0],['over-well',gate.overWell],['rim',gate.atRim],['dip',gate.firstInk],['loaded-air',1.18],
   ['hover-paper',gate.hover],['first-contact',gate.firstPaper],['mid-contact',2.57],['end-contact',gate.endDraw],
   ['raised',gate.clearPaper],['rest',gate.settled],['empty-well-control',gate.settled,false],
  ];
  // Old action from the new optional bundle, before invoking the new action.
  state.drawEli(c,1.96);const caseBefore=png(c);
  for(const [name,t,inkPresent=true] of events){
   geom[name]=state.drawEliInk(c,t,{inkPresent});
   a[name]=png(c);
  }
  for(const yaw of [-43,43]){
   const name='paper-yaw-'+yaw;
   geom[name]=state.drawEliInk(c,2.57,{yaw});a[name]=png(c);
  }
  for(const [name,t,inkPresent=true] of [events[10],events[3],events[6],events[0]]){
   state.drawEliInk(c,t,{inkPresent});
   if(a[name]!==png(c))throw Error('Brush preview is not rewindable at '+name);
  }
  for(const degrees of [0,-43,43,-73,73,180]){
   state.drawEliHead(h,degrees);caseFrames['head-'+degrees]=png(h);
  }
  state.drawEliHead(h,0,{blink:1});caseFrames['head-blink-front']=png(h);
  for(const yaw of [-43,0,43]){EliWireOff.drawEliHead(h,yaw);caseFrames['head-no-wires-'+yaw]=png(h);}
  for(const [name,s] of Object.entries(oldStages)){
   state.drawEli(c,s.t);caseFrames[name]=png(c);
  }
  for(const yaw of [-43,43]){
   state.drawEli(c,1.96,{yaw});caseFrames['inspect-yaw-'+yaw]=png(c);
  }
  if(caseFrames['open-inspect']!==caseBefore)throw Error('Opening ink preview changed old case rendering');
  const cue=EliCaseCue.createEliCaseCue(state.caseActor,{at:3.25}),k=cue.schedule,at=x=>x+k.start;
  const rec=label=>cueFrames.push({label,png:png(c)});
  for(const [name,t] of [['open-inspect',k.look],['closed-rest',k.start],['closing',at(3.18)],
    ['opened-contact',at(1.22)],['closed-contact',k.shut],['loading',at(.82)],
    ['latch',k.touch],['closed-settled',k.end],['open-inspect',k.look]]){
   cue.draw(c,t);rec('seek-'+name);
  }
  for(const [name,t,yaw] of [['closed preload',.82,-43],['active lift',1.22,43]]){
   const s=cue.session({yaw});s.seek(at(t));s.draw(c);rec(name+' before cancel');
   const cancel=s.cancel();s.draw(c);rec(name+' at cancel');
   s.recover(.28);s.draw(c);rec(name+' +0.28 seconds');
   s.recover(cancel.recoveryDuration);s.draw(c);rec(name+' recovered');
  }
  const release=[];
  if(verifyRelease){
   for(const [name,t,yaw,inkPresent] of [
    ['dip',gate.firstInk,0,true],['hover',gate.hover,0,true],['wet',2.42,0,true],
    ['wet-left',2.42,-43,true],['wet-right',2.42,43,true],['dry',2.42,0,false],
   ]){
    const options={yaw,inkPresent},stock=state.drawEliInk(c,t,options),start=png(c);
    const initial=state.drawEliInkRelease(c,t,0,options);
    if(png(c)!==start||JSON.stringify(initial)!==JSON.stringify(stock))
      throw Error('Release starts on another frame: '+name);
    state.drawEliInkRelease(c,t,.14,options);const middle=png(c);
    const finish=state.drawEliInkRelease(c,t,.28,options),end=png(c);
    if(start===end||finish.touch.onPaper||finish.touch.withinMouth||
       JSON.stringify(stock.trace)!==JSON.stringify(finish.trace))
      throw Error('Pen did not clear or trace changed during release: '+name);
    state.drawEliInkRelease(c,t,.14,options);
    if(png(c)!==middle)throw Error('Release middle could not be revisited: '+name);
    release.push({name,start,middle,end,stock,finish});
   }
  }
  return {newFrames:a,caseFrames,cueFrames,geom,release,lipRim,identicalAfterSeek:4};
 },{oldStages:old.stages,verifyRelease});
 assert.deepEqual(requests,[]);assert.deepEqual(errors,[]);
 const compare=(msg,got,expected)=>assert.equal(sha(Buffer.from(got,'base64')),expected,msg);
 for(const [name,png] of Object.entries(proof.caseFrames))compare(name,png,old.hashes[name+'.png']);
 assert.equal(proof.cueFrames.length,historical.records.length);
 for(const [i,got] of proof.cueFrames.entries()){
  const want=historical.records[i];assert.equal(want.label,got.label);compare(got.label,got.png,want.sha256);
 }
 assert.equal(Object.keys(proof.newFrames).length,14);
 const paper=proof.geom['first-contact'],rest=proof.geom.rest,dry=proof.geom['empty-well-control'],dip=proof.geom.dip;
 assert.equal(dip.touch.inInk,true);assert.equal(paper.touch.onPaper,true);
 assert.ok(proof.geom['hover-paper'].trace.length===0&&paper.trace.length===1);
 assert.ok(rest.trace.length>40&&dry.trace.length===0);
 await fs.mkdir(out);
 const hashes={};
 for(const [name,raw] of Object.entries(proof.newFrames)){
  const png=Buffer.from(raw,'base64');const filename=name+'.png';
  hashes[filename]=sha(png);await fs.writeFile(path.join(out,filename),png);
 }
 const result={browser:browser.version(),proof:'offline Chromium Canvas2D (existing V2 renderer and reusable parts)',
   requests:0,errors:0,images:Object.keys(hashes).length,oldDefaultSceneAndHeadsExact:Object.keys(proof.caseFrames).length,
   oldCueImagesExact:proof.cueFrames.length,
   identicalAfterSeek:proof.identicalAfterSeek,lipRim:proof.lipRim,hashes,poses:proof.geom};
 await fs.writeFile(path.join(out,'receipt.json'),JSON.stringify(result,null,2)+'\n');
 if(verifyRelease){
  assert.equal(proof.release.length,6);
  const dir=path.join(out,'release'),checks=[];
  await fs.mkdir(dir);
  for(const {name,start,middle,end,stock,finish} of proof.release){
   const outHashes={};
   for(const [label,raw] of Object.entries({start,middle,end})){
    const image=Buffer.from(raw,'base64');
    await fs.writeFile(path.join(dir,name+'-'+label+'.png'),image);
    outHashes[label]=sha(image);
   }
   checks.push({name,startTip:stock.tip,endTip:finish.tip,tracePoints:stock.trace.length,
    onPaperBefore:stock.touch.onPaper,insideMouthBefore:stock.touch.withinMouth,hashes:outHashes});
  }
  await fs.writeFile(path.join(dir,'receipt.json'),JSON.stringify({
   browser:result.browser,requests:requests.length,errors:errors.length,images:18,
   exactFirstFrames:6,unchangedTraces:6,repeatMidFrames:6,checks,
  },null,2)+'\n');
 }
 console.log(JSON.stringify({browser:result.browser,newImages:result.images,oldSceneAndHeadExact:result.oldDefaultSceneAndHeadsExact,oldCueImagesExact:result.oldCueImagesExact,lipRim:proof.lipRim},null,2));
 await ctx.close();
}finally{await browser.close()}
