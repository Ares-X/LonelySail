/* Run from any directory with Node and an installed Playwright.
   If Playwright is outside Node's lookup path, point PLAYWRIGHT_PATH at its package.
   --reference-dir=DIR supplies a local concept pack (scenes.js and its images).
   --baseline-frames=DIR adds detail comparisons from local 1440 × 810 PNG frames.
   CHROME_CHANNEL defaults to chrome. The game runs in a disposable browser context. */
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const {grantFixtureHull,waitForFixtureHull}=require('./fleet-fixture.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const http = require('node:http');
const os = require('node:os');
const { createHash } = require('node:crypto');
const {offlineRevision} = require('./offline-revision.cjs');
const { pathToFileURL } = require('node:url');
const { detailSheet } = require('./scene-detail-sheet.cjs');

const root = path.resolve(__dirname, '..');
const referenceArg = process.argv.find(arg=>arg.startsWith('--reference-dir='));
const targets = referenceArg ? path.resolve(referenceArg.slice('--reference-dir='.length)) : path.join(root, 'output', '场景天气-第一批');
const out = path.join(root, 'output', '实机对照-第一批');
const viewport = { width: 1440, height: 810 };
const sha = data => createHash('sha256').update(data).digest('hex');
const escape = text => String(text).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

// Every navigation receives identical game bytes, even if the workspace changes mid-run.
async function serveGame(bytes) {
  const server = http.createServer((req, res) => {
    const pathname = new URL(req.url, 'http://localhost').pathname;
    if (pathname === '/favicon.ico') { res.writeHead(204); res.end(); return; }
    if (pathname !== '/lonelysail.html') { res.writeHead(404); res.end(); return; }
    res.writeHead(200, {'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});
    res.end(bytes);
  });
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  return { url: 'http://127.0.0.1:' + server.address().port + '/lonelysail.html', close: () => {
    server.closeAllConnections();
    return new Promise(resolve => server.close(resolve));
  }};
}

async function ready(page) {
  await page.waitForFunction(() => (window.sailQA?.rendererReady && window.sailQA.sleeperReady!==false) || document.getElementById('err').textContent);
  assert.equal((await page.locator('#err').textContent()).trim(), '');
}
async function progress(page, seconds) {
  return page.evaluate(s => { sailQA.warm(s); sailQA.render(); return sailQA.S.simT; }, seconds);
}
async function selectCourse(page, id) {
  await page.locator('#deck-tools-toggle').click();
  await page.locator('#help-open').click();
  await page.locator('#scene-course').selectOption(id);
  assert.equal(await page.locator('#scene-course').inputValue(), id);
}

async function checkChartSeam(page,base) {
  await page.goto(base+'?test');
  await ready(page);
  const result=await page.evaluate(()=>{
    const sea=sailQA.SeaRegions.places.find(a=>a.id==='polar-drift');
    const startX=sailQA.DEPARTURE.x-35000,startZ=sailQA.DEPARTURE.z+11200;
    function setPosition(x,z) {
      sailQA.Chart.select(null);
      sailQA.Boat.x=x-sailQA.Waves.originX;sailQA.Boat.z=z-sailQA.Waves.originZ;
      sailQA.Chart.select(sea);
    }
    function sound(x) {
      setPosition(x,startZ);sailQA.Boat.tw=[0,-6];
      const next=sailQA.Chart.pilotage().points[0],first=sailQA.chartLeg(x,startZ,next.x,next.z).bearing*Math.PI/180;
      sailQA.Boat.tw=[6*Math.sin(first),-6*Math.cos(first)];
      return ['port','starboard'].map(side=>{
        sailQA.Chart.firstTack=side;
        const p=sailQA.Chart.pilotage(),points=[{x,z:startZ},p.turn,...p.points];
        const legs=points.slice(1).map((q,i)=>sailQA.chartLeg(points[i].x,points[i].z,q.x,q.z));
        return {mode:p.mode,tack:p.tack,aim:p.aim,range:p.nav.range,length:legs.reduce((n,q)=>n+q.range,0),
          safe:points.slice(1).every((q,i)=>sailQA.Globe.clearLeg(points[i].x,points[i].z,q.x,q.z)),
          destination:p.points.at(-1)};
      });
    }
    const a=sound(startX),b=sound(startX+sailQA.Globe.width);
    const rim=sailQA.SeaRegions.rim(sea,0), fraction=(sea.R+sea.inner)/(2*sea.R);
    setPosition(sea.x+sailQA.Globe.dx(rim.x-sea.x)*fraction,sea.z+(rim.z-sea.z)*fraction);
    const fringe=sailQA.Chart.pilotage();
    setPosition(a[0].destination.x,a[0].destination.z);
    return {a,b,fringe:[fringe.nav.inside,fringe.nav.core,fringe.mode],arrived:sailQA.Chart.pilotage().mode};
  });
  for(const [i,leg] of result.a.entries()){
    const twin=result.b[i];
    assert.equal(leg.mode,'tack'); assert.equal(leg.tack,['port','starboard'][i]); assert.ok(leg.safe && twin.safe);
    assert.ok(Math.abs(leg.range-leg.length)<.01 && leg.range<38400);
    assert.ok(Math.abs(leg.range-twin.range)<.01 && Math.abs(leg.aim-twin.aim)<.001);
  }
  assert.deepEqual(result.fringe.slice(0,2),[true,false]);assert.notEqual(result.fringe[2],'arrived');
  assert.equal(result.arrived,'arrived');
}

// The aged paper stays legible on a phone and across different colours of sea.
async function checkChartPaper(page) {
  await page.evaluate(async()=>{await sailQA.Chart.paper.decode();sailQA.Chart.draw();});
  const greens=[];
  for(const backdrop of ['#ff00ff','#00ff00']){
    const style=await page.addStyleTag({content:'#chart::backdrop{background:'+backdrop+'}'});
    try {
      const shot=await page.screenshot({scale:'css'});
      greens.push(await page.evaluate(async png=>{
        const frame=new Image();frame.src='data:image/png;base64,'+png;await frame.decode();
        const cv=document.createElement('canvas');cv.width=frame.width;cv.height=frame.height;
        const ctx=cv.getContext('2d');ctx.drawImage(frame,0,0);
        const bounds=sailQA.Chart.plot.getBoundingClientRect();
        // Stay left of the four map controls on narrow screens.
        return [[.37,.94],[.40,.90]].map(([u,v])=>{
          const x=Math.round(bounds.left+u*bounds.width),y=Math.round(bounds.top+v*bounds.height);
          if (document.elementFromPoint(x,y)!==sailQA.Chart.plot) throw Error('Chart paper sample is obscured');
          return ctx.getImageData(x,y,1,1).data[1];
        });
      },shot.toString('base64')));
    } finally {await style.evaluate(el=>el.remove());}
  }
  assert.deepEqual(greens[0],greens[1],'纸张折痕和图框下方均有完整底色');
}

async function checkPocketChart(browser,base) {
  const touch=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:3});
  try {
    const page=await touch.newPage();
    await page.goto(base+'?test');await ready(page);await page.locator('#chart-open').tap();
    await checkChartPaper(page);
    const ids=await page.evaluate(()=>[...sailQA.SeaRegions.places,...sailQA.markedWaters].map(place=>place.id));
    for(const id of ids){
      await page.locator('#chart-world').tap();
      const point=await page.evaluate(id=>{
        const hit=sailQA.Chart.hits.find(h=>h.I.id===id),bounds=sailQA.Chart.plot.getBoundingClientRect();
        return {x:bounds.left+hit.x,y:bounds.top+hit.y};
      },id);
      await page.touchscreen.tap(point.x,point.y);
      assert.equal(await page.evaluate(()=>sailQA.Chart.target?.id),id,'触屏海图航标 '+id);
      if (id==='squall-passage') assert.equal(await page.locator('#chart-title').textContent(),'风暴海峡');
    }
    await page.locator('#chart-world').tap();
    const session=await touch.newCDPSession(page);
    const plot=await page.locator('#chart-plot').boundingBox();
    const x=plot.x+plot.width/2,y=plot.y+plot.height/2;
    await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:x-30,y,id:1},{x:x+30,y,id:2}]});
    await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x-61,y,id:1},{x:x+61,y,id:2}]});
    await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await page.evaluate(()=>new Promise(requestAnimationFrame));
    assert.equal(await page.evaluate(()=>sailQA.Chart.world),false,'双指展开应离开世界全览');
    await page.locator('#chart-center').tap();
    assert.equal(await page.locator('#chart-local').getAttribute('aria-pressed'),'true');
  } finally {await touch.close();}
}

async function checkControls(context, base, record) {
  const free = await context.newPage();
  await free.goto(base);
  await ready(free);
  assert.ok(await free.locator('#launch').isVisible());
  await free.locator('#launch').click();
  await free.locator('#launch').waitFor({state:'hidden'});
  const start = await free.evaluate(() => sailQA.S.simT);
  await free.waitForFunction(t => sailQA.S.simT > t + .04, start);
  record.push('普通入口点击启航后，启航按钮收起，实时帧循环持续推进。');
  // Use the test clock for repeatable input and isolation checks in the handoff.
  await free.goto(base + '?test');
  await ready(free);
  await free.locator('#launch').click();
  const startShip = await free.evaluate(() => sailQA.Boat.ship.id);
  await grantFixtureHull(free,'black-pearl');
  await free.locator('#deck-tools-toggle').click();
  await free.locator('#fleet-open').click();
  const pearl=free.locator('#fleet-list button[data-ship="black-pearl"]');
  await pearl.click();
  await waitForFixtureHull(free,'black-pearl');
  await free.keyboard.press('w');
  assert.equal(await free.evaluate(()=>sailQA.Boat.ship.id),'black-pearl');
  const raised=await free.evaluate(()=>sailQA.Boat.area);
  await free.keyboard.down('s'); await progress(free,2); await free.keyboard.up('s');
  const reefed=await free.evaluate(()=>sailQA.Boat.area); assert.ok(reefed < raised-.01);
  await free.keyboard.down('w'); await progress(free,2); await free.keyboard.up('w');
  assert.ok(await free.evaluate(area=>sailQA.Boat.area>area+.01,reefed));
  await free.locator('#deck-tools-toggle').click();
  await free.locator('#fleet-open').click();
  await free.locator('#fleet-list button[data-ship="'+startShip+'"]').click();
  await waitForFixtureHull(free,startShip);
  await free.keyboard.press('w');
  assert.equal(await free.evaluate(()=>sailQA.Boat.ship.id),startShip);
  record.push('船坞中切换至第五艘永夜，用 S / W 收帆再升帆，帆面积随之改变，并可切回原船。');
  const controls = await free.evaluate(() => ({mode:sailQA.Cam.mode, rudder:sailQA.Boat.rudder, heading:sailQA.Boat.heading}));
  await free.keyboard.down('a');
  await progress(free, 1.5);
  await free.keyboard.up('a');
  const left = await free.evaluate(() => ({rudder:sailQA.Boat.rudder,heading:sailQA.Boat.heading}));
  assert.ok(left.rudder > controls.rudder + .1 && Math.abs(left.heading - controls.heading) > .0001);
  await free.keyboard.down('d');
  await progress(free, 1.5);
  await free.keyboard.up('d');
  assert.ok(await free.evaluate(() => sailQA.Boat.rudder < -.1));
  for (let i = 1; i <= 3; i++) {
    await free.keyboard.press('c');
    assert.equal(await free.evaluate(() => sailQA.Cam.mode), (controls.mode+i)%3);
  }
  record.push('左右操舵均改变舵角，船首朝向改变。C 连续切换追随、远景、甲板并返回。');
  const waters = await free.evaluate(() => sailQA.SeaRegions.places.map(sea => [sea.id, sea.name]));
  await free.keyboard.press('g');
  const listings = free.locator('#places .place:visible .place-name');
  const soundings=await free.evaluate(()=>sailQA.markedWaters.map(mark=>[mark.id,mark.name]));
  const waterMarks=new Map(soundings);
  assert.equal(waterMarks.size,soundings.length,'Each chart mark needs a unique route');
  for (const [id,name] of [['pine-camp','风剪松岛 · 林边锚地'],['glass-lagoon','白沙浅湾'],['ink-sea','弦月列岛北槽']]) {
    assert.equal(waterMarks.get(id),name);
  }
  const {polarMouths}=require('../src/world/polar-passages.js');
  assert.deepEqual(await listings.allTextContents(), [...waters,...soundings].map(([,name]) => name)
    .concat(polarMouths.map(mark=>mark.name)));
  for(const [id,name] of soundings){
    await free.locator('#places').getByText(name,{exact:true}).click();
    assert.equal(await free.locator('#sea-depart').getAttribute('href'),'?scene='+id);
    assert.ok(await free.evaluate(()=>sailQA.Chart.pilotage().points.length>0));
  }
  for (const [id,name] of waters) {
    await free.locator('#places').getByText(name,{exact:true}).click();
    assert.equal(await free.locator('#sea-depart').getAttribute('href'), '?scene=' + id);
    assert.match(await free.locator('#route').textContent(), new RegExp(name));
  }
  // Put the breeze directly on the selected bearing. The clock is stopped, so
  // changing the first leg must move the compass bug without moving the hull.
  await free.locator('#chart-coasts').click();
  await checkChartPaper(free);
  const islands=await free.evaluate(async()=>{
    await Promise.all([sailQA.Chart.paintings.decode(),sailQA.Chart.paper.decode()]);
    sailQA.Chart.draw();
    return sailQA.Chart.hits.filter(hit=>hit.rise>0).map(hit=>hit.I.kind).sort();
  });
  assert.deepEqual(islands,['arch','harbour','harbour','lighthouse','needles','pines']);
  const plot=await free.locator('#chart-plot').boundingBox();
  const x=plot.x+plot.width/2, y=plot.y+plot.height/2;
  await free.mouse.move(x,y); await free.mouse.down();
  await free.mouse.move(x+56,y+18,{steps:4}); await free.mouse.up();
  assert.ok(await free.evaluate(()=>sailQA.Chart.pan && sailQA.Chart.target?.kind==='sea'));
  await free.locator('#chart-center').click();
  assert.ok(await free.evaluate(()=>!sailQA.Chart.pan && sailQA.Chart.focus===sailQA.Boat));
  record.push('近海可见起航港、灯岬港和四座岛的地标，拖图保留航标，定位键返回本船。');
  await free.getByRole('button',{name:/达贡碑礁/}).click();
  const beforeTack = await free.evaluate(() => {
    const bearing = sailQA.courseTo(sailQA.Chart.target).bearing * Math.PI / 180;
    sailQA.Boat.tw = [6*Math.sin(bearing),-6*Math.cos(bearing)];
    sailQA.Chart.draw();
    return sailQA.Boat.heading;
  });
  assert.ok(await free.locator('#tack-options').isVisible());
  const bugs = [];
  for (const side of ['port','starboard']) {
    const button=free.locator('#tack-'+side);
    await button.click();
    assert.equal(await button.getAttribute('aria-pressed'),'true');
    const leg=await free.evaluate(() => {
      const {turn,aim}=sailQA.Chart.pilotage();
      return {aim, plotted:sailQA.bearingDeg(Math.atan2(sailQA.Weather.absX()-turn.x,turn.z-sailQA.Weather.absZ()))};
    });
    assert.ok(Math.abs(leg.aim-leg.plotted)<.01);
    bugs.push(await free.locator('#course-mark').getAttribute('style'));
  }
  assert.notEqual(bugs[0],bugs[1]);
  assert.equal(await free.evaluate(()=>sailQA.Boat.heading),beforeTack);
  await free.locator('#chart-marginalia summary').click();
  await free.locator('#clear-target').click();
  assert.ok(await free.locator('#route').isHidden());
  record.push('将真风设在目标来向后，两种换舷选择分别更新图上线段和罗盘菱标。船首未被自动转向，撤标后航线提示消失。');
  await free.locator('#chart .panel-close').click();
  await selectCourse(free, '04');
  const values = await free.locator('#scene-course option').evaluateAll(options => options.map(o => o.value).filter(v => /^\d{2}$/.test(v)));
  // 14 starts in Star Tide and appears with the other regional voyages.
  assert.equal(await free.locator('#scene-course optgroup[data-world-group="waters"] option[value="14"]').count(),1);
  assert.deepEqual(values.sort(), Array.from({length:20}, (_,i) => String(i+1).padStart(2,'0')));
  const opened = context.waitForEvent('page');
  await free.locator('#scene-sail').click();
  const scene = await opened;
  await scene.waitForURL(u => u.searchParams.get('scene') === '04');
  await ready(scene);
  assert.ok(new URL(scene.url()).searchParams.has('test'));
  assert.equal(new URL(free.url()).searchParams.has('scene'), false);
  assert.equal(await free.evaluate(() => sailQA.Boat.ship.id), startShip);
  assert.ok(await free.locator('#launch').isHidden());
  record.push('自由航行手册列出 20 项，点击 04 在独立标签启航，原标签保留原船与航行状态。');
  await scene.keyboard.press('1');
  assert.equal(await scene.evaluate(() => sailQA.Weather.ovr), 0);
  await scene.keyboard.press('0');
  assert.equal(await scene.evaluate(() => sailQA.Weather.ovr), -1);
  await progress(scene, 2);
  record.push('在 04 航程中可从暴雨换至晴朗，再用 0 撤回自然天气。');
  for (const id of ['19','20','01','01']) {
    await selectCourse(scene, id);
    const navigated = scene.waitForEvent('domcontentloaded');
    await scene.locator('#scene-sail').click();
    await navigated;
    await ready(scene);
    assert.equal(new URL(scene.url()).searchParams.get('scene'), id);
    assert.equal(context.pages().length, 2);
    if (id === '19' || id === '20') {
      assert.equal(await scene.locator('#temple-look').getAttribute('aria-pressed'), 'true');
    }
  }
  record.push('场景页通过手册连续切换 19、20、01，再次进入 01，均在当前标签完成。19 和 20 进入水下潜望。');
  for (const [index,[id]] of waters.entries()) {
    await scene.goto(base + '?test&practice&scene=' + id);
    await ready(scene);
    const start=await scene.evaluate(()=>[sailQA.Weather.absX(),sailQA.Weather.absZ()]);
    await progress(scene, 1);
    const local = await scene.evaluate(([x,z]) => ({
      weights:Array.from(sailQA.SeaRegions.weights), weather:sailQA.Weather.ovr,
      travel:Math.hypot(sailQA.Globe.dx(sailQA.Weather.absX()-x),sailQA.Weather.absZ()-z), ground:sailQA.Boat.ground,
      halted:sailQA.runtimeHalted
    }),start);
    assert.equal(local.weights[index], 1);
    assert.equal(local.weather, -1);
    // An ocean launch must make way in navigable water. A breaking sea can
    // carry the hull astern even as its position changes by several metres.
    assert.ok(local.travel>.1,id+' 启航后船位未移动');
    assert.equal(local.ground,0,id+' 启航时搁浅');
    assert.equal(local.halted, false);
  }
  record.push('海图上的各片开放海域均可设航标。直接启航后船在对应海域内行进，自然天气和航行正常。');
  await scene.close();
  await checkPocketChart(context.browser(),base);
  record.push('390×844 触屏图上各海域和水道标记逐个点中正确航标，并可回到本船近海图。');
  await checkChartSeam(free,base);
  record.push('过经线同一物理船位的双舷航向和里程一致，两段实测可通航。外缘继续领航，进入观景核心才抵达。');
  await free.goto(base + '?test&encounter=rlyeh');
  await ready(free);
  assert.ok(await free.evaluate(() => sailQA.Cam.encounter));
  await progress(free, .1);
  record.push('原拉莱耶独立入口仍能启动并渲染。');
  await free.close();
}

async function sceneList(page, base) {
  await page.goto(base+'?test');
  await ready(page);
  const scenes=await page.evaluate(()=>sailQA.voyages.filter(v=>/^\d{2}$/.test(v.id)).map(v=>({
    id:v.id,title:v.title,ship:(sailQA.FLEET.find(ship=>ship.id===v.ship)||sailQA.FLEET[0]).name,
    camera:v.site==='temple'?'水下潜望':['追随','远景','甲板'][v.view||0],weather:v.weather||'自然天气'
  })));
  assert.deepEqual(scenes.map(s=>s.id),Array.from({length:20},(_,i)=>String(i+1).padStart(2,'0')));
  let data;
  try { data=await fs.readFile(path.join(targets,'scenes.js'),'utf8'); }
  catch (e) { if(e.code==='ENOENT'&&!referenceArg)return scenes; throw e; }
  const references=JSON.parse(data.trim().replace(/^window\.SCENES\s*=\s*/,'').replace(/;$/,''));
  assert.deepEqual(references.map(s=>s.id),scenes.map(s=>s.id));
  for(const scene of references)assert.ok(scene.src,'缺少目标效果图 '+scene.id);
  return references;
}

async function takeFrame(page, base, scene, dir) {
  await page.goto(base + '?test&practice&scene=' + scene.id);
  await ready(page);
  await page.keyboard.press('u');
  assert.ok(await page.locator('#hud').evaluate(el => el.classList.contains('hud-hidden')));
  // These events develop in the simulation after entry. Keep all other scenes at the first navigable frame.
  const seconds = ({'10':10,'14':8.5,'15':1})[scene.id] || 1/30;
  const state = await page.evaluate(async seconds => {
    const {Boat,Weather,Cam,Waves,Whales,Birds,S} = sailQA;
    sailQA.warm(seconds);
    sailQA.render();
    const deadline=performance.now()+45000;
    while(typeof sailQA.pendingScenery!=='undefined' && sailQA.pendingScenery.size){
      if(performance.now()>deadline)throw Error('场景地貌未完成');
      await new Promise(done=>setTimeout(done,16));
    }
    sailQA.render();
    const canvas = document.querySelector('#c');
    return {
      ship:Boat.ship.name, camera:Cam.mode, specialCamera:Cam.encounter, undersea:document.querySelector('#temple-look').getAttribute('aria-pressed')==='true',
      hour:Weather.hour, simTime:S.simT, elapsedAfterEntry:seconds, sailedMetres:S.dist, speed:Boat.u, weather:Weather.ovr, weatherName:document.querySelector('#weather-mode').selectedOptions[0]?.textContent,
      wind:Weather.cur.wind, rain:Weather.cur.rain, fog:Weather.cur.fogA, swell:Waves.Hs, rainbow:Weather.cur.rainbow, bioluminescence:Weather.cur.bio,
      whales:Whales.list.length, breathAge:Whales.list.find(w=>w.pass)?.breath?.age ?? null, birds:Birds.list.length, crossingBirds:Birds.list.filter(b=>b.pass).length, width:canvas.width, height:canvas.height,
      halted:sailQA.runtimeHalted, error:document.querySelector('#err').textContent
    };
  }, seconds);
  assert.equal(state.error.trim(), ''); assert.equal(state.halted, false);
  assert.ok(Number.isFinite(state.hour) && Number.isFinite(state.swell));
  if (scene.ship !== '—') assert.equal(state.ship, scene.ship, '船型 ' + scene.id);
  assert.equal(state.undersea, scene.camera === '水下潜望', '潜望 ' + scene.id);
  if (scene.id === '15') assert.ok(state.breathAge > 0 && state.breathAge < 5, '鲸息时段');
  if (scene.id === '16') assert.ok(state.crossingBirds > 0, '掠帆鸟群');
  const frame = await page.screenshot({path:path.join(dir,scene.id+'.png')});
  assert.equal(frame.readUInt32BE(16),viewport.width); assert.equal(frame.readUInt32BE(20),viewport.height);
  return {id:scene.id, title:scene.title, ...state, sha256:sha(frame)};
}

// Decode the actual PNG independently. A compressed image containing a blank render is still a PNG.
async function inspectImages(browser, scenes, frames, dir) {
  const page = await browser.newPage();
  try {
    for (const [i, scene] of scenes.entries()) {
      const actual=await fs.readFile(path.join(dir,scene.id+'.png'));
      const reference=scene.src && await fs.readFile(path.join(targets,scene.src));
      const sample = await page.evaluate(async urls => {
        const canvas = document.createElement('canvas'); canvas.width=32; canvas.height=18;
        const ctx = canvas.getContext('2d',{willReadFrequently:true});
        const pixels = [];
        for (const url of urls) {
          const image = new Image(); image.src=url; await image.decode();
          ctx.drawImage(image,0,0,32,18);
          pixels.push(ctx.getImageData(0,0,32,18).data);
        }
        const [actual,expected] = pixels;
        let low=255, high=0, difference=0;
        for(let i=0;i<actual.length;i+=4) {
          const light=.2126*actual[i]+.7152*actual[i+1]+.0722*actual[i+2];
          low=Math.min(low,light); high=Math.max(high,light);
          if(expected)for(let c=0;c<3;c++) difference+=Math.abs(expected[i+c]-actual[i+c]);
        }
        return {low:+low.toFixed(1),high:+high.toFixed(1),...(expected?{rgbMAE:+(difference/(32*18*3)).toFixed(1)}:{})};
      },[actual,reference].filter(Boolean).map(bytes=>'data:image/png;base64,'+bytes.toString('base64')));
      assert.ok(sample.high-sample.low>3,'截图缺少明暗变化 '+scene.id);
      frames[i].sample=sample;
      if(reference){
        frames[i].targetSha256=sha(reference);
        assert.notEqual(frames[i].sha256,frames[i].targetSha256,'场景实机图与概念图字节相同');
      }
    }
  } finally { await page.close(); }
}

function runtimeCamera(frame) {
  if (frame.undersea) return '水下潜望';
  if (frame.specialCamera) return '遭遇远景';
  return ['追随','远景','甲板'][frame.camera] || '自由镜头';
}

function reviewHTML(scenes, report) {
  function figure(src, label, title) {
    return `<figure>
      <figcaption>${label}</figcaption>
      <a href="${escape(src)}" target="_blank" rel="noopener">
        <img loading="lazy" width="1440" height="810" src="${escape(src)}" alt="${escape(title+' · '+label)}">
      </a>
    </figure>`;
  }
  const cards = scenes.map((scene, i) => {
    const {id,title,place,weather,camera,focus,src} = scene;
    const frame = report.frames[i];
    return `<article id="s${id}">
      <div class="scene-head">
        <h2><b>${id}</b> ${escape(title)}</h2>
        <a class="sail" href="../../lonelysail.html?scene=${id}" target="_blank" rel="noopener">从这里启航 ↗</a>
      </div>
      <p>${[place,weather,'目标镜头 '+camera].filter(Boolean).map(escape).join('　·　')}</p>
      <div class="pair">${src ? figure(path.relative(out,path.join(targets,src)),'目标效果图',title):''}${figure('frames/'+id+'.png','实机截图',title)}</div>
      ${focus ? '<p>'+escape(focus)+'</p>':''}
      <small>实机镜头 ${runtimeCamera(frame)}　·　船钟 ${formatHour(frame.hour)}　·　风速 ${frame.wind.toFixed(1)} m/s　·　浪高 ${frame.swell.toFixed(1)} m</small>
    </article>`;
  }).join('\n');
  const nav = scenes.map(s => `<a href="#s${s.id}">${s.id}</a>`).join('');
  return `<!doctype html>
<html lang="zh-CN">
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>孤帆 · 实机画面对照</title>
<style>
  * { box-sizing: border-box } html { color-scheme:dark; scroll-behavior:smooth }
  body { margin:0; background:#10191b; color:#eff0e7; font:16px/1.55 system-ui,sans-serif }
  main { max-width:1600px; margin:auto; padding:2rem clamp(14px,3vw,50px) 5rem }
  header { margin-bottom:2rem } h1 { font-size:clamp(1.8rem,4vw,3rem); margin:.2em 0 }
  header p,article p,small { color:#c2cdc6 } a { color:#c3dbcc }
  nav,.scene-head { display:flex; flex-wrap:wrap; align-items:center; gap:.4rem }
  nav { margin:1rem 0 } nav a,.sail { border:1px solid #456262; padding:.15em .6em; text-decoration:none }
  article { scroll-margin-top:1rem; border-top:1px solid #415150; padding:1.15rem 0 2rem }
  h2 { font-weight:550; margin:0 } h2 b { color:#c6ac7d; font:500 .78em ui-monospace,monospace }
  .sail { margin-left:auto; font-size:.88rem } article p { margin:.35em 0 .75em }
  .pair { display:grid; grid-template-columns:1fr 1fr; gap:14px } figure { margin:0 }
  .pair figure:only-child {grid-column:1/-1}
  figure a { display:block; cursor:zoom-in }
  figcaption,small { font-size:.85rem } figcaption { color:#cfd2c5 }
  img { width:100%; height:auto; display:block; border:1px solid #344446 }
  @media(max-width:660px) { .pair { grid-template-columns:1fr } main { padding-top:1rem } }
</style>
<main>
  <header>
    <h1>孤帆 · 实机画面对照</h1>
    <p>第一批 20 个航行场景。点击图片可打开原图。实机取自 ${escape(report.browser)}，横屏浏览器视口 ${report.viewport.width} × ${report.viewport.height}，设备像素比 ${report.deviceScaleFactor}。</p>
    ${scenes[0].src ? '<a class="sail" href="概念与实机总对照.jpg">查看 20 组概念与实机总对照 ↗</a>':''}
    ${report.detailComparison ? '<a class="sail" href="细节与质感-前后对照.jpg">放大看细节与质感的前后对照 ↗</a>':''}
    <p>游戏源码版本 <code>${escape(report.gitCommit)}</code></p>
    <nav aria-label="选择场景">${nav}</nav>
    <p><a href="实机总览.jpg">实机总览</a>　<a href="validation.json">运行与交互验证记录</a></p>
  </header>
  ${cards}
</main>
</html>`;
}
function formatHour(h) { const m=Math.floor(h*60)%1440; return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0'); }

async function overview(browser, scenes, dir, output, paired = false) {
  const page = await browser.newPage();
  const width = paired ? 400 : 320;
  const height = width*9/16;
  const columns = Math.min(paired ? 2 : 4, scenes.length);
  const gutter = paired ? 20 : 0;
  const cellWidth = paired ? 2*width+4 : width;
  const caption = paired ? 36 : 29;
  const header = paired ? 63 : 0;
  const layout = {width,height,columns,gutter,cellWidth,caption,header,paired};
  try {
    await page.evaluate(({width,height,columns,gutter,cellWidth,caption,header,paired,rows}) => {
      const canvas = document.createElement('canvas');
      canvas.width = gutter*(columns+1)+cellWidth*columns;
      canvas.height = header+(height+caption)*rows+(paired?12:0);
      document.body.append(canvas);
      const ctx = canvas.getContext('2d');
      ctx.fillStyle='#132022';
      ctx.fillRect(0,0,canvas.width,canvas.height);
      if (paired) {
        ctx.fillStyle='#e9eadf'; ctx.font='600 25px system-ui';
        ctx.fillText('孤帆 · 概念与实机总对照',gutter,34);
        ctx.fillStyle='#becbc5'; ctx.font='16px system-ui'; ctx.textAlign='right';
        ctx.fillText('每组左侧为效果图，右侧为实机画面',canvas.width-gutter,33);
      }
    },{...layout,rows:Math.ceil(scenes.length/columns)});

    for (const [i,scene] of scenes.entries()) {
      const files = [path.join(dir,scene.id+'.png')];
      if (paired) files.unshift(path.join(targets,scene.src));
      const sources = await Promise.all(files.map(async file =>
        'data:image/png;base64,'+(await fs.readFile(file)).toString('base64')
      ));
      const label = scene.id+'  '+scene.title;
      await page.evaluate(async ({i,sources,label,width,height,columns,gutter,cellWidth,caption,header,paired}) => {
        const ctx = document.querySelector('canvas').getContext('2d');
        const x = gutter+(i%columns)*(cellWidth+gutter);
        const y = header+Math.floor(i/columns)*(height+caption);
        for (const [index,src] of sources.entries()) {
          const image = new Image(); image.src=src; await image.decode();
          ctx.drawImage(image,x+index*(width+4),y,width,height);
        }
        ctx.textAlign='left'; ctx.fillStyle='#e5e7dc'; ctx.font=paired?'17px system-ui':'15px system-ui';
        ctx.fillText(label,x+(paired?0:7),y+height+(paired?23:20));
      },{...layout,i,sources,label});
    }
    const jpeg=await page.evaluate(()=>document.querySelector('canvas').toDataURL('image/jpeg',.90).split(',')[1]);
    await fs.writeFile(output,Buffer.from(jpeg,'base64'));
  } finally { await page.close(); }
}

async function main() {
  const {launchBrowser} = require('./browser.cjs');
  const filename=qaGamePath();
  const html=await fs.readFile(filename);
  const check=process.argv.includes('--check');
  const draft=process.argv.find(arg=>arg==='--draft' || arg.startsWith('--draft='));
  const baselineArg=process.argv.find(arg=>arg.startsWith('--baseline-frames='));
  const baselineFrames=baselineArg && path.resolve(baselineArg.slice('--baseline-frames='.length));
  let gitCommit=null,gameMatchesCommit=false;
  if (!check || draft) {
    try {
      const revision=offlineRevision(root,'HEAD',{diagnostics:true});
      gitCommit=revision.commit;
      gameMatchesCommit=html.equals(revision.html);
    } catch (error) { if(!draft)throw error; }
  }
  if (!draft && !check) assert.ok(gameMatchesCommit,'正式截图需要游戏文件与当前 Git 提交一致');
  let pending;
  const customDir=process.argv.find(arg=>arg.startsWith('--dir='));
  const server=await serveGame(html);
  let browser;
  try {
    const channel=process.env.CHROME_CHANNEL || 'chrome';
    browser=await launchBrowser({channel});
    const context=await browser.newContext({viewport,deviceScaleFactor:1});
    context.setDefaultTimeout(30000); context.setDefaultNavigationTimeout(90000);
    const errors=[];
    context.on('page',page=>{
      page.on('pageerror',e=>{console.error(page.url(),e.message);errors.push({url:page.url(),message:e.message});});
      page.on('console',msg=>{ if(msg.type()==='error') errors.push({url:page.url(),message:msg.text()}); });
    });
    const report={gitCommit,gameMatchesCommit,gameSha256:sha(html),browser:channel+' '+browser.version(),platform:process.platform,viewport,deviceScaleFactor:1,capturedAt:new Date().toISOString(),checks:[],frames:[]};
    if(!draft){
      await checkControls(context,server.url,report.checks);
      assert.deepEqual(errors,[]);
      if(check){console.log(report.checks.join('\n'));return;}
    }
    const page=await context.newPage();
    const scenes=await sceneList(page,server.url);
    if (draft) {
      const requested=draft.includes('=') ? new Set(draft.slice(8).split(',')) : new Set(scenes.map(s=>s.id));
      const chosen=scenes.filter(s=>requested.has(s.id));
      assert.ok(chosen.length>0 && chosen.length===requested.size,'填入 01 至 20 的编号');
      const dest=customDir?path.resolve(customDir.slice(6)):await fs.mkdtemp(path.join(os.tmpdir(),'lonelysail-draft-'));
      await fs.mkdir(dest,{recursive:true});
      console.log('候选截图目录',dest);
      for(const scene of chosen) {
        const frame=await takeFrame(page,server.url,scene,dest);
        assert.deepEqual(errors,[]);
        report.frames.push(frame); console.log(scene.id,scene.title,frame.ship,formatHour(frame.hour));
      }
      await overview(browser,chosen,dest,path.join(dest,'实机总览.jpg'));
      await fs.writeFile(path.join(dest,'capture.json'),JSON.stringify(report,null,2)+'\n');
      return;
    }
    await fs.mkdir(out,{recursive:true});
    pending=await fs.mkdtemp(path.join(out,'.capture-'));
    const dir=path.join(pending,'frames'); await fs.mkdir(dir);
    for(const s of scenes) {
      const frame=await takeFrame(page,server.url,s,dir);
      assert.deepEqual(errors,[]);
      report.frames.push(frame);
      console.log(s.id,s.title,frame.ship,formatHour(frame.hour));
    }
    await context.close();
    assert.equal(new Set(report.frames.map(f=>f.sha256)).size,20);
    await inspectImages(browser,scenes,report.frames,dir);
    report.checks.push('逐场验证船型、水下状态、运行中止、非空画面和 20 个独立截图指纹。');
    report.consoleErrors=errors;
    report.captureMethod='从独立场景入口进入，隐藏 HUD。10 航行 10 秒，14 航行 8.5 秒，15 在呼气开始后的可见时段取样，其余推进一帧。';
    if(scenes[0].src) report.measurement='32 × 18 全画面 RGB 平均绝对差仅描述大块颜色差异，单位为 0 到 255 的色阶。';
    await overview(browser,scenes,dir,path.join(pending,'实机总览.jpg'));
    if(scenes[0].src) await overview(browser,scenes,dir,path.join(pending,'概念与实机总对照.jpg'),true);
    if(baselineFrames) report.detailComparison=await detailSheet(browser,baselineFrames,dir,path.join(pending,'细节与质感-前后对照.jpg'),gitCommit);
    await fs.writeFile(path.join(pending,'index.html'),reviewHTML(scenes,report));
    await fs.writeFile(path.join(pending,'validation.json'),JSON.stringify(report,null,2)+'\n');
    const review=await browser.newPage();
    // Bundling uses relative sibling directories. Verify those links after installing the captures.
    await fs.mkdir(path.join(out,'frames'),{recursive:true});
    for(const s of scenes) await fs.rename(path.join(dir,s.id+'.png'),path.join(out,'frames',s.id+'.png'));
    const files=(await fs.readdir(pending)).filter(file=>file!=='frames');
    for(const file of files)await fs.rename(path.join(pending,file),path.join(out,file));
    for(const file of ['概念与实机总对照.jpg','细节与质感-前后对照.jpg']){
      if(!files.includes(file))await fs.rm(path.join(out,file),{force:true});
    }
    await review.goto(pathToFileURL(path.join(out,'index.html')).href);
    assert.equal(await review.locator('article').count(),20);
    const pairedLink=review.getByRole('link',{name:'查看 20 组概念与实机总对照'});
    assert.equal(await pairedLink.count(),scenes[0].src?1:0);
    const launches=await review.locator('article .sail').evaluateAll(links=>links.map(l=>l.href));
    assert.deepEqual(launches,scenes.map(s=>pathToFileURL(filename).href+'?scene='+s.id));
    const valid=await review.locator('article img').evaluateAll(async images=>{
      await Promise.all(images.map(async image=>{image.loading='eager';await image.decode();}));
      return images.every(image=>image.naturalWidth>0 && image.closest('a')?.href===image.currentSrc);
    });
    assert.ok(valid);
    console.log('已核对 '+await review.locator('article img').count()+' 张图片，可开启 '+path.join(out,'index.html'));
  } finally {
    if(browser) await browser.close();
    await server.close();
    if(pending)await fs.rm(pending,{recursive:true,force:true});
  }
}
main().catch(error=>{console.error(error);process.exitCode=1});
