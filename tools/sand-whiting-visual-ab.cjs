/* PR #680: controlled whiting, normal strike/scoop/ledger and a native fish-only visibility witness.
 * Two actual offline diagnostics builds, stock then candidate. The probe never enters the shipping bundle.
 */
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {createHash}=require('node:crypto');
const ID='sand-whiting', SEED=27, LENGTH=.23, SPECIMEN=0x26b52a1;
const sha=v=>createHash('sha256').update(v).digest('hex');

function paths(args){
  if(args.length!==2)throw Error('Usage: LS_WHITING_GPU_DEVICE=<device> node tools/sand-whiting-visual-ab.cjs BASE_QA_HTML CANDIDATE_QA_HTML');
  const files=args.map(x=>fs.realpathSync(x));assert.notEqual(files[0],files[1]);
  const builds=files.map(f=>({file:f,sha256:sha(fs.readFileSync(f))}));assert.notEqual(builds[0].sha256,builds[1].sha256);
  return builds;
}
function qaFixtures(){
  const {Fishing,Boat,Waves,FishingStation,FishingVisual,FishingHUD,Weather,OVR}=sailQA;
  const water=OVR.find(x=>x.name==='无风');
  if(!water)throw Error('Missing stock calm preset');
  Weather.hour=7.18;Weather.paused=true;Weather.init(water);
  Waves.setSea(Weather.cur.wind,Weather.cur.swell,Weather.cur.chop,Weather.cur.ripple);
  sailQA.warm(1);
  window.whitingQA={
    selected:[],
    mask:false,
    phase:()=>Fishing.phase,
    tally:(id)=>({guide:Fishing.records[id]?.count??0,hold:sailQA.Ledger.state.fishMarket.hold[id]?.count??0}),
  };
  const oldFish=FishingVisual.fish;
  FishingVisual.fish=function(species,landed){
    const mesh=oldFish.call(this,species,landed);
    if(species.id!=='sand-whiting')return mesh;
    window.whitingQA.selected.push({count:mesh.count,landed:landed===true});
    return window.whitingQA.mask?{...mesh,count:0}:mesh;
  };
  const seed=(id,length,visualSeed)=>{
    const species=Fishing.species.find(s=>s.id===id), bait=Fishing.baits.find(b=>b.id==='worm');
    if(!species || !species.food.includes(bait.id) || !Fishing.baitFits(bait,'float') ||
       length<species.length[0] || length>species.length[1]) throw Error('Fixture must use an eligible actual species/bait/length');
    Fishing.reset();
    Fishing.method='float';Fishing.rodId='shore';Fishing.baitId=bait.id;
    Fishing.target=Fishing.castPoint(FishingStation.origin,FishingStation.bearing,7);
    if(!Fishing.overWater(Fishing.target))throw Error('Existing fishing-ledge ray is not over water');
    Fishing.floatDepth=.19;
    Fishing.catchFish={species,length,weight:species.mass*length**3,visualSeed,
      bite:{...sailQA.fishingConditions(),hour:Weather.hour,ground:Fishing.location().id,rod:Fishing.rodId,bait:Fishing.baitId,method:Fishing.method}};
    Fishing.transition('bite','');
    FishingHUD.update(0);
    return window.whitingQA.tally(id);
  };
  const settledStart=()=>{
    if(Fishing.phase!=='fight' || Fishing.alongside(Fishing.catchFish))throw Error('A normal strike must produce the ordinary small fish fight first');
    // One controlled pre-rail state: no teleport during, no forced canLand/scoop/landed, no ledger calls.
    // From this point the original simulation, net reach and player input own the complete landing.
    const g=FishingStation.grip, p=Fishing.castPoint(FishingStation.origin,FishingStation.bearing,.76);
    const onSide=(p.x-Waves.originX-Boat.x)*Math.cos(Boat.heading)-(p.z-Waves.originZ-Boat.z)*Math.sin(Boat.heading);
    if(onSide<=0 || !Fishing.overWater(p))throw Error('Controlled approach is not on the water at the working gunwale');
    const y=Waves.height(p.x-Waves.originX,p.z-Waves.originZ)-.16;
    Object.assign(Fishing,{target:p,distance:.76,fishDepth:.16,stamina:.20,tension:.43,looseLine:.12,leap:0,
      lineOut:Math.hypot(p.x-Waves.originX-g[0],y-g[1],p.z-Waves.originZ-g[2])+.12});
  };
  const advance=(to,frames)=>{
    for(let i=0;i<=frames;i++){
      if((to==='window' && Fishing.canLand) || (to==='scoop' && Fishing.rail?.stage==='scoop') ||
         (to==='landed' && Fishing.phase==='landed')){
        FishingHUD.update(0);
        return {i,phase:Fishing.phase,rail:Fishing.rail?.stage,netAge:Fishing.rail?.netAge??null,simT:sailQA.S.simT,canLand:!!Fishing.canLand};
      }
      if(Fishing.phase!=='fight')break;
      sailQA.step(1/60);
    }
    throw Error(to+' precondition not reached '+JSON.stringify({phase:Fishing.phase,depth:Fishing.fishDepth,
      range:Fishing.distance,tension:Fishing.tension,stamina:Fishing.stamina,line:Fishing.looseLine,rail:Fishing.rail}));
  };
  Object.assign(window.whitingQA,{seed,settledStart,advance});
}

async function sample(page,phase){
  return page.evaluate(async phase=>{
    const {Fishing,FishingVisual,Cam,RT,MirrorView,graphics,device,S}=sailQA;
    const witness=window.whitingQA;
    if(Fishing.phase!==phase || Fishing.catchFish?.species?.id!=='sand-whiting')throw Error('Wrong fish or phase for capture');
    const summarize=(a,b,w)=>{
      let pixels=0, mx=0, x0=w,y0=a.length/4/w,x1=-1,y1=-1;
      for(let p=0;p<a.length;p+=4){
        const m=Math.max(Math.abs(a[p]-b[p]),Math.abs(a[p+1]-b[p+1]),Math.abs(a[p+2]-b[p+2]),Math.abs(a[p+3]-b[p+3]));
        if(!Number.isFinite(m))throw Error('Non-finite render target');
        if(m===0)continue;
        const x=p/4%w,y=Math.floor(p/4/w);pixels++;mx=Math.max(mx,m);
        x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);
      }
      return {pixels,maxDifference:mx,box:pixels?[x0,y0,x1,y1]:null};
    };
    const digest=async data=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data.buffer)),v=>v.toString(16).padStart(2,'0')).join('');
    const arm=async masked=>{
      witness.mask=masked;witness.selected.length=0;
      sailQA.render(); await device.queue.onSubmittedWorkDone();
      const pick=witness.selected.slice();
      return {pick,main:await window.readTexture(RT.sceneTex,0,0,RT.w,RT.h),
        mirror:MirrorView.tex?await window.readTexture(MirrorView.tex,0,0,MirrorView.w,MirrorView.h):null};
    };
    const stamp=()=>({sim:S.simT,id:Fishing.catchFish.species.id,length:Fishing.catchFish.length,seed:Fishing.catchFish.visualSeed,
      focus:phase==='landed'?FishingVisual.nettedPose().p:FishingVisual.fightPose().mouth,eye:Cam.pos.slice(),target:Cam.tgt.slice(),fov:Cam.fov});
    const before=stamp(), first=await arm(false);
    let off, again;
    try {off=await arm(true);} finally {witness.mask=false;}
    again=await arm(false); const after=stamp();
    return {phase,first:first.pick,mask:off.pick,again:again.pick,before,after,
      backend:{api:graphics.api,description:graphics.adapterInfo.description ?? '',isFallback:graphics.adapterInfo.isFallbackAdapter===true},
      main:{w:RT.w,h:RT.h,format:RT.sceneTex.format,present:await digest(first.main),withoutFish:await digest(off.main),
        restored:await digest(again.main),change:summarize(first.main,off.main,RT.w)},
      mirror:first.mirror?{w:MirrorView.w,h:MirrorView.h,present:await digest(first.mirror),withoutFish:await digest(off.mirror),
        restored:await digest(again.mirror),change:summarize(first.mirror,off.mirror,MirrorView.w)}:null};
  },phase);
}


async function canvasWitness(page){
  const shown=await page.locator('#c').boundingBox();
  assert.ok(shown&&shown.width>=100&&shown.height>=100);
  const clip={x:Math.ceil(shown.x),y:Math.ceil(shown.y),width:Math.floor(shown.width)-1,height:Math.floor(shown.height)-1};
  const grab=async masked=>{
    await page.evaluate(async masked=>{
      window.whitingQA.mask=masked;
      sailQA.render();await sailQA.device.queue.onSubmittedWorkDone();
      await new Promise(resolve=>requestAnimationFrame(resolve));
    },masked);
    return (await page.screenshot({clip})).toString('base64');
  };
  const a=await grab(false);let m,b;
  try{m=await grab(true);}finally{b=await grab(false);}
  return page.evaluate(async ({a,m,b})=>{
    async function pixels(png){
      const blob=new Blob([Uint8Array.from(atob(png),c=>c.charCodeAt(0))],{type:'image/png'});
      const im=await createImageBitmap(blob),canvas=new OffscreenCanvas(im.width,im.height),g=canvas.getContext('2d');
      g.drawImage(im,0,0);const d=g.getImageData(0,0,im.width,im.height).data;im.close();return d;
    }
    const [p,q,r]=await Promise.all([pixels(a),pixels(m),pixels(b)]);
    if(p.length!==q.length||p.length!==r.length)throw Error('Final canvas dimensions changed while probing');
    let fishPixels=0,repeatPixels=0;
    for(let x=0;x<p.length;x+=4){
      fishPixels+=+(p[x]!==q[x]||p[x+1]!==q[x+1]||p[x+2]!==q[x+2]);
      repeatPixels+=+(p[x]!==r[x]||p[x+1]!==r[x+1]||p[x+2]!==r[x+2]);
    }
    const digest=async data=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data.buffer)),v=>v.toString(16).padStart(2,'0')).join('');
    return {fishPixels,repeatPixels,present:await digest(p),withoutFish:await digest(q),restored:await digest(r)};
  },{a,m,b});
}

async function run(browser,file,profile,candidate,capture){
  const {installReadback}=require('./qa-readback.cjs');
  const {holdVoyageFrames}=require('./manual-voyage-frames.cjs');
  const {waitForVoyageFrame}=require('./game-ready.cjs');
  const page=await browser.newPage({viewport:{width:1000,height:710},deviceScaleFactor:1});
  try{
    const errors=[],externals=[];
    page.on('framenavigated', f=>{ if(f===page.mainFrame())console.error('NAV',new URL(f.url()).search); });
    page.on('console', m=>{ if(m.type()==='error' || m.text().startsWith('QA-GPU'))console.error('PAGE',m.type(),m.text()); });
    page.on('crash',()=>console.error('PAGE_CRASH')); page.on('pageerror',e=>errors.push(e.message));
    page.on('request',r=>{if(/^https?:/.test(r.url()))externals.push(r.url());});
    await page.context().setOffline(true);
    await page.addInitScript(holdVoyageFrames,{slot:'whitingQAFrame',presentFirst:true});
    await installReadback(page);
    const url=pathToFileURL(file);url.search='?test&practice&scene=fishing-ledge&seed='+SEED;
    await page.goto(url.href);await waitForVoyageFrame(page);
    const backend=await page.evaluate(()=>sailQA.graphics.api);
    assert.equal(backend,'webgpu','Native test cannot silently pass on WebGL2');
    await page.evaluate(profile=>{
      sailQA.RenderResolution.held=true;sailQA.RenderResolution.automatic=false;sailQA.RT.quality=profile==='high'?1:.65;
    },profile);
    await page.waitForFunction(profile=>{
      sailQA.resize();
      return !sailQA.RT.confirming && sailQA.RT.profile===sailQA.renderProfiles[profile];
    },profile,{timeout:90000});
    await page.evaluate(()=>{
      sailQA.device.lost.then(x=>console.error('QA-GPU lost',x.reason,x.message));
      sailQA.device.addEventListener('uncapturederror',x=>console.error('QA-GPU uncaptured',x.error.message));
      console.log('QA-GPU backend',sailQA.graphics.api,sailQA.graphics.adapterInfo?.description);
    });
    console.error('QA_STAGE fishing entry',candidate,profile);
    await page.keyboard.press('f');
    assert.equal(await page.evaluate(()=>sailQA.Fishing.phase),'ready','Normal F key must open fishing');
    await page.evaluate(qaFixtures);
    const before=await page.evaluate(([id,length,seed])=>window.whitingQA.seed(id,length,seed),[ID,LENGTH,SPECIMEN]);
    await page.keyboard.press('Space');
    assert.equal(await page.evaluate(()=>window.whitingQA.phase()),'fight');
    await page.evaluate(()=>window.whitingQA.settledStart());
    const ready=await page.evaluate(()=>window.whitingQA.advance('window',240));
    console.error('QA_STAGE fight near-rail',JSON.stringify(ready));
    const fight=await sample(page,'fight');
    console.error('QA_STAGE fight display sampled');
    assert.ok(fight.first.length>0 && fight.first.every(x=>x.count>0 && !x.landed),'Fight must still choose the old model');
    await page.keyboard.press('n');
    const scoop=await page.evaluate(()=>window.whitingQA.advance('scoop',70));
    const landed=await page.evaluate(()=>window.whitingQA.advance('landed',120));
    assert.equal(scoop.rail,'scoop');assert.equal(landed.phase,'landed');
    await page.waitForFunction(({id,guide,hold})=>{
      const got=window.whitingQA.tally(id);
      return got.guide===guide+1 && got.hold===hold+1;
    },{id:ID,...before},{timeout:10000});
    await page.evaluate(()=>{
      for(let i=0;i<70;i++)sailQA.step(1/60);
      if(sailQA.Fishing.phase!=='landed' || sailQA.Fishing.catchFish?.species?.id!=='sand-whiting' || sailQA.Fishing.age<1.15)throw Error('Actual landing presentation not complete');
    });
    console.error('QA_STAGE landed presentation complete');
    const result=await sample(page,'landed');
    assert.deepEqual(result.before,result.after,'An A/mask/A read must not advance sim or move the camera');
    assert.equal(result.before.seed,SPECIMEN);assert.equal(result.before.length,LENGTH);
    assert.ok(result.first.length && result.first.every(x=>x.count>0 && x.landed===candidate));
    if(candidate)assert.ok(result.first.every(x=>x.count===(profile==='high'?6174:2220)),'exact landed candidate draw count');
    assert.equal(result.main.present,result.main.restored,'A/A native scene repeat must be exact');
    assert.ok(result.main.change.pixels>=12, 'Fish-only mask did not causally change the native scene; cannot claim visibility');
    if(result.mirror)assert.equal(result.mirror.present,result.mirror.restored,'A/A native mirror repeat must match');
    const screen=await canvasWitness(page);
    assert.equal(screen.repeatPixels,0,'Same frame final canvas A/A must match');
    assert.ok(screen.fishPixels>=12,'Fish-only mask did not change the final screen');
    const live=await page.evaluate(()=>({phase:window.whitingQA.phase(),runtimeHalted:sailQA.runtimeHalted,ledger:window.whitingQA.tally('sand-whiting')}));
    assert.equal(live.phase,'landed');assert.equal(live.runtimeHalted,false);
    assert.deepEqual(live.ledger,{guide:before.guide+1,hold:before.hold+1});
    assert.deepEqual(errors,[]);assert.deepEqual(externals,[]);
    if(capture)await page.screenshot({path:path.join(capture,(candidate?'candidate':'stock')+'-'+profile+'.png')});
    return {ready,scoop,landed,fight,result,screen};
  }finally{await page.close();}
}
async function main(){
  const builds=paths(process.argv.slice(2)),profile=process.env.LS_WHITING_PROFILE||'high',device=process.env.LS_WHITING_GPU_DEVICE;
  assert.ok(['high','low'].includes(profile),'Choose high or low');assert.ok(device,'Set LS_WHITING_GPU_DEVICE to the actual available test device');
  const output=process.env.LS_WHITING_CAPTURE_DIR;
  if(output)fs.mkdirSync(output,{recursive:true});
  const {launchBrowser}=require('./browser.cjs');
  const {acquireGpuLock}=require('./gpu-lock.cjs');
  const lock=acquireGpuLock('sandbox sand-whiting landed A/B',device);
  try{
    const browser=await launchBrowser();
    try{
      const first=await run(browser,builds[0].file,profile,false,output);
      lock.touch();
      const second=await run(browser,builds[1].file,profile,true,output);
      assert.deepEqual(first.fight.before,second.fight.before,'Same actual pre-landing fish state, source jaw and camera');
      assert.deepEqual(first.fight.first,second.fight.first,'The hooked fish still takes the original mesh path');
      assert.equal(first.fight.main.present,second.fight.main.present,'Fight scene raw pixels are unchanged');
      assert.deepEqual(first.result.before,second.result.before,'The same landed fish inventory, sim tick and normal camera');
      assert.equal(first.result.main.withoutFish,second.result.main.withoutFish,'Only cutting this fish removes the scene difference');
      assert.notEqual(first.result.main.present,second.result.main.present,'The proposed landed model must change actual scene pixels');
      assert.equal(first.screen.withoutFish,second.screen.withoutFish,'Fish-masked final screen must not change');
      assert.notEqual(first.screen.present,second.screen.present,'Actual final old/new screenshots must differ on the fish');
      if(first.result.mirror && second.result.mirror)assert.equal(first.result.mirror.withoutFish,second.result.mirror.withoutFish,'Fish-masked mirror is unchanged; zero contribution is not live reflection approval');
      console.log(JSON.stringify({status:'SAND_WHITING_LANDED_NATIVE_AB_PASS',profile,buildSHA:builds.map(x=>x.sha256),stock:first,candidate:second}));
    } finally{await browser.close();}
  }finally{lock.release();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
