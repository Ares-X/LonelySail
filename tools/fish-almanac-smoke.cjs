/* Verify the real bite weights across the almanac, then use the boat controls to
   land a rare fish. Pin a draw inside the eligible pool and small/large size rolls for comparable records. */
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const {waitForVoyageFrame} = require('./game-ready.cjs');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs/promises');
const {createHash} = require('node:crypto');
const {pathToFileURL} = require('node:url');
const {runBrowserSmoke} = require('./browser.cjs');

const target = process.argv[2] || qaGamePath();
const game = /^https?:/.test(target) ? new URL(target) : pathToFileURL(path.resolve(target));
const captures = process.env.FISH_SPECIMEN_CAPTURES;
const hours = {dawn:6, day:12, dusk:18, night:23};
const presets = {clear:'无风', cloud:'阴天', wind:'大风', rain:'中雨', fog:'浓雾', storm:'暴雨'};
const groundRoutes = {coast:'fishing-ledge',offshore:'13'};

async function openVoyage(page,route) {
  const url=new URL(game);
  url.searchParams.set('test','');
  url.searchParams.set('scene',route);
  await page.goto(url.href,{waitUntil:'domcontentloaded',timeout:90000});
  await page.waitForFunction(()=>window.sailQA?.rendererReady && sailQA.VoyageSurvival.loaded && sailQA.Ledger.loaded,null,{timeout:90000});
}

async function enter(page, ground, hour, preset, route=groundRoutes[ground] ?? ground) {
  await openVoyage(page,route);
  assert.equal(await page.evaluate(()=>sailQA.underway && sailQA.voyage?.id),route,'The selected fishing route starts under way');
  const sample = await page.evaluate(({hour, preset}) => {
    sailQA.Weather.hour=hour; sailQA.Weather.paused=true; sailQA.Weather.init(sailQA.OVR.find(p=>p.name===preset));
    sailQA.Waves.setSea(sailQA.Weather.cur.wind,sailQA.Weather.cur.swell,sailQA.Weather.cur.chop,sailQA.Weather.cur.ripple);
    return {state:sailQA.Weather.cur, ...sailQA.fishingConditions()};
  }, {hour,preset});
  await page.locator('#fish-open').click();
  assert.equal(await page.evaluate(()=>sailQA.Fishing.location().id), ground);
  return sample;
}

async function audit(page, samples) {
  return page.evaluate(({samples,hours}) => {
    const expect=(ok,msg)=>{if(!ok) throw new Error(msg)};
    const regions=Object.keys(sailQA.fishingGrounds), fish=sailQA.Fishing.species, baits=sailQA.Fishing.baits;
    expect(fish.length>=100 && new Set(fish.map(f=>f.id)).size===fish.length &&
      new Set(fish.map(f=>f.name)).size===fish.length, '鱼种、物种名和 ID 应独立');
    const allowed=new Set(), types={common:0,uncommon:0,rare:0}, reach=new Set(), abundance={common:[],rare:[]};
    const clock=[4.99,5,7.99,8,16.99,17,19.99,20,23.99,.01].map(h=>sailQA.fishingConditions(h,samples.clear).period);
    expect(clock.join(',')==='night,dawn,dawn,day,day,dusk,dusk,night,night,night','海上时钟跨越各时段边界');
    for(const f of fish){
      expect(f.rarity in types && f.periods.length && f.weather.length && f.food.length,'资料缺失 '+f.id);
      expect(Object.keys(f.grounds).every(id=>regions.includes(id)) && f.food.every(id=>baits.some(b=>b.id===id)), '渔场或饵料不存在 '+f.id);
      expect(f.periods.every(p=>p in hours) && f.weather.every(w=>w in samples),'鱼情分类无效 '+f.id);
      if(f.rarity==='rare')expect(f.periods.length<Object.keys(hours).length && f.weather.length<Object.keys(samples).length &&
        f.food.length<baits.length && Object.keys(f.grounds).length<regions.length,'稀有鱼至少有一个有效时段、天气、钓饵和海域限制 '+f.id);
      const ground=Object.keys(f.grounds)[0], period=f.periods[0], weather=f.weather[0];
      const waterC=f.water[0], optimal=sailQA.feedingWeight(f,ground,{period,weather,waterC});
      const offHour=Object.keys(hours).find(p=>!f.periods.includes(p));
      const offWeather=Object.keys(samples).find(w=>!f.weather.includes(w));
      if(f.rarity==='common' && offHour)
        expect(sailQA.feedingWeight(f,ground,{period:offHour,weather,waterC})<optimal,'常见鱼非活跃时段降权 '+f.id);
      if(f.rarity!=='rare' && offWeather)
        expect(sailQA.feedingWeight(f,ground,{period,weather:offWeather,waterC})<optimal,'偏好天气应影响吃口 '+f.id);
      if(f.grounds[ground]) for(const waterC of [f.water[0]-4,f.water[1]+4])
        expect(sailQA.feedingWeight(f,ground,{period,weather,waterC})===0,'水温不合时不来 '+f.id);
      types[f.rarity]++;
    }
    let tested=0;
    for(const [period,hour] of Object.entries(hours)) for(const [weather,w] of Object.entries(samples)){
      const c=sailQA.fishingConditions(hour,w);
      expect(c.period===period && c.weather===weather, JSON.stringify(c));
      for(const ground of regions) for(const bait of baits){
        for(const f of fish){
          const weight=sailQA.Fishing.biteWeight.call({baitId:bait.id},f,ground,{...c,waterC:f.water[1]},null,0,0);
          const active=!!f.grounds[ground] && f.food.includes(bait.id) &&
            (f.rarity==='common' || f.periods.includes(period)) && (f.rarity!=='rare' || f.weather.includes(weather));
          expect(Number.isFinite(weight) && weight>=0 && (weight>0)===active,
            [f.id,ground,period,weather,bait.id,weight,active].join(' '));
          if(active){
            reach.add(f.id);
            if(f.rarity==='rare')allowed.add(f.id);
            if(f.rarity in abundance && f.periods.includes(period) && f.weather.includes(weather)){
              abundance[f.rarity].push(weight/f.grounds[ground]);
            }
          }
          tested++;
        }
      }
    }
    expect(reach.size===fish.length && allowed.size===types.rare,'有鱼种无法在有效条件下咬钩');
    const mean = a=>a.reduce((sum,v)=>sum+v,0)/a.length;
    expect(mean(abundance.rare)<mean(abundance.common),'相同条件下稀有鱼的平均基础权重应低于常见鱼');
    const families=new Set(fish.map(f=>f.shape));
    sailQA.render();
    for(const shape of families) expect(sailQA.FishingVisual.fish(fish.find(f=>f.shape===shape)).count>0,'鱼体几何 '+shape);
    const floats=baits.filter(b=>b.method==='float').map(b=>b.id);
    const target=fish.filter(f=>f.rarity==='rare' && !f.trophy && f.length[1]<1.2 && floats.some(b=>!f.food.includes(b)))
      .map(f=>({f,bait:['clam','squid',...floats].find(b=>floats.includes(b)&&f.food.includes(b))}))
      .find(row=>row.bait);
    expect(target,'应有能用天然饵钓起的小型稀有鱼');
    const {f,bait}=target;
    return {tested,types,families:families.size,fish:fish.length,regions:regions.length,baits:baits.length,
      target:{id:f.id,name:f.name,ground:Object.keys(f.grounds)[0],period:f.periods[0],weather:f.weather[0],bait,
        otherGround:regions.find(g=>!f.grounds[g]),otherPeriod:Object.keys(hours).find(p=>!f.periods.includes(p)),
        otherWeather:Object.keys(samples).find(w=>!f.weather.includes(w)),otherBait:floats.find(b=>!f.food.includes(b))}};
  },{samples,hours});
}

async function attempt(page, target, conditions, outcome) {
  const eligible = !!outcome;
  const {ground,period,weather,bait}=conditions;
  await enter(page,ground,hours[eligible ? target.otherPeriod : period],presets[weather]);
  if (eligible) assert.doesNotMatch(await page.locator('#fish-target-note').innerText(),/船钟|换用/,'追钓只带着渔人线索，不报时段和用饵');
  await page.locator('#fish-kit').click();
  await page.locator('#fish-bait').selectOption(bait);
  await page.locator('#fish-kit-done').click();
  if(outcome==='first'){
    // A previous guide filter in a different sea must not hide the newly landed species.
    await page.locator('#fish-journal').click();
    await page.locator('#fish-waters').selectOption(target.otherGround);
    await page.locator('#fish-open-now').check();
    await page.locator('#fish-book-close').click();
  }
  await page.evaluate(({id,sizeRoll})=>{
    const original=sailQA.Fishing.beginBite;
    sailQA.Fishing.beginBite=function(){
      const draw=sailQA.pickFeedingFish, random=Math.random;
      try {
        // Aim the first random roll inside the target species' real weighted interval.
        // When it has no interval the original lottery still runs.
        sailQA.pickFeedingFish=(weight,random,pool=sailQA.Fishing.species)=>{
          const weights=pool.map(weight), index=pool.findIndex(f=>f.id===id);
          window.targetWeight=index<0?0:weights[index];
          const total=weights.reduce((a,b)=>a+b,0);
          const targetRoll=(weights.slice(0,index).reduce((a,b)=>a+b,0)+weights[index]/2)/total;
          return draw(weight, weights[index]>0 ? ()=>targetRoll : random, pool);
        };
        if(Number.isFinite(sizeRoll)) Math.random=()=>sizeRoll;
        return original.call(this);
      } finally {sailQA.pickFeedingFish=draw;Math.random=random;}
    };
  },{id:target.id, sizeRoll:{first:.12,smaller:.03,record:.82}[outcome]});
  await page.locator('#fish-action').click();
  await page.waitForFunction(()=>sailQA.Fishing.phase==='cast');
  if(eligible){
    // The float is already in the water when the clock moves into the feeding window.
    const closed=await page.evaluate(({id,hour})=>{
      for(let i=0;i<120 && sailQA.Fishing.phase==='cast';i++) sailQA.step(1/30);
      const feed=sailQA.Fishing.currentFeed;
      const absent=sailQA.Fishing.phase==='wait' && feed && !feed.pool.some(f=>f.id===id);
      sailQA.Weather.hour=hour;
      return absent;
    },{id:target.id,hour:hours[period]});
    assert.equal(closed,true,'同一竿在鱼口开放前没有该鱼');
    if(outcome==='record'){
      await page.evaluate(()=>sailQA.warm(.2));
      const {clue,...paid}=await page.evaluate(id=>{
        const f=sailQA.Fishing;
        return {phase:f.phase,method:f.method,bait:f.baitId,remaining:sailQA.Ledger.state.fishMarket.bait[f.baitId],
          outOfBait:f.outOfBait,clue:'渔人线索：'+f.species.find(fish=>fish.id===id).habitat+'。'};
      },target.id);
      assert.deepEqual(paid,{phase:'wait',method:'float',bait,remaining:0,outOfBait:false},'最后一份饵已扣，仍随本次浮漂在水里');
      const note=await page.locator('#fish-target-note').innerText();
      assert.equal(note.split(' · ').at(-1),clue,'最后一份已付挂饵仍显示该鱼的渔人线索');
    }
  }
  const result=await page.evaluate(()=>{
    for(let i=0;i<2400 && !['bite','lost'].includes(sailQA.Fishing.phase);i++) sailQA.step(1/30);
    const anyBiting=sailQA.Fishing.species.some(f=>sailQA.Fishing.biteWeight(f,sailQA.fishingGroundAt(sailQA.Fishing.target).id,sailQA.fishingConditions(),null,0,0)>0);
    return {id:sailQA.Fishing.catchFish?.species.id, weight:window.targetWeight, phase:sailQA.Fishing.phase,anyBiting};
  });
  if(!eligible){
    assert.notEqual(result.id,target.id);
    assert.ok(result.weight===0 || !result.anyBiting && result.weight===undefined, JSON.stringify({conditions,result}));
    return;
  }
  assert.ok(result.weight>0 && result.id===target.id && result.phase==='bite',JSON.stringify({conditions,result}));
  if(outcome==='miss'){
    await page.evaluate(()=>sailQA.warm(sailQA.Fishing.biteWindow+1));
    assert.equal(await page.evaluate(()=>sailQA.Fishing.phase),'lost');
    assert.equal(await page.evaluate(id=>sailQA.Fishing.records[id],target.id),undefined,'错过已咬钩的鱼不会解锁');
    assert.equal(await page.evaluate(()=>sailQA.FishGuide.goalMet),false,'脱钩不算追钓成功');
    return;
  }
  const firstHour=hours[period];
  // The fight runs into a new watch. The specimen must carry the conditions at the hook.
  await page.evaluate(hour=>{sailQA.warm(.4); sailQA.Weather.hour=hour},firstHour+4);
  await page.keyboard.press('Space');
  const finish=await page.evaluate(()=>{
    for(let i=0;i<3600 && sailQA.Fishing.phase==='fight';i++){
      if (sailQA.Fishing.canLand && !Number.isFinite(sailQA.Fishing.rail.netAge)) document.getElementById('fish-land').click();
      const reel=sailQA.Fishing.held ? sailQA.Fishing.tension<.72 : sailQA.Fishing.tension<.46;
      if(reel!==sailQA.Fishing.held) window.dispatchEvent(new KeyboardEvent(reel?'keydown':'keyup',{key:' ',code:'Space',bubbles:true,cancelable:true}));
      sailQA.step(1/30);
    }
    window.dispatchEvent(new KeyboardEvent('keyup',{key:' ',code:'Space',bubbles:true,cancelable:true}));
    sailQA.render();return {phase:sailQA.Fishing.phase,msg:sailQA.Fishing.message,
      discovery:sailQA.Fishing.discovery,record:sailQA.Fishing.records[sailQA.Fishing.catchFish.species.id]};
  });
  assert.equal(finish.phase,'landed',finish.msg);
  const record=finish.record;
  const {seed,skin,drawn}=await page.evaluate(()=>{
    const {block,at}=sailQA.PR.tackle.u.uMarking[0], seed=sailQA.Fishing.catchFish.visualSeed;
    return {seed,skin:sailQA.FishingVisual.skinMarking(seed).map(Math.fround),drawn:Array.from(block.f32.subarray(at,at+4))};
  });
  assert.deepEqual(drawn,skin,'The landed fish renderer draws this individual’s markings');
  assert.ok(Number.isInteger(seed) && seed>=0 && seed<=0xffffffff,'Each landed fish has a uint32 marking seed');
  assert.equal(record.latest.visualSeed,seed,'The journal kept the landed specimen');
  if (captures) await page.screenshot({path:path.join(captures,outcome+'-landed.png')});
  assert.equal(finish.discovery.isNew,outcome==='first');
  assert.equal(finish.discovery.pursuit,outcome!=='smaller','只有接住目标鱼并超过目标门槛才结算');
  assert.equal(finish.discovery.weightRecord,outcome==='record');
  assert.equal(finish.discovery.lengthRecord,outcome==='record');
  assert.equal(record.count,{first:1,smaller:2,record:3}[outcome]);
  for(const [key,value] of Object.entries({ground,period,weather,bait,method:'float',rod:'shore',hour:firstHour}))
    assert.equal(record.first[key],value,'首获记录 '+key);
  assert.ok(record.first.at>0 && record.first.length>0 && record.first.weight>0);
  assert.equal(record.localBest[ground],record.bestWeight);
  assert.ok(record.first.takeKind && record.first.strikeDelay>=.39,'标本记下实际吃口及扬竿时刻');
  assert.ok(record.heaviest.weight===record.bestWeight && record.heaviest.length===record.bestLength);
  await page.locator('#fish-journal').click();
  const detail=page.locator('#fish-detail');
  assert.equal(await detail.getAttribute('data-unlocked'),'true');
  assert.equal(await page.locator('#fish-name').innerText(),target.name,'上鱼直达本种详情');
  const facts=await page.locator('#fish-facts dt').allTextContents();
  for (const term of ['栖息海域','习性','取食时段','天气','用饵','钓获水温','个人纪录','读口控竿','追钓目标']) assert.ok(facts.includes(term),term);
  const firstNote=await page.locator('#fish-first-note').innerText();
  assert.ok(firstNote.includes(String(firstHour).padStart(2,'0')+':00'),'图鉴显示咬钩时的船钟');
  assert.match(firstNote,/吃牢后 [\d.]+ 秒扬竿/);
  assert.equal(await page.locator('#fish-repeat').isVisible(),outcome!=='smaller');
  if(outcome==='record') assert.ok(facts.includes('最重一尾'));
  assert.ok(await page.locator('#fish-plate').isVisible(),'解锁的鱼有可见图版');
  if (captures) await page.locator('#fish-plate').screenshot({path:path.join(captures,outcome+'-plate.png')});
  return record;
}

// Enter plain tallies, so the pages count as met without inventing any field notes.
async function met(page,...ids) {
  await page.evaluate(ids=>sailQA.Ledger.change(({fishMarket})=>{
    for (const id of ids) (fishMarket.log ||= {})[id] ||= {count:1,bestLength:.3,bestWeight:.4};
  }),ids);
}

async function selectEntry(page,id) {
  const entry=page.locator('#fish-records [data-species="'+id+'"]');
  await entry.getByRole('button').click();
}

// Hash the actual pixels so a rerendered label or cache key cannot satisfy the comparison.
async function plateHash(page) {
  const uri=await page.locator('#fish-plate').evaluate(canvas=>canvas.toDataURL());
  return createHash('sha256').update(Buffer.from(uri.split(',')[1],'base64')).digest('hex');
}

async function downloadCard(page,id,seed,captureName) {
  const button=page.locator('#fish-export-card');
  const touch=await page.evaluate(()=>navigator.maxTouchPoints>0);
  const [download]=await Promise.all([
    page.waitForEvent('download'), touch?button.tap():button.click()
  ]);
  const filename=download.suggestedFilename();
  if (seed!==undefined) assert.equal(filename,'lonelysail-'+id+'-'+seed+'.png');
  const png=await fs.readFile(await download.path());
  assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  assert.equal(png.readUInt32BE(16),1200);
  assert.equal(png.readUInt32BE(20),800);
  if (captures && captureName) await fs.writeFile(path.join(captures,captureName+'.png'),png);
  return createHash('sha256').update(png).digest('hex');
}

async function checkSpecimenBackup(page,fish,hash,cardHash) {
  const route=groundRoutes[fish.ground] ?? fish.ground;
  await openVoyage(page,route);
  await page.locator('#deck-tools-toggle').click();
  await page.locator('#help-open').click();
  await page.locator('#help-tabs button', {hasText:'存档'}).click();
  const [file]=await Promise.all([page.waitForEvent('download'),page.locator('#save-export').click()]);
  const data=JSON.parse(await fs.readFile(await file.path(),'utf8'));
  const journal=data.account.fishMarket.log[fish.id];
  assert.ok(journal.count>=2 && journal.latest.visualSeed!==journal.heaviest.visualSeed,
    'A smaller later specimen survives export alongside the personal best');

  const touchPage=await page.context().browser().newPage({viewport:{width:390,height:844},hasTouch:true,
    isMobile:true,offline:game.protocol==='file:'});
  try {
    await openVoyage(touchPage,route);
    await touchPage.locator('#save-import-file').setInputFiles({name:'fish.json',mimeType:'application/json',
      buffer:Buffer.from(JSON.stringify(data))});
    await Promise.all([touchPage.waitForEvent('domcontentloaded'),touchPage.locator('#decision-accept').tap()]);
    await touchPage.waitForFunction(()=>window.sailQA?.rendererReady && sailQA.Ledger.loaded);
    await touchPage.locator('#fish-open').tap();
    await touchPage.locator('#fish-journal').tap();
    assert.equal(await touchPage.locator('#fish-name').innerText(),fish.name,'The restored pursuit opens directly on the tracked fish');
    await touchPage.locator('#fish-index-back').tap();
    await touchPage.locator('#fish-records [data-species="'+fish.id+'"] button').tap();
    assert.equal(await downloadCard(touchPage,fish.id,journal.latest.visualSeed),cardHash,
      'The exported card retains its resolution and markings on a portrait screen');
    if (captures) await touchPage.screenshot({path:path.join(captures,'portrait-keepsake.png')});
  } finally {await touchPage.close();}

  const restored=await page.context().browser().newPage({viewport:page.viewportSize(),offline:game.protocol==='file:'});
  try {
    await openVoyage(restored,route);
    async function importAndRead(archive) {
      await restored.locator('#save-import-file').setInputFiles({name:'fish.json',mimeType:'application/json',
        buffer:Buffer.from(JSON.stringify(archive))});
      await Promise.all([restored.waitForEvent('domcontentloaded'),restored.locator('#decision-accept').click()]);
      await restored.waitForFunction(()=>window.sailQA?.rendererReady && sailQA.Ledger.loaded);
      await restored.locator('#fish-open').click();
      await restored.locator('#fish-journal').click();
      await selectEntry(restored,fish.id);
      return plateHash(restored);
    }
    assert.equal(await importAndRead(data),hash,'Restored ink drawing matches the latest catch pixel for pixel');
    assert.equal(await downloadCard(restored,fish.id,journal.latest.visualSeed),cardHash,
      'The same specimen exports identically after restoring to a different captain');
    // Archives from before individual markings contain the same first and heaviest notes.
    await restored.locator('#fish-book-close').click();
    delete journal.latest;
    for (const note of [journal.first,journal.heaviest]) delete note.visualSeed;
    const oldPlate=await importAndRead(data);
    const oldCard=await downloadCard(restored,fish.id);
    await restored.reload();
    await restored.waitForFunction(()=>window.sailQA?.rendererReady && sailQA.Ledger.loaded);
    await restored.locator('#fish-open').click();
    await restored.locator('#fish-journal').click();
    await selectEntry(restored,fish.id);
    assert.equal(await downloadCard(restored,fish.id),oldCard,'Pre-marking notes export a stable card');
    assert.equal(await plateHash(restored),oldPlate,'An older specimen keeps its markings after reloading');
    assert.equal(await restored.evaluate(id=>sailQA.Fishing.records[id].count,fish.id),journal.count);
  } finally {await restored.close();}
}

async function checkFishingDirections(page) {
  for (const [fish,ground,mark] of [['striped-knifejaw','coast','cape'],['bluefin','offshore','tide-line'],
                                    ['black-bream','rose-swell','rose-swell']]) {
    await enter(page,'flying-fish',12,presets.clear);
    await page.locator('#fish-journal').click();
    await page.locator('#fish-waters').selectOption(ground);
    await selectEntry(page,fish);
    await page.locator('#fish-track').click();
    await page.locator('#fish-mark-ground').click();
    const bearing=await page.evaluate(()=>({id:sailQA.Chart.target.id,ground:sailQA.fishingGroundAt(sailQA.Chart.target).id,
      open:sailQA.byId('chart').open,phase:sailQA.Fishing.phase,wet:sailQA.Islands.chartDepth(sailQA.Chart.target.x,sailQA.Chart.target.z)<-.38}));
    assert.deepEqual(bearing,{id:mark,ground,open:true,phase:'off',wet:true});
  }
  // This fish also inhabits the nearby reef. A deliberate choice of a different
  // habitat in the catalogue should keep pointing there on the next voyage.
  await enter(page,'coast',12,presets.clear);
  assert.equal(await page.evaluate(()=>sailQA.FishGuide.targetGround),'rose-swell');
  await page.evaluate(()=>sailQA.Ledger.change(({fishMarket})=>{
    // The surviving specimen notes can place a catch in a sea.
    const note={at:1733299200000,hour:6,ground:'coast',period:'dawn',weather:'clear',
      bait:'shrimp',method:'float',rod:'shore',weight:.75,length:.38};
    (fishMarket.log ||= {})['black-bream']={count:2,bestLength:.38,bestWeight:.75,first:note,heaviest:note};
  }));
  await enter(page,'coast',12,presets.clear);
  assert.deepEqual(await page.evaluate(()=>sailQA.Fishing.records['black-bream'].localBest),{coast:.75});
  assert.equal(await page.evaluate(()=>sailQA.FishGuide.goalMet),false,'别处的旧标本不能完成回帆海盆追钓');
  await page.locator('#fish-journal').click();
  await page.locator('#fish-track').click();
  assert.equal(await page.evaluate(()=>localStorage.getItem(sailQA.FishGuide.targetKey)),null,'可撤销已有目标');
  await page.locator('#fish-book-close').click();

  // Boat just seaward of the cape's reef edge in Cloud Mirror (#732), with its rod
  // pointing back towards shore. A short cast fishes the open sea, a long one the reef.
  await enter(page,'offshore',12,presets.clear);
  await page.evaluate(()=>{
    const {Boat,Islands,Waves}=sailQA, berth=sailQA.HARBOURS.find(port=>port.id==='cape');
    const run=sailQA.FogWater.fishingRuns.outer.mark, length=Math.hypot(run.x-berth.x,run.z-berth.z);
    const ux=(run.x-berth.x)/length, uz=(run.z-berth.z)/length;
    let edge=0;
    while (Islands.nearestShore(berth.x+ux*edge-Waves.originX,berth.z+uz*edge-Waves.originZ).d<170) edge++;
    Boat.heading=Math.atan2(-ux,-uz)-Math.PI/2;
    Boat.x=berth.x+ux*(edge+11)-Waves.originX; Boat.z=berth.z+uz*(edge+11)-Waves.originZ;
    sailQA.Boat.model=sailQA.M4.trs([sailQA.Boat.x,sailQA.Boat.y,sailQA.Boat.z],sailQA.Boat.heading,0,0);
    sailQA.Weather.init(sailQA.OVR.find(w=>w.name==='无风')); // The water here, not where the scene opened.
    sailQA.Fishing.findSchool();
  });
  await met(page,'striped-knifejaw');
  await page.locator('#fish-kit').click(); await page.locator('#fish-bait').selectOption('clam');
  await page.locator('#fish-kit-done').click();
  for (const [end,ground,rows] of [['Home','cloud-mirror',0],['End','coast',1]]) {
    await page.locator('#fish-range').press(end);
    await page.locator('#fish-journal').click();
    await page.locator('#fish-open-now').check(); await page.locator('#fish-search').fill('条石鲷');
    assert.equal(await page.locator('#fish-waters').inputValue(),ground);
    assert.equal(await page.locator('#fish-records [data-species="striped-knifejaw"]').count(),rows);
    await page.locator('#fish-book-close').click();
  }
  await page.locator('#fish-action').click(); await page.waitForFunction(()=>sailQA.Fishing.phase==='cast');
  await page.evaluate(()=>{for(let i=0;i<120 && sailQA.Fishing.phase==='cast';i++) sailQA.step(1/30)});
  assert.equal(await page.evaluate(()=>sailQA.Fishing.currentFeed.ground),'coast');
  assert.ok(await page.evaluate(()=>sailQA.Fishing.currentFeed.pool.some(f=>f.id==='striped-knifejaw')));
}

async function checkBottomGuide(page) {
  // The cape's reef slope: the temple now lies out in the fog past Cloud Mirror (#732).
  await page.goto(game.href+'?test&scene=fishing-ledge');
  await waitForVoyageFrame(page);
  await page.locator('#fish-open').click();
  await page.evaluate(async ()=>{
    sailQA.Weather.paused=true; sailQA.Weather.hour=6; sailQA.Weather.init(sailQA.OVR.find(w=>w.name==='无风'));
    await sailQA.Ledger.change(draft=>{draft.fishMarket.bait.shrimp=4});
  });
  await page.locator('#fish-journal').click(); await selectEntry(page,'grouper');
  const clue=await page.locator('#fish-detail').innerText(), baits=await page.evaluate(()=>sailQA.Fishing.baits.map(b=>b.name));
  assert.match(clue,/渔人线索.*贴底觅食/s); assert.match(clue,/喜暖水/); assert.match(clue,/食性/);
  assert.ok(!baits.some(name=>clue.includes(name)),'没钓过的鱼只留线索，不报用饵：'+clue);
  assert.doesNotMatch(clue,/取食时段|读口控竿|\d+(\.\d+)? 米/);
  await page.locator('#fish-track').click();
  await page.locator('#fish-waters').selectOption('star-tide');
  assert.match(await page.locator('#fish-ground-lore').innerText(),/夜间带鱼/,'选中海区能读到那片海的说法');
  await page.locator('#fish-waters').selectOption('');
  assert.equal(await page.locator('#fish-ground-lore').isVisible(),false);
  await page.locator('#fish-book-close').click();
  await met(page,'grouper','sardine','black-bream');
  await page.locator('#fish-kit').click(); await page.locator('#fish-method-bottom').click();
  await page.locator('#fish-bait').selectOption('worm'); await page.locator('#fish-bait').selectOption('shrimp');
  await page.locator('#fish-kit-done').click();
  assert.equal(await page.evaluate(()=>sailQA.Fishing.method),'bottom','换另一种真饵时保留沉底钓');
  await page.locator('#fish-journal').click(); await page.locator('#fish-open-now').check();
  const shallow=await page.locator('#fish-records [data-species]').evaluateAll(rows=>rows.map(row=>row.dataset.species));
  assert.ok(shallow.includes('grouper') && !shallow.includes('sardine'),'浅礁底饵可等石斑，不能把表层沙丁鱼列为开口');
  await page.locator('#fish-open-now').uncheck(); await selectEntry(page,'black-bream');
  assert.match(await page.locator('#fish-facts').innerText(),/压弯的竿尖会回直/);
  await page.locator('#fish-book-close').click();

  // An empty bait box turns the cast key into the next bait, then the lure. It used to lose focus to
  // the tackle button when the cast was disabled, so every Space reopened the box.
  await page.evaluate(()=>sailQA.Ledger.change(({fishMarket:{bait}})=>{for(const id in bait) bait[id]=id==='shrimp'?1:0}));
  await page.locator('#fish-kit').click(); await page.locator('#fish-bait').selectOption('worm');
  await page.locator('#fish-kit-done').click();
  // Lifting the last bait too early must not cover the news that it was the last.
  await page.evaluate(()=>{sailQA.Fishing.castError='提早了';sailQA.FishingHUD.update(0)});
  const refit=()=>page.evaluate(()=>[document.querySelector('#fish-book').open,sailQA.Fishing.method,sailQA.Fishing.baitId]);
  assert.match(await page.locator('#fish-message').innerText(),/沙蚕用完了/);
  assert.equal(await page.locator('#fish-verb').innerText(),'换用南极虾');
  assert.equal(await page.locator('#fish-use-lure').innerText(),'换路亚');
  await page.keyboard.press('Space');
  assert.deepEqual(await refit(),[false,'bottom','shrimp']);
  await page.evaluate(()=>sailQA.Ledger.change(draft=>{draft.fishMarket.bait.shrimp=0}));
  await page.evaluate(()=>sailQA.FishingHUD.update(0));
  assert.equal(await page.locator('#fish-verb').innerText(),'换路亚');
  assert.equal(await page.locator('#fish-use-lure').isVisible(),false);
  await page.keyboard.press('Space');
  assert.deepEqual((await refit()).slice(0,2),[false,'lure']);
  await page.evaluate(()=>sailQA.Ledger.change(({fishMarket:{bait}})=>{for(const id in bait) bait[id]=4}));

  // Two hundred metres off the harbour approach the slope drops beyond an ordinary line.
  await enter(page,'coast',6,presets.clear,'02');
  await page.evaluate(()=>{ sailQA.Waves.originX+=200; sailQA.warm(.1); });
  await page.locator('#fish-kit').click(); await page.locator('#fish-method-bottom').click();
  await page.locator('#fish-kit-done').click();
  await page.locator('#fish-journal').click(); await page.locator('#fish-open-now').check();
  assert.equal(await page.locator('#fish-records [data-species]').count(),0,'陡坡外够不到底，底饵没有可钓物种');
  await page.locator('#fish-book-close').click();
  await page.locator('#fish-range').press('Home');
  await page.locator('#fish-sound').click();
  const sounding=await page.evaluate(()=>{
    for (let i=0;i<1600 && sailQA.Fishing.phase==='sound';i++) sailQA.Fishing.update(1/30);
    sailQA.FishingHUD.update(0);
    return sailQA.FishingLead.readingAt(sailQA.Fishing.castPoint());
  });
  assert.equal(sounding.kind,'deep');
  assert.match(await page.locator('#fish-sound-note').innerText(),new RegExp('下探 '+sounding.depth.toFixed(1)+' 米仍未触底'));
  // A mixed log from another voyage must retain its old float entry as well as the new bottom record.
  await page.evaluate(()=>sailQA.Ledger.change(({fishMarket})=>{
    const first={at:1733299200000,hour:6,ground:'coast',period:'dawn',weather:'clear',bait:'shrimp',
      method:'float',rod:'shore',depth:1.50,length:.29,weight:.42};
    const heaviest={...first,at:first.at+60000,method:'bottom',depth:4.63,sinkerGrams:90,bedKind:'rock',length:.44,weight:1.68};
    fishMarket.log.grouper={count:2,bestLength:.44,bestWeight:1.68,first,heaviest};
  }));
  await page.locator('#fish-journal').click();
  const record=await page.evaluate(()=>sailQA.Fishing.records.grouper);
  assert.equal(record.first.method,'float'); assert.equal(record.heaviest.method,'bottom');
  assert.match(await page.locator('#fish-first-note').innerText(),/浮漂.*咬钩水深 1.5 米/);
  assert.match(await page.locator('#fish-facts').innerText(),/沉底钓.*90 克铅坠.*岩礁底.*咬钩水深 4.6 米/);
  await page.locator('#fish-track').click(); await page.locator('#fish-book-close').click();
}

async function pursue(page,t) {
  await enter(page,t.ground,hours[t.period],presets[t.weather]);
  await page.evaluate(async bait=>{
    localStorage.setItem(sailQA.FishGuide.targetKey,'scad');
    await sailQA.Ledger.change(({fishMarket})=>{
      fishMarket.bait[bait]=4; (fishMarket.log ||= {}).scad={count:3,bestLength:.32,bestWeight:.5};
    });
  },t.bait);
  await enter(page,t.ground,hours[t.period],presets[t.weather]);
  assert.equal(await page.evaluate(()=>sailQA.FishGuide.targetWeight),.5,'旧追钓目标从已有最重纪录接续');
  assert.deepEqual(await page.evaluate(()=>sailQA.Fishing.records.scad.localBest),{},'旧称重记录无海域，不能凭空指派');
  await page.locator('#fish-kit').click();
  await page.locator('#fish-bait').selectOption(t.otherBait);
  await page.locator('#fish-kit-done').click();
  const weights=()=>page.evaluate(()=>{
    const ground=sailQA.Fishing.location().id,c=sailQA.fishingConditions();
    return sailQA.Fishing.species.map(f=>sailQA.Fishing.biteWeight(f,ground,c,null,0,0));
  });
  const before=await weights();
  await page.locator('#fish-journal').click();
  const status=page.locator('#fish-collection-status');
  await status.selectOption('caught'); await selectEntry(page,'scad');
  assert.ok((await page.locator('#fish-detail').innerText()).includes('竹荚鱼'));
  assert.equal(await page.locator('#fish-export-card').isVisible(),false,'An old tally with no specimen has no card');
  assert.equal(await page.evaluate(()=>sailQA.Fishing.records.scad.first),null,'旧航程已解锁，保留未知首获');
  await status.selectOption('missing');
  await page.locator('#fish-waters').selectOption(t.ground);
  await page.locator('#fish-search').fill(t.name);
  await selectEntry(page,t.id);
  assert.equal(await page.locator('#fish-detail').getAttribute('data-unlocked'),'false');
  assert.ok(await page.locator('#fish-plate').isVisible());
  assert.ok(!(await page.locator('#fish-facts dt').allTextContents()).includes('个人纪录'));
  assert.equal(await page.locator('#fish-export-card').isVisible(),false,'Undiscovered fish have no catch to export');
  await page.locator('#fish-track').click();
  assert.deepEqual(await weights(),before,'追踪不能改变鱼种咬钩权重');
  assert.match(await page.locator('#fish-facts').innerText(),/有人在/,'少见的鱼留一句见闻');
  await page.locator('#fish-book-close').click();
  await enter(page,t.ground,hours[t.period],presets[t.weather]);
  const note=page.locator('#fish-target-note');
  assert.ok(await note.isVisible() && (await note.innerText()).includes(t.name),'重开游戏保留追钓线索');
}

async function checkFilters(page,t) {
  await page.locator('#fish-waters').selectOption(t.ground);
  await page.locator('#fish-rarity').selectOption('rare');
  await page.locator('#fish-search').fill(t.name);
  const row=page.locator('#fish-records [data-species]');
  assert.equal(await row.count(),1);
  assert.equal(await row.getAttribute('data-species'),t.id);
  assert.match(await row.innerText(),/已钓\s*3\s*尾/);
  await page.locator('#fish-open-now').check();
  assert.equal(await row.count(),1,'用当前鱼情筛选可见目标鱼');
  assert.ok(await page.locator('#fish-waters').isDisabled());
  await page.locator('#fish-collection-status').selectOption('missing'); assert.equal(await row.count(),0);
  await page.locator('#fish-collection-status').selectOption('caught'); assert.equal(await row.count(),1);
  await page.locator('#fish-rarity').selectOption('common'); assert.equal(await row.count(),0);
}

// Read the rendered end of the line so a visual jump cannot hide behind smooth simulation data.
async function checkLureDepth(page,bait) {
  const depth=seconds=>page.evaluate(t=>{
    sailQA.warm(t); sailQA.render();
    const {block,at}=sailQA.PR.tackle.u.uLineB[0], [x,y,z]=block.f32.subarray(at,at+3);
    return sailQA.Waves.height(x,z)-y;
  },seconds);
  const resting=await depth(1.8);
  await page.keyboard.down('Space');
  assert.ok(Math.abs(await depth(0)-resting)<.005,bait+' 按下收线时拟饵应留在原水层');
  const working=await depth(.4);
  await page.keyboard.up('Space');
  assert.ok(Math.abs(await depth(0)-working)<.005,bait+' 松手时线头应从当前位置开始飘落或上浮');
  const paused=await depth(.3);
  if(bait==='popper') assert.ok([resting,working,paused].every(d=>Math.abs(d)<.07),'波爬留在水面');
  else if(bait==='minnow') assert.ok(working>resting+.05 && paused<working-.015 && paused>=0,'米诺收线下潜、停后向水面回浮');
  else assert.ok(working<resting-.04 && paused>working+.02,bait+' 收线提起，松手下沉');
}

async function checkSubmergedStrike(page) {
  const strike=await page.evaluate(()=>{
    const space=down=>window.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code:'Space',key:' ',bubbles:true,cancelable:true}));
    for(let i=0;i<1500 && sailQA.Fishing.phase==='retrieve';i++) {
      const wind=i%36<12;
      if(wind!==sailQA.Fishing.held) space(wind);
      sailQA.step(1/30);
    }
    if (sailQA.Fishing.phase!=='bite') throw Error('铁板未被咬住 · '+sailQA.Fishing.phase);
    const line=()=>{
      sailQA.render(); const {block,at}=sailQA.PR.tackle.u.uLineB[0];
      return Array.from(block.f32.subarray(at,at+3));
    };
    sailQA.warm(.2);
    const start=line(), depth=sailQA.Waves.height(start[0],start[2])-start[1], grip=sailQA.FishingStation.grip;
    const expected=Math.hypot(...grip.map((v,i)=>v-start[i]))-.25;
    let splashes=0, lifts=0; const water=sailQA.FishingSound.contact, action=sailQA.FishingSound.play;
    sailQA.FishingSound.contact=function(kind,...args){if(kind==='hook')splashes++; return water.call(this,kind,...args)};
    sailQA.FishingSound.play=function(kind){if(kind==='hook')lifts++; return action.call(this,kind)};
    try {space(!sailQA.Fishing.held)} finally {sailQA.FishingSound.contact=water;sailQA.FishingSound.play=action}
    const set=line(), distance=Math.hypot(...set.map((v,i)=>v-start[i])), out=sailQA.Fishing.lineOut;
    sailQA.step(1/30); const next=line();
    if(sailQA.Fishing.held) space(false);
    return {depth,distance,out,expected,lifts,splashes,step:Math.hypot(...next.map((v,i)=>v-set[i])),phase:sailQA.Fishing.phase};
  });
  assert.ok(strike.phase==='fight' && strike.depth>.22 && strike.distance<.005 && strike.step<.12 &&
    Math.abs(strike.out-strike.expected)<.005 && strike.splashes===0 && strike.lifts===1,JSON.stringify(strike));
}

runBrowserSmoke(async browser=>{
    const page=await browser.newPage({viewport:{width:1000,height:700},offline:game.protocol==='file:'});
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    const samples={};
    for(const [code,preset] of Object.entries(presets)){
      const sample=await enter(page,'flying-fish',12,preset);
      assert.equal(sample.weather,code,preset);samples[code]=sample.state;
    }
    for(const [bait,method] of [['clam','float'],['squid','float'],...['minnow','spoon','jig','popper','feather'].map(id=>[id,'lure'])]){
      await page.locator('#fish-kit').click(); await page.locator('#fish-method-'+method).click();
      await page.locator('#fish-bait').selectOption(bait); await page.locator('#fish-kit-done').click();
      await page.locator('#fish-action').click();
      await page.waitForFunction(()=>sailQA.Fishing.phase==='cast');
      await page.evaluate(()=>{for(let i=0;i<180 && sailQA.Fishing.phase==='cast';i++)sailQA.step(1/30);sailQA.render()});
      if(method==='lure') await checkLureDepth(page,bait);
      const deployed=await page.evaluate(id=>{
        sailQA.warm(.25);sailQA.render();
        return {phase:sailQA.Fishing.phase,count:sailQA.FishingVisual.rigs.get(id)?.count};
      },bait);
      assert.ok(deployed.count>0 && deployed.phase===(method==='lure'?'retrieve':'wait'), JSON.stringify(deployed));
      if (bait==='jig') await checkSubmergedStrike(page);
      await page.keyboard.press('Escape');await page.locator('#fish-open').click();
    }
    const report=await audit(page,samples), t=report.target;
    for(const [key,other] of [['ground',t.otherGround],['period',t.otherPeriod],['weather',t.otherWeather],['bait',t.otherBait]]){
      await attempt(page,t,{...t,[key]:other});
    }
    await checkFishingDirections(page);
    await checkBottomGuide(page);
    const collection=await browser.newPage({viewport:{width:1100,height:760},offline:game.protocol==='file:'});
    collection.on('pageerror',e=>errors.push(e.message));
    await pursue(collection,t);
    await attempt(collection,t,t,'miss');
    if (captures) await fs.mkdir(captures,{recursive:true});
    const first=await attempt(collection,t,t,'first');
    const firstPlate=await plateHash(collection);
    const firstCard=await downloadCard(collection,t.id,first.first.visualSeed,'first-card');
    assert.equal(await collection.locator('#fish-specimen option').count(),1,'The first catch occupies all three records');
    await collection.locator('#fish-repeat').click();
    assert.equal(await collection.evaluate(()=>sailQA.FishGuide.targetWeight),first.bestWeight);
    assert.equal(await collection.evaluate(()=>sailQA.FishGuide.goalMet),false);
    const smaller=await attempt(collection,t,t,'smaller');
    assert.equal(smaller.bestWeight,first.bestWeight);
    assert.notEqual(smaller.latest.visualSeed,first.latest.visualSeed);
    const smallerPlate=await plateHash(collection);
    assert.notEqual(smallerPlate,firstPlate,'Two fish of the same species produce different ink drawings');
    assert.equal(await collection.evaluate(()=>sailQA.FishGuide.goalMet),false,'同种小鱼仍入册，追钓纪录仍待突破');
    const inventory=()=>collection.evaluate(id=>({count:sailQA.Fishing.records[id].count,hold:sailQA.Ledger.state.fishMarket.hold,coins:sailQA.Ledger.state.coins}),t.id);
    const beforeDownload=await inventory();
    const smallerCard=await downloadCard(collection,t.id,smaller.latest.visualSeed,'latest-card');
    assert.notEqual(smallerCard,firstCard);
    const choices=collection.locator('#fish-specimen');
    assert.equal(await choices.locator('option').count(),2,'First and heaviest describe the same older fish');
    await choices.selectOption({index:1});
    assert.equal(await plateHash(collection),firstPlate);
    assert.equal(await downloadCard(collection,t.id,first.first.visualSeed),firstCard);
    await choices.selectOption({index:0});
    assert.equal(await plateHash(collection),smallerPlate);
    assert.deepEqual(await inventory(),beforeDownload,'Saving the two cards preserves journal count, hold and coins');
    await checkSpecimenBackup(collection,t,smallerPlate,smallerCard);
    const best=await attempt(collection,t,t,'record');
    assert.deepEqual(best.first,first.first,'跨航程更新纪录保留第一尾标本');
    assert.ok(best.heaviest.weight>first.heaviest.weight);
    assert.equal(await collection.evaluate(()=>sailQA.FishGuide.goalMet),true);
    await collection.locator('#fish-repeat').click();
    await checkFilters(collection,t);
    await collection.locator('#fish-book-close').click();
    await collection.locator('#fish-action').click();
    assert.match(await collection.locator('#fish-verb').innerText(),/^换用|^换路亚$/,'四次实际抛投耗尽四份真饵');
    assert.match(await collection.locator('#fish-target-note').innerText(),/渔人线索/);
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify(report,null,2));
});
