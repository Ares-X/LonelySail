/* Run with an installed Playwright and Chrome. Default: check the playable controls.
   --capture builds a local gallery against the previous revision of the game.
   --baseline-ref=REV selects another Git revision for comparison.
   --baseline=/some/path writes only that baseline's photographs. */
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const {execFileSync,spawn} = require('node:child_process');
const {once} = require('node:events');
const {createHash} = require('node:crypto');
const {pathToFileURL} = require('node:url');
const {chromium} = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const {offlineRevision} = require('./offline-revision.cjs');

const root = path.join(__dirname,'..');
const output = path.join(root,'output','全天候光影');
const viewport = {width:1280,height:720};
const sourceFile = 'lonelysail.html';
// A practice session without a course keeps the ship at the departure mooring.
// The live cover now sails between seven weather presets.
const mooringQuery = '?test&practice';
const camera = {eye:[-14,4.9,3],target:[2,2.6,3],fov:46};
const clock = [
  ['dawn','黎明',5.60],['morning','晨光',6.60],['noon','正午',12],
  ['sunset','落日',17.75],['blue','蓝调',18.40],['midnight','午夜',0]
].map(([id,name,hour])=>({id,name,hour,weather:'晴朗'}));
const weather = [
  ['clear','晴朗'],['overcast','阴天'],['fog','浓雾'],['rain','中雨'],['thunder','雷暴'],['clearing','雨歇']
].map(([id,name])=>({id,name,hour:17.25,weather:id==='clearing'?'暴雨':name}));
const photos = [...clock,...weather];
const pairs = ['dawn','sunset','midnight','overcast','clearing'];
const digest = bytes=>createHash('sha256').update(bytes).digest('hex');
const git = (...args)=>execFileSync('git',args,{cwd:root,maxBuffer:12*1024*1024});
const hourText = h=>{
  const minutes=(Math.round(h*60)%1440+1440)%1440;
  return [Math.floor(minutes/60),minutes%60].map(n=>String(n).padStart(2,'0')).join(':');
};

async function context(browser,options={},lowPrecision=false) {
  const ctx=await browser.newContext({viewport,deviceScaleFactor:1,...options});
  await ctx.addInitScript(low=>{
    let seed=9848;
    Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    const proto=WebGL2RenderingContext.prototype;
    const link=proto.linkProgram,ext=proto.getExtension;
    window.__lightPrograms=new WeakMap();
    proto.linkProgram=function(p){
      link.call(this,p);
      if(!window.__lightPrograms.has(this))window.__lightPrograms.set(this,[]);
      window.__lightPrograms.get(this).push(p);
    };
    if(low)proto.getExtension=function(name){
      if(name==='EXT_color_buffer_float'||name==='EXT_color_buffer_half_float')return null;
      return ext.call(this,name);
    };
  },lowPrecision);
  return ctx;
}

function readState() {
  // Historical photos use the clock and camera shipped in that revision.
  const {Weather,Sky,Boat,S,Cam}=window.sailQA ?? window.GAME;
  const gl=document.querySelector('#c').getContext('webgl2');
  return {ship:Boat.ship.id,boat:[Boat.x,Boat.z],eye:Cam.pos,target:Cam.tgt,hour:Weather.hour,
    sim:S.simT,mode:Weather.ovr,wind:Weather.cur.wind,rain:Weather.cur.rain,fog:Weather.cur.fogA,
    cloud:Weather.cur.cloud,lightning:Weather.cur.lightning,flash:(window.sailQA?.Storm ?? Storm).flash,wet:Boat.wet,
    sun:Sky.sunDir,moon:Sky.moonDir,zen:Sky.zen,horizon:Sky.hor,ambient:Sky.ambTop,sunColor:Sky.sunCol,
    skyFog:Weather.cur.skyFog,floatColor:window.sailQA?.HAS_FLOAT ?? HAS_FLOAT,glError:gl.getError(),contextLost:gl.isContextLost()};
}

async function photographs(browser,file,dest) {
  await fs.mkdir(dest,{recursive:true});
  const ctx=await context(browser);
  const page=await ctx.newPage(), errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  try {
    const frames=[];
    for(const item of photos){
      await page.goto(file+mooringQuery);
      const recorded=await page.evaluate(({item,camera})=>{
        const {Weather,Cam,Boat,warm,step,render}=window.sailQA ?? window.GAME;
        const storm=window.sailQA?.Storm ?? Storm;
        const options=Array.from(document.querySelector('#weather-mode').options);
        const choose=name=>{
          const option=options.find(o=>o.textContent===name);
          if(!option)throw Error('缺少天气 '+name);
          Weather.setOverride(Number(option.value));
        };
        // The launch mooring keeps the sloop on station. All samples use the game's
        // diagnostic world camera; camera position, target, FOV, and wave time match.
        Cam.mode=3;Cam.dbgPos=camera.eye;Cam.dbgTgt=camera.target;Cam.dbgFov=camera.fov;
        Weather.paused=true;Weather.jumpHour(item.hour);choose(item.weather);
        warm(30);
        const before={rain:Weather.cur.rain,wet:Boat.wet};
        if(item.id==='clearing')choose('晴朗');
        warm(18);
        let extra=0;
        if(item.id==='thunder'){
          while(storm.flash<.25 && extra<30*30){step(1/30);extra++;}
          if(storm.flash<.25)throw Error('雷暴未出现可见闪光');
        }
        Cam.update(0);render();
        const canvas=document.querySelector('#c'),copy=document.createElement('canvas');
        copy.width=canvas.width;copy.height=canvas.height;
        const ctx=copy.getContext('2d',{willReadFrequently:true});ctx.drawImage(canvas,0,0);
        // 48x27 area averages retain the location of large reflections, light and shadow.
        const small=document.createElement('canvas');small.width=48;small.height=27;
        const sx=small.getContext('2d',{willReadFrequently:true});sx.drawImage(copy,0,0,48,27);
        const rgba=sx.getImageData(0,0,48,27).data;
        const blocks=[];for(let i=0;i<rgba.length;i+=4)blocks.push(rgba[i],rgba[i+1],rgba[i+2]);
        const jpeg=copy.toDataURL('image/jpeg',.96).split(',')[1];
        return {jpeg,blocks,before,flashWait:extra/30};
      },{item,camera});
      const state=await page.evaluate(readState);
      assert.equal(state.ship,'sloop');assert.deepEqual(state.boat,[0,0]);
      assert.deepEqual(state.eye,camera.eye);assert.deepEqual(state.target,camera.target);
      assert.ok(Math.abs(state.hour-item.hour)<.02);assert.equal(state.glError,0);assert.equal(state.contextLost,false);
      if(item.id==='clearing')assert.ok(recorded.before.rain>state.rain+.55);
      const bytes=Buffer.from(recorded.jpeg,'base64');
      await fs.writeFile(path.join(dest,item.id+'.jpg'),bytes);
      frames.push({...item,state,before:recorded.before,flashWait:recorded.flashWait,blocks:recorded.blocks,sha256:digest(bytes)});
    }
    assert.deepEqual(errors,[]);assert.equal(new Set(frames.map(f=>f.sha256)).size,frames.length);
    return frames;
  } finally {await ctx.close();}
}

// Fit a global RGB gain and offset to the same fixed sky, boat and water frame.
// The residual is descriptive; it is not an aesthetic pass/fail threshold.
function globalFit(before,after) {
  const count=before.length/3,channels=[];
  for(let c=0;c<3;c++){
    let sx=0,sy=0,sxx=0,sxy=0;
    for(let i=c;i<before.length;i+=3){const x=before[i],y=after[i];sx+=x;sy+=y;sxx+=x*x;sxy+=x*y;}
    const gain=(sxy-sx*sy/count)/(sxx-sx*sx/count),offset=(sy-gain*sx)/count;
    let squareError=0;
    for(let i=c;i<before.length;i+=3)squareError+=(after[i]-gain*before[i]-offset)**2;
    channels.push({gain,offset,rmse:Math.sqrt(squareError/count)});
  }
  return {blocks:[48,27],channels};
}

async function checkPlayback(browser,file) {
  const ctx=await context(browser);const errors=[];const page=await ctx.newPage();
  page.on('pageerror',e=>errors.push(e.message));
  const result={};
  try{
    await page.goto(file);await page.locator('#launch').click();await page.locator('#launch').waitFor({state:'hidden'});
    await page.waitForFunction(()=>!!window.sailQA?.rendererReady);
    const start=await page.evaluate(()=>sailQA.S.simT);
    await page.keyboard.down('d');
    try{await page.waitForFunction(s=>sailQA.S.simT>s+.65,start);}finally{await page.keyboard.up('d');}
    result.ordinary=await page.evaluate(()=>({clock:sailQA.Weather.hour,sim:sailQA.S.simT,dist:sailQA.S.dist,rudder:sailQA.Boat.rudder}));
    assert.ok(result.ordinary.dist>0 && result.ordinary.rudder<-.05);
    await page.goto(file+mooringQuery);
    const options=await page.locator('#weather-mode option').evaluateAll(list=>list.map(o=>({name:o.textContent,value:Number(o.value)})));
    assert.ok(options.some(o=>o.value===-1));assert.equal(new Set(options.map(o=>o.value)).size,options.length);
    result.presets=[];
    for(const opt of [...options.filter(o=>o.value>=0),options.find(o=>o.value===-1)]){
      await page.locator('#deck-tools-toggle').click();
      await page.locator('#help-open').click();await page.locator('#weather-mode').selectOption(String(opt.value));
      const evidence=await page.evaluate(()=>{
        const {Weather}=sailQA;
        const sample=()=>[Weather.cur.rain,Weather.cur.fogA,Weather.cur.cloud,Weather.cur.lightning];
        let previous=sample(),maxStep=0;
        for(let i=0;i<36*30;i++){
          sailQA.step(1/30);const now=sample();
          maxStep=Math.max(maxStep,...now.map((v,j)=>Math.abs(v-previous[j])));previous=now;
        }
        sailQA.render();
        return {mode:Weather.ovr,maxStep,rain:Weather.cur.rain,fog:Weather.cur.fogA,cloud:Weather.cur.cloud,
          lightning:Weather.cur.lightning,glError:document.querySelector('#c').getContext('webgl2').getError()};
      });
      assert.equal(evidence.mode,opt.value);assert.ok(Number.isFinite(evidence.maxStep)&&evidence.maxStep<.15);
      assert.equal(evidence.glError,0);result.presets.push({...opt,...evidence});
    }
    for(let i=0;i<5;i++)await page.keyboard.press(']');
    result.continuity=await page.evaluate(()=>{
      const {Weather,Sky}=sailQA;
      let previous=[...Sky.zen,...Sky.hor,...Sky.ambTop],prevHour=Weather.hour,wraps=0,worst=0,atMidnight=0;
      for(let i=0;i<49*30;i++){
        sailQA.step(1/30);const now=[...Sky.zen,...Sky.hor,...Sky.ambTop];
        const d=Math.max(...now.map((v,j)=>Math.abs(v-previous[j])));
        if(prevHour>23&&Weather.hour<1){wraps++;atMidnight=Math.max(atMidnight,d);}
        worst=Math.max(worst,d);previous=now;prevHour=Weather.hour;
      }
      return {wraps,worst,atMidnight,step:1/30,clockRate:Weather.timeFlow};
    });
    assert.ok(result.continuity.wraps>=1&&Number.isFinite(result.continuity.worst));assert.ok(result.continuity.atMidnight<.1);
    await page.goto(file+mooringQuery);
    result.polarContinuity=await page.evaluate(()=>{
      const {Weather,Sky,Boat,Waves,Globe}=sailQA;
      const clear=Array.from(document.querySelector('#weather-mode').options).find(o=>o.textContent==='晴朗');
      Weather.setOverride(Number(clear.value));sailQA.warm(40);
      const air=structuredClone(Weather.cur),samples=[];
      for(const latitude of [83,90]){
        Waves.originZ=sailQA.DEPARTURE.z+Globe.pole*(latitude/90)-Boat.z;
        Weather.update(0); // Settle the observing position before timing the fixed meridian.
        for(const hour of [12,0]){
          Weather.hour=(hour+24-10/60)%24;
          const first=Weather.hour,check={latitude:Globe.latitude(Weather.absZ())*90,center:hour,first};
          let prior,maxDelta=0;
          for(let i=0;i<=20;i++){
            if(i)Weather.update(1); // At the ordinary rate each step advances one minute of local time.
            Sky.update(air,Weather.hour);
            const sample=[...Sky.hor,...Sky.zen,...Sky.ambTop,...Sky.ambBot];
            if(prior)maxDelta=Math.max(maxDelta,...sample.map((value,c)=>Math.abs(value-prior[c])));
            if(i===10)check.crossing=Weather.hour;
            prior=sample;
          }
          samples.push({...check,end:Weather.hour,minuteSteps:20,maxDelta});
        }
      }
      return samples;
    });
    for(const s of result.polarContinuity){
      assert.ok(Math.abs(((s.crossing-s.center+36)%24)-12)<1e-6,JSON.stringify(s));
      assert.ok(Math.abs((s.end-s.first+24)%24-20/60)<1e-6,JSON.stringify(s));
      assert.ok(Number.isFinite(s.maxDelta)&&s.maxDelta<.02,JSON.stringify(s));
    }
    await page.goto(file+'?test&practice&scene=10');
    result.naturalRainEdge=await page.evaluate(()=>{
      sailQA.warm(10);sailQA.render();
      const w=sailQA.Weather;
      return {mode:w.ovr,localRain:w.cur.rain,rainbow:w.cur.rainbow,farStorm:w.farStorm,
        clock:w.hour,gl:document.querySelector('#c').getContext('webgl2').getError()};
    });
    const edge=result.naturalRainEdge;
    assert.ok(edge.mode===-1&&edge.localRain<.2&&edge.rainbow>.2&&edge.farStorm>.2&&edge.gl===0,JSON.stringify(edge));
    assert.deepEqual(errors,[]);
  }finally{await ctx.close();}
  const mobile=await context(browser,{viewport:{width:390,height:844},isMobile:true,hasTouch:true},true);
  try{
    const p=await mobile.newPage();p.on('pageerror',e=>errors.push(e.message));
    await p.goto(file);await p.locator('#launch').tap();
    await p.waitForFunction(()=>!!window.sailQA?.rendererReady);
    await p.locator('#deck-tools-toggle').tap();
    await p.locator('#help-open').tap();await p.locator('#weather-mode').selectOption({label:'雷暴'});
    await p.waitForFunction(()=>window.sailQA?.rendererReady && document.documentElement.dataset.boot==='ready');
    const box=await p.locator('#helm-axis').boundingBox();assert.ok(box);
    const cdp=await mobile.newCDPSession(p),point={x:box.x+box.width*.85,y:box.y+box.height/2};
    const t=await p.evaluate(()=>sailQA.S.simT);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
    try {
      await p.waitForFunction(t=>sailQA.S.simT>t+.8 && sailQA.Boat.rudder<-.05,t);
      result.mobile=await p.evaluate(()=>{
        sailQA.render();const gl=document.querySelector('#c').getContext('webgl2');
        const programs=__lightPrograms.get(gl).filter(p=>gl.isProgram(p));
        const prior=gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING);
        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,sailQA.RT.sceneFBO);
        const rgbaBits=['RED','GREEN','BLUE','ALPHA'].map(c=>gl.getFramebufferAttachmentParameter(
          gl.DRAW_FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl['FRAMEBUFFER_ATTACHMENT_'+c+'_SIZE']));
        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,prior);
        return {viewport:[innerWidth,innerHeight],floatColor:sailQA.HAS_FLOAT,rgbaBits,linked:programs.filter(p=>gl.getProgramParameter(p,gl.LINK_STATUS)).length,
          programs:programs.length,mode:sailQA.Weather.ovr,rudder:sailQA.Boat.rudder,sailed:sailQA.S.dist,
          glError:gl.getError(),lost:gl.isContextLost()};
      });
    } finally {await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
    const m=result.mobile;
    assert.equal(m.floatColor,false);assert.deepEqual(m.rgbaBits,[8,8,8,8]);assert.ok(m.programs>10&&m.linked===m.programs,JSON.stringify(m));assert.ok(m.sailed>0&&m.rudder<-.05);
    assert.equal(m.glError,0);assert.equal(m.lost,false);
    // Let the actual storm settle, then read the low-precision framebuffer at night.
    await p.keyboard.press('6');
    m.nightStorm=await p.evaluate(()=>{
      sailQA.warm(40);sailQA.render();
      const cv=document.querySelector('#c'),tiny=document.createElement('canvas');tiny.width=32;tiny.height=56;
      const ctx=tiny.getContext('2d',{willReadFrequently:true});ctx.drawImage(cv,0,0,32,56);
      const pixels=ctx.getImageData(0,0,32,56).data;let sum=0,peak=0,black=0;
      for(let i=0;i<pixels.length;i+=4){
        const l=.2126*pixels[i]+.7152*pixels[i+1]+.0722*pixels[i+2];
        sum+=l;peak=Math.max(peak,l);if(l<1)black++;
      }
      return {hour:sailQA.Weather.hour,rain:sailQA.Weather.cur.rain,meanLuma:sum/(32*56),peak,blackFraction:black/(32*56),
        gl:cv.getContext('webgl2').getError()};
    });
    assert.ok(m.nightStorm.rain>.65&&m.nightStorm.peak>8&&m.nightStorm.blackFraction<.98&&m.nightStorm.gl===0,JSON.stringify(m.nightStorm));
    assert.deepEqual(errors,[]);
  }finally{await mobile.close();}
  return result;
}

async function main() {
  const baselineOnly=process.argv.find(v=>v.startsWith('--baseline='));
  const capture=process.argv.includes('--capture');
  const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'lone-light-render-'));
  let browser;
  try{
    browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',headless:true,
      args:process.platform==='darwin'?['--use-angle=metal']:[]});
    const gamePath=qaGamePath(),url=pathToFileURL(gamePath).href;
    if(!capture&&!baselineOnly){
      const checks=await checkPlayback(browser,url);
      console.log('天气选项',checks.presets.length,'昼夜跨日',checks.continuity.wraps,'RGBA8',checks.mobile.linked);
      return;
    }
    const explicit=process.argv.find(v=>v.startsWith('--baseline-ref='));
    const ref=explicit ? explicit.slice('--baseline-ref='.length)
      : git('log','-1','--skip=1','--format=%H','--','src','assets','tools/build*',
        'tools/bundle*','package.json','package-lock.json',sourceFile,'lone_sail_v2.html').toString().trim();
    assert.ok(ref,'当前历史没有更早的游戏版本，可用 --baseline-ref=REV 指定已知版本');
    const {commit:baseline,html:archived}=offlineRevision(root,ref,{diagnostics:true});
    const oldFile=path.join(tmp,sourceFile);await fs.writeFile(oldFile,archived);
    const oldURL=pathToFileURL(oldFile).href;
    if(baselineOnly){
      const dest=path.resolve(baselineOnly.slice('--baseline='.length));const frames=await photographs(browser,oldURL,dest);
      await fs.writeFile(path.join(dest,'baseline.json'),JSON.stringify({baseline,sourceSha256:digest(archived),frames}));
      console.log('基线',baseline,frames.length,'幅',dest);return;
    }
    const {commit:current,html:committedGame}=offlineRevision(root,'HEAD',{diagnostics:true});
    const source=await fs.readFile(gamePath);
    assert.ok(source.equals(committedGame),'正式取样需使用已提交游戏源码');
    const checks=await checkPlayback(browser,url);
    const previous=path.join(tmp,'previous'),newDir=path.join(tmp,'new');
    await photographs(browser,oldURL,previous);
    const frames=await photographs(browser,url,newDir);
    const noon=frames.find(f=>f.id==='noon'),sunset=frames.find(f=>f.id==='sunset');
    const report={gameCommit:current,gameSha256:digest(source),baseline,baselineSha256:digest(archived),
      browser:browser.version(),viewport,camera,seed:9848,checks,globalFitNoonSunset:globalFit(noon.blocks,sunset.blocks),
      frames:frames.map(({blocks,...frame})=>({...frame,sampledRgb:areas(blocks)}))};
    report.timelapse=await timelapse(browser,url,newDir);
    await publishImages(browser,previous,newDir,report);
    console.log('已归档',frames.length,'幅同机位实机及前后图',output);
  }finally{try{if(browser)await browser.close();}finally{await fs.rm(tmp,{recursive:true,force:true});}}
}
main().catch(e=>{console.error(e);process.exitCode=1;});

async function sheet(browser,sections,filename,comparison) {
  const page=await browser.newPage();
  try{
    const bytes=await page.evaluate(async({sections,comparison})=>{
      const pad=24,gap=14,cols=comparison?2:3,cw=comparison?568:452,ch=Math.round(cw*9/16);
      const rowHeight=ch+42;
      const canvas=document.createElement('canvas');
      canvas.width=pad*2+cols*cw+(cols-1)*gap;
      canvas.height=86+sections.reduce((h,s)=>h+44+Math.ceil(s.items.length/cols)*rowHeight+14,0)+pad;
      const ctx=canvas.getContext('2d');ctx.fillStyle='#102027';ctx.fillRect(0,0,canvas.width,canvas.height);
      const write=(s,x,y,font,color)=>{ctx.font=font;ctx.fillStyle=color;ctx.fillText(s,x,y);};
      write(comparison?'同一泊位 · 光影前后对照':'孤帆 · 全天候光影',pad,43,'600 30px system-ui','#f5f0df');
      write(comparison?'每行左为基线，右为本轮 · 白鹭，出发港固定机位':'白鹭，出发港 · 左侧为风剪松岛，右侧为船上市集',pad,72,'17px system-ui','#b8cbc8');
      let top=86;
      for(const section of sections){
        write(section.title,pad,top+27,'500 19px system-ui','#e1cba0');top+=44;
        for(const [i,item] of section.items.entries()){
          const img=new Image();img.src=item.src;await img.decode();
          const x=pad+i%cols*(cw+gap),y=top+Math.floor(i/cols)*rowHeight;
          ctx.drawImage(img,x,y,cw,ch);
          write(item.caption,x,y+ch+27,'500 17px system-ui','#f2ecdb');
        }
        top+=Math.ceil(section.items.length/cols)*rowHeight+14;
      }
      return canvas.toDataURL('image/jpeg',.95).split(',')[1];
    },{sections,comparison});
    await fs.writeFile(filename,Buffer.from(bytes,'base64'));
  }finally{await page.close();}
}

function reviewPage() {
  const card=item=>{
    const caption=item.name+' · '+hourText(item.hour);
    return '<figure><a href="原图/'+item.id+'.jpg"><img loading="lazy" width="1280" height="720" src="原图/'+item.id+'.jpg" alt="'+caption+'的白鹭号与出发港"><figcaption>'+caption+'</figcaption></a></figure>';
  };
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>全天候光影 · 孤帆</title><style>
*{box-sizing:border-box}html{color-scheme:dark}body{margin:0;background:#102027;color:#f4eddd;font:16px/1.6 system-ui,sans-serif}main{max-width:1420px;margin:auto;padding:clamp(20px,4vw,60px)}h1,h2{font-family:"Songti SC",serif;font-weight:550}h1{font-size:clamp(34px,5vw,58px);margin:.1em 0}h2{margin:1.7em 0 .4em}p{max-width:55em;color:#c3cfcb}a{color:#edd9aa;text-underline-offset:.25em}nav{display:flex;gap:1.2em;flex-wrap:wrap}video{display:block;width:100%;max-width:1040px;height:auto;background:#0a1219}.grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:15px}figure{margin:0}figure img{display:block;width:100%;height:auto}figure a{text-decoration:none;color:inherit;cursor:zoom-in}figcaption{margin-top:.35em}a:focus-visible{outline:2px solid #f2d49a;outline-offset:3px}@media(max-width:760px){.grid{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:480px){.grid{grid-template-columns:1fr}}
</style></head><body><main><h1>全天候光影</h1><p>白鹭系泊在出发港，镜头始终朝西。可对比帆布上的明暗、市集灯火、岛影和水面反射。点图打开原尺寸。</p>
<nav><a href="全天候光影总览.jpg">十二幅实机总览</a><a href="同机位光影前后对照.jpg">五组前后对照</a><a href="验收说明.md">验收说明</a><a href="取样记录.json">原始记录</a><a href="../../lonelysail.html">从港口启航 ↗</a></nav>
<h2>晴朗港口的一天</h2><video controls playsinline preload="metadata" width="1280" height="720" poster="原图/dawn.jpg" src="出发港-昼夜实机延时.mp4"></video><p>18 秒走过 24 个游戏小时。每一帧均为当前船钟的实机渲染，左上角显示船钟。</p>
<h2>晴朗 · 六个船钟</h2><p>镜头朝西。黎明时，左侧低空的白色圆盘是落月。傍晚同一方向可见落日。</p><div class="grid">${clock.map(card).join('')}</div>
<h2>17:15 · 六种天气状态</h2><p>雷暴取自实际闪光。雨歇取自暴雨转晴后 18 秒，水面和船体仍保留前一阵雨的痕迹。</p><div class="grid">${weather.map(card).join('')}</div></main></body></html>`;
}

async function publishImages(browser,previous,newDir,report) {
  const asItem=async(dir,item,caption)=>({
    src:'data:image/jpeg;base64,'+(await fs.readFile(path.join(dir,item.id+'.jpg'))).toString('base64'),caption
  });
  const overview=[];
  for(const [title,list] of [['晴朗 · 六个船钟',clock],['17:15 · 六种天气状态',weather]]){
    const items=await Promise.all(list.map(i=>asItem(newDir,i,i.name+'　'+hourText(i.hour))));
    overview.push({title,items});
  }
  const compare=[];
  for(const id of pairs){
    const item=photos.find(i=>i.id===id);
    compare.push(await asItem(previous,item,item.name+' · '+hourText(item.hour)+'　基线'));
    compare.push(await asItem(newDir,item,item.name+' · '+hourText(item.hour)+'　本轮'));
  }
  await sheet(browser,overview,path.join(newDir,'全天候光影总览.jpg'),false);
  await sheet(browser,[{title:report.baseline.slice(0,8)+'　→　'+report.gameCommit.slice(0,8),items:compare}],path.join(newDir,'同机位光影前后对照.jpg'),true);
  await fs.writeFile(path.join(newDir,'index.html'),reviewPage());
  await fs.writeFile(path.join(newDir,'验收说明.md'),notes(report));
  await fs.writeFile(path.join(newDir,'取样记录.json'),JSON.stringify(report,null,2)+'\n');
  await fs.mkdir(path.dirname(output),{recursive:true});
  const prepared=await fs.mkdtemp(path.join(path.dirname(output),'.light-cycle-'));
  try{
    await fs.mkdir(path.join(prepared,'原图'));
    for(const item of photos)await fs.copyFile(path.join(newDir,item.id+'.jpg'),path.join(prepared,'原图',item.id+'.jpg'));
    const files=['全天候光影总览.jpg','同机位光影前后对照.jpg','出发港-昼夜实机延时.mp4','index.html','验收说明.md','取样记录.json'];
    for(const file of files)await fs.copyFile(path.join(newDir,file),path.join(prepared,file));
    const check=await browser.newPage();
    try{
      await check.goto(pathToFileURL(path.join(prepared,'index.html')).href);
      const valid=await check.locator('figure img').evaluateAll(async imgs=>{
        await Promise.all(imgs.map(im=>{im.loading='eager';return im.decode();}));
        return imgs.length===12&&imgs.every(im=>im.naturalWidth===1280&&im.naturalHeight===720&&im.closest('a').href===im.src);
      });
      assert.ok(valid);
      const media=check.locator('video');
      await media.evaluate(async v=>{v.muted=true;await v.play();});
      await check.waitForFunction(()=>document.querySelector('video').currentTime>.05);
      const video=await media.evaluate(v=>{v.pause();return [v.videoWidth,v.videoHeight,v.duration];});
      assert.deepEqual(video,[1280,720,18]);
    }finally{await check.close();}
    await fs.mkdir(path.join(output,'原图'),{recursive:true});
    const installed=[];
    try{
      for(const name of [...photos.map(i=>'原图/'+i.id+'.jpg'),...files]){
        const dest=path.join(output,name),backup=path.join(prepared,'prior-'+installed.length);
        let existed=true;
        try{await fs.link(dest,backup);}catch(err){if(err.code!=='ENOENT')throw err;existed=false;}
        await fs.rename(path.join(prepared,name),dest);installed.push({dest,backup,existed});
      }
    }catch(err){
      for(const f of installed.reverse()){
        if(f.existed)await fs.rename(f.backup,f.dest);
        else await fs.unlink(f.dest);
      }
      throw err;
    }
  }finally{await fs.rm(prepared,{recursive:true,force:true});}
}

async function timelapse(browser,file,dest) {
  const ctx=await context(browser);
  const name='出发港-昼夜实机延时.mp4',frames=432;
  let encoder;
  try{
    const page=await ctx.newPage();await page.goto(file+mooringQuery);
    await page.evaluate(camera=>{
      const {Weather,Cam}=sailQA;
      const clear=Array.from(document.querySelector('#weather-mode').options).find(o=>o.textContent==='晴朗');
      Weather.paused=true;Weather.jumpHour(4.50);Weather.setOverride(Number(clear.value));
      Cam.mode=3;Cam.dbgPos=camera.eye;Cam.dbgTgt=camera.target;Cam.dbgFov=camera.fov;
      sailQA.warm(48);
      const cv=document.createElement('canvas');cv.width=1280;cv.height=720;
      window.__cycleCanvas=cv;
    },camera);
    for(let i=0;i<5;i++)await page.keyboard.press(']');
    const initial=await page.evaluate(()=>({hour:sailQA.Weather.hour,rate:sailQA.Weather.timeFlow,sim:sailQA.S.simT}));
    assert.ok(Math.abs(initial.rate-32/60)<1e-8);
    encoder=spawn('ffmpeg',['-hide_banner','-loglevel','error','-f','image2pipe','-framerate','24','-vcodec','mjpeg','-i','pipe:0',
      '-an','-c:v','libx264','-preset','slow','-crf','24','-pix_fmt','yuv420p','-movflags','+faststart',path.join(dest,name)],
      {stdio:['pipe','ignore','pipe']});
    let log='';encoder.stderr.on('data',s=>{log+=s;});
    let inputError;
    encoder.stdin.on('error',err=>{inputError=err;});
    const done=once(encoder,'close');
    // At 32x, five 1/48-second game physics steps advance 3m20s of local clock.
    let wraps=0,prevHour=initial.hour,minSun=1,maxSun=-1;
    const samples=[];
    for(let i=0;i<frames;i++){
      const frame=await page.evaluate(()=>{
        sailQA.render();
        const cv=window.__cycleCanvas,c=cv.getContext('2d');c.drawImage(document.querySelector('#c'),0,0);
        const hour=sailQA.Weather.hour,minutes=Math.floor(hour*60+.00001)%1440;
        const label=[Math.floor(minutes/60),minutes%60].map(v=>String(v).padStart(2,'0')).join(':');
        c.fillStyle='rgba(9,21,27,.79)';c.fillRect(18,17,150,37);
        c.fillStyle='#f4f0de';c.font='19px system-ui';c.fillText('船钟　'+label,30,42);
        const bytes=cv.toDataURL('image/jpeg',.93).split(',')[1],sunY=sailQA.Sky.sunDir[1];
        for(let step=0;step<5;step++)sailQA.step(1/48);
        return {hour,sunY,bytes};
      });
      if(inputError)throw inputError;
      if(!encoder.stdin.write(Buffer.from(frame.bytes,'base64')))await once(encoder.stdin,'drain');
      if(prevHour>23&&frame.hour<1)wraps++;
      prevHour=frame.hour;minSun=Math.min(minSun,frame.sunY);maxSun=Math.max(maxSun,frame.sunY);
      if(i%48===0||i===frames-1)samples.push({frame:i,hour:frame.hour,sunY:frame.sunY});
    }
    encoder.stdin.end();const [status]=await done;assert.equal(status,0,log);encoder=null;
    const end=await page.evaluate(()=>({hour:sailQA.Weather.hour,sim:sailQA.S.simT,gl:document.querySelector('#c').getContext('webgl2').getError()}));
    assert.ok(wraps===1&&minSun<-.5&&maxSun>.5&&Math.abs(end.hour-initial.hour)<.01);
    assert.equal(end.gl,0);
    return {filename:name,frames,seconds:18,fps:24,step:1/48,stepsPerFrame:5,initial,end,wraps,minSun,maxSun,samples};
  } finally {if(encoder){encoder.stdin.destroy();encoder.kill();}await ctx.close();}
}

function areas(blocks) {
  const bounds={upperSky:[30,0,46,4],sail:[19,7,22,11],westWater:[6,15,10,24],openWater:[36,18,44,25]};
  const regions={};
  for(const [name,[left,top,right,bottom]] of Object.entries(bounds)){
    const rgb=[0,0,0],count=(right-left)*(bottom-top);
    for(let y=top;y<bottom;y++)for(let x=left;x<right;x++){
      const i=(48*y+x)*3;
      for(let c=0;c<3;c++)rgb[c]+=blocks[i+c];
    }
    regions[name]={bounds:[left,top,right,bottom],rgb:rgb.map(v=>Math.round(v/count*10)/10)};
  }
  return regions;
}

function notes(report) {
  const byId=Object.fromEntries(report.frames.map(f=>[f.id,f]));
  const {checks,timelapse}=report,night=checks.mobile.nightStorm,edge=checks.naturalRainEdge;
  const names=checks.presets.filter(p=>p.value>=0).map(p=>p.name).join('、');
  const residual=report.globalFitNoonSunset.channels.map(c=>c.rmse.toFixed(1)).join(' / ');
  const table=['noon','sunset','midnight','clearing'].map(id=>{
    const f=byId[id],z=f.sampledRgb;
    const rgb=a=>a.rgb.map(v=>Math.round(v)).join(' / ');
    return '| '+f.name+' '+hourText(f.hour)+' | '+[z.upperSky,z.sail,z.westWater,z.openWater].map(rgb).join(' | ')+' |';
  }).join('\n');
  return `# 出发港 · 全天候光影验收

游戏源码为 \`${report.gameCommit}\`，HTML SHA-256 为 \`${report.gameSha256}\`。前后对照从基线 \`${report.baseline}\` 的游戏源码重新渲染。[十二幅实机与播放器](./index.html) · [同机位前后对照](./同机位光影前后对照.jpg) · [原始记录](./取样记录.json)

## 画面如何比较

白鹭在出发港启航前的泊位。十二幅均使用游戏内的固定世界镜头，位置为 (-14, 4.9, 3)，朝向 (2, 2.6, 3)，竖直视角 46°。船的水平坐标保持 (0, 0)。波浪会改变船的吃水、横倾和帆形。六个船钟均为晴朗，六种天气状态均为 17:15。05:36 位于镜头左侧的是西沉的月亮，17:45 则是落日。雷暴在实际雷电强度达到 ${byId.thunder.state.flash.toFixed(3)} 时取样。雨歇先让暴雨充分形成，然后通过天气系统转晴 18 秒，局部雨量从 ${byId.clearing.before.rain.toFixed(3)} 降至 ${byId.clearing.state.rain.toFixed(3)}，船体湿度仍为 ${byId.clearing.state.wet.toFixed(3)}。

画面上西侧水面的光路、背光帆和市集灯火随船钟有不同反应。下表在相同像素坐标取 48 × 27 分块的平均 RGB，数值范围为 0–255。对晴朗正午与落日两帧做全屏逐通道线性拟合，红、绿、蓝通道的均方根残差分别为 ${residual}。该值描述简单全屏增益和偏移无法解释的画面变化，包含太阳、光路、云和局部材质的共同作用。

| 实机帧 | 上空 | 帆面 | 西侧水面 | 右侧近水 |
| --- | --- | --- | --- | --- |
${table}

## 航行与渲染

- 普通入口实际启航并转舵。手册当前有 ${checks.presets.length-1} 个手选天气，已逐项切换，再回到自然天气。每项连续步进 36 秒，检查云量、雨、雾与雷电的渐变和 WebGL 状态。手选项为${names}。
- 同一航程使用时钟加速键完整跨过午夜，逐个物理步采样天顶、地平线与环境光。午夜边界相邻步最大通道差为 ${checks.continuity.atMidnight.toFixed(5)}。另在正式雨歇航线 10 推进十秒，自然模式的当地雨量为 ${edge.localRain.toFixed(3)}，远处雨胞强度为 ${edge.farStorm.toFixed(3)}，背日淡虹权重为 ${edge.rainbow.toFixed(3)}。
- 在北纬 83° 和北极点各固定一份晴朗天气，按当地船钟逐分钟跨越正午及午夜前后各十分钟。四段的地平线、天顶和双向环境光中，任一线性 RGB 通道的每分钟最大变化为 ${Math.max(...checks.polarContinuity.map(s=>s.maxDelta)).toFixed(6)}，低于 0.02 的回归阈值。
- 在 Mac 桌面 Chrome ${report.browser} 上另用 390 × 844 触摸视口关闭浮点颜色附件。普通入口触屏启航、触屏掌舵和选择雷暴均通过，${checks.mobile.linked}/${checks.mobile.programs} 个实际使用的程序链接成功。低精度夜间雷暴的抽样画面亮度峰值为 ${night.peak.toFixed(1)}/255，WebGL 错误为 0。该视口复核在 Mac 上完成。
- 延时片固定保持晴朗。拍摄从 04:30 开始，船钟加速到 32 倍。五个 1/48 秒游戏步生成一幅画面，共 ${timelapse.frames} 幅，经过 45 秒模拟时间走完整个昼夜。成片时长 18 秒、24 fps，无声，角落文字显示当地船钟。[下载延时片](./出发港-昼夜实机延时.mp4)

使用已经安装的 Node.js、Playwright、Chrome 和 FFmpeg，运行 \`node tools/light-cycle-review.cjs --capture\` 可以从当前提交与基线重建图册。[验收工具](../../tools/light-cycle-review.cjs)
`;
}
