/* One bluefin at the tide line, start to finish: birds, the chase, the fight under sail, the tow home and the sale. */
'use strict';
const assert = require('node:assert/strict');
const {pathToFileURL} = require('node:url');
const {qaGamePath} = require('./qa-build.cjs');
const {runBrowserSmoke} = require('./browser.cjs');

const DT = 1/24;

async function findParty(page) {
  return page.evaluate(({dt}) => {
    const q=sailQA, line=q.Chart.places.find(place=>place.id==='tide-line');
    q.Weather.hour=9; q.Weather.paused=true; q.Weather.init(q.OVR[0]);
    q.Waves.originX=line.x; q.Waves.originZ=line.z+90;
    Object.assign(q.Boat,{x:0,z:0,u:0,v:0,heading:Math.PI,yawRate:0,area:0});
    q.warm(1);
    let leaps=0, leaping=false;
    for (let t=0;t<40;t+=dt) {
      q.step(dt);
      if (q.Schools.leap && !leaping) leaps++;
      leaping=!!q.Schools.leap;
    }
    const party=q.Schools.list.find(school=>school.party);
    return party && {hunter:party.predator?.id,leaps,
      birds:q.Birds.list.filter(bird=>bird.school===party && Math.hypot(bird.p[0]-party.x,bird.p[2]-party.z)<60).length};
  },{dt:DT});
}

// A new player still has shrimp on the hook. The panel names the fish and offers a bait it takes.
async function swapBait(page) {
  await page.evaluate(()=>{ Object.assign(sailQA.Fishing,{method:'float',baitId:'shrimp',rodId:'shore'}); sailQA.FishingHUD.update(1); });
  const said=await page.locator('#fish-message').innerText();
  assert.ok(said.includes('蓝鳍') && said.includes('南极虾'),'鸟群旁说明这种饵不对：'+said);
  await page.locator('#fish-use-lure').click();
  await page.evaluate(()=>sailQA.FishingHUD.update(1));
  assert.equal(await page.evaluate(()=>sailQA.Fishing.baitId),'jig','一键换上蓝鳍会吃的饵');
  assert.equal(await page.locator('#fish-use-lure').isVisible(),false,'换对了就不再提示');
}

// Lie thirteen metres off with the party on the working side.
async function castAtParty(page, seed, asked) {
  await page.evaluate(({dt,seed}) => {
    const q=sailQA, party=q.Schools.list.find(school=>school.party), heading=2.2, beam=heading+Math.PI/2;
    Math.random=q.mulberry32(seed*71);
    Object.assign(q.Boat,{x:party.x-13*Math.sin(beam),z:party.z-13*Math.cos(beam),heading,u:0,v:0,yawRate:0,area:0});
    q.step(dt);
  },{dt:DT,seed});
  if (await page.evaluate(()=>sailQA.Fishing.phase==='off')) await page.locator('#fish-open').click();
  if (asked) await swapBait(page);
  await page.evaluate(() => {
    const f=sailQA.Fishing, station=sailQA.FishingStation, party=f.shoals.find(shoal=>shoal.source?.party);
    f.method='lure'; f.baitId='jig'; f.rodId='spinning';
    const dx=party.x-station.origin.x, dz=party.z-station.origin.z;
    station.aim=sailQA.angWrap(Math.atan2(dx,dz)-station.bearing);
    f.setRange(Math.max(6,Math.round(Math.hypot(dx,dz)-3)));
  });
  await page.locator('#fish-action').click();
  await page.waitForFunction(()=>['cast','retrieve'].includes(sailQA.Fishing.phase));
}

// `lively` twitches and pauses. A dead steady wind never changes the lure's pace.
async function retrieve(page, lively) {
  return page.evaluate(({dt,lively}) => {
    const q=sailQA, f=q.Fishing;
    let watched=0, below=true, turned=false;
    for (let t=0;t<60 && ['cast','retrieve'].includes(f.phase);t+=dt) {
      if (f.phase==='retrieve') {
        const reel=!lively || f.age%3.2<2.3;
        if (reel!==f.held) f[reel?'actionDown':'actionUp']();
        if (!reel && f.canTwitch && f.jerkAge>.8 && !f.take) f.twitch();
      }
      const p=f.pursuit;
      if (p?.take.species.id==='bluefin') {
        watched+=dt;
        if (p.away) turned=true;
        else if (watched<.6 && p.y>-.3) below=false;
      }
      q.step(dt);
    }
    return {phase:f.phase,fish:f.catchFish?.species.id,watched,below,turned};
  },{dt:DT,lively});
}

// Ease the drag on a run, lean against it, and sail after the fish when it takes line.
async function fight(page) {
  return page.evaluate(({dt}) => {
    const q=sailQA, f=q.Fishing, held={}, seen=[];
    const key=(code,down)=>{
      if (!!held[code]===down) return;
      held[code]=down;
      window.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code,key:code==='Space'?' ':code,bubbles:true,cancelable:true}));
    };
    if (f.held) f.actionUp();
    f.setHook();
    f.lineAssist=false;
    let chased=0, metres=0, sprayed=false;
    for (let t=0;t<420 && f.phase==='fight';t+=dt) {
      seen.push({tension:f.tension,burst:f.burst,side:f.fightCue()?.side||0,line:f.lineOut,rub:f.keelRub,limit:f.breakingLoad});
      const s=seen.length>6 ? seen.shift() : seen[0], cap=Math.min(.62,s.limit-.16);
      if (f.landingCue) f.tryLand();
      if (s.tension>cap) key('Space',false); else if (s.tension<cap-.2) key('Space',true);
      if (!f.rail) f.dragIndex=s.burst>.35?0:s.tension<.4?2:1;
      f.sideTarget=-s.side;
      key('KeyW',(s.burst>.3 && s.line>22) || s.rub>.1);
      key('KeyS',s.line<14 && s.rub<.1 && q.Boat.area>.05);
      q.step(dt);
      if (q.Boat.area>.05) { chased+=dt; metres+=Math.hypot(q.Boat.u,q.Boat.v)*dt; }
    }
    for (const code of Object.keys(held)) key(code,false);
    f.sideTarget=0;
    const wear=f.lineWear;
    for (let i=0;i<48;i++) q.step(dt);
    q.FishingHUD.update(1);
    return {phase:f.phase,plan:f.keepPlan,kg:f.catchFish?.weight,chased,metres,wear,why:f.message};
  },{dt:DT});
}

const hold = page => page.evaluate(() => {
  const {fishMarket,coins}=sailQA.Ledger.state;
  return {lot:fishMarket.hold.bluefin,lashed:fishMarket.lashed,coins,towing:!!sailQA.Boat.lashed,aboard:sailQA.FishMarket.holdKg(fishMarket)};
});

runBrowserSmoke(async browser => {
  const errors=[], page=await browser.newPage({viewport:{width:1100,height:720}});
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto(pathToFileURL(qaGamePath()).href+'?test&scene=flying-fish');
  await page.waitForFunction(()=>window.sailQA);

  let landed, lively;
  for (let seed=1;seed<=8 && !landed;seed++) {
    const party=await findParty(page);
    if (seed===1) {
      assert.equal(party?.hunter,'bluefin','晴天上午，潮线上有蓝鳍围着饵鱼');
      assert.ok(party.birds>=12 && party.leaps>=2,'鸟群聚在鱼上方，蓝鳍不时跃出：'+JSON.stringify(party));
    }
    if (!party) continue;
    await castAtParty(page,seed,seed===1);
    const chase=await retrieve(page,true);
    if (chase.phase==='bite' && chase.fish==='bluefin') {
      lively=chase;
      const result=await fight(page);
      console.log(JSON.stringify({seed,chase,result}));
      // The odd small one can be hoisted. The tow needs a fish too heavy for the sloop.
      if (result.phase==='landed' && result.plan==='lash') landed=result;
    }
    if (!landed) await page.evaluate(()=>{ sailQA.Fishing.exit(); sailQA.Schools.list.length=0; sailQA.Schools.partyRest?.clear(); });
  }
  assert.ok(lively?.watched>1.5,'咬钩前看得见蓝鳍跟着饵：'+JSON.stringify(lively));
  assert.ok(lively.below,'它从饵的下方跟上来');
  assert.ok(landed,'会松线也会开船追的人能搏下一条蓝鳍');
  assert.ok(landed.chased>5 && landed.metres>10,'搏鱼时按 W 船会追过去：'+JSON.stringify(landed));
  assert.ok(landed.wear>0,'重负荷会磨线');

  assert.equal(landed.plan,'lash','白鹭吊不动这么大的鱼');
  await page.waitForFunction(()=>!document.getElementById('fish-release').hidden);
  await page.keyboard.press('Space');
  await page.waitForFunction(()=>sailQA.Ledger.state.fishMarket.lashed);
  await page.keyboard.press('f');
  await page.evaluate(({dt})=>{ sailQA.step(dt); sailQA.render(); },{dt:DT});
  const tow=await hold(page);
  assert.equal(tow.lot.count,1); assert.ok(tow.towing,'鱼绑在船舷跟着走');
  assert.equal(tow.aboard,0,'绑在水里的鱼不占鱼舱');
  assert.ok(Math.abs(tow.lashed.kg-landed.kg)<1e-9);

  // The tow and its fish survive leaving the game.
  await page.reload();
  await page.waitForFunction(()=>window.sailQA);
  await page.evaluate(async({dt})=>{ await sailQA.Ledger.ready; sailQA.step(dt); },{dt:DT});
  assert.ok((await hold(page)).towing,'重开后鱼还在船舷');

  await page.evaluate(({dt})=>{
    const q=sailQA, port=q.HARBOURS.find(harbour=>harbour.id==='home');
    if (q.Fishing.phase!=='off') q.Fishing.exit();
    q.Waves.originX=port.x; q.Waves.originZ=port.z; Object.assign(q.Boat,{x:0,z:0,u:0,v:0,area:0});
    q.step(dt);
  },{dt:DT});
  await page.locator('#port-open').click();
  await page.locator('[data-office="fishhold"]').click();
  const before=await hold(page);
  await page.locator('#market-sell-bluefin').click();
  await page.waitForFunction(()=>!sailQA.Ledger.state.fishMarket.hold.bluefin);
  await page.keyboard.press('Escape');
  await page.waitForFunction(()=>!document.getElementById('port-office').open);
  await page.evaluate(({dt})=>sailQA.step(dt),{dt:DT});
  const sold=await hold(page);
  assert.ok(sold.coins-before.coins>=80,'一条大鱼卖得出价：'+(sold.coins-before.coins));
  assert.ok(!sold.towing,'卖掉后船舷空了');
  assert.deepEqual(errors,[]);
  console.log('通过：鸟群、追饵、开船搏鱼、绑鱼回港、卖出 '+(sold.coins-before.coins)+' 银币');
});
