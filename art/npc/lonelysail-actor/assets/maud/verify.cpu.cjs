'use strict';
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {createRequire}=require('node:module');
const {build,digest,defaultRoot}=require('./preview.cjs');
const points=[['search',.30],['supported',.96],['lift',1.43],['wipe',2.13],['inspect',3.02],['seated',4.02],['rest',5.16]];
const camera=[-20,0,20];
async function verify(root,out){
 const {chromium}=createRequire(path.join(root,'package.json'))('playwright-core');
 const html=path.join(out,'maud.html'),proof=await build(root,html);
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,headless:true,
  args:['--disable-gpu','--disable-webgl','--disable-accelerated-2d-canvas','--disable-gpu-compositing','--no-sandbox']});
 const state={engine:browser.version(),proof,poses:[],heads:[],deltas:[],elbow:[],errors:[],external:[],cradleTransitions:[]};
 try{
  const ctx=await browser.newContext({viewport:{width:1000,height:776},offline:true,deviceScaleFactor:1});
  await ctx.route(/^https?:/i,r=>{state.external.push(r.request().url());return r.abort();});
  const page=await ctx.newPage();
  page.on('pageerror',e=>state.errors.push(String(e)));
  page.on('console',m=>{if(m.type()==='error')state.errors.push(m.text());});
  await page.goto(pathToFileURL(html).href);await page.waitForFunction(()=>!!window.maudAuthor);
  for(const yaw of camera){
   // The float and cloth move continuously at the lift/contact thresholds.
   // Inspect the shadow across 0.8 ms, while it occupies the same desk pixels.
   const transitions=await page.evaluate(y=>{
    const c=document.querySelector('canvas'),p=c.getContext('2d');
    const [x,z]=MaudAuthor.project([279.8,237.76,28],y).map(k=>Math.round(2*k));
    const pixels=t=>{window.maudAuthor.still(t,y);return p.getImageData(x-47,z-11,94,22).data;};
    return [.96,4.0].map(at=>{
     const before=pixels(at-.0004),after=pixels(at+.0004);let visible=0;
     for(let i=0;i<before.length;i+=4)
      if(Math.max(Math.abs(before[i]-after[i]),Math.abs(before[i+1]-after[i+1]),Math.abs(before[i+2]-after[i+2]))>=8)visible++;
     return {at,visible};
    });
   },yaw);
   state.cradleTransitions.push({yaw,transitions});
   assert.ok(transitions.every(v=>v.visible<=32),'Cradle shadow flashes during lift/landing at yaw '+yaw+': '+JSON.stringify(transitions));
  }
  async function capture(name,t,yaw,options={}){
   const d=await page.evaluate(({t,yaw,options})=>{
    const s=window.maudAuthor.still(t,yaw,options),c=document.querySelector('canvas');
    const field=c.getContext('2d').getImageData(240,130,290,325).data;let valid=0;
    for(let i=0;i<field.length;i+=4)if(field[i+3]&&Math.max(field[i],field[i+1],field[i+2])-Math.min(field[i],field[i+1],field[i+2])>5)valid++;
    return {s,valid,png:c.toDataURL().split(',')[1]};
   },{t,yaw,options});
   const pixels=Buffer.from(d.png,'base64');assert.ok(d.valid>1000&&pixels.length>14000);
   if(name)fs.writeFileSync(path.join(out,name+'.png'),pixels);
   return {name,t,yaw,sha:digest(pixels),state:d.s};
  }
  // Same scene with and without the physical clean track. Directly diff the
  // canvas channels; do not infer preserve regions from separate captures.
  for(const yaw of camera){
   for(const [name,t]of points)state.poses.push(await capture('view'+yaw+'-'+name,t,yaw));
   const diff=async at=>page.evaluate(({at,yaw})=>{
    const c=document.querySelector('canvas'),p=c.getContext('2d'),W=c.width,H=c.height;
    const snap=grime=>{window.maudAuthor.still(at,yaw,{grime});return p.getImageData(0,0,W,H).data;};
    const a=snap(false),b=snap(true),s=MaudAuthor.poseAt(at),center=MaudAuthor.project(s.center,yaw).map(x=>2*x);
    let n=0,outside=0,alpha=0,max=0,left=W,top=H,right=-1,bottom=-1;
    for(let i=0;i<W*H;i++){
     const q=i*4,d=Math.max(...[0,1,2].map(j=>Math.abs(a[q+j]-b[q+j])));
     if(a[q+3]!==b[q+3])alpha++;
     if(!d)continue;
     const x=i%W,y=Math.floor(i/W);left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
     n++;max=Math.max(d,max);if(Math.hypot(x+.5-center[0],y+.5-center[1])>42)outside++;
    }
    return {yaw,at,n,outside,alpha,max,bounds:[left,top,right,bottom],center};
   },{at,yaw});
   const wait=await diff(1.63),worked=await diff(3.02);assert.equal(wait.n,0);
   assert.ok(worked.n>600&&worked.max>=10);assert.equal(worked.outside,0);assert.equal(worked.alpha,0);
   await capture('view'+yaw+'-dirty-control',3.02,yaw,{grime:false});
   state.deltas.push(wait,worked);
   const control=await capture('view'+yaw+'-v2-arm',5.16,yaw,{foldElbow:false});
   const corrected=state.poses.find(x=>x.name==='view'+yaw+'-rest');
   assert.notEqual(corrected.sha,control.sha);
   const restore=await capture(null,3.02,yaw,{foldElbow:false});
   assert.equal(restore.sha,state.poses.find(x=>x.name==='view'+yaw+'-inspect').sha);
   state.elbow.push({yaw,off:control.sha,on:corrected.sha,preBendUnchanged:true});
  }
  for(const yaw of [-43,0,43])state.heads.push(await capture('portrait'+yaw,.35,yaw,{headOnly:true}));
  await page.evaluate(()=>window.maudAuthor.seek(0,0));
  await page.locator('#toggle').click();
  await page.waitForFunction(()=>window.maudAuthor.playhead().seconds>.40);
  await page.locator('#toggle').click();
  const frozen=await page.evaluate(()=>({o:window.maudAuthor.playhead(),p:document.querySelector('canvas').toDataURL()}));
  await page.waitForTimeout(130);
  assert.deepEqual(await page.evaluate(()=>({o:window.maudAuthor.playhead(),p:document.querySelector('canvas').toDataURL()})),frozen);
  await page.locator('#seek').fill('2.13');
  const sought=await page.evaluate(()=>document.querySelector('canvas').toDataURL().split(',')[1]);
  assert.equal(digest(Buffer.from(sought,'base64')),state.poses.find(x=>x.name==='view0-wipe').sha);
  await page.locator('#camera').selectOption('-20');
  const side=await page.evaluate(()=>document.querySelector('canvas').toDataURL().split(',')[1]);
  assert.equal(digest(Buffer.from(side,'base64')),state.poses.find(x=>x.name==='view-20-wipe').sha);
  await page.evaluate(()=>window.maudAuthor.seek(0,0));
  await page.locator('#toggle').click();
  await page.waitForFunction(()=>document.querySelector('#time').value==='5.16 s',{},{timeout:10000});
  assert.equal(await page.locator('#toggle').textContent(),'播放');
  const live=await page.evaluate(()=>document.querySelector('canvas').toDataURL().split(',')[1]);
  assert.equal(digest(Buffer.from(live,'base64')),state.poses.find(x=>x.name==='view0-rest').sha);
  await page.locator('#toggle').click();
  await page.waitForFunction(()=>{const s=window.maudAuthor.playhead();return s.running&&s.seconds>.18&&s.seconds<.75});
  await page.locator('#toggle').click();
  state.timeline={duration:5.16,endDirectAndLiveSame:true,pauseStable:true,seekStable:true,replayRestarted:true};
  assert.deepEqual(state.external,[]);assert.deepEqual(state.errors,[]);
  await ctx.close();
 }finally{await browser.close();}
 fs.writeFileSync(path.join(out,'receipt.json'),JSON.stringify(state,null,2)+'\n');console.log(JSON.stringify({engine:state.engine,poses:state.poses.length,heads:state.heads.length,deltas:state.deltas,cradleTransitions:state.cradleTransitions,timeline:state.timeline,external:state.external.length,errors:state.errors.length},null,2));
}
const output=process.argv[2],at=process.argv.indexOf('--game-root');
if(!output){console.error('node verify.cpu.cjs /output [--game-root path]');process.exit(2);}
verify(at<0?defaultRoot:path.resolve(process.argv[at+1]),path.resolve(output)).catch(e=>{console.error(e);process.exitCode=1;});
