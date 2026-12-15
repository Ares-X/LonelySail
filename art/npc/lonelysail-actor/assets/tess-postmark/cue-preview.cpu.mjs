import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {fileURLToPath,pathToFileURL} from 'node:url';
const [rootArg,outArg]=process.argv.slice(2),chrome=process.env.CHROME_BIN;
if(!rootArg||!outArg||!chrome)throw Error('Provide V7 checkout, new output dir and CHROME_BIN.');
const root=path.resolve(rootArg),out=path.resolve(outArg),req=createRequire(path.join(root,'package.json'));
const {build}=req('esbuild'),{chromium}=req('playwright-core');
const {compileTess}=await import(pathToFileURL(path.join(root,'art/npc/lonelysail-actor/assets/tess-postmark/compile.mjs')));
const {source}=await compileTess();
const script=(await build({entryPoints:[fileURLToPath(new URL('./tess-cue-sheet.mjs',import.meta.url))],
 bundle:true,write:false,format:'iife',globalName:'TessCueComposition',target:'es2022'})).outputFiles[0].text;
await fs.mkdir(out);
const browser=await chromium.launch({executablePath:chrome,args:['--disable-gpu','--disable-webgl','--disable-accelerated-2d-canvas','--disable-gpu-compositing','--no-sandbox']});
try{
 const ctx=await browser.newContext({offline:true}),requests=[],errors=[];
 await ctx.route(/^https?:/,r=>{requests.push(r.request().url());return r.abort()});
 const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));
 for(const content of [source,script])await page.addScriptTag({content});
 const result=await page.evaluate(()=>{
  const C=TessCueComposition.createTessCue(TessPostmark),p=C.schedule;
  const make=()=>Object.assign(document.createElement('canvas'),{width:880,height:664});
  const src=make(),old=make(),png=c=>c.toDataURL('image/png').split(',')[1],renders={},probes={};
  const draw=(name,t)=>{
   const view=C.draw(src,t);renders[name]=png(src);
   probes[name]={t,face:view.face,ink:view.inkVisible,committed:view.stampCommitted,transfer:view.transfer,
    grip:view.pose.gripped??null,bag:view.pose.bag?{anchor:view.pose.bag.anchor,depth:view.pose.bag.depth,elevation:view.pose.bag.elevation}:null};
   return view;
  };
  for(const [label,t]of [['look',.49],['hesitate',1.03],['decide',1.53],['stamp-contact',p.hitAt],
   ['ink-visible',p.postmarkAt+2.48],['joined-0',p.handoffAt],['joined-early',p.handoffAt+.00001],
   ['joined-rest',p.holdAt],['offer',p.offer],['set-down',p.replace],['settled',p.end]])draw(label,t);
  const stable=(label,t,goal)=>{
   const run=C.session();run.forward(t);
   const first=run.cancel(),during=run.recover(Math.abs(goal-t)*.39),last=run.recover(Math.abs(goal-t)+.01);
   if(last.mode!=='settled'||last.view.t!==goal||first.events.length||during.events.length||last.events.length)
    throw Error('Cancellation emitted a contact or did not settle');
   for(const [id,q] of [['start',first],['continuation',during],['safe-rest',last]])draw(label+'-'+id,q.view.t);
   if(last.view.t&&last.view.pose.bag.elevation!==0)throw Error('Unsupported cancellation end');
  };
  stable('cancel-before',p.hitAt-.105,0);
  stable('cancel-lift',p.lift+.44,p.holdAt);
  stable('cancel-offer',p.offer,p.end);
  const session=C.session(),replay0=session.state().view;
  session.seek(p.offer);session.seek(p.hitAt-.001);
  if(session.forward(p.hitAt).events.length!==1)throw Error('Missing real authored contact');
  session.seek(p.postmarkAt);
  if(session.forward(p.end).events.length)throw Error('Editor seek re-fired contact');
  if(JSON.stringify(session.replay().view)!==JSON.stringify(replay0))throw Error('Replay frame did not reset');
  C.draw(src,p.offer);if(png(src)!==renders.offer)throw Error('Random seek to offer rendered different pixels');
  C.draw(src,p.hitAt);if(png(src)!==renders['stamp-contact'])throw Error('Random seek to stamp changed a frame');
  TessPostmark.drawTess(old,3.6);
  C.draw(src,p.handoffAt);
  const exactJoin=png(old)===png(src);
  if(!exactJoin)throw Error('Joined complete stamp is not byte exact');
  function diff(rect,a,b){
   const [x,y,w,h]=rect,one=a.getContext('2d').getImageData(x,y,w,h).data,two=b.getContext('2d').getImageData(x,y,w,h).data;
   let n=0,peak=0,energy=0;
   for(let i=0;i<one.length;i+=4){
    const d=Math.max(...[0,1,2,3].map(k=>Math.abs(one[i+k]-two[i+k])));
    if(d){n++;peak=Math.max(peak,d);energy+=d;}
   }
   return {n,peak,energy,pixels:w*h};
  }
  C.draw(src,p.handoffAt+.00001);
  const seam={tableBag:diff([85,397,235,186],old,src),papers:diff([452,505,222,65],old,src),full:diff([0,0,880,664],old,src)};
  // Texture subpixel coverage may change between original draw orders;
  // this protects against a spatial jump, not a claim of byte-equal t>0.
  const prior=C.sample(p.handoffAt).pose.bag.anchor,next=C.sample(p.handoffAt+.00001).pose.bag.anchor;
  if(Math.hypot(prior[0]-next[0],prior[1]-next[1])>1e-9||
     Math.abs(prior[1]-TessPostmark.handoffSample(0).bag.anchor[1])>1e-9)throw Error('Bag anchor teleported at the clip seam');
  if(seam.tableBag.n>2800||seam.tableBag.peak>24)throw Error('Bag appearance jumps between clips '+JSON.stringify(seam));
  return {schedule:p,probes,renders,exactJoin,randomSeekExact:true,seam,declined:C.requestTransfer(null)};
 });
 assert.deepEqual(requests,[]);assert.deepEqual(errors,[]);
 const files={};
 for(const [k,png] of Object.entries(result.renders)){
  const image=Buffer.from(png,'base64'),filename=k+'.png';
  files[filename]=createHash('sha256').update(image).digest('hex');
  await fs.writeFile(path.join(out,filename),image);
 }
 delete result.renders;
 const receipt={backend:'V7 author renderer, one offline Chromium CPU page, no Actor Desk or game entry',
  chromium:browser.version(),requests:requests.length,errors:errors.length,files,...result};
 await fs.writeFile(path.join(out,'receipt.json'),JSON.stringify(receipt,null,2)+'\n');
 console.log(JSON.stringify({frames:Object.keys(files).length,seam:result.seam,schedule:result.schedule,declined:result.declined},null,2));
 await ctx.close();
}finally{await browser.close()}
