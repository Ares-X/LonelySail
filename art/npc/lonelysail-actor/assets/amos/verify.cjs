const launchBrowser = opts => require('playwright-core').chromium.launch({channel:'chrome',...opts});
const {pathToFileURL}=require('node:url'),fs=require('node:fs'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
(async()=>{
 const b=await launchBrowser({args:['--disable-gpu']});
 try{
 const errors=[],network=[];
 fs.mkdirSync('qa',{recursive:true});
 const p=await b.newPage({offline:true,viewport:{width:1920,height:1080}});
 p.on('pageerror',e=>errors.push(e.message));
 p.on('request',r=>{if(/^https?:/.test(r.url()))network.push(r.url())});
 await p.setViewportSize({width:1080,height:705});
 await p.emulateMedia({reducedMotion:'reduce'});
 await p.goto(pathToFileURL(process.cwd()+'/Amos-Portraits.html').href);
 const values=()=>p.evaluate(()=>Array.from(document.querySelectorAll('canvas'),c=>c.toDataURL().length));
 const firstFrame=await values();
 assert.equal(new Set(firstFrame).size,3);
 await p.screenshot({path:'qa/portraits.jpg',quality:95});
 await p.click('button');await p.waitForFunction(()=>Number(document.querySelector('input').value)>185);
 await p.click('button');assert.notDeepEqual(await values(),firstFrame);
 await p.locator('input').press('Home');assert.deepEqual(await values(),firstFrame);
 const results=await p.evaluate(async code=>{
  const url=URL.createObjectURL(new Blob([code],{type:'text/javascript'}));
  const api=await import(url);URL.revokeObjectURL(url);
  const c=document.createElement('canvas');
  const release=api.portraitActor(c,'tired',true);
  const same=c.toDataURL()===document.querySelectorAll('canvas')[2].toDataURL();
  release();
  const view=document.createElement('canvas');view.width=view.height=320;
  const inspect=a=>{api.renderHead(view,a);return view.toDataURL()};
  const angles=[0,45,73,90,125,180].map(inspect);
  if(new Set(angles).size!==6||inspect(45)!==angles[1])throw Error('Turn is not deterministic');
  const stage=api.openHut(c,{reduced:true,sound:()=>{}});
  for(const name of ['amos_idle','amos_broth','amos_nudge','amos_look','amos_ledger','amos_fire'])stage.act(name);
  stage.close();
  const seek=api.lamplight(c);
  seek(4);const sample=c.toDataURL();seek(9.5);const after=c.toDataURL();seek(4);
  return [same,sample!==after,sample===c.toDataURL()];
 },fs.readFileSync('Amos.mjs','utf8'));
 assert.deepEqual(results,[true,true,true]);
 await p.setViewportSize({width:390,height:844});
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await p.setViewportSize({width:1920,height:1080});
 await p.emulateMedia({reducedMotion:'no-preference'});
 await p.goto(pathToFileURL(process.cwd()+'/Amos-Lamplight.html').href);
 assert.deepEqual(errors,[]);
 await p.waitForFunction(()=>document.querySelector('audio').readyState>=2);
 await p.click('[data-frame="96"]');
 await p.keyboard.press('ArrowRight');
 assert.equal(await p.inputValue('#seek'),'97');
 await p.selectOption('#rate','.5');
 await p.click('#play');
 await p.waitForFunction(()=>document.querySelector('audio').currentTime>4.28);
 await p.click('#play');
 console.log(await p.evaluate(()=>[audio.currentTime,audio.paused,stage.width,stage.dataset.phase]));
 await p.selectOption('#rate','1');
 await p.click('[data-frame="190"]');
 await p.click('#play');
 await p.waitForFunction(()=>document.querySelector('audio').ended);
 await p.waitForFunction(()=>document.querySelector('#seek').value==='240');
 console.log('normal speed turn and end passed');
 await p.click('#mute');
 assert(await p.evaluate(()=>audio.muted));
 await p.setViewportSize({width:390,height:844});
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=390));
 await p.setViewportSize({width:1920,height:1080});
 const result=await p.evaluate(()=>{
   const c=document.querySelector('canvas');
   const draw=f=>{seek.value=f;seek.dispatchEvent(new Event('input'))};
   const region=(x,y,w,h)=>c.getContext('2d').getImageData(x,y,w,h).data;
   const samples=[];
   for(const i of [96,120,144,170,96]){
     const t=performance.now();draw(i);
     samples.push({ms:performance.now()-t,f:i,face:region(1060,148,431,431),rain:region(112,16,270,281),flame:region(378,664,163,178)});
   }
   const first=samples[0];
   return samples.map(s=>{
     const diff=k=>s[k].reduce((sum,v,j)=>sum+Math.abs(v-first[k][j]),0)/s[k].length;
     return [s.f,s.ms,diff('face'),diff('rain'),diff('flame')];
   })
 });
 console.log(result);assert.deepEqual(result.at(-1).slice(2),[0,0,0]);
 if(process.argv.includes('--movie')){
  const proc=spawn('ffmpeg',['-y','-loglevel','error','-f','image2pipe','-framerate','24','-vcodec','mjpeg','-i','-','-i','hut.mp3','-vf','scale=out_color_matrix=bt709:out_range=tv,format=yuv420p','-color_primaries','bt709','-color_trc','bt709','-colorspace','bt709','-c:v','libx264','-crf','15','-preset','veryfast','-threads','4','-c:a','aac','-b:a','192k','-movflags','+faststart','-t','10','Lamplight.mp4'],{stdio:['pipe','inherit','inherit']});
  const done=new Promise(resolve=>proc.on('close',resolve));
  for(let f=0;f<240;f++){
    const buf=await p.evaluate(f=>{seek.value=f;seek.dispatchEvent(new Event('input'));return stage.toDataURL('image/jpeg',.985).split(',')[1]},f);
    const data=Buffer.from(buf,'base64');
    if(!proc.stdin.write(data))await new Promise(resolve=>proc.stdin.once('drain',resolve));
    if([0,61,96,120,144,190,196,200,202,204,206,208,210,212,216,232].includes(f))fs.writeFileSync('qa/m'+f+'.jpg',data);
  }
  proc.stdin.end();assert.equal(await done,0);
 }
 assert.deepEqual(errors,[]);assert.deepEqual(network,[]);
 console.log('offline viewer passed');
 }finally{await b.close()}
})().catch(e=>{console.error(String(e.stack).slice(0,670));process.exitCode=1});
