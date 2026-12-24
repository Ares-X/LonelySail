/* Run with an installed Playwright and Chrome, like capture-scene-review.cjs.
   An optional HTML path lets a worktree test its own standalone game. */
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const {waitForVoyageFrame} = require('./game-ready.cjs');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const {launchBrowser} = require('./browser.cjs');
const {ensureUnderway}=require('./fleet-fixture.cjs');

const file = process.argv.slice(2).find(arg=>!arg.startsWith('--')) || qaGamePath();
const game = pathToFileURL(path.resolve(file));
const phase = page => page.evaluate(() => sailQA.Fishing.phase);

async function enter(page) {
  // The opening is one of seven live harbour passages; a storm opens with different canvas.
  await page.goto(game.href + '?test&seed=154');
  await ensureUnderway(page);
  await page.keyboard.down('s'); await advance(page, .7); await page.keyboard.up('s');
  const sailingArea = await page.evaluate(() => sailQA.Boat.area);
  assert.ok(sailingArea > 0 && sailingArea < 1);
  await page.locator('#fish-open').click();
  assert.equal(await phase(page), 'ready');
  assert.equal(await page.evaluate(() => sailQA.Boat.area), sailingArea, '开钓保留帆面');
  return sailingArea;
}

// Run the normal game simulation, stopping at the first observed phase change.
// Keyboard and touch enter through the same event listeners as a player's input.
async function advance(page, seconds, from) {
  return page.evaluate(({seconds, from}) => {
    for (let i = 0; i < Math.ceil(seconds * 30) && (!from || sailQA.Fishing.phase === from); i++) sailQA.step(1 / 30);
    return sailQA.Fishing.phase;
  }, {seconds, from});
}

async function checkFloatView(page) {
  await page.goto(game.href+'?test&seed=154');
  await ensureUnderway(page);
  await page.evaluate(()=>{
    const {Boat,Waves,vessel,HARBOURS,harbourWorks}=sailQA;
    const home=HARBOURS.find(p=>p.id==='home'), dock=harbourWorks.home;
    Object.assign(Boat,{x:home.x+dock.x-Waves.originX-10,z:home.z+dock.z-Waves.originZ+2,
      heading:Math.PI/2-vessel.attach['fishing.hand'].yaw,area:0,speed:0,u:0,v:0,yawRate:0});
    sailQA.warm(.8);
  });
  async function readFloat(short) {
    await page.keyboard.press('f');
    if (short) await page.locator('#fish-range').press('Home');
    await page.locator('#fish-action').click();
    await page.waitForFunction(()=>sailQA.Fishing.phase==='cast' && !sailQA.Fishing.pendingCast);
    assert.equal(await advance(page,2.6),'wait');
    return page.locator('#fish-message').textContent();
  }
  assert.match(await readFloat(false),/收竿.*挪船/,'浮漂在码头对面');
  await page.keyboard.press('f');
  assert.doesNotMatch(await readFloat(true),/挪船/,'短抛到码头近侧');
  await checkBoomClearance(page);
}

async function checkBoomClearance(page) {
  const [clear,under,back]=await page.evaluate(()=>{
    const {Boat,Cam,M4}=sailQA;
    const saved=Boat.boom;
    const eyes=[.46,-.46,.46].map(angle=>{
      Boat.boom=angle;
      Cam.first=true; Cam.update(0);
      return M4.xform(Boat.inv,Cam.pos);
    });
    Boat.boom=saved;Cam.first=true;Cam.update(0);
    return eyes;
  });
  assert.ok(under[1]<clear[1] && under[2]<clear[2],'帆桁转到持竿侧时，视点压低并后移');
  assert.deepEqual(back,clear,'帆桁转开后恢复原机位');
}

async function checkFishingDrift(page) {
  const cases = [
    {name:'wind with sails', sail:.8, wind:9, swell:.8},
    {name:'wind with sails furled', sail:0, wind:9, swell:.8},
    {name:'swell without wind', sail:0, wind:0, swell:1.2},
    {name:'flat water from rest', sail:0, wind:0, swell:0},
  ];
  const runs=[];
  for (const condition of cases) {
    await page.goto(game.href+'?test&scene=cloud-mirror&seed=154');
    await ensureUnderway(page);
    await page.evaluate(sail=>{
      Object.assign(sailQA.Boat,{area:sail,u:0,v:0,yawRate:0});
    },condition.sail);
    await page.locator('#fish-open').click();
    const reading=await page.evaluate(({wind,swell})=>{
      const {Boat,Weather,Waves}=sailQA;
      Waves.windAng=Boat.heading+Math.PI*.52;
      Waves.setSea(wind,swell,.5,0);
      const weather={...Weather.cur,wind};
      // Slack water: the tide would carry the boat along whatever the wind and the swell did.
      Boat.streamAcross=Boat.streamAhead=()=>0;
      const input={sail:0,sheet:0,steer:0,spill:false};
      const gust={k:1,dir:0};
      const initial={x:Boat.x,z:Boat.z,area:Boat.area};
      let excursion=0;
      for (let i=0;i<360;i++) {
        Waves.update(sailQA.S.t+i/30);
        sailQA.updateBoat(Boat,1/30,input,weather,gust);
        excursion=Math.max(excursion,Math.hypot(Boat.x-initial.x,Boat.z-initial.z));
      }
      return {area:initial.area,excursion,ground:Boat.ground};
    },condition);
    runs.push({...condition,...reading});
  }
  console.log('Fishing drift',JSON.stringify(runs));
  runs.forEach(run=>assert.equal(run.area,run.sail,run.name));
  assert.ok(runs.every(run=>run.ground===0),'all four samples must stay off the seabed');
  const [open,furled,swells,flat]=runs.map(run=>run.excursion);
  assert.ok(open>furled+.25 && furled>.15 && swells>.02 && flat<.02,
    'wind, rig and swell move a free fishing boat without making flat water drift');

  await page.goto(game.href+'?test&scene=cloud-mirror&seed=154');
  await ensureUnderway(page);
  await page.evaluate(()=>{ sailQA.Boat.u=.8; sailQA.Boat.area=.4; });
  await page.locator('#fish-open').click();
  async function toss() {
    await page.locator('#fish-action').click();
    await page.waitForFunction(()=>sailQA.Fishing.phase==='cast');
    assert.equal(await advance(page,4,'cast'),'wait');
  }
  await toss();
  const motion=await page.evaluate(()=>{
    const {Boat,Fishing,FishingRodMotion,Weather,Waves}=sailQA;
    const sample=()=>{
      const [x,,z]=FishingRodMotion.waterPoint();
      return {hull:[Weather.absX(),Weather.absZ()],hook:[Fishing.target.x,Fishing.target.z],
        float:[x+Waves.originX,z+Waves.originZ],area:Boat.area};
    };
    const before=sample();
    for(let i=0;i<24;i++) sailQA.step(1/30);
    const after=sample();
    const delta=name=>Math.hypot(...after[name].map((value,i)=>value-before[name][i]));
    return {hull:delta('hull'),hook:delta('hook'),float:delta('float'),area:after.area};
  });
  console.log('Fishing float',JSON.stringify(motion));
  assert.equal(motion.area,.4);
  assert.ok(motion.hull>.25 && motion.hook<.055 && motion.float<.12,'the cast stays in the water as the hull moves');
  assert.equal(await page.evaluate(() => sailQA.Fishing.take), null, '尚无鱼试饵');
  const readBait = () => page.evaluate(() => ({...sailQA.Ledger.state.fishMarket.bait}));
  const beforeLift = await readBait();
  await page.locator('#fish-action').click();
  assert.equal(await phase(page),'ready','一次提竿收回未试饵浮漂，直接备竿');
  assert.equal(await page.evaluate(() => sailQA.Fishing.target), null, '回备竿时已清除原钓组');
  assert.deepEqual(await readBait(), beforeLift, '收回不续抛，也不改变原饵账');
  await page.locator('#fish-kit').click();
  await page.locator('#fish-bait').selectOption('worm');
  await page.locator('#fish-kit-done').click();
  assert.equal(await page.evaluate(() => sailQA.Fishing.baitId), 'worm');
  assert.ok(beforeLift.worm > 0, '须有一份真沙蚕用于下一次抛竿');
  await toss();
  assert.deepEqual(await readBait(), {...beforeLift, worm:beforeLift.worm-1}, '下一次实际投沙蚕只扣这一份');
  await page.keyboard.press('Escape');
  assert.equal(await phase(page),'off');
}

// Estimate aim from the position of a visible group. The HUD no longer
// identifies it or supplies the correct turn and throw distance.
async function aimAtSchool(page,id) {
  const sign=await page.evaluate(id=>{
    const {Fishing:f,FishingStation:t,angWrap}=sailQA;
    const origin=t.origin;
    for (const s of f.shoals) {
      if (id && s.schoolId!==id) continue;
      const x=s.x-origin.x, z=s.z-origin.z, distance=Math.hypot(x,z);
      const bearing=Math.atan2(x,z);
      if (Math.abs(angWrap(bearing-t.bearing-t.aim))>1.08 || distance>f.rod.range+s.radius) continue;
      // Land just inside the near edge, as the rail hint advises. A splash in
      // the middle scatters the shoal.
      const edge=Math.max(5,distance-.95*s.radius);
      return {id:s.schoolId,range:Math.round(edge),steps:Math.round(angWrap(bearing-t.bearing)*24/Math.PI)};
    }
  },id);
  if (!sign) return null;
  const slider=page.locator('#fish-range');
  await slider.press('Home');
  for (let i=5;i<sign.range;i++) await slider.press('ArrowRight');
  for (let i=0;i<Math.abs(sign.steps);i++) await page.locator(sign.steps>0?'#fish-left':'#fish-right').click();
  return sign;
}

async function cast(page, method) {
  assert.equal(await phase(page), 'ready');
  await page.locator('#fish-kit').click();
  await page.locator('#fish-method-' + method).click();
  const rod = method === 'float' ? 'shore' : 'spinning';
  const bait = method === 'float' ? 'worm' : 'minnow';
  await page.locator('#fish-rod').selectOption(rod);
  await page.locator('#fish-bait').selectOption(bait);
  assert.deepEqual(await page.evaluate(() => [sailQA.Fishing.rodId, sailQA.Fishing.baitId, sailQA.Fishing.bait.method]), [rod, bait, method]);
  await page.locator('#fish-book-close').click();
  const slider = page.locator('#fish-range');
  const range = await page.evaluate(() => {
    const {x, z} = sailQA.FishingStation.origin;
    const distance = Math.hypot(sailQA.Fishing.school.x - x, sailQA.Fishing.school.z - z);
    return Math.max(6, Math.min(sailQA.Fishing.rod.range - 1, Math.round(distance)));
  });
  await slider.press('End');
  const max = Number(await slider.inputValue());
  assert.ok(range < max);
  for (let i = max; i > range; i--) await slider.press('ArrowLeft');
  await page.locator('#fish-action').focus();
  await page.keyboard.press('ArrowDown');
  assert.equal(Number(await slider.inputValue()), range - 1);
  await page.keyboard.press('ArrowUp');
  assert.equal(Number(await slider.inputValue()), range);
  for (let i = 0; i < 12; i++) {
    const offset = await page.evaluate(() => {
      const {x, z} = sailQA.FishingStation.origin;
      const bearing = Math.atan2(sailQA.Fishing.school.x - x, sailQA.Fishing.school.z - z);
      return sailQA.angWrap(bearing - sailQA.FishingStation.bearing);
    });
    if (Math.abs(offset) < .1) break;
    await page.locator(offset > 0 ? '#fish-left' : '#fish-right').click();
  }
  await page.keyboard.press('Space');
  await page.waitForFunction(() => sailQA.Fishing.phase === 'cast');
  assert.equal(await advance(page, 4, 'cast'), method === 'float' ? 'wait' : 'retrieve');
  const carried = await page.evaluate(() => Math.hypot(sailQA.Fishing.target.x - sailQA.Fishing.castFrom.x, sailQA.Fishing.target.z - sailQA.Fishing.castFrom.z));
  assert.ok(Math.abs(carried - range) < .02, '钩饵落在选定的抛距');
}

async function findBite(page, method) {
  if (method === 'float') {
    assert.equal(await advance(page, 35, 'wait'), 'bite', '浮漂给出咬钩信号');
    return;
  }
  for (let i = 0; i < 35 && await phase(page) === 'retrieve'; i++) {
    await page.keyboard.down('Space');
    if (await advance(page, .9, 'retrieve')==='bite') break;
    await page.keyboard.up('Space');
    await advance(page, .35, 'retrieve');
  }
  assert.equal(await phase(page), 'bite', '收停拟饵引来追咬');
}

async function land(page,frame) {
  if (await page.evaluate(()=>sailQA.Fishing.held)) await page.keyboard.up('Space');
  else await page.keyboard.press('Space');
  assert.equal(await phase(page), 'fight');
  await checkBoomClearance(page);
  let reeling = false;
  for (let i = 0; i < 360 && await phase(page) === 'fight'; i++) {
    const {tension, canLand} = await page.evaluate(() => ({tension:sailQA.Fishing.tension, canLand:sailQA.Fishing.canLand && !Number.isFinite(sailQA.Fishing.rail.netAge)}));
    if (canLand) await page.keyboard.press('n');
    if (!reeling && tension < .46) { await page.keyboard.down('Space'); reeling = true; }
    if (reeling && tension > .72) { await page.keyboard.up('Space'); reeling = false; }
    await advance(page, .25, 'fight');
    if (frame) await frame();
  }
  if (reeling) await page.keyboard.up('Space');
  assert.equal(await phase(page), 'landed', await page.evaluate(() => sailQA.Fishing.message));
  const caught = await page.evaluate(() => ({
    id: sailQA.Fishing.catchFish.species.id, name: sailQA.Fishing.catchFish.species.name,
    length: sailQA.Fishing.catchFish.length, weight: sailQA.Fishing.catchFish.weight,
    count: sailQA.Fishing.records[sailQA.Fishing.catchFish.species.id]?.count
  }));
  assert.ok(caught.length > 0 && caught.weight > 0 && caught.count >= 1);
  return caught;
}

async function checkFrame(page) {
  const state = await page.evaluate(() => {
    sailQA.render();
    return [sailQA.runtimeHalted, document.querySelector('#err').textContent.trim()];
  });
  assert.deepEqual(state, [false, '']);
}

async function checkLurePresentations(page) {
  await page.evaluate(() => {
    sailQA.Weather.hour=12; sailQA.Weather.paused=true; sailQA.Weather.init(sailQA.OVR.find(w=>w.name==='无风')); sailQA.Fishing.findSchool();
  });
  await page.locator('#fish-kit').click(); await page.locator('#fish-method-lure').click();
  await page.locator('#fish-bait').selectOption('spoon'); await page.locator('#fish-kit-done').click();
  const favorites={swim:'rainbow-runner',pause:'redtail-scad',twitch:'flying-fish'};
  for (const [style,favorite] of Object.entries(favorites)) {
    await page.locator('#fish-action').click(); assert.equal(await advance(page,4,'cast'),'retrieve');
    // Delay the first encounter until the player has established each presentation.
    await page.evaluate(()=>{sailQA.Fishing.threshold=50;});
    await page.keyboard.down('Space'); await advance(page,.8,'retrieve');
    if (style!=='swim') {
      await page.keyboard.up('Space'); await advance(page,.3,'retrieve');
      if (style==='twitch') { await page.keyboard.down('Space'); await advance(page,.2,'retrieve'); }
    }
    const result=await page.evaluate(() => {
      const ratios={}, original=sailQA.Fishing.biteWeight, motion=sailQA.Fishing.retrieveMotion;
      sailQA.Fishing.biteWeight=function(f,ground,c,school,near,edge,action) {
        const actual=original.call(this,f,ground,c,school,near,edge,action);
        if (action) ratios[f.id]=actual/original.call(this,f,ground,c,school,near,edge);
        return actual;
      };
      // Start the encounter on this cast. The same fish must physically intercept the lure.
      try { sailQA.Fishing.threshold=sailQA.Fishing.interest+.0001; sailQA.step(1/30); } finally { sailQA.Fishing.biteWeight=original; }
      const sailfish=sailQA.Fishing.species.find(f=>f.id==='sailfish');
      const weight=(ground,period,weather,bait)=>original.call({baitId:bait},sailfish,ground,{period,weather,waterC:sailQA.fishingConditions().waterC},null,0,0,motion);
      const windows=[weight('flying-fish','day','wind','feather'),weight('coast','day','wind','feather'),
        weight('flying-fish','night','wind','feather'),weight('flying-fish','day','clear','feather'),weight('flying-fish','day','wind','spoon')];
      const follow=sailQA.Fishing.pursuit, silent=!sailQA.Fishing.takeCue();
      for(let i=0;i<180 && !sailQA.Fishing.takeCue() && sailQA.Fishing.phase==='retrieve';i++) sailQA.step(1/30);
      const touch=sailQA.Fishing.takeCue();
      for(let i=0;i<100 && sailQA.Fishing.phase==='retrieve';i++) sailQA.step(1/30);
      return {motion,ratios,windows,silent,same:follow?.take.species===sailQA.Fishing.catchFish?.species,touch,phase:sailQA.Fishing.phase};
    });
    assert.equal(result.motion,style); assert.ok(result.silent && result.same,'同一尾鱼从跟饵游至真实接触');
    assert.equal(result.touch?.ready,false); assert.equal(result.phase,'bite');
    for (const id of Object.values(favorites)) {
      assert.ok(id===favorite ? result.ratios[id]>1 : result.ratios[id]===1,style+' · '+id);
    }
    assert.ok(result.windows[0]>0 && result.windows.slice(1).every(weight=>weight===0),'手法保留稀有鱼的海域、时段、天气和饵料限制');
    assert.equal(await advance(page,.2,'bite'),'bite','咬钩仍须玩家扬竿');
    if (style==='twitch') await page.evaluate(()=>window.dispatchEvent(new Event('blur')));
    await page.keyboard.up('Space');
    assert.equal(await phase(page),style==='swim'?'fight':'bite','匀收时松键扬竿，失焦和停饵时的松键不刺鱼');
    await page.keyboard.press('Escape'); await page.locator('#fish-open').click();
  }
}

async function checkRetrieveGears(page) {
  await page.goto(game.href+'?test&scene=flying-fish');
  await waitForVoyageFrame(page);
  await page.locator('#fish-open').click();
  await page.locator('#fish-kit').click(); await page.locator('#fish-method-lure').click();
  await page.locator('#fish-bait').selectOption('jig'); await page.locator('#fish-kit-done').click();
  await page.keyboard.press('Space');
  assert.equal(await advance(page,4,'cast'),'retrieve');
  // Keep this single lure in the water long enough to compare both gears.
  await page.evaluate(()=>{sailQA.Fishing.threshold=100});
  const read=()=>page.evaluate(()=>({x:sailQA.Fishing.target.x,z:sailQA.Fishing.target.z,depth:sailQA.Fishing.lureDepth,
    motion:sailQA.Fishing.retrieveMotion,held:sailQA.Fishing.held,winding:sailQA.Fishing.winding,phase:sailQA.Fishing.phase}));
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
  await advance(page,3,'retrieve');
  const sunk=await read();
  assert.ok(sunk.depth>1,'铁板停放可以沉过一米');
  await page.keyboard.press('j'); await advance(page,.13,'retrieve');
  const flick=await read();
  assert.equal(flick.motion,'twitch');
  assert.ok(!flick.held && flick.winding===0 && flick.depth<sunk.depth-.1 && distance(sunk,flick)>.12,
    '一次抽竿用竿梢牵起拟饵，线轮保持静止');
  await advance(page,.65,'retrieve');
  assert.ok((await read()).depth>flick.depth+.10,'还竿后铁板恢复下沉');
  await page.keyboard.press('ArrowLeft');
  assert.match(await page.locator('#fish-speed').innerText(),/慢/);
  await page.keyboard.down('Space'); await advance(page,.45,'retrieve');
  const slowStart=await read(); await advance(page,.35,'retrieve'); const slowEnd=await read();
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight');
  await advance(page,.45,'retrieve');
  const fastStart=await read(); await advance(page,.35,'retrieve'); const fastEnd=await read();
  await page.keyboard.up('Space');
  assert.equal(fastEnd.phase,'retrieve');
  assert.ok(distance(fastStart,fastEnd)>distance(slowStart,slowEnd)*1.9,'快档的实际收饵距离应随轮速增大');
  await page.locator('#fish-speed').click(); assert.match(await page.locator('#fish-speed').innerText(),/慢/);
  await page.locator('#fish-twitch').click(); await advance(page,.12,'retrieve');
  assert.equal((await read()).motion,'twitch','独立按钮也可在停收时短抽');
  await advance(page,.55,'retrieve');
  await page.mouse.move(450,250); await page.mouse.down();
  await page.mouse.move(450,204,{steps:6}); await advance(page,.14,'retrieve');
  assert.equal((await read()).motion,'twitch','水面向上划动可以直接抽竿');
  await advance(page,.6,'retrieve');
  await page.mouse.move(450,160,{steps:4}); await advance(page,.12,'retrieve');
  assert.notEqual((await read()).motion,'twitch','一次向上行程只抽一次');
  await page.mouse.move(450,195,{steps:4}); await page.mouse.move(450,153,{steps:4});
  await advance(page,.14,'retrieve'); await page.mouse.up();
  assert.equal((await read()).motion,'twitch','落回再挑起可以连续做第二次抽竿');
}

async function checkTouchStrike(page) {
  await page.goto(game.href+'?test&scene=flying-fish');
  await waitForVoyageFrame(page);
  await page.locator('#fish-open').tap();
  await page.evaluate(()=>{sailQA.Weather.hour=12; sailQA.Weather.paused=true; sailQA.Weather.init(sailQA.OVR.find(w=>w.name==='无风')); sailQA.Fishing.findSchool();});
  await page.locator('#fish-kit').tap(); await page.locator('#fish-method-lure').tap();
  await page.locator('#fish-bait').selectOption('spoon'); await page.locator('#fish-kit-done').tap();
  const action=page.locator('#fish-action'), cdp=await page.context().newCDPSession(page);
  await action.tap(); assert.equal(await advance(page,4,'cast'),'retrieve');
  await page.locator('#fish-speed').tap();
  await page.locator('#fish-speed').tap(); // Slow retrieve leaves room for another chase.
  const generic=await page.locator('#fish-verb').innerText();
  assert.equal(generic,'按住收饵');
  for (const ending of ['touchCancel','touchEnd']) {
    const r=await action.boundingBox();
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:r.x+r.width/2,y:r.y+r.height/2}]});
    assert.equal(await advance(page,25,'retrieve'),'bite');
    assert.equal(await page.locator('#fish-verb').innerText(),generic,'等待与真口使用同一提示，按钮仍可操作');
    await cdp.send('Input.dispatchTouchEvent',{type:ending,touchPoints:[]});
    assert.equal(await phase(page),ending==='touchEnd'?'fight':'bite','只有主动松指才扬竿');
    if (ending==='touchCancel') {
      assert.equal(await page.locator('#fish-verb').innerText(),generic,'触摸取消不亮提示，真实咬钩仍在');
      assert.equal(await advance(page,3,'bite'),'retrieve');
      assert.equal(await page.evaluate(()=>sailQA.Fishing.catchFish),null,'鱼吐饵后继续这一竿');
    }
  }
}

// A real cast and net first: a synthetic landed phase cannot reveal a broken return to the helm.
async function checkCatchInspection(page) {
  await enter(page); await cast(page,'float'); await findBite(page,'float'); await land(page);
  await advance(page,2.7); // past the automatic glance
  const read=()=>page.evaluate(()=>{
    const {Fishing:f,Cam,render}=sailQA, fish=f.catchFish;
    return {id:fish.species.id,seed:fish.visualSeed,receipt:fish.voyageReceipt,count:f.records[fish.species.id].count,
      fov:Cam.fov,presented:render(),alongside:f.alongside(fish)};
  });
  const {fov:wide,...before}=await read();
  assert.ok(before.presented && !before.alongside);
  const view=page.locator('#fish-view');
  await view.click(); assert.equal(await view.getAttribute('aria-pressed'),'true');
  const {fov:close,...after}=await read();
  assert.deepEqual(after,before); assert.ok(close<wide);
  await page.keyboard.press('c'); assert.equal(await view.getAttribute('aria-pressed'),'false');
  await view.click(); await page.keyboard.press('Escape'); assert.equal(await phase(page),'off');
  const rudder=await page.evaluate(()=>sailQA.Boat.rudder);
  await page.keyboard.down('a'); await advance(page,.7); await page.keyboard.up('a');
  assert.ok(await page.evaluate(start=>sailQA.Boat.rudder>start+.05,rudder));
  await page.locator('#fish-open').click({timeout:12000}); // ordinary click, never force or dispatch
  assert.equal(await phase(page),'ready');
  assert.deepEqual(await page.evaluate(()=>[sailQA.FishingStation.catchView,sailQA.render()]),[false,true]);
  console.log('Catch inspection: same landed fish and ledger, returned to helm and reopened fishing.');
}

async function main() {
  const inspection=process.argv.includes('--catch-inspection');
  const browser = await launchBrowser(inspection?{args:[...(process.platform==='darwin'?['--use-angle=metal']:[]),'--mute-audio']}:undefined);
  try {
    const errors = [];
    if(inspection) {
      const page=await browser.newPage({viewport:{width:800,height:600}});
      page.on('pageerror',e=>errors.push(e.message));
      await checkCatchInspection(page); assert.deepEqual(errors,[]); return;
    }
    const desktop = await browser.newContext({viewport: {width: 1000, height: 680}});
    const page = await desktop.newPage();
    page.on('pageerror', e => errors.push(e.message));
    const view=await browser.newPage();
    // The drift scene saves its offshore position on pagehide. Do not
    // restore it into the two harbour tabs that share the catch ledger.
    try { await checkFloatView(view); await checkFishingDrift(view); } finally { await view.close(); }
    await page.goto(game.href+'?seed=154');
    await page.locator('#launch').click();
    await page.locator('#fish-open').click();
    await page.locator('#fish-action').click();
    await page.waitForFunction(() => sailQA.Fishing.phase === 'wait');
    await page.keyboard.press('Escape');
    assert.equal(await phase(page), 'off');
    const sailingArea = await enter(page);
    // Voyage links open another tab. Both lines are rigged before either catch is booked.
    const second = await desktop.newPage();
    second.on('pageerror', e => errors.push(e.message));
    await enter(second);
    const catches = [];
    for (const [angler, method] of [[second, 'float'], [page, 'lure']]) {
      await cast(angler, method);
      await findBite(angler, method);
      catches.push(await land(angler));
      await checkFrame(angler);
      assert.equal(await phase(angler),'landed','鱼获停在手上，不自动抛竿');
      await angler.locator('#fish-action').click();
      assert.equal(await phase(angler), 'ready');
    }
    await second.locator('#fish-journal').click();
    assert.equal(await second.evaluate(() => Object.values(sailQA.Fishing.records).reduce((sum, r) => sum + r.count, 0)), 2,
      '打开另一航程的鱼获手记也能看到两边的新鱼获');
    await second.close();
    await page.locator('#fish-range').press('Home');
    assert.equal(await page.locator('#fish-range').inputValue(), '5');
    await page.locator('#fish-kit').click();
    await page.locator('#fish-rod').selectOption('boat');
    await page.evaluate(()=>sailQA.byId('fish-book-close').addEventListener('click',()=>sailQA.byId('fish-range').focus(),{once:true}));
    await page.locator('#fish-book-close').click();
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    assert.equal(await page.evaluate(()=>document.activeElement.id),'fish-range','合上钓具后可立即用键盘调抛距');
    assert.equal(await page.evaluate(() => sailQA.Fishing.castRange), 5, '切到短竿后仍满足最低抛距');
    await cast(page, 'float');
    await findBite(page, 'float');
    assert.equal(await advance(page, 8, 'bite'), 'lost', '错过鱼口后脱钩');
    const before = await page.evaluate(() => sailQA.Fishing.records);
    assert.equal(Object.values(before).reduce((sum, rec) => sum + rec.count, 0), 2);

    await page.keyboard.press('Escape');
    assert.equal(await phase(page), 'off');
    assert.equal(await page.evaluate(() => sailQA.Boat.area), sailingArea, '收竿后帆面保持原位');
    const rudder = await page.evaluate(() => sailQA.Boat.rudder);
    await page.keyboard.down('a'); await advance(page, .7); await page.keyboard.up('a');
    assert.ok(await page.evaluate(r => sailQA.Boat.rudder > r + .05, rudder), '收竿后可重新掌舵');

    await enter(page);
    await page.locator('#fish-journal').click();
    assert.deepEqual(await page.evaluate(() => sailQA.Fishing.records), before);
    for (const fish of catches) {
      const entry = page.locator('#fish-records .fish-caught[data-species="' + fish.id + '"]');
      assert.ok((await entry.innerText()).includes(fish.name), fish.name + ' 已记为钓获');
    }
    const waters = await page.evaluate(() => sailQA.SeaRegions.places.map(sea => sea.id));
    await page.locator('#fish-waters').selectOption('polar-drift');
    assert.ok(await page.locator('[data-species="pacific-halibut"]').isVisible(), '寒流手记列出当地大比目鱼');
    assert.equal(await page.locator('[data-species="black-marlin"]').count(), 0, '长屿水道的黑枪鱼不列入寒流手记');
    // The southern ice edge has resident forage but no hunters.
    const forageOnly={'south-polar-drift':'bald-notothen'};
    // Scene 13 straddles the coast and offshore grounds. Scene 11 starts on the open tide line.
    for (const [scene,region] of [...waters.map(id => [id,id]), ['fishing-ledge','coast'], ['11','offshore']]) {
      await page.goto(game.href + '?test&seed=317&scene=' + scene);
      await page.waitForFunction(()=>window.sailQA?.rendererReady && sailQA.VoyageSurvival.loaded);
      // Sail until a resident predator is visible. Opening the rod in
      // featureless water no longer produces one on demand.
      if (!forageOnly[region]) await page.evaluate(()=>{
        for (let i=0;i<60*24 && !sailQA.Fishing.shoals.some(s=>s.predator);i++) sailQA.step(1/24);
      });
      await page.locator('#fish-open').click();
      const spot = await page.evaluate(() => {
        const id = sailQA.Fishing.location().id;
        return {id, species:sailQA.Fishing.shoals.map(s=>s.species.id), weights: sailQA.Fishing.shoals.map(s => s.species.grounds[id]),
          hunter: sailQA.Fishing.shoals.find(s => s.predator)?.predator.grounds[id]};
      });
      assert.equal(spot.id, region);
      assert.ok(spot.weights.length > 0 && spot.weights.every(w => w > 0), region + ' 有适应该海域的鱼群');
      if (forageOnly[region]) {
        assert.ok(spot.species.every(id=>id===forageOnly[region]),region+' 的鱼群为本地饵鱼');
        assert.equal(spot.hunter,undefined,region+' 没有随群掠食鱼');
      } else assert.ok(spot.hunter > 0, region + ' 的鱼群外缘有当地掠食鱼');
      if (region==='flying-fish') await checkLurePresentations(page);
    }
    await checkRetrieveGears(page);
    await desktop.close();

    const mobile = await browser.newPage({viewport: {width: 390, height: 844}, hasTouch: true, isMobile: true});
    mobile.on('pageerror', e => errors.push(e.message));
    await mobile.goto(game.href + '?test&seed=154');
    await mobile.locator('#launch').tap(); await mobile.locator('#fish-open').tap();
    assert.ok(await aimAtSchool(mobile),'先把落点调到船边鱼群');
    await mobile.locator('#fish-action').tap();
    await mobile.waitForFunction(() => sailQA.Fishing.phase === 'cast');
    assert.equal(await advance(mobile, 4, 'cast'), 'wait');
    await findBite(mobile, 'float');
    await mobile.locator('#fish-action').tap();
    assert.equal(await phase(mobile), 'fight', '放开屏幕后可再次触控扬竿');
    // Keep one thumb on the reel while the other brings the rod to port.
    const touch=await mobile.context().newCDPSession(mobile);
    const midpoint=async(id,index)=>{
      const b=await mobile.locator(id).boundingBox();
      return {x:b.x+b.width/2,y:b.y+b.height/2,id:index};
    };
    const spool=await midpoint('#fish-action',1), left=await midpoint('#fish-left',2);
    await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[spool]});
    await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[spool,left]});
    await advance(mobile,.38);
    assert.ok(await mobile.evaluate(()=>sailQA.Fishing.held && sailQA.Fishing.sidePressure<-.60),'收线和侧牵可同时双指操作');
    await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await mobile.locator('#fish-left').tap();
    assert.ok(await mobile.evaluate(()=>!sailQA.Fishing.held && sailQA.Fishing.sideTarget===0),'同侧再点一次收回竿身');
    await checkTouchStrike(mobile); await checkFrame(mobile);
    assert.deepEqual(errors, []);
    console.log('浮钓与路亚均已上鱼，浮钓错过咬口会空钩，路亚吐饵后仍可继续收线，重开游戏保留鱼获。收竿掌舵和手机触控抛竿、扬竿通过。');
  } finally { await browser.close(); }
}

module.exports = {aimAtSchool, cast, findBite, land};
if (require.main === module) main().catch(e => { console.error(e); process.exitCode = 1; });
