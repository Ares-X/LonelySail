// Sail from the normal harbour, read two replies and bring the postal crew home.
// Simulation time is advanced between real inputs. Neither hull is moved by the test.
'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs/promises');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright');
const game=pathToFileURL(path.resolve(process.argv[2] || path.join(__dirname,'..','lone_sail_v2.html'))).href+'?test';
const office=(page,key)=>page.locator('[data-mail-office="'+key+'"]');
const deck=(page,key)=>page.locator('[data-mail-action="'+key+'"]');

async function photograph(page,name) {
  const dir=process.env.MAIL_PHOTOS;
  if (!dir) return;
  await fs.mkdir(dir,{recursive:true});
  await page.evaluate(()=>{GAME.render();});
  await page.screenshot({path:path.join(dir,name+'.jpg'),quality:90,animations:'disabled'});
}
async function visitOffice(page) {
  if (!await page.locator('#port-office').isVisible()) await page.locator('#port-open').click();
  await page.locator('[data-office="freight"]').click();
}
async function showMap(page) {
  if (await page.locator('#chart').isVisible()) return;
  if (await page.locator('#port-office').isVisible()) await office(page,'map').click();
  else if (await deck(page,'map').isVisible()) await deck(page,'map').click();
  else {await visitOffice(page); await office(page,'map').click();}
}
async function startPilot(page) {
  await page.evaluate(()=>{UI.t=0;UI.update(.12,Weather.cur);});
  await page.locator('#passage-rate').selectOption('24');
  await page.locator('#passage-start').click();
  await page.waitForFunction(()=>PassagePilot.target!==null);
}
// Hold A/D just as a player following the compass or a visible boat does.
// Each batch yields to IndexedDB and the browser between simulated sailing legs.
async function move(page,leg) {
  let total=0, last;
  while (total<leg.limit) {
    last=await page.evaluate(leg=>{
      function press(key,down) {
        if (!!Keys['Key'+key]!==down) window.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code:'Key'+key,key:key.toLowerCase()}));
      }
      let reached=false, ground=false, n=0;
      for(;n<500;n++){
        const trip=OffshoreMail.live, fix=OffshoreMail.fix();
        let dest=leg.point, keep=.87, aim;
        if (leg.kind==='out' || leg.kind==='home') {
          const chart=Chart.pilotage();
          dest=Chart.target; aim=chart.aim==null?undefined:-chart.aim*radiansPerDegree;
          reached=leg.kind==='out' ? courseTo(dest).range<290 : fix.canLand;
          if (!reached && PassagePilot.target) {GAME.step(.05,0);ground ||=Boat.ground>0;continue;}
        } else if (leg.kind==='board') {
          const hull=trip.hull, offset=leg.offset;
          dest={x:hull.x+offset.x,z:hull.z+offset.z};
          reached=trip.stage==='search' ? fix.canBoard : fix.canTow;
          keep=fix.range<16 ? .34 : fix.range<38 ? .56 : .93;
        } else {
          const dx=Globe.dx(Weather.absX()-leg.from.x), dz=Weather.absZ()-leg.from.z;
          reached=Math.hypot(dx,dz)>=70 && Math.abs(dx*Math.cos(leg.angle)-dz*Math.sin(leg.angle))>32;
        }
        if (reached) break;
        const bearing=courseTo(dest).bearing*radiansPerDegree;
        const wind=Math.atan2(-Boat.tw[0],-Boat.tw[1]);
        const relative=angWrap(-bearing-wind);
        const close=1.18;
        const tack=Math.abs(relative)>.40?Math.sign(relative):Math.sign(angWrap(Boat.heading-wind)) || 1;
        const desired=aim ?? (Math.abs(relative)<close ? wind+tack*close : -bearing);
        const slip=clamp(Math.atan2(Boat.v, Math.max(1,Boat.u)),-.19,.19);
        const current=angWrap(Boat.heading-wind), target=angWrap(desired-wind);
        let turn=angWrap(target-current-slip);
        // Gybe when the shorter turn would leave a slow hull head to wind.
        if (current*target<0 && Math.abs(current-target)<Math.PI) turn-=Math.sign(turn)*TAU;
        const error=(turn-1.5*Boat.yawRate)*(Boat.u-Boat.waterFlow[5]<-.07?-1:1);
        press('A',error>.04); press('D',error<-.04);
        press('W',Boat.area<keep-.03); press('S',Boat.area>keep+.03);
        press('X',leg.kind==='board' && fix.range<23 && Math.hypot(Boat.u,Boat.v)>1.15);
        GAME.step(.05,0); ground ||=Boat.ground>0;
      }
      if (reached) {if(PassagePilot.target) PassagePilot.stop(); resetInput();}
      GAME.step(.001); UI.t=0; UI.update(.12,Weather.cur); Mailwatch.update();
      const f=OffshoreMail.fix();
      return {reached,ground,n,stage:OffshoreMail.live?.stage,range:Math.round(f.range),home:Math.round(f.homeRange),
        speed:Math.hypot(Boat.u,Boat.v).toFixed(1),chart:Chart.target?.name,port:PortOffice.atPort()?.id};
    },leg);
    total+=last.n*.05;
    assert.ok(!last.ground,'Grounded on '+leg.kind+' '+JSON.stringify(last));
    if (last.reached) return Math.round(total);
  }
  assert.fail('Unfinished '+leg.kind+' after '+total+' s '+JSON.stringify(last));
}
async function approach(page) {
  const offset=await page.evaluate(()=>{
    const f=OffshoreMail.fix(), a=f.bearing*radiansPerDegree;
    return {x:3.4*Math.cos(a),z:3.4*Math.sin(a)};
  });
  return move(page,{kind:'board',offset,limit:460});
}

async function play(browser,towing) {
  const context=await browser.newContext({viewport:towing?{width:1040,height:750}:{width:390,height:844},hasTouch:!towing});
  const page=await context.newPage(), errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const ready=()=>page.evaluate(()=>Ledger.ready.then(()=>true));
  const stage=name=>page.waitForFunction(s=>OffshoreMail.live?.stage===s,name);
  try {
    await page.goto(game); await ready(); await visitOffice(page);
    const migrated=await page.evaluate(()=>{
      const old=Ledger.fresh(); old.coins=137; delete old.offshoreMail;
      const read=Ledger.readAccount(old); return {active:read.offshoreMail.active,coins:read.coins};
    });
    assert.deepEqual(migrated,{active:null,coins:137});
    await office(page,'start-mirror').click(); await stage('search');
    await showMap(page); await startPilot(page);
    const outward=await move(page,{kind:'out',limit:3000});
    await deck(page,'sound').click();
    await page.waitForFunction(()=>OffshoreMail.live.bearings.length===1);
    const crossing=await page.evaluate(()=>{
      const {x,z,bearing}=OffshoreMail.live.bearings[0], angle=-bearing*radiansPerDegree;
      const wind=Math.atan2(-Boat.tw[0],-Boat.tw[1]);
      const candidates=[angle+1,angle-1];
      const cost=course=>Math.abs(angWrap(course-Boat.heading))+3*Math.max(0,1.2-Math.abs(angWrap(course-wind)));
      candidates.sort((a,b)=>cost(a)-cost(b));
      const course=candidates[0];
      return {kind:'cross',from:{x,z},angle,point:{x:x+350*Math.sin(course),z:z+350*Math.cos(course)},limit:290};
    });
    await move(page,crossing);
    await deck(page,'sound').click();
    await page.waitForFunction(()=>OffshoreMail.live.bearings.length===2);
    const bearings=await page.evaluate(()=>OffshoreMail.live.bearings.map(({x,z,bearing})=>({x,z,bearing})));
    assert.ok(Math.hypot(bearings[1].x-bearings[0].x,bearings[1].z-bearings[0].z)>35);
    await deck(page,'paper').click();
    await page.locator('#mail-plot').waitFor();
    await photograph(page,(towing?'桌面':'手机')+'-两次听向');
    await page.locator('#mail-paper-close').click();
    await approach(page); await photograph(page,(towing?'桌面':'手机')+'-靠上邮艇');
    await deck(page,'board').click(); await stage('aboard');
    if (towing) {
      await deck(page,'tow').click(); await stage('tow');
      const line=await page.evaluate(()=>OffshoreMail.live.line);
      await deck(page,'line').click(); await page.waitForFunction(l=>OffshoreMail.live.line!==l,line);
      await deck(page,'release').click(); await stage('aboard');
      await approach(page); await deck(page,'tow').click(); await stage('tow');
      if (await page.evaluate(()=>OffshoreMail.live.line==='short')) {
        await deck(page,'line').click(); await page.waitForFunction(()=>OffshoreMail.live.line==='long');
      }
    } else {await deck(page,'ride').click(); await stage('ride');}
    const id=await page.evaluate(()=>OffshoreMail.live.id);
    await visitOffice(page); await office(page,'pause').click();
    await page.waitForFunction(()=>!OffshoreMail.live || OffshoreMail.live.paused);
    await page.reload(); await ready(); await visitOffice(page); await office(page,'resume').click();
    await stage(towing?'tow':'ride');
    assert.equal(await page.evaluate(()=>OffshoreMail.live.id),id);
    await showMap(page); await startPilot(page);
    const back=await move(page,{kind:'home',limit:3100});
    await visitOffice(page);
    const before=await page.evaluate(()=>Ledger.state.coins);
    await office(page,'land').click();
    await page.waitForFunction(()=>!Ledger.state.offshoreMail.active);
    const result=await page.evaluate(()=>({coins:Ledger.state.coins,last:Ledger.state.offshoreMail.last}));
    assert.equal(result.last.outcome,towing?'tow':'ride');
    assert.ok(result.coins>=before);
    assert.deepEqual(await page.evaluate(()=>Ledger.state.offshoreMail.log.mirror),result.last);
    await photograph(page,(towing?'拖艇':'载人')+'-港口回信');
    await page.reload(); await ready(); await visitOffice(page);
    assert.ok(await office(page,'land').count()===0 || await office(page,'land').isDisabled());
    assert.deepEqual(await page.evaluate(()=>({coins:Ledger.state.coins,last:Ledger.state.offshoreMail.last})),result);
    await office(page,'start-squall').click(); await stage('search');
    const next=await page.evaluate(()=>({route:OffshoreMail.live.route,snubber:!!OffshoreMail.live.snubber,lines:OffshoreMail.live.bearings.length}));
    assert.equal(next.route,'squall');
    assert.equal(next.snubber,towing,'the recovered hull supplies the next tow');
    assert.equal(next.lines,towing?0:1,'the messenger passes the next search a bearing');
    assert.deepEqual(errors,[]);
    console.log(towing?'拖艇返港':'载人返港',{outward,back,result});
    return result.last;
  } finally {await context.close();}
}
(async()=>{
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL || 'chrome',args:process.platform==='darwin'?['--use-angle=metal']:[]});
  try {
    const ride=await play(browser,false), tow=await play(browser,true);
    assert.notDeepEqual(ride,tow);
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
