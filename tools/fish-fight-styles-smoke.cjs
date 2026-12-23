/* Replay one hooked specimen with the same time, place, line and run seed.
   The other fishing smoke tests cover cast, selection and the landed log. */
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const {waitForVoyageFrame} = require('./game-ready.cjs');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {runBrowserSmoke} = require('./browser.cjs');
const game=pathToFileURL(path.resolve(process.argv[2] || qaGamePath()));

// Below one half the fish first runs to the side these trials steer against.
const FIGHT_DRAW=.3;

async function trial(page,id,play,rod='shore') {
  await page.goto(game.href+'?test&scene=flying-fish');
  await waitForVoyageFrame(page);
  await page.locator('#fish-open').click();
  return page.evaluate(({id,play,draw,rod})=>{
    const f=sailQA.Fishing, dt=1/30;
    f.rodId=rod;
    Math.random=sailQA.mulberry32(27);
    sailQA.Weather.hour=12; sailQA.Weather.paused=true; sailQA.Weather.init(sailQA.OVR.find(p=>p.name==='无风'));
    sailQA.Waves.setSea(sailQA.Weather.cur.wind,sailQA.Weather.cur.swell,sailQA.Weather.cur.chop,sailQA.Weather.cur.ripple);
    // This fixture places the fish beside a reef or directly off the rail.
    // Start the duel at rest, without flying-fish's full sail and inherited headway.
    Object.assign(sailQA.Boat,{area:0,u:0,v:0,speed:0,yawRate:0});
    const species=f.species.find(s=>s.id===id);
    const length={'giant-trevally':1.65,grouper:.60,'black-bream':.45,mahi:play==='high-line'?1.30:play==='slack-jump'?1.04:1.10,scad:.30,'pacific-saury':.30}[id];
    f.catchFish={species,length,weight:species.mass*length**3,
      bite:{...sailQA.fishingConditions(),ground:'coast',hour:12,rod:f.rodId,bait:f.baitId,method:f.method}};
    if ((id==='grouper' || id==='giant-trevally') && play!=='deep') {
      // Tangential cast along the submerged rock at the foot of the lighthouse.
      const rock=sailQA.Islands.landmarks.find(site=>site.id==='charted-lighthouse');
      let z=rock.z;
      while (sailQA.Islands.chartDepth(rock.x,z)>-2.45 && z-rock.z<rock.R*1.65) z+=.25;
      f.target={x:rock.x,z}; sailQA.Boat.heading=Math.PI/2-1.42;
      sailQA.Boat.model=sailQA.M4.trs([sailQA.Boat.x,sailQA.Boat.y,sailQA.Boat.z],sailQA.Boat.heading,0,0);
      const rail=sailQA.FishingStation.origin;
      sailQA.Boat.x+=rock.x-14-rail.x; sailQA.Boat.z+=z-rail.z;
      sailQA.Boat.model=sailQA.M4.trs([sailQA.Boat.x,sailQA.Boat.y,sailQA.Boat.z],sailQA.Boat.heading,0,0);
    } else f.target=f.castPoint(sailQA.FishingStation.origin,sailQA.FishingStation.bearing,play==='tight-line'?1.6:14);
    const origin=sailQA.FishingStation.origin;
    f.angle=Math.atan2(f.target.x-origin.x,f.target.z-origin.z);
    f.distance=Math.hypot(f.target.x-origin.x,f.target.z-origin.z);
    const bed=sailQA.Islands.chartDepth(f.target.x,f.target.z);
    f.floatDepth=id==='grouper'?Math.min(-bed-.2,2):.7;
    // Every draw during the fight returns the same value, so the outcome does not
    // depend on how many numbers birds, weather or any other system takes first.
    Math.random=()=>draw;
    f.transition('bite',''); f.setHook();
    const cover=f.cover?{...f.cover}:null, start={...f.target};
    const key=(code,value,down)=>window.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',
      {code,key:value,bubbles:true,cancelable:true}));
    if (play==='tight-line') {
      // The rail has risen after the line was reeled near the net. The
      // minimum winding length can rise above the line already on the spool.
      const step=1/60;
      const water=sailQA.Waves.height(f.target.x-sailQA.Waves.originX,f.target.z-sailQA.Waves.originZ);
      const drop=sailQA.FishingStation.grip[1]-water+f.fishDepth;
      f.lineOut=Math.max(.2,Math.hypot(f.landingReach*.38,drop)-.4);
      const before=f.lineOut;
      key('Space',' ',true);
      sailQA.step(step,0);
      key('Space',' ',false);
      return {phase:f.phase, before, after:f.lineOut, moved:(f.payoutRate-f.windRate)*step};
    }
    if (play==='slack-jump') {
      // A real jump simulation just after giving line: the line is loose before
      // the rod's reading settles. Earlier damage must not grow in this frame.
      f.runClock=f.runDuration*.48; f.age=1.5;
      f.rodLift=f.liftTarget=1; f.tension=.8; f.hookWear=.995;
      f.lineOut+=3;
      sailQA.step(dt,0);
      return {phase:f.phase,air:f.leap-f.fishDepth,loose:f.looseLine,pull:f.linePull,tension:f.tension,wear:f.hookWear};
    }
    const cues=new Set(); let selected=0,elapsed=0,peakHold=0,peakWear=0,peakSide=0,slackFrames=0,readAt=null,openedSpool=false;
    const max=play==='deep'?2:48;
    // Working the rod saves a fish only for a hand that also eases off a run. Grinding on tears the hook out.
    const eases=play==='recover' || play==='lower';
    for(let n=0;n<max/dt && f.phase==='fight';n++) {
      if (f.canLand && !Number.isFinite(f.rail.netAge)) document.getElementById('fish-land').click();
      const cue=f.fightCue();
      if(cue) cues.add(cue.kind);
      if((cue?.kind==='cover' || cue?.kind==='leap') && readAt===null) readAt=elapsed;
      if(cue?.kind==='return' && play==='gather' && !openedSpool) {
        key('Space',' ',false); openedSpool=true;
      } else if(eases) {
        if(f.held!==(f.held ? f.tension<.70 : f.tension<.46)) key('Space',' ',!f.held);
      } else if(!f.held && (!openedSpool || f.recoveringSlack)) key('Space',' ',true);
      if(cue?.kind==='cover') {
        const counter=play==='counter' || (play==='recover' && elapsed-readAt>=1);
        // A brief pull toward the reef lets the fish wedge itself. Holding
        // all the way through the run drags it past the rock into open water.
        const side=play==='follow' && elapsed-readAt>.6 ? 0 : cue.side*(counter?-1:1);
        if(side!==selected) {
          if(selected) key(selected<0?'KeyA':'KeyD',selected<0?'a':'d',false);
          if(side) key(side<0?'KeyA':'KeyD',side<0?'a':'d',true);
          selected=side;
        }
      }
      if(id==='mahi' && n===0) key('ArrowUp','ArrowUp',true);
      if(id==='mahi' && readAt!==null && (play==='lower' || (play==='recover' && elapsed-readAt>=1)))
        key('ArrowDown','ArrowDown',true);
      sailQA.step(dt); elapsed+=dt;
      if (f.looseLine>.08) {
        slackFrames++;
        if(f.linePull!==0 || f.towLoad!==0) throw Error('回游松线时仍有牵力');
      }
      peakSide=Math.max(peakSide,Math.abs(f.sidePressure)); peakHold=Math.max(peakHold,f.reefHold); peakWear=Math.max(peakWear,f.hookWear);
    }
    sailQA.render();
    return {id,play,phase:f.phase,title:sailQA.byId('fish-stage').textContent,message:f.message,response:f.fightResponse,
      note:f.voyageLog[id]?.heaviest?.response,book:f.records[id]?.heaviest?.response,elapsed,peakHold,peakWear,peakSide,slackFrames,
      cues:[...cues],bed,cover:cover && Math.hypot(cover.x-start.x,cover.z-start.z)};
  },{id,play,draw:FIGHT_DRAW,rod});
}

async function trophyFight(page,id,witness='') {
  await page.goto(game.href+'?test&scene=flying-fish');
  await waitForVoyageFrame(page);
  if (witness) await page.keyboard.press('f');
  else await page.locator('#fish-open').click();
  return page.evaluate(({id,draw,witness})=>{
    const f=sailQA.Fishing, dt=1/30, species=f.species.find(s=>s.id===id);
    Math.random=sailQA.mulberry32(81);
    sailQA.Weather.hour=12; sailQA.Weather.paused=true; sailQA.Weather.init(sailQA.OVR.find(p=>p.name==='无风'));
    sailQA.Waves.setSea(sailQA.Weather.cur.wind,sailQA.Weather.cur.swell,sailQA.Weather.cur.chop,sailQA.Weather.cur.ripple);
    Math.random=()=>draw;
    sailQA.warm(1.5);
    // Isolate the fish's run on the same hull, using specimens of equal mass.
    const weight=id==='sailfish'?72:88;
    f.rodId='boat'; f.floatDepth=1.5; f.target=f.castPoint(sailQA.FishingStation.origin,sailQA.FishingStation.bearing,f.rod.range);
    f.catchFish={species,length:Math.cbrt(weight/species.mass),weight,
      bite:{...sailQA.fishingConditions(),ground:f.location().id,hour:12,rod:f.rodId,bait:f.baitId,method:'float'}};
    if (witness && f.phase!=='ready') throw Error('普通 F 键未打开钓鱼');
    f.transition('bite',''); f.setHook();
    if (witness==='slack') {
      // Start a real hull step with inherited headway and a line that cannot
      // reach tension. The boat should move, but not add fishing haul.
      const boat=sailQA.Boat, x=boat.x,z=boat.z,haul=f.towedMetres;
      boat.u=.8;
      f.lineOut+=3;
      sailQA.step(dt,0);
      return {phase:f.phase,distance:Math.hypot(boat.x-x,boat.z-z),haul:f.towedMetres-haul,
        loose:f.looseLine,pull:f.linePull,load:f.towLoad};
    }
    const key=down=>window.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',
      {code:'Space',key:' ',bubbles:true,cancelable:true}));
    let deepest=0,air=0,roll=0,steep=0,payout=0,travel=0,looseFrames=0,circleSweep=0;
    let breaches=0,crossing=0;
    let firstBreach=null,entry=null,alive=0,wasAirborne=false;
    // Trophy fights can advance several clutch steps per hull frame. Each
    // displayed rate describes the last clutch step, not a frame average.
    const fight=f.fight;
    f.fight=function(seconds) {
      const before=this.lineOut;
      fight.call(this,seconds);
      if(this.phase==='fight' && before>4 && Math.abs((this.lineOut-before)/seconds-(this.payoutRate-this.windRate))>.02)
        throw Error('线轮转速与实际米数不符');
    };
    const firstDuration=f.runDuration, initialLine=f.lineOut;
    let shakeLeft=0,shakeRight=0,sprint=0,firstPayout=0,returnPayout=0;
    for(let i=0;i<30*85 && f.phase==='fight';i++) {
      if (f.canLand && !Number.isFinite(f.rail.netAge)) document.getElementById('fish-land').click();
      if(f.held && f.tension>.71) key(false);
      else if(!f.held && f.tension<.46) key(true);
      const lastLine=f.lineOut, azimuth=f.angle, x=sailQA.Boat.x,z=sailQA.Boat.z;
      sailQA.step(dt); alive+=dt;
      if (f.phase!=='fight') break;
      if (witness==='stow' && f.linePull>0 && f.towLoad>0) {
        const boat=sailQA.Boat, velocity=()=>[boat.u,boat.v,boat.speed,boat.yawRate];
        const before=velocity();
        window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyF',key:'f',bubbles:true,cancelable:true}));
        window.dispatchEvent(new KeyboardEvent('keyup',{code:'KeyF',key:'f',bubbles:true,cancelable:true}));
        const after=velocity(), phase=f.phase, pull=f.linePull, load=f.towLoad;
        const x=boat.x,z=boat.z;
        sailQA.step(dt,0);
        return {before,after,phase,pull,load,distance:Math.hypot(boat.x-x,boat.z-z)};
      }
      const above=f.leap-f.fishDepth;
      if (above>0) {
        shakeLeft=Math.min(shakeLeft,f.headShake);
        shakeRight=Math.max(shakeRight,f.headShake);
      }
      if (f.runNumber===1) {
        sprint=Math.max(sprint,f.payoutRate);
        firstPayout=Math.max(firstPayout,f.lineOut-initialLine);
      } else if (!f.rail) returnPayout+=Math.max(0,f.lineOut-lastLine);
      if (above>0 && !wasAirborne && f.runNumber===1) breaches++;
      if (f.runNumber===2 && f.burst>.5) crossing=Math.max(crossing,Math.abs(Math.sin(f.runHeading-azimuth)));
      if(above>0 && firstBreach===null) firstBreach=alive;
      if(above<=0 && wasAirborne && entry===null) entry=alive;
      wasAirborne=above>0;
      air=Math.max(air,above); deepest=Math.max(deepest,f.fishDepth);
      if(f.circling) circleSweep+=Math.abs(sailQA.angWrap(f.angle-azimuth));
      steep=Math.max(steep,f.lineSlope); roll=Math.max(roll,Math.abs(sailQA.Boat.roll)*180/Math.PI);
      travel+=Math.hypot(sailQA.Boat.x-x,sailQA.Boat.z-z);
      payout=Math.max(payout,f.payoutRate);
      if (f.looseLine>.08) {
        looseFrames++;
        if(f.linePull!==0 || f.towLoad!==0) throw Error('松线牵动了竿或船');
      }
    }
    key(false);
    return {id,breaches,crossing,firstDuration,firstPayout,returnPayout,alive,shakeLeft,shakeRight,sprint,air,deepest,circleSweep,steep,roll,travel,haul:f.towedMetres,payout,firstBreach,entry,looseFrames,
      phase:f.phase,zero:!(f.linePull || f.towLoad || f.windRate || f.payoutRate)};
  },{id,draw:FIGHT_DRAW,witness});
}

// Recorded on the natural Rose Swell swordfish (seed 24, step 401) before any landing attempt.
const tower={length:1.9479444968481419,weight:57.99262850590753,heading:4.4505895925855405,
  pull:.75857466572674,load:.4707623246241917,slope:.32478582132181705,angle:-.42193812194963154};

function towStep({capture,shipId,loaded}) {
  const {Boat,Fishing,FLEET,UI,M4,Waves,Weather,OVR,updateBoat,Freight,Anchorage}=sailQA;
  const ship=FLEET.find(row=>row.id===shipId);
  UI.board(ship);
  if (Freight.cargoKg || Anchorage.point) throw Error('the two hulls must both be free and empty');
  Weather.init(OVR.find(row=>row.name==='无风'));
  const weather=Weather.cur, gust={dir:0,k:1};
  Waves.setSea(weather.wind,weather.swell,weather.chop,weather.ripple);
  // Hold the comparison water still; the captured line force is the only changed input.
  Waves.A.fill(0); Waves.Q.fill(0); Waves.shape.fill(0);
  Waves.surge=null; Waves.setBound=0;
  Waves.stormSwell.fill(0); Waves.passageWater.fill(0);
  Waves.update(0);
  const controls={sail:0,steer:0,sheet:0,spill:true,ahead:false};
  Object.assign(Boat,{x:0,z:0,heading:capture.heading,area:0,u:0,v:0,y:0,vy:0,pitch:0,pv:0,roll:0,rv:0,yawRate:0,spill:1,
    waterShip:null});
  Boat.model=M4.trs([Boat.x,Boat.y,Boat.z],Boat.heading,Boat.pitch,Boat.roll);
  Boat.inv=M4.inv(Boat.model);
  updateBoat(Boat,0,controls,weather,gust);
  const species=Fishing.species.find(row=>row.id==='swordfish');
  Object.assign(Fishing,{phase:'fight',catchFish:{species,length:capture.length,weight:capture.weight},towedMetres:0,
    linePull:loaded?capture.pull:0,towLoad:loaded?capture.load:0,lineSlope:capture.slope,angle:capture.angle});
  if (Fishing.fightClass!=='large' || !Boat.waterborne || Boat.ground) throw Error('invalid frozen tow start');
  updateBoat(Boat,1/60,controls,weather,gust);
  return {shipId,loaded,u:Boat.u,v:Boat.v,yawRate:Boat.yawRate,rv:Boat.rv,
    haul:Fishing.towedMetres,afloat:Boat.waterborne && !Boat.ground};
}

function compareTow(rows) {
  const delta=([loaded,free])=>{
    assert.ok(loaded.loaded && !free.loaded && loaded.afloat && free.afloat);
    assert.equal(loaded.shipId,free.shipId);
    assert.equal(free.haul,0,'没有牵力的船不应累计受拉位移');
    assert.ok(loaded.haul>0);
    return Object.fromEntries(['u','v','yawRate','rv'].map(axis=>[axis,loaded[axis]-free[axis]]));
  };
  const [light,heavy]=rows.map(delta);
  for (const axis of ['u','v','yawRate','rv']) {
    assert.ok(Math.sign(light[axis])===Math.sign(heavy[axis]) && Math.abs(light[axis])>Math.abs(heavy[axis])
      && Math.abs(heavy[axis])>1e-6,'同一线载下，白鹭 '+axis+' 的响应应比丹霞大');
  }
  return {light,heavy};
}

async function towPair(browser) {
  const rows=[];
  for (const shipId of ['sloop','junk']) {
    const page=await browser.newPage({viewport:{width:920,height:620}}), pair=[];
    try {
      for (const loaded of [true,false]) {
        await page.goto(game.href+'?test&practice&scene=rose-swell');
        await waitForVoyageFrame(page);
        pair.push(await page.evaluate(towStep,{capture:tower,shipId,loaded}));
      }
    } finally { await page.close(); }
    rows.push(pair);
  }
  return compareTow(rows);
}

runBrowserSmoke(async browser=>{
    console.log('same swordfish load',JSON.stringify(await towPair(browser)));
    const page=await browser.newPage({viewport:{width:920,height:620}}),errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    const tightLine=await trial(page,'scad','tight-line');
    assert.equal(tightLine.phase,'fight');
    assert.ok(Math.abs(tightLine.after-tightLine.before-tightLine.moved)<1e-7,
      'when the rail rises, only the slipping clutch pays out line: '+JSON.stringify(tightLine));
    const tests=[['grouper','follow'],['grouper','counter'],['grouper','recover'],['grouper','deep'],['mahi','high'],['mahi','lower'],['mahi','recover'],['scad','reel'],['scad','gather'],['pacific-saury','reel']];
    const outcomes=[];
    for(const [id,play] of tests) outcomes.push(await trial(page,id,play));
    const [follow,counter,recoveredReef,deep,high,lower,recoveredJump,shoal,gathered,glide]=outcomes;
    console.log(JSON.stringify(outcomes,null,2));
    assert.ok(follow.bed < -.5 && follow.cover>2 && follow.cover<5 && counter.cover===follow.cover);
    assert.ok(follow.peakSide>.70 && counter.peakSide>.70,'侧牵输入通过键盘平滑生效');
    assert.ok(follow.phase==='lost' && follow.message.includes('礁') && counter.phase==='landed' && counter.response==='clear-cover','同一礁坡可将鱼带回开水');
    assert.equal(follow.title,'断线','礁缝磨断的结果不是空钩');
    assert.ok(recoveredReef.phase==='landed' && recoveredReef.peakHold>counter.peakHold,'读出礁坡约一秒后再侧牵，仍来得及解围');
    assert.ok(counter.peakHold<follow.peakHold && deep.cover===null && !deep.cues.includes('cover'));
    // At 1.30 m the line parts on the first run, before the hook tears free.
    // The same 1.10 m fish serves all three jump responses.
    const line=await trial(page,'mahi','high-line');
    assert.ok(line.phase==='lost' && line.title==='断线' && line.message.includes('绷断'));
    assert.ok(high.phase==='lost' && high.message.includes('跃') && lower.phase==='landed' && lower.response==='low-jump','跃水随鱼降竿可保住鱼');
    assert.equal(high.title,'空钩','跃水甩脱而未断线时仍是空钩');
    assert.ok(lower.peakWear<high.peakWear);
    const grind=await trial(page,'black-bream','grind');
    assert.ok(grind.phase==='lost' && grind.title==='空钩' && grind.message.includes('钩口'),'鱼冲时一直硬收会撕开钩口：'+JSON.stringify(grind));
    assert.ok(recoveredJump.phase==='landed' && recoveredJump.peakWear>lower.peakWear,'读到冲出水面约一秒时落竿可救鱼，已有钩伤仍然存在');
    for (const rod of ['shore','deep']) {
      const slackJump=await trial(page,'mahi','slack-jump',rod);
      assert.ok(slackJump.phase==='fight' && slackJump.air>.55 && slackJump.loose>.08 && slackJump.tension>.32,
        rod+' 的跃水负对照须有松线和残余竿身读数：'+JSON.stringify(slackJump));
      assert.deepEqual([slackJump.pull,slackJump.wear],[0,.995],rod+' 松线不得继续撕扯鱼钩，也不抹去旧钩伤');
    }
    assert.ok(shoal.phase==='landed' && glide.phase==='landed' && shoal.cues.includes('return') && !glide.cues.includes('return'));
    assert.ok(glide.elapsed>shoal.elapsed+1,'小群鱼与长身表层鱼的搏斗节奏有差异');
    assert.ok(gathered.phase==='landed' && gathered.response==='gather-slack' && gathered.slackFrames>0,'收回迎船游回时松出的钓线');
    assert.equal(counter.book,counter.response); assert.equal(lower.book,lower.response); assert.equal(gathered.note,gathered.response);
    const bill=await trophyFight(page,'black-marlin'), tuna=await trophyFight(page,'bluefin'), flat=await trophyFight(page,'pacific-halibut');
    console.log(JSON.stringify({bill,tuna,flat}));
    for (const fight of [bill,tuna,flat]) {
      assert.ok(fight.firstDuration>=10 && fight.firstDuration<=15,'第一冲持续十到十五秒');
      assert.ok(fight.firstPayout>0 && fight.returnPayout>0,'第一冲和后续拉锯均实际带走钓线');
      assert.ok(fight.alive>=45 && fight.alive<=90,'88 公斤鱼的整场用时');
    }
    assert.ok(bill.firstBreach>0 && bill.entry>bill.firstBreach && bill.air>1,'枪鱼先加速出水，再落水');
    assert.ok(bill.shakeLeft<-.5 && bill.shakeRight>.5 && !tuna.shakeLeft && !flat.shakeRight,'跳鱼出水时左右甩头');
    assert.ok(tuna.sprint>flat.sprint,'金枪鱼第一轮向外冲，线轮出线比下潜的比目鱼快');
    assert.ok(tuna.circleSweep>.4 && !bill.circleSweep && !flat.circleSweep,'金枪鱼转入持续绕船');
    assert.ok(flat.deepest>tuna.deepest+1 && !flat.air,'大比目鱼在紧线下向深水扎');
    assert.ok([bill,tuna,flat].every(t=>t.travel>.5 && t.roll>1 && t.payout>.1 && t.phase==='landed' && t.zero));
    assert.ok(tuna.haul>0,'绷线时顺牵引方向的实际位移应正常计数');
    assert.ok(tuna.deepest>5,'蓝鳍的第一冲把线带进深水');
    const sail=await trophyFight(page,'sailfish'), sword=await trophyFight(page,'swordfish');
    assert.ok(sail.breaches===2 && bill.breaches===1,'平鳍旗鱼连跃两次，黑枪鱼落水后继续往前');
    assert.ok(sword.crossing>.9 && sword.returnPayout>0,'剑鱼横切后再向外夺线');
    assert.ok([sail,sword].every(f=>f.phase==='landed' && f.alive>=45 && f.alive<=90));
    const raid=await trial(page,'giant-trevally','follow','boat'), turn=await trial(page,'giant-trevally','counter','boat');
    assert.ok(raid.cues.includes('cover') && turn.peakHold<raid.peakHold,'浪人鲹冲向实际礁坡，反向侧牵可缩短贴礁时间');
    const stow=await trophyFight(page,'bluefin','stow');
    assert.ok(stow.phase==='off' && stow.before[2]>0 && stow.distance>0,'大鱼牵船时按 F 收竿，船体继续移动');
    assert.deepEqual(stow.after,stow.before,'收竿瞬间保留纵向、横向和转向速度');
    assert.deepEqual([stow.pull,stow.load],[0,0],'收竿立即撤销钓线牵力');
    console.log('stow',JSON.stringify(stow));
    const slack=await trophyFight(page,'bluefin','slack');
    assert.ok(slack.phase==='fight' && slack.distance>.001 && slack.loose>.08,'松线负对照必须有船体惯性位移');
    assert.deepEqual([slack.pull,slack.load,slack.haul],[0,0,0],'松线位移不能作为受拉位移');
    assert.deepEqual(errors,[]);
});
