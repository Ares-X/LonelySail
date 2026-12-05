/* Verify the real bite weights across the almanac, then use the boat controls to
   land a rare fish. Only its draw inside the eligible pool is made repeatable. */
'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const game = pathToFileURL(path.resolve(process.argv[2] || path.join(__dirname, '..', 'lone_sail_v2.html')));
const hours = {dawn:6, day:12, dusk:18, night:23};
const presets = {clear:'无风', cloud:'阴天', wind:'大风', rain:'中雨', fog:'浓雾', storm:'暴雨'};
const scene = ground => ground === 'coast' ? '01' : ground === 'offshore' ? '' : ground;

async function enter(page, ground, hour, preset) {
  await page.goto(game.href + '?test&scene=' + scene(ground));
  if (await page.locator('#launch').isVisible()) await page.locator('#launch').click();
  const sample = await page.evaluate(({hour, preset}) => {
    Weather.hour=hour; Weather.paused=true; Weather.init(OVR.find(p=>p.name===preset));
    Waves.setSea(Weather.cur.wind,Weather.cur.swell,Weather.cur.chop,Weather.cur.ripple);
    return {state:Weather.cur, ...fishingConditions()};
  }, {hour,preset});
  await page.locator('#fish-open').click();
  assert.equal(await page.evaluate(()=>Fishing.location().id), ground);
  return sample;
}

async function audit(page, samples) {
  return page.evaluate(({samples,hours}) => {
    const expect=(ok,msg)=>{if(!ok) throw new Error(msg)};
    const regions=Object.keys(fishingGrounds), fish=Fishing.species, baits=Fishing.baits;
    expect(fish.length>=100 && new Set(fish.map(f=>f.id)).size===fish.length &&
      new Set(fish.map(f=>f.name)).size===fish.length, '鱼种、物种名和 ID 应独立');
    const allowed=new Set(), types={common:0,uncommon:0,rare:0}, reach=new Set(), abundance={common:[],rare:[]};
    const clock=[4.99,5,7.99,8,16.99,17,19.99,20,23.99,.01].map(h=>fishingConditions(h,samples.clear).period);
    expect(clock.join(',')==='night,dawn,dawn,day,day,dusk,dusk,night,night,night','海上时钟跨越各时段边界');
    for(const f of fish){
      expect(f.rarity in types && f.periods.length && f.weather.length && f.food.length,'资料缺失 '+f.id);
      expect(Object.keys(f.grounds).every(id=>regions.includes(id)) && f.food.every(id=>baits.some(b=>b.id===id)), '渔场或饵料不存在 '+f.id);
      expect(f.periods.every(p=>p in hours) && f.weather.every(w=>w in samples),'鱼情分类无效 '+f.id);
      if(f.rarity==='rare')expect(f.periods.length<Object.keys(hours).length && f.weather.length<Object.keys(samples).length &&
        f.food.length<baits.length && Object.keys(f.grounds).length<regions.length,'稀有鱼至少有一个有效时段、天气、钓饵和海域限制 '+f.id);
      const ground=Object.keys(f.grounds)[0], period=f.periods[0], weather=f.weather[0];
      const optimal=feedingWeight(f,ground,{period,weather});
      const offHour=Object.keys(hours).find(p=>!f.periods.includes(p));
      const offWeather=Object.keys(samples).find(w=>!f.weather.includes(w));
      if(f.rarity==='common' && offHour)
        expect(feedingWeight(f,ground,{period:offHour,weather})<optimal,'常见鱼非活跃时段降权 '+f.id);
      if(f.rarity!=='rare' && offWeather)
        expect(feedingWeight(f,ground,{period,weather:offWeather})<optimal,'偏好天气应影响吃口 '+f.id);
      types[f.rarity]++;
    }
    let tested=0;
    for(const [period,hour] of Object.entries(hours)) for(const [weather,w] of Object.entries(samples)){
      const c=fishingConditions(hour,w);
      expect(c.period===period && c.weather===weather, JSON.stringify(c));
      for(const ground of regions) for(const bait of baits){
        for(const f of fish){
          const weight=Fishing.biteWeight.call({baitId:bait.id},f,ground,c,null,0,0);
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
    GAME.render();
    for(const shape of families) expect(FishingVisual.fish(fish.find(f=>f.shape===shape)).count>0,'鱼体几何 '+shape);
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

async function attempt(page, target, conditions, land) {
  const {ground,period,weather,bait}=conditions;
  await enter(page,ground,hours[land ? target.otherPeriod : period],presets[weather]);
  await page.locator('#fish-kit').click();
  await page.locator('#fish-bait').selectOption(bait);
  await page.locator('#fish-kit-done').click();
  await page.evaluate(id=>{
    const original=Fishing.beginBite;
    Fishing.beginBite=function(){
      const draw=pickFeedingFish;
      try {
        // Aim the first random roll inside the target species' real weighted interval.
        // When it has no interval the original lottery still runs.
        pickFeedingFish=(weight,random,pool=Fishing.species)=>{
          const weights=pool.map(weight), index=pool.findIndex(f=>f.id===id);
          window.targetWeight=index<0?0:weights[index];
          const total=weights.reduce((a,b)=>a+b,0);
          const targetRoll=(weights.slice(0,index).reduce((a,b)=>a+b,0)+weights[index]/2)/total;
          return draw(weight, weights[index]>0 ? ()=>targetRoll : random, pool);
        };
        return original.call(this);
      } finally {pickFeedingFish=draw;}
    };
  },target.id);
  await page.locator('#fish-action').click();
  await page.waitForFunction(()=>Fishing.phase==='cast');
  if(land){
    // The float is already in the water when the clock moves into the feeding window.
    const closed=await page.evaluate(({id,hour})=>{
      GAME.warm(1);
      const feed=Fishing.currentFeed;
      const absent=Fishing.phase==='wait' && feed && !feed.pool.some(f=>f.id===id);
      Weather.hour=hour;
      return absent;
    },{id:target.id,hour:hours[period]});
    assert.equal(closed,true,'同一竿在鱼口开放前没有该鱼');
  }
  const result=await page.evaluate(()=>{
    for(let i=0;i<2400 && !['bite','lost'].includes(Fishing.phase);i++) GAME.step(1/30);
    const anyBiting=Fishing.species.some(f=>Fishing.biteWeight(f,fishingGroundAt(Fishing.target).id,fishingConditions(),null,0,0)>0);
    return {id:Fishing.catchFish?.species.id, weight:window.targetWeight, phase:Fishing.phase,anyBiting};
  });
  if(!land){
    assert.notEqual(result.id,target.id);
    assert.ok(result.weight===0 || !result.anyBiting && result.weight===undefined, JSON.stringify({conditions,result}));
    return;
  }
  assert.ok(result.weight>0 && result.id===target.id && result.phase==='bite',JSON.stringify({conditions,result}));
  await page.keyboard.press('Space');
  const finish=await page.evaluate(()=>{
    for(let i=0;i<3600 && Fishing.phase==='fight';i++){
      const reel=Fishing.held ? Fishing.tension<.72 : Fishing.tension<.46;
      if(reel!==Fishing.held) window.dispatchEvent(new KeyboardEvent(reel?'keydown':'keyup',{key:' ',code:'Space',bubbles:true,cancelable:true}));
      GAME.step(1/30);
    }
    window.dispatchEvent(new KeyboardEvent('keyup',{key:' ',code:'Space',bubbles:true,cancelable:true}));
    GAME.render();return {phase:Fishing.phase,gl:gl.getError(),msg:Fishing.message};
  });
  assert.equal(finish.phase,'landed',finish.msg);assert.equal(finish.gl,0);
  await page.locator('#fish-journal').click();
  await page.locator('#fish-waters').selectOption(ground);
  await page.locator('#fish-rarity').selectOption('rare');
  await page.locator('#fish-search').fill(target.name);
  const row=page.locator('#fish-records [data-species]');
  assert.equal(await row.count(),1); assert.equal(await row.getAttribute('data-species'),target.id);
  assert.match(await row.innerText(), /已钓\s*1\s*尾/);
  await page.locator('#fish-open-now').check();
  assert.equal(await row.count(),1,'用当前鱼情筛选仍可查看刚钓起的鱼');
  assert.ok(await page.locator('#fish-waters').isDisabled());
  await page.locator('#fish-rarity').selectOption('common');assert.equal(await row.count(),0);
}

async function main() {
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL || 'chrome',headless:true,
    args:process.platform==='darwin'?['--use-angle=metal']:[]});
  try{
    const page=await browser.newPage({viewport:{width:1000,height:700}});
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    const samples={};
    for(const [code,preset] of Object.entries(presets)){
      const sample=await enter(page,'flying-fish',12,preset);
      assert.equal(sample.weather,code,preset);samples[code]=sample.state;
    }
    for(const [bait,method] of [['clam','float'],['squid','float'],['popper','lure'],['feather','lure']]){
      await page.locator('#fish-kit').click(); await page.locator('#fish-method-'+method).click();
      await page.locator('#fish-bait').selectOption(bait); await page.locator('#fish-kit-done').click();
      await page.locator('#fish-action').click();
      await page.waitForFunction(()=>Fishing.phase==='cast');
      await page.evaluate(()=>{for(let i=0;i<180 && Fishing.phase==='cast';i++)GAME.step(1/30);GAME.render()});
      if(method==='lure'){
        await page.keyboard.down('Space');await page.evaluate(()=>GAME.warm(.35));await page.keyboard.up('Space');
      }
      const deployed=await page.evaluate(id=>{
        GAME.warm(.25);GAME.render();
        return {phase:Fishing.phase,count:FishingVisual.rigs.get(id)?.count,error:gl.getError()};
      },bait);
      assert.ok(deployed.count>0 && deployed.error===0 && deployed.phase===(method==='lure'?'retrieve':'wait'), JSON.stringify(deployed));
      await page.keyboard.press('Escape');await page.locator('#fish-open').click();
    }
    const report=await audit(page,samples), t=report.target;
    for(const [key,other] of [['ground',t.otherGround],['period',t.otherPeriod],['weather',t.otherWeather],['bait',t.otherBait]]){
      await attempt(page,t,{...t,[key]:other},false);
    }
    await attempt(page,t,t,true); assert.deepEqual(errors,[]);
    console.log(JSON.stringify(report,null,2));
  } finally {await browser.close()}
}
main().catch(error=>{console.error(error);process.exitCode=1});
