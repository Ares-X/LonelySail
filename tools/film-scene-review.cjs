// node tools/film-scene-review.cjs [GAME.html] EXTERNAL_RAW_DIR REVIEW_DIR [WORKING_GAME.html]
// Each entry gets a fresh
// browser context; all contexts belong to one Chrome process. Capture can resume.
'use strict';

const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { pathToFileURL } = require('node:url');
const {reviewArtifact} = require('./review-artifact.cjs');
const {waitForVoyageFrame} = require('./game-ready.cjs');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright-core');

const args=process.argv.slice(2).map(p=>path.resolve(p));
if (args.length<2 || args.length>4) throw Error('Expected [GAME.html] EXTERNAL_RAW_DIR REVIEW_DIR [WORKING_GAME.html]');
const [explicit,rawDir,reviewDir,workingSource]=args.length===2?[undefined,...args]:args;
const primary=reviewArtifact(explicit), source=primary.source;
const secondary=workingSource ? reviewArtifact(workingSource) : primary;
const viewport = {width:1440, height:810};
const seed = 9848;
const times = [0, 4, 9];
const groups = ['港口与航行', '编号航线', '八片海域', '极地与钓位', '特殊入口', '航行操作'];
const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const gameLink = route => path.relative(reviewDir,source).split(path.sep).map(encodeURIComponent).join('/')+(route.query?'?'+route.query:'');
async function saveJSON(file, data) { await fs.writeFile(file,JSON.stringify(data,null,2)+'\n'); }
function clock(h) { const minutes=Math.floor(((h%24+24)%24)*60);return String(Math.floor(minutes/60)).padStart(2,'0')+':'+String(minutes%60).padStart(2,'0'); }

async function snapshot(artifact,name) {
  const file=artifact.source;
  const bytes=await fs.readFile(artifact.sample), digest=hash(bytes), dest=path.join(rawDir,name+'-'+digest.slice(0,12)+'.html');
  await fs.writeFile(dest,bytes);
  const sourceSha256=artifact.source===artifact.sample ? digest : hash(await fs.readFile(artifact.source));
  let commit=null;
  try {
    const cwd=path.dirname(file);
    if(hash(execFileSync('git',['show','HEAD:'+path.basename(file)],{cwd,maxBuffer:32*1024*1024,stdio:['ignore','pipe','ignore']}))===sourceSha256)
      commit=execFileSync('git',['rev-parse','HEAD'],{cwd,encoding:'utf8'}).trim();
  } catch {}
  return {file:dest,url:pathToFileURL(dest).href,sha256:digest,sourceSha256,commit};
}

async function context(browser) {
  const c=await browser.newContext({viewport,deviceScaleFactor:1});
  await c.addInitScript(s=>{let n=s;Math.random=()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296);},seed);
  return c;
}

// Read the live registry after dynamic sea, polar and future entries have been appended.
async function inventory(browser,game) {
  const c=await context(browser);
  try {
    const page=await c.newPage();
    await page.goto(game.url+'?test',{waitUntil:'load'});
    await waitForVoyageFrame(page);
    return await page.evaluate(()=>{
      const seaIDs=new Set(sailQA.SeaRegions.places.map(s=>s.id));
      const scenes=sailQA.voyages.map(v=>({id:v.id,title:v.title,query:'scene='+encodeURIComponent(v.id),
        group:/^\d\d$/.test(v.id)?'编号航线':seaIDs.has(v.id)?'八片海域':'极地与钓位'}));
      const stories=[];
      if(typeof sailQA.FogWater!=='undefined'){
        for(const [id,route] of Object.entries(sailQA.FogWater.routes||{}))stories.push('雾里回灯岬 · '+(id==='inner'?'内湾':'外水道')+'（'+route.length+' 个航标）');
        for(const run of Object.values(sailQA.FogWater.fishingRuns||{}))stories.push('跟船认钓位 · '+run.name);
      }
      if(typeof sailQA.OffshoreMail!=='undefined')for(const story of Object.values(sailQA.OffshoreMail.stories||sailQA.OffshoreMail.routes||{}))if(story.title)stories.push('外海邮班 · '+story.title);
      if(typeof sailQA.MailRelay!=='undefined')for(const line of Object.values(sailQA.MailRelay.lines||{}))if(line.name||line.title)stories.push('并舷交邮 · '+(line.name||line.title));
      if(typeof sailQA.ShoreSalvage!=='undefined')for(const w of sailQA.ShoreSalvage.waters||[])stories.push('近岸打捞 · '+w[2]);
      const entries=[{id:'harbour',title:'起航港 · 停泊与启航',query:'',group:'港口与航行',action:'launch'},...scenes];
      entries.push({id:'rlyeh-encounter',title:'拉莱耶 · 独立遭遇入口',query:'encounter=rlyeh',group:'特殊入口'});
      entries.push({id:'harbour-underway',title:'起航港 · 直接在航',query:'nostart',group:'港口与航行'});
      const actions=[
        ['buoy-trial','起航港 · 三门绕标','trial-start','','trial','打开航具后点「绕标试航」。'],
        ['keeper-letter','起航港 · 捎上引航灯','keeper-call','','letter','打开「灯岬来信」后点「捎上引航灯，出港」。'],
        ['manual-surge','起航港 · 异常长浪','sea-surge','','surge','打开航海手册，在海况操作中体验长浪。'],
        ['ledge-cast','灯岬礁坡 · 船边抛竿','fish-open','scene=fishing-ledge','cast','抵达钓位后按 F 备竿，点抛竿操作。']
      ];
      for(const [id,title,control,query,action,instruction] of actions){
        if(document.getElementById(control)&&(!query||scenes.some(v=>v.query===query)))
          entries.push({id,title,query,action,instruction,group:'航行操作'});
      }
      return {entries,stories};
    });
  } finally { await c.close(); }
}

// Trigger actions through the same buttons, menus and dialogue as a player.
async function prepareAction(page,kind){
  async function reveal(id){
    const control=page.locator('#'+id);
    if(!await control.isVisible()&&id==='trial-start'){
      const menu=page.locator('#deck-tools-toggle');
      if(await menu.isVisible())await menu.click();
    }
    const closed=control.locator('xpath=ancestor::details[not(@open)]');
    while(await closed.count())await closed.first().locator(':scope > summary').click();
    return control;
  }
  if(kind==='trial'){
    await (await reveal('trial-start')).click();
    assert.equal(await page.evaluate(()=>sailQA.SailTrial.phase),'sailing');
  }
  if(kind==='letter'){
    await page.evaluate(async()=>{await sailQA.Ledger.ready;sailQA.render();});
    await page.locator('#keeper-call').click();
    await page.locator('[data-office-key=accept-glass]').click();
    await page.waitForFunction(()=>!sailQA.PortOffice.panel.open&&sailQA.Freight.current()?.kind==='glass');
  }
  if(kind==='surge'){
    await page.keyboard.press('h');
    await (await reveal('sea-surge')).click();
    assert(await page.evaluate(()=>Boolean(sailQA.Waves.surge)));
  }
  if(kind==='cast'){
    await page.keyboard.press('f');
    assert.notEqual(await page.evaluate(()=>sailQA.Fishing.phase),'off');
  }
}

async function capture(browser,game,route) {
  const folder=path.join(rawDir,route.id),record=path.join(folder,'route.json'),frames=path.join(reviewDir,'frames');
  await fs.mkdir(folder,{recursive:true});
  try {
    const saved=JSON.parse(await fs.readFile(record,'utf8'));
    if(saved.sha256===game.sha256&&saved.seed===seed&&saved.frames.length===times.length) {
      await Promise.all(saved.frames.flatMap(f=>[fs.access(path.join(folder,f.original)),fs.access(path.join(reviewDir,f.image))]));
      return saved;
    }
  } catch(e){if(e.code!=='ENOENT')throw e;}
  const c=await context(browser);
  try {
    const p=await c.newPage(),errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    await p.goto(game.url+'?test'+(route.query?'&'+route.query:''),{waitUntil:'load',timeout:120000});
    await waitForVoyageFrame(p);
    assert.equal(await p.evaluate(()=>Boolean(window.sailQA?.rendererReady)),true);
    assert.equal(await p.evaluate(()=>sailQA.voyage?.id||null),new URLSearchParams(route.query).get('scene'));
    await prepareAction(p,route.action);
    const result={...route,sha256:game.sha256,seed,frames:[]};
    for(let i=0;i<times.length;i++){
      if(i===1&&route.action==='launch')await p.locator('#launch').click();
      if(i===1&&route.action==='cast')await p.locator('#fish-action').click();
      const seconds=times[i]-(i?times[i-1]:0);
      const snap=await p.evaluate(async({seconds,viewport})=>{
        for(let k=0;k<Math.round(seconds*60);k++)sailQA.step(1/60);
        // Keep the simulation pose while the real terrain streamer finishes its
        // fine tiles and crossfade. A redraw never advances the boat or the sun.
        const sim=sailQA.S.simT,start=performance.now();let stable=0;
        for(;;){
          sailQA.render();
          let ready=typeof sailQA.coastMaterials==='undefined'||sailQA.coastMaterials.ready;
          if(typeof sailQA.pendingCoastalTiles!=='undefined'){
            ready=ready&&!sailQA.pendingCoastalTiles.size && (typeof sailQA.pendingScenery==='undefined'||!sailQA.pendingScenery.size);
            for(const s of sailQA.coastalSurveys.values())if(s.active&&s.previous&&s.active!==s.previous&&performance.now()-s.changed<400){ready=false;break;}
          }
          stable=ready?stable+1:0;
          if(stable>=2)break;
          if(performance.now()-start>40000)throw Error('地形或材质未完成');
          await new Promise(resolve=>setTimeout(resolve,18));
        }
        if(sailQA.S.simT!==sim)throw Error('静止取景期间船钟改变');
        const cv=document.querySelector('#c'),gl=cv.getContext('webgl2');
        if(cv.width!==viewport.width||cv.height!==viewport.height)throw Error('画布分辨率异常');
        const small=document.createElement('canvas');small.width=704;small.height=396;
        const ctx=small.getContext('2d');ctx.imageSmoothingQuality='high';ctx.drawImage(cv,0,0,small.width,small.height);
        const undersea=typeof sailQA.TempleView!=='undefined'&&sailQA.TempleView.active;
        return {png:cv.toDataURL('image/png').split(',')[1],webp:small.toDataURL('image/webp',.81).split(',')[1],
          data:{simulation:sim,hour:sailQA.Weather.hour,world:[sailQA.Weather.absX(),sailQA.Weather.absZ()],distance:sailQA.S.dist,heading:sailQA.Boat.heading,
            ship:sailQA.Boat.ship.name,camera:undersea?'水下潜望':sailQA.Fishing.phase!=='off'?'船钓':sailQA.Cam.encounter?'遭遇镜头':['跟船','远景','甲板'][sailQA.Cam.mode]||String(sailQA.Cam.mode),
            eye:sailQA.Cam.pos.slice(),look:sailQA.Cam.tgt.slice(),weather:sailQA.OVR[sailQA.Weather.ovr]?.name||'自然天气',rain:sailQA.Weather.cur.rain,
            ground:sailQA.Boat.ground,underway:sailQA.underway,fishing:sailQA.Fishing.phase,trial:sailQA.SailTrial.phase,gl:gl.getError(),lost:gl.isContextLost(),error:document.querySelector('#err').textContent}};
      },{seconds,viewport});
      assert(!snap.data.gl&&!snap.data.lost&&!snap.data.error&&!errors.length,route.id+' 渲染错误 '+[snap.data.error,...errors].join(' '));
      const original=i+'.png',imageName=route.id+'-'+i+'.webp';
      await Promise.all([fs.writeFile(path.join(folder,original),Buffer.from(snap.png,'base64')),
        fs.writeFile(path.join(frames,imageName),Buffer.from(snap.webp,'base64'))]);
      result.frames.push({...snap.data,seconds:times[i],original,image:'frames/'+imageName});
    }
    const [first,,last]=result.frames;
    assert(Math.abs(last.simulation-first.simulation-9)<.001,route.id+' 分帧间隔异常');
    await saveJSON(record,result);console.log(route.id,route.title,first.camera,(last.distance-first.distance).toFixed(1)+'m');
    return result;
  } finally {await c.close();}
}

function frameHTML(row, frame) {
  const image = esc(frame.image);
  return `<figure>
    <a href="${image}"><img loading="lazy" width="704" height="396" src="${image}"
      alt="${esc(row.title)}，航行 ${frame.seconds} 秒"></a>
    <figcaption>+${frame.seconds} 秒</figcaption>
  </figure>`;
}

function routeHTML(row) {
  const first = row.frames[0];
  const distance = row.frames.at(-1).distance - first.distance;
  const number = /^\d\d$/.test(row.id) ? row.id + '　' : '';
  const instruction = row.instruction ? `<p class="action">${esc(row.instruction)}</p>` : '';
  return `<article id="route-${esc(row.id)}">
    <header>
      <div>
        <h3>${number}${esc(row.title)}</h3>
        <small>${esc(first.ship)} · ${esc(first.camera)} · 船钟 ${clock(first.hour)} · 航程 ${distance.toFixed(1)} 米</small>
      </div>
      <a class="sail" href="${esc(gameLink(row))}">从这里启航 ↗</a>
    </header>
    ${instruction}
    <div class="frames">${row.frames.map(frame => frameHTML(row, frame)).join('')}</div>
  </article>`;
}

async function localScreening() {
  const media=[
    ['../实航质感复核/舵位夜航与风暴.mp4','灯岬夜航与风暴甲板 · 同航程前后对照'],
    ['../实航质感复核/船与水线.jpg','船与水线'],['../实航质感复核/海蚀轮廓.jpg','三针礁进近'],
    ['../实航质感复核/近岸港景.jpg','灯岬栈桥'],['../实航质感复核/寒流碎冰.jpg','寒流碎冰'],
    ['逐景实航.mp4','首轮六段实航短片'],['前后对照.jpg','调整前后对照图']
  ];
  const items=[];
  for(const [file,title] of media){
    const stat=await fs.stat(path.resolve(reviewDir,file)).catch(error=>{if(error.code!=='ENOENT')throw error;});
    if(!stat?.isFile())continue;
    if(file.endsWith('.mp4')) items.push(`<details><summary>${esc(title)}</summary><video controls playsinline preload="none" aria-label="${esc(title)}" src="${esc(file)}"></video></details>`);
    else items.push(`<a href="${esc(file)}">${esc(title)}</a>`);
  }
  return items.length?`<div class="screening">${items.join('\n')}</div>`:'';
}

function pageHTML(rows, game, working, extras, screening) {
  const sections = groups.map(label => ({label, rows: rows.filter(row => row.group === label)}))
    .filter(section => section.rows.length);
  const nav = sections.map((section, i) => `<a href="#g${i}">${esc(section.label)}</a>`).join('');
  const gallery = sections.map((section, i) => `
    <section id="g${i}"><h2>${esc(section.label)}</h2>
      ${section.rows.map(routeHTML).join('')}
    </section>`).join('');
  const workingNotes = extras.length ? `<aside>
    <h2>主工作树里的支线</h2>
    <p>以下港务支线和打捞地点见工作树 ${esc(working.sha256.slice(0, 12))}，由人物委托或航海存档解锁。本次采样覆盖上列公开入口。</p>
    <ul>${extras.map(story => `<li>${esc(story)}</li>`).join('')}</ul>
  </aside>` : '';
  const actions = rows.filter(row => row.group === '航行操作').length;
  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>逐景实航 · 孤帆</title><style>
  *{box-sizing:border-box}
  body{margin:auto;max-width:1580px;padding:clamp(18px,3vw,48px);background:#f4f2ec;color:#21373b;font:16px system-ui,sans-serif}
  h1{font:600 clamp(38px,5vw,65px) Georgia,"Songti SC",serif;margin:.22em 0}
  h2{margin:1.7em 0 .45em}h3{margin:0 0 3px;font-size:19px}
  p{line-height:1.65}a{color:#265f65}
  nav{display:flex;flex-wrap:wrap;gap:10px 22px;margin:22px 0}
  .screening{border-block:1px solid #bdc6bf;padding:12px 0}
  .screening summary{cursor:pointer;color:#265f65}
  .screening video{display:block;width:min(100%,900px);margin:12px 0;background:#142326}
  .screening a{display:inline-block;margin:8px 20px 0 0}
  article{border-top:1px solid #bdc6bf;padding:16px 0 8px}
  header{display:flex;justify-content:space-between;align-items:center;gap:12px}
  .sail{font-size:14px;white-space:nowrap}
  .action{font-size:14px;margin:.35em 0}
  small,figcaption{color:#4e6266}
  .frames{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-top:12px}
  figure{margin:0}img{display:block;width:100%;height:auto}figcaption{font-size:13px;margin:5px 0}
  aside li{margin:.4em 0}
  @media(max-width:650px){
    .frames{display:flex;overflow-x:auto;scroll-snap-type:x mandatory}
    .frames figure{flex:0 0 92%;scroll-snap-align:start}
  }
</style></head><body>
  <h1>逐景实航</h1>
  <p>${rows.length - actions} 个直接入口与 ${actions} 项船上操作，分别截取起始、4 秒和 9 秒的完整画面。每组三帧来自同一次连续航行。港口首帧停泊，随后点「启航」。</p>
  ${screening}
  <nav aria-label="分组">${nav}</nav>
  ${gallery}${workingNotes}
  <footer><p>游戏 ${esc(game.commit?.slice(0, 12) || game.sha256.slice(0, 12))} · Chrome / WebGL 2 · 实机画布 1440 × 810，网页图 704 × 396。<a href="shots.json">查看航迹与采样记录</a></p></footer>
</body></html>`.replace(/[ \t]+$/gm, '') + '\n';
}

(async()=>{
  await Promise.all([fs.mkdir(rawDir,{recursive:true}),fs.mkdir(path.join(reviewDir,'frames'),{recursive:true})]);
  const game=await snapshot(primary,'game'),working=workingSource?await snapshot(secondary,'working'):game;
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',args:['--enable-webgl','--ignore-gpu-blocklist','--use-gl=angle','--use-angle=metal']});
  try {
    const actual=await inventory(browser,game),local=working.sha256===game.sha256?actual:await inventory(browser,working);
    const extras=[...local.entries.filter(e=>!actual.entries.some(a=>a.id===e.id)).map(e=>e.title),...local.stories.filter(s=>!actual.stories.includes(s))];
    await saveJSON(path.join(rawDir,'inventory.json'),{source:game.sha256,working:working.sha256,actual,local,extras});
    const rows=[];
    for(const entry of actual.entries)rows.push(await capture(browser,game,entry));
    await saveJSON(path.join(reviewDir,'shots.json'),{source:{sha256:game.sourceSha256,sampleSha256:game.sha256,commit:game.commit},browser:browser.version(),viewport,seed,times,entries:rows,workingOnly:extras});
    await fs.writeFile(path.join(reviewDir,'index.html'),pageHTML(rows,game,working,extras,await localScreening()));
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
