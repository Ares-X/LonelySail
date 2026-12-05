/* Run with an installed Playwright and Chrome. Default: check the playable controls.
   --capture also builds output/全天候光影 from the current commit and the Git baseline.
   --baseline=/some/path writes only the dated baseline photographs to that directory. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const {execFileSync} = require('node:child_process');
const {createHash} = require('node:crypto');
const {pathToFileURL} = require('node:url');
const {chromium} = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const root = path.join(__dirname,'..');
const output = path.join(root,'output','全天候光影');
const baseline = '368d91ee618222f1db2c73d885c0333a896b56a1';
const viewport = {width:1280,height:720};
const sourceFile = 'lone_sail_v2.html';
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
const hourText = h=>[Math.floor(h)%24,Math.round(h*60)%60].map(n=>String(n).padStart(2,'0')).join(':');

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
  const {Weather,Sky,Boat,S,Cam}=GAME;
  const gl=document.querySelector('#c').getContext('webgl2');
  return {ship:Boat.ship.id,boat:[Boat.x,Boat.z],eye:Cam.pos,target:Cam.tgt,hour:Weather.hour,
    sim:S.simT,mode:Weather.ovr,wind:Weather.cur.wind,rain:Weather.cur.rain,fog:Weather.cur.fogA,
    cloud:Weather.cur.cloud,lightning:Weather.cur.lightning,flash:Storm.flash,wet:Boat.wet,
    sun:Sky.sunDir,moon:Sky.moonDir,zen:Sky.zen,horizon:Sky.hor,ambient:Sky.ambTop,sunColor:Sky.sunCol,
    skyFog:Weather.cur.skyFog,glError:gl.getError(),contextLost:gl.isContextLost()};
}

async function photographs(browser,file,dest) {
  await fs.mkdir(dest,{recursive:true});
  const ctx=await context(browser);
  const page=await ctx.newPage(), errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  try {
    const frames=[];
    for(const item of photos){
      await page.goto(file+'?test');
      const recorded=await page.evaluate(({item,camera})=>{
        const {Weather,Cam}=GAME;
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
        GAME.warm(30);
        const before={rain:Weather.cur.rain,wet:GAME.Boat.wet};
        if(item.id==='clearing')choose('晴朗');
        GAME.warm(18);
        let extra=0;
        if(item.id==='thunder'){
          while(Storm.flash<.25 && extra<30*30){GAME.step(1/30);extra++;}
          if(Storm.flash<.25)throw Error('雷暴未出现可见闪光');
        }
        Cam.update(0);GAME.render();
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
    const start=await page.evaluate(()=>GAME.S.simT);
    await page.keyboard.down('d');
    try{await page.waitForFunction(s=>GAME.S.simT>s+.65,start);}finally{await page.keyboard.up('d');}
    result.ordinary=await page.evaluate(()=>({clock:GAME.Weather.hour,sim:GAME.S.simT,dist:GAME.S.dist,rudder:GAME.Boat.rudder}));
    assert.ok(result.ordinary.dist>0 && result.ordinary.rudder<-.05);
    await page.goto(file+'?test');
    const options=await page.locator('#weather-mode option').evaluateAll(list=>list.map(o=>({name:o.textContent,value:Number(o.value)})));
    assert.ok(options.some(o=>o.value===-1));assert.equal(new Set(options.map(o=>o.value)).size,options.length);
    result.presets=[];
    for(const opt of [...options.filter(o=>o.value>=0),options.find(o=>o.value===-1)]){
      await page.locator('#help-open').click();await page.locator('#weather-mode').selectOption(String(opt.value));
      const evidence=await page.evaluate(()=>{
        const {Weather}=GAME;
        const sample=()=>[Weather.cur.rain,Weather.cur.fogA,Weather.cur.cloud,Weather.cur.lightning];
        let previous=sample(),maxStep=0;
        for(let i=0;i<36*30;i++){
          GAME.step(1/30);const now=sample();
          maxStep=Math.max(maxStep,...now.map((v,j)=>Math.abs(v-previous[j])));previous=now;
        }
        GAME.render();
        return {mode:Weather.ovr,maxStep,rain:Weather.cur.rain,fog:Weather.cur.fogA,cloud:Weather.cur.cloud,
          lightning:Weather.cur.lightning,glError:document.querySelector('#c').getContext('webgl2').getError()};
      });
      assert.equal(evidence.mode,opt.value);assert.ok(Number.isFinite(evidence.maxStep)&&evidence.maxStep<.15);
      assert.equal(evidence.glError,0);result.presets.push({...opt,...evidence});
    }
    for(let i=0;i<5;i++)await page.keyboard.press(']');
    result.continuity=await page.evaluate(()=>{
      const {Weather,Sky}=GAME;
      let previous=[...Sky.zen,...Sky.hor,...Sky.ambTop],prevHour=Weather.hour,wraps=0,worst=0,atMidnight=0;
      for(let i=0;i<49*30;i++){
        GAME.step(1/30);const now=[...Sky.zen,...Sky.hor,...Sky.ambTop];
        const d=Math.max(...now.map((v,j)=>Math.abs(v-previous[j])));
        if(prevHour>23&&Weather.hour<1){wraps++;atMidnight=Math.max(atMidnight,d);}
        worst=Math.max(worst,d);previous=now;prevHour=Weather.hour;
      }
      return {wraps,worst,atMidnight,step:1/30,clockRate:Weather.timeFlow};
    });
    assert.ok(result.continuity.wraps>=1&&Number.isFinite(result.continuity.worst));assert.ok(result.continuity.atMidnight<.1);
    assert.deepEqual(errors,[]);
  }finally{await ctx.close();}
  const mobile=await context(browser,{viewport:{width:390,height:844},isMobile:true,hasTouch:true},true);
  try{
    const p=await mobile.newPage();p.on('pageerror',e=>errors.push(e.message));
    await p.goto(file);await p.locator('#launch').tap();
    await p.locator('#help-open').tap();await p.locator('#weather-mode').selectOption({label:'雷暴'});
    const btn=p.locator('#helm button[data-steer="KeyD"]'),box=await btn.boundingBox();assert.ok(box);
    const cdp=await mobile.newCDPSession(p),point={x:box.x+box.width/2,y:box.y+box.height/2};
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
    const t=await p.evaluate(()=>GAME.S.simT);
    try{await p.waitForFunction(t=>GAME.S.simT>t+.8,t);}finally{await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
    result.mobile=await p.evaluate(()=>{
      GAME.render();const gl=document.querySelector('#c').getContext('webgl2');
      const programs=__lightPrograms.get(gl).filter(p=>gl.isProgram(p));
      return {viewport:[innerWidth,innerHeight],floatColor:HAS_FLOAT,linked:programs.filter(p=>gl.getProgramParameter(p,gl.LINK_STATUS)).length,
        programs:programs.length,mode:GAME.Weather.ovr,rudder:GAME.Boat.rudder,sailed:GAME.S.dist,
        glError:gl.getError(),lost:gl.isContextLost()};
    });
    const m=result.mobile;
    assert.equal(m.floatColor,false);assert.ok(m.programs>10&&m.linked===m.programs,JSON.stringify(m));assert.ok(m.sailed>0&&m.rudder<-.05);
    assert.equal(m.glError,0);assert.equal(m.lost,false);assert.deepEqual(errors,[]);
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
    const archived=git('show',baseline+':'+sourceFile);
    const oldFile=path.join(tmp,sourceFile);await fs.writeFile(oldFile,archived);
    const oldURL=pathToFileURL(oldFile).href;
    if(baselineOnly){
      const dest=path.resolve(baselineOnly.slice(11));const frames=await photographs(browser,oldURL,dest);
      await fs.writeFile(path.join(dest,'baseline.json'),JSON.stringify({baseline,sourceSha256:digest(archived),frames}));
      console.log('基线',baseline,frames.length,'幅',dest);return;
    }
    const current=git('rev-parse','HEAD').toString().trim();
    const gamePath=path.join(root,sourceFile),source=await fs.readFile(gamePath);
    const url=pathToFileURL(gamePath).href;
    const checks=await checkPlayback(browser,url);
    console.log('天气选项',checks.presets.length,'昼夜跨日',checks.continuity.wraps,'RGBA8',checks.mobile.linked);
    if(!capture)return;
    assert.ok(source.equals(git('show',current+':'+sourceFile)),'正式取样需使用已提交游戏源码');
    const previous=path.join(tmp,'previous'),newDir=path.join(tmp,'new');
    await photographs(browser,oldURL,previous);
    const frames=await photographs(browser,url,newDir);
    const noon=frames.find(f=>f.id==='noon'),sunset=frames.find(f=>f.id==='sunset');
    const report={gameCommit:current,gameSha256:digest(source),baseline,baselineSha256:digest(archived),
      browser:browser.version(),viewport,camera,seed:9848,checks,globalFitNoonSunset:globalFit(noon.blocks,sunset.blocks),
      frames:frames.map(({blocks,...frame})=>frame)};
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
*{box-sizing:border-box}html{color-scheme:dark}body{margin:0;background:#102027;color:#f4eddd;font:16px/1.6 system-ui,sans-serif}main{max-width:1420px;margin:auto;padding:clamp(20px,4vw,60px)}h1,h2{font-family:"Songti SC",serif;font-weight:550}h1{font-size:clamp(34px,5vw,58px);margin:.1em 0}h2{margin:1.7em 0 .4em}p{max-width:55em;color:#c3cfcb}a{color:#edd9aa;text-underline-offset:.25em}nav{display:flex;gap:1.2em;flex-wrap:wrap}.grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:15px}figure{margin:0}figure img{display:block;width:100%;height:auto}figure a{text-decoration:none;color:inherit;cursor:zoom-in}figcaption{margin-top:.35em}a:focus-visible{outline:2px solid #f2d49a;outline-offset:3px}@media(max-width:760px){.grid{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:480px){.grid{grid-template-columns:1fr}}
</style></head><body><main><h1>全天候光影</h1><p>白鹭系泊在出发港，镜头始终朝向同一片海。可对比帆布上的明暗、市集灯火、岛影和水面反射。点图打开原尺寸。</p>
<nav><a href="全天候光影总览.jpg">十二幅实机总览</a><a href="同机位光影前后对照.jpg">五组前后对照</a><a href="取样记录.json">取样记录</a><a href="../../lone_sail_v2.html">从港口启航 ↗</a></nav>
<h2>晴朗 · 六个船钟</h2><div class="grid">${clock.map(card).join('')}</div>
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
  await sheet(browser,[{title:baseline.slice(0,8)+'　→　'+report.gameCommit.slice(0,8),items:compare}],path.join(newDir,'同机位光影前后对照.jpg'),true);
  await fs.writeFile(path.join(newDir,'index.html'),reviewPage());
  await fs.writeFile(path.join(newDir,'取样记录.json'),JSON.stringify(report,null,2)+'\n');
  const prepared=await fs.mkdtemp(path.join(path.dirname(output),'.light-cycle-'));
  try{
    await fs.mkdir(path.join(prepared,'原图'));
    for(const item of photos)await fs.copyFile(path.join(newDir,item.id+'.jpg'),path.join(prepared,'原图',item.id+'.jpg'));
    const files=['全天候光影总览.jpg','同机位光影前后对照.jpg','index.html','取样记录.json'];
    for(const file of files)await fs.copyFile(path.join(newDir,file),path.join(prepared,file));
    const check=await browser.newPage();
    try{
      await check.goto(pathToFileURL(path.join(prepared,'index.html')).href);
      const valid=await check.locator('figure img').evaluateAll(async imgs=>{
        await Promise.all(imgs.map(im=>{im.loading='eager';return im.decode();}));
        return imgs.length===12&&imgs.every(im=>im.naturalWidth===1280&&im.naturalHeight===720&&im.closest('a').href===im.src);
      });
      assert.ok(valid);
    }finally{await check.close();}
    await fs.mkdir(path.join(output,'原图'),{recursive:true});
    for(const name of [...photos.map(i=>'原图/'+i.id+'.jpg'),...files])await fs.rename(path.join(prepared,name),path.join(output,name));
  }finally{await fs.rm(prepared,{recursive:true,force:true});}
}
