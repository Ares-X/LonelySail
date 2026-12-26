// Verify the real scene, chart and touch entrances without producing an art gallery.
'use strict';
const {qaGamePath}=require('./qa-build.cjs');
const {grantFixtureHull,waitForFixtureHull}=require('./fleet-fixture.cjs');
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const fs=require('node:fs/promises');
const http=require('node:http');
const {launchBrowser}=require('./browser.cjs');

const viewport={width:1440,height:810};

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
  await page.waitForFunction(() => window.sailQA?.rendererReady || document.getElementById('err').textContent);
  assert.equal((await page.locator('#err').textContent()).trim(), '');
  await page.evaluate(() => sailQA.render());
  await page.waitForFunction(() => sailQA.Sleeper.state!=='loading');
}
async function progress(page, seconds) {
  return page.evaluate(s => { sailQA.warm(s); sailQA.render(); return sailQA.S.simT; }, seconds);
}
async function selectCourse(page, id) {
  await page.locator('#deck-tools-toggle').click();
  await page.locator('#help-open').click();
  await page.locator('#help-tabs [data-manual=trial]').click();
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
  await free.keyboard.press('g');
  if(!await free.locator('#chart-aside').isVisible()) await free.locator('#chart-index').click();
  await free.locator('#chart-waters').click();
  const {waters,soundings,mouths}=await free.evaluate(()=>{
    const {ChartSurvey,SeaRegions,markedWaters,Chart}=sailQA;
    const entries=marks=>marks.map(mark=>[mark.id,ChartSurvey.name(mark)]);
    return {waters:entries(SeaRegions.places),soundings:entries(markedWaters),
      mouths:entries(Chart.places.filter(mark=>mark.id.includes('-polar-mouth-')))};
  });
  assert.equal(new Set(soundings.map(([id])=>id)).size,soundings.length,'Each chart mark needs a unique route');
  const waterMarks=new Map(soundings);
  for(const [id,name] of [['pine-camp','风剪松岛 · 林边锚地'],['glass-lagoon','白沙浅湾'],['ink-sea','弦月列岛北槽']])
    assert.equal(waterMarks.get(id),name);
  assert.deepEqual(mouths.map(([,name])=>name),['北','南'].flatMap(side=>[0,180].map(lon=>side+'极水道 '+lon+'°')));
  assert.deepEqual(await free.locator('#places .place:visible').evaluateAll(rows=>rows.map(row=>
    [row.dataset.place,row.querySelector('.place-name').textContent])),[...waters,...soundings,...mouths]);
  for(const [id] of soundings){
    await free.locator('#places [data-place="'+id+'"]').click();
    assert.equal(await free.locator('#sea-depart').getAttribute('href'),'?scene='+id);
    assert.ok(await free.evaluate(()=>sailQA.Chart.pilotage().points.length>0),id);
    assert.ok(await free.locator('#passage-start').isEnabled(),id);
    const approach=await free.evaluate(()=>{
      const {Chart,Globe,Weather,chartLeg}=sailQA;
      const mark=Chart.target, {points}=Chart.pilotage(), end=points.at(-1);
      const from=[{x:Weather.absX(),z:Weather.absZ()},...points];
      return {radius:mark.radius, offset:chartLeg(mark.x,mark.z,end.x,end.z).range,
        centre:Globe.clearLeg(mark.x,mark.z,mark.x,mark.z), room:Globe.clearLeg(end.x,end.z,end.x,end.z),
        safe:points.every((p,i)=>Globe.clearLeg(from[i].x,from[i].z,p.x,p.z))};
    });
    assert.ok(approach.room && approach.safe && approach.offset<=approach.radius,id);
    if (approach.centre) assert.equal(approach.offset,0,id);
  }
  for(const [id,name] of waters) {
    await free.locator('#places [data-place="'+id+'"]').click();
    assert.equal(await free.locator('#sea-depart').getAttribute('href'),'?scene='+id);
    assert.ok((await free.locator('#route').textContent()).includes(name));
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
  record.push('390×844 触屏图上各海域和见闻水域逐个点中正确航标，并可回到本船近海图。');
  await checkChartSeam(free,base);
  record.push('过经线同一物理船位的双舷航向和里程一致，两段实测可通航。外缘继续领航，进入观景核心才抵达。');
  await free.goto(base + '?test&encounter=rlyeh');
  await ready(free);
  assert.ok(await free.evaluate(() => sailQA.Cam.encounter));
  await progress(free, .1);
  record.push('原拉莱耶独立入口仍能启动并渲染。');
  await free.close();
}


async function checkSceneFrames(context,base,checks) {
  const page=await context.newPage();
  const fingerprints=new Set();
  try {
    await page.goto(base+'?test');
    await ready(page);
    const scenes=await page.evaluate(()=>sailQA.voyages.filter(v=>/^\d{2}$/.test(v.id)).map(v=>({
      id:v.id,ship:(sailQA.FLEET.find(ship=>ship.id===v.ship)||sailQA.FLEET[0]).id,undersea:v.site==='temple'
    })));
    assert.deepEqual(scenes.map(s=>s.id),Array.from({length:20},(_,i)=>String(i+1).padStart(2,'0')));
    for(const {id,ship,undersea} of scenes){
      await page.goto(base+'?test&practice&scene='+id);
      await ready(page);
      await page.keyboard.press('u');
      assert.ok(await page.locator('#hud').evaluate(el=>el.classList.contains('hud-hidden')),id);
      // Moving encounters need their original entry-to-shot interval.
      const seconds=({'10':10,'14':8.5,'15':1})[id] || 1/30;
      const state=await page.evaluate(async seconds=>{
        const {Boat,Weather,Waves,Whales,Birds}=sailQA;
        sailQA.warm(seconds);
        sailQA.render();
        const deadline=performance.now()+45000;
        while(sailQA.pendingScenery?.size){
          if(performance.now()>deadline)throw Error('场景地貌未完成');
          await new Promise(done=>setTimeout(done,16));
        }
        const rendered=sailQA.render();
        return {rendered,ship:Boat.ship.id,undersea:document.querySelector('#temple-look').getAttribute('aria-pressed')==='true',
          hour:Weather.hour,swell:Waves.Hs,breath:Whales.list.find(w=>w.pass)?.breath?.age ?? null,
          crossing:Birds.list.filter(b=>b.pass).length,halted:sailQA.runtimeHalted,error:document.querySelector('#err').textContent.trim()};
      },seconds);
      assert.deepEqual([state.ship,state.undersea,state.halted,state.error],[ship,undersea,false,''],id);
      assert.ok(state.rendered && Number.isFinite(state.hour) && Number.isFinite(state.swell),id);
      if(id==='15') assert.ok(state.breath>0 && state.breath<5,'鲸息时段');
      if(id==='16') assert.ok(state.crossing>0,'掠帆鸟群');
      const png=await page.screenshot();
      assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[viewport.width,viewport.height],id);
      fingerprints.add(createHash('sha256').update(png).digest('hex'));
      const contrast=await page.evaluate(async encoded=>{
        const image=new Image(); image.src='data:image/png;base64,'+encoded; await image.decode();
        const canvas=document.createElement('canvas'); canvas.width=32; canvas.height=18;
        const ctx=canvas.getContext('2d',{willReadFrequently:true});
        ctx.drawImage(image,0,0,32,18);
        const pixels=ctx.getImageData(0,0,32,18).data;
        let low=255,high=0;
        for(let i=0;i<pixels.length;i+=4){
          const light=.2126*pixels[i]+.7152*pixels[i+1]+.0722*pixels[i+2];
          low=Math.min(low,light); high=Math.max(high,light);
        }
        return +high.toFixed(1)-+low.toFixed(1);
      },png.toString('base64'));
      assert.ok(contrast>3,'截图缺少明暗变化 '+id);
    }
    assert.equal(fingerprints.size,20,'20 个场景应各有独立画面');
    checks.push('01–20 实际进入并渲染，船型、潜望状态及 20 幅非空画面通过；不保存截图。');
  } finally {await page.close();}
}


async function main() {
  assert.ok(process.argv.slice(2).every(arg=>arg==='--check'),'Usage: node tools/capture-scene-review.cjs [--check]');
  const server=await serveGame(await fs.readFile(qaGamePath()));
  let browser;
  try {
    browser=await launchBrowser();
    const context=await browser.newContext({viewport,deviceScaleFactor:1});
    context.setDefaultTimeout(30000);context.setDefaultNavigationTimeout(90000);
    const errors=[],checks=[];
    context.on('page',page=>{
      page.on('pageerror',error=>{
        const evidence={url:page.url(),message:error.message};
        console.error(evidence.url,evidence.message);
        errors.push(evidence);
      });
      page.on('console',msg=>{if(msg.type()==='error')errors.push({url:page.url(),message:msg.text()});});
    });
    await checkControls(context,server.url,checks);
    if(!process.argv.includes('--check')) await checkSceneFrames(context,server.url,checks);
    assert.deepEqual(errors,[]);
    console.log(checks.join('\n'));
  } finally {
    try {if(browser)await browser.close();} finally {await server.close();}
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
