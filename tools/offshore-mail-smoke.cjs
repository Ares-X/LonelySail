// Sail from the normal harbour, read two replies and bring the postal crew home.
// Simulation time is advanced between real inputs. Neither hull is moved by the test.
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const {grantFixtureHull,waitForFixtureHull}=require('./fleet-fixture.cjs');
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs/promises');
const {pathToFileURL}=require('node:url');
const {launchBrowser} = require('./browser.cjs');
// The voyage random stream is seeded: the passage home runs on natural weather, and
// an unseeded draw can park the boat in a light-wind lull for longer than the leg allows.
const game=pathToFileURL(path.resolve(process.argv[2] || qaGamePath())).href+'?test&seed=154';
const office=(page,key)=>page.locator('[data-mail-office="'+key+'"]');
const deck=(page,key)=>page.locator('[data-mail-action="'+key+'"]');

async function photograph(page,name) {
  const dir=process.env.MAIL_PHOTOS;
  if (!dir) return;
  await fs.mkdir(dir,{recursive:true});
  await page.evaluate(()=>{sailQA.render();});
  await page.screenshot({path:path.join(dir,name+'.jpg'),quality:90,animations:'disabled'});
}
async function visitOffice(page) {
  if (!await page.locator('#port-office').isVisible()) await page.locator('#port-open').click();
  await page.locator('[data-office="mail"]').click();
}
async function showMap(page) {
  if (await page.locator('#chart').isVisible()) return;
  if (await page.locator('#port-office').isVisible()) await office(page,'map').click();
  else if (await deck(page,'map').isVisible()) await deck(page,'map').click();
  else {await visitOffice(page); await office(page,'map').click();}
}
async function startPilot(page) {
  await page.locator('#passage-rate').selectOption('24');
  await page.locator('#passage-start').click();
  await page.waitForFunction(()=>sailQA.PassagePilot.target!==null);
}

async function readWhileRinging(page,touch) {
  const paper=deck(page,'paper'), plot=page.locator('#mail-plot');
  if (touch) await paper.tap();
  else { await paper.focus(); await page.keyboard.press('Enter'); }
  await plot.waitFor();
  assert.match(await page.locator('.mail-paper-place').innerText(),/航行已暂停/);
  const position=()=>page.evaluate(()=>[sailQA.S.simT,sailQA.S.dist,sailQA.Boat.x,sailQA.Boat.z,sailQA.Boat.heading,sailQA.OffshoreMail.live.hull.x,sailQA.OffshoreMail.live.hull.z]);
  const before=await position();
  await page.evaluate(()=>sailQA.advanceFrame(.2));
  assert.deepEqual(await position(),before,'both boats must stay in place while reading');
  // The visibility event mirrors switching away with the chart still open.
  await page.evaluate(()=>{
    Object.defineProperty(document,'hidden',{configurable:true,value:true});
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.waitForFunction(()=>sailQA.Snd.ctx.state==='suspended',null,{polling:20});
  await page.evaluate(()=>{
    delete document.hidden;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.waitForFunction(()=>sailQA.Snd.ctx.state==='running');
  await page.waitForFunction(()=>!sailQA.Mailwatch.echoTimer && sailQA.byId('mail-paper-reply').textContent.includes('两声回铃'));
  await page.waitForFunction(()=>window.finishedMailBells===2);
  assert.deepEqual(await position(),before,'listening must not resume either boat');
  assert.equal(await page.evaluate(()=>sailQA.OffshoreMail.live.bearings.length),1);
  if (touch) await page.locator('#mail-paper-close').tap();
  else await page.keyboard.press('Escape');
  await page.waitForFunction(()=>!sailQA.byId('mail-paper').open);
  const resumed=await page.evaluate(()=>{
    const t=sailQA.S.simT;
    sailQA.advanceFrame(.05);
    return [sailQA.S.simT-t,sailQA.manualPace.fast && sailQA.manualPace.available()?3:1];
  });
  assert.ok(Math.abs(resumed[0]-.05*resumed[1])<1e-6,'the selected hand-sailing pace returns');

  // Read the same fix with a 24x passage active, then hand the helm back.
  await showMap(page); await startPilot(page);
  await page.evaluate(()=>sailQA.advanceFrame(.12));
  const route=await page.evaluate(()=>[sailQA.PassagePilot.target.id,sailQA.PassagePilot.effectiveRate,sailQA.PassagePilot.rate]);
  await paper.click();
  const piloting=await position();
  await page.evaluate(()=>sailQA.advanceFrame(.2));
  assert.deepEqual(await position(),piloting);
  await page.locator('#mail-paper-close').click();
  assert.deepEqual(await page.evaluate(()=>[sailQA.PassagePilot.target.id,sailQA.PassagePilot.effectiveRate,sailQA.PassagePilot.rate]),route);
  assert.equal(route[2],24);
  await page.evaluate(()=>sailQA.advanceFrame(.05));
  assert.ok((await position())[0]>piloting[0]);
  await page.locator('#passage-helm').click();
}
// Hold A/D just as a player following the compass or a visible boat does.
// Each batch yields to IndexedDB and the browser between simulated sailing legs.
async function move(page,leg) {
  let total=0, last, pictured=false, changes=0, recoveries=0;
  while (total<leg.limit) {
    last=await page.evaluate(leg=>{
      function press(key,down) {
        if (!!sailQA.Keys['Key'+key]!==down) window.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code:'Key'+key,key:key.toLowerCase()}));
      }
      let reached=false, ground=false, n=0, shorten=false, resumePilot=false;
      for(;n<500;n++){
        const trip=sailQA.OffshoreMail.live, fix=sailQA.OffshoreMail.fix();
        if (leg.towing && trip.stage==='aboard') break;
        let dest=leg.point, keep=.87, aim;
        if (leg.kind==='out' || leg.kind==='home') {
          dest=sailQA.Chart.target; reached=leg.kind==='out' ? sailQA.courseTo(dest).range<290 : fix.canLand;
          shorten=leg.kind==='home' && trip.stage==='tow' && trip.line==='long' && fix.homeRange<105 && fix.strain<.35 && Math.hypot(sailQA.Boat.u,sailQA.Boat.v)<1.5;
          if (reached || shorten) break;
          if (sailQA.PassagePilot.target) {
            press('X',trip.stage==='tow' && (fix.strain>.55 || (sailQA.Keys.KeyX && fix.strain>.35)));
            sailQA.step(.05,0); ground ||=sailQA.Boat.ground>0; continue;
          }
          if (trip.stage==='tow') keep=fix.homeRange<110 ? .42 : .64;
          const chart=sailQA.Chart.pilotage();
          aim=chart.aim==null?undefined:-chart.aim*sailQA.radiansPerDegree;
        } else if (leg.kind==='board') {
          const hull=trip.hull, offset=leg.offset;
          dest={x:hull.x+offset.x,z:hull.z+offset.z};
          reached=trip.stage==='search' ? fix.canBoard : fix.canTow;
          keep=fix.range<16 ? .34 : fix.range<38 ? .56 : .93;
        } else {
          const dx=sailQA.Globe.dx(sailQA.Weather.absX()-leg.from.x), dz=sailQA.Weather.absZ()-leg.from.z;
          reached=Math.hypot(dx,dz)>=148 && Math.abs(dx*Math.cos(leg.angle)-dz*Math.sin(leg.angle))>=112;
        }
        if (reached) break;
        const bearing=sailQA.courseTo(dest).bearing*sailQA.radiansPerDegree;
        const wind=Math.atan2(-sailQA.Boat.tw[0],-sailQA.Boat.tw[1]);
        const relative=sailQA.angWrap(-bearing-wind);
        const close=1.18;
        const tack=Math.abs(relative)>.40?Math.sign(relative):Math.sign(sailQA.angWrap(sailQA.Boat.heading-wind)) || 1;
        const desired=aim ?? (Math.abs(relative)<close ? wind+tack*close : -bearing);
        const slip=sailQA.clamp(Math.atan2(sailQA.Boat.v, Math.max(1,sailQA.Boat.u)),-.19,.19);
        const current=sailQA.angWrap(sailQA.Boat.heading-wind), target=sailQA.angWrap(desired-wind);
        let turn=sailQA.angWrap(target-current-slip);
        // A free hull can gybe around the lee. A boat under tow takes the short turn.
        if (trip.stage!=='tow' && current*target<0 && Math.abs(current-target)<Math.PI) turn-=Math.sign(turn)*sailQA.TAU;
        const error=(turn-1.5*sailQA.Boat.yawRate)*(sailQA.Boat.u-sailQA.Boat.waterFlow[5]<-.07?-1:1);
        press('A',error>.04); press('D',error<-.04);
        press('W',sailQA.Boat.area<keep-.03); press('S',sailQA.Boat.area>keep+.03);
        const towLoad=trip.stage==='tow' && (fix.strain>.55 || Math.hypot(sailQA.Boat.u,sailQA.Boat.v)>3.2);
        press('X',towLoad || (leg.kind==='board' && fix.range<23 && Math.hypot(sailQA.Boat.u,sailQA.Boat.v)>1.15));
        sailQA.step(.05,0); ground ||=sailQA.Boat.ground>0;
      }
      if (leg.kind==='home' && sailQA.OffshoreMail.live.stage==='tow' && !sailQA.PassagePilot.target && sailQA.OffshoreMail.fix().homeRange>210 &&
          sailQA.OffshoreMail.strain<.42 && ['direct','tack'].includes(sailQA.Chart.pilotage().mode)) resumePilot=true;
      if (reached || resumePilot) sailQA.resetInput();
      sailQA.step(.001); sailQA.UI.t=0; sailQA.UI.update(.12,sailQA.Weather.cur); sailQA.Mailwatch.update();
      const f=sailQA.OffshoreMail.fix();
      return {reached,shorten,resumePilot,ground,n,pilot:!!sailQA.PassagePilot.target,stage:sailQA.OffshoreMail.live?.stage,range:Math.round(f.range),home:Math.round(f.homeRange),
        speed:Math.hypot(sailQA.Boat.u,sailQA.Boat.v).toFixed(1),area:sailQA.Boat.area.toFixed(2),leg:sailQA.Chart.pilotage().mode,chart:sailQA.Chart.target?.name,port:sailQA.harbourAt()?.id};
    },leg);
    total+=last.n*.05;
    assert.ok(!last.ground,'Grounded on '+leg.kind+' '+JSON.stringify(last));
    if (leg.towing && last.stage==='aboard') {
      assert.ok(++recoveries<=2,'The line kept slipping under load');
      await approach(page); await deck(page,'tow').click();
      await page.waitForFunction(()=>sailQA.OffshoreMail.live.stage==='tow');
      await showMap(page); await startPilot(page); continue;
    }
    if (last.resumePilot && !last.reached) {
      assert.ok(++changes<36,'Too many passage handovers '+JSON.stringify(last));
      await showMap(page); await startPilot(page);
    }
    if (last.shorten) {
      await deck(page,'line').click();
      await page.waitForFunction(()=>sailQA.OffshoreMail.live.line==='short');
    }
    if (!pictured && leg.kind==='home' && last.stage==='tow' && last.range>20 && +last.speed>1) {
      pictured=true;
      const glance=deck(page,'glance');
      await glance.click(); await page.waitForFunction(()=>document.querySelector('[data-mail-action=glance]').getAttribute('aria-pressed')==='true');
      await page.evaluate(()=>sailQA.advanceFrame(.04));
      await photograph(page,'回望缆尾');
      await glance.click(); assert.equal(await glance.getAttribute('aria-pressed'),'false');
    }
    if (last.reached) {
      if (last.pilot) await page.locator('#passage-helm').click();
      return Math.round(total);
    }
  }
  assert.fail('Unfinished '+leg.kind+' after '+total+' s '+JSON.stringify(last));
}
async function approach(page) {
  const offset=await page.evaluate(()=>{
    const f=sailQA.OffshoreMail.fix(), a=f.bearing*sailQA.radiansPerDegree;
    return {x:3.4*Math.cos(a),z:3.4*Math.sin(a)};
  });
  return move(page,{kind:'board',offset,limit:460});
}

async function play(browser,towing) {
  const context=await browser.newContext({viewport:towing?{width:1040,height:750}:{width:390,height:844},hasTouch:!towing});
  const page=await context.newPage(), errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  // Both crews see the same report and drifting hull before making their choice.
  // Keep real owner and receipt tokens; only the one-word route seed is fixed.
  await page.addInitScript(()=>{
    const get=crypto.getRandomValues.bind(crypto);
    crypto.getRandomValues=array=>{
      if (array instanceof Uint32Array && array.length===1) {array[0]=203; return array;}
      return get(array);
    };
  });
  const ready=()=>page.evaluate(()=>sailQA.Ledger.ready.then(()=>true));
  const stage=name=>page.waitForFunction(s=>sailQA.OffshoreMail.live?.stage===s,name);
  try {
    await page.goto(game); await ready();
    if (!towing) {
      await grantFixtureHull(page,'junk');
      await page.keyboard.press('b');
      await page.locator('[data-ship=junk]').click();
      await waitForFixtureHull(page,'junk');
    }
    assert.equal(await page.evaluate(()=>sailQA.Boat.ship.id),towing?'sloop':'junk');
    await visitOffice(page);
    await office(page,'start-mirror').click(); await stage('search');
    await showMap(page); await startPilot(page);
    const outward=await move(page,{kind:'out',limit:3000});
    await page.evaluate(()=>{
      const tone=sailQA.Snd.tone;
      window.finishedMailBells=0;
      sailQA.Snd.tone=function(...args) {
        const voice=tone.apply(this,args);
        if (args[2]===636) voice.addEventListener('ended',()=>{
          if (++window.finishedMailBells===2) sailQA.Snd.tone=tone;
        },{once:true});
        return voice;
      };
    });
    await deck(page,'sound').click();
    await page.waitForFunction(()=>sailQA.OffshoreMail.live.bearings.length===1);
    await readWhileRinging(page,!towing);
    const crossing=await page.evaluate(()=>{
      const {x,z,bearing}=sailQA.OffshoreMail.live.bearings[0], angle=-bearing*sailQA.radiansPerDegree;
      const wind=Math.atan2(-sailQA.Boat.tw[0],-sailQA.Boat.tw[1]);
      const candidates=[angle+1,angle-1];
      const cost=course=>Math.abs(sailQA.angWrap(course-sailQA.Boat.heading))+3*Math.max(0,1.2-Math.abs(sailQA.angWrap(course-wind)));
      candidates.sort((a,b)=>cost(a)-cost(b));
      const course=candidates[0];
      return {kind:'cross',from:{x,z},angle,point:{x:x+350*Math.sin(course),z:z+350*Math.cos(course)},limit:290};
    });
    await move(page,crossing);
    await deck(page,'sound').click();
    await page.waitForFunction(()=>sailQA.OffshoreMail.live.bearings.length===2);
    const bearings=await page.evaluate(()=>sailQA.OffshoreMail.live.bearings.map(({x,z,bearing})=>({x,z,bearing})));
    assert.ok(Math.hypot(bearings[1].x-bearings[0].x,bearings[1].z-bearings[0].z)>35);
    await deck(page,'paper').click();
    await page.locator('#mail-plot').waitFor();
    // Two bearings only ten degrees apart did not give a reliable fix,
    // but the deck urged the player to mark one anyway (seed 17).
    const uncertain=await page.evaluate(()=>{
      const {OffshoreMail,Mailwatch,byId}=sailQA;
      const notes=OffshoreMail.live.bearings, second=notes[1].bearing;
      try {
        notes[1].bearing=(notes[0].bearing+10)%360;
        Mailwatch.update();
        return [byId('mail-cue').textContent,byId('mail-paper-hint').textContent];
      } finally {notes[1].bearing=second;Mailwatch.update();}
    });
    for (const hint of uncertain) {
      assert.match(hint,/再听一次/);
      assert.doesNotMatch(hint,/圈/);
    }
    assert.match(await page.locator('#mail-cue').textContent(),/圈出搜索区/);
    assert.match(await page.locator('#mail-paper-hint').innerText(),/圈出搜索区/);
    const pencil=await page.evaluate(()=>{
      // Mark the intersection measured from the two compass readings, without using the boat position.
      const [a,b]=sailQA.OffshoreMail.live.bearings;
      const first=a.bearing*sailQA.radiansPerDegree, second=b.bearing*sailQA.radiansPerDegree;
      const dx=sailQA.Globe.dx(b.x-a.x), dz=b.z-a.z, cross=Math.sin(second-first);
      if (Math.abs(cross)<.21) return null;
      const along=(dx*Math.cos(second)+dz*Math.sin(second))/cross;
      const v=sailQA.Mailwatch.view, plot=sailQA.byId('mail-plot').getBoundingClientRect();
      return {x:(v.tx+v.scale*along*Math.sin(first))*plot.width/450,
        y:(v.ty-v.scale*along*Math.cos(first))*plot.height/226};
    });
    assert.ok(pencil,'Bearings should cross on the sheet: '+JSON.stringify(bearings));
    await page.locator('#mail-plot').click({position:pencil});
    await page.waitForFunction(()=>!!sailQA.OffshoreMail.live.guess);
    await photograph(page,(towing?'桌面':'手机')+'-两次听向');
    await page.locator('#mail-paper-close').click();
    await approach(page); await photograph(page,(towing?'桌面':'手机')+'-靠上邮艇');
    await deck(page,'board').click(); await stage('aboard');
    if (towing) {
      await deck(page,'tow').click(); await stage('tow');
      assert.equal(await page.evaluate(()=>sailQA.OffshoreMail.live.line),'long');
      await deck(page,'line').click(); await page.waitForFunction(()=>sailQA.OffshoreMail.live.line==='short');
      const paid=await page.evaluate(()=>{sailQA.step(.1,0); return sailQA.OffshoreMail.live.hull.lineOut;});
      assert.ok(paid>19 && paid<20,'The crew should only start hauling the long line in the first instant');
      await deck(page,'release').click(); await stage('aboard');
      await approach(page); await deck(page,'tow').click(); await stage('tow');
      if (await page.evaluate(()=>sailQA.OffshoreMail.live.line==='short')) {
        await deck(page,'line').click(); await page.waitForFunction(()=>sailQA.OffshoreMail.live.line==='long');
      }
    } else {await deck(page,'ride').click(); await stage('ride');}
    const id=await page.evaluate(()=>sailQA.OffshoreMail.live.id);
    await visitOffice(page); await office(page,'pause').click();
    await page.waitForFunction(()=>!sailQA.OffshoreMail.live || sailQA.OffshoreMail.live.paused);
    await page.reload(); await ready(); await visitOffice(page); await office(page,'resume').click();
    await stage(towing?'tow':'ride');
    assert.equal(await page.evaluate(()=>sailQA.OffshoreMail.live.id),id);
    await showMap(page); await startPilot(page);
    const back=await move(page,{kind:'home',towing,limit:2800});
    if (towing && process.env.MAIL_PHOTOS) {
      await deck(page,'glance').click();
      await page.evaluate(()=>sailQA.advanceFrame(.04));
      await photograph(page,'拖艇-泊区接缆');
      await deck(page,'glance').click();
    }
    await visitOffice(page);
    const before=await page.evaluate(()=>sailQA.Ledger.state.coins);
    await office(page,'land').click();
    await page.waitForFunction(()=>!sailQA.Ledger.state.offshoreMail.active);
    const result=await page.evaluate(()=>({coins:sailQA.Ledger.state.coins,last:sailQA.Ledger.state.offshoreMail.last}));
    assert.equal(result.last.outcome,towing?'tow':'ride');
    assert.equal(result.coins,before+result.last.pay);
    await page.evaluate(()=>sailQA.OffshoreMail.act('land').catch(()=>{}));
    assert.equal(await page.evaluate(()=>sailQA.Ledger.state.coins),result.coins);
    assert.deepEqual(await page.evaluate(()=>sailQA.Ledger.state.offshoreMail.log.mirror),result.last);
    await photograph(page,(towing?'拖艇':'载人')+'-港口回信');
    await page.reload(); await ready(); await visitOffice(page);
    assert.ok(await office(page,'land').count()===0 || await office(page,'land').isDisabled());
    assert.deepEqual(await page.evaluate(()=>({coins:sailQA.Ledger.state.coins,last:sailQA.Ledger.state.offshoreMail.last})),result);
    assert.ok(await office(page,'start-squall').isDisabled(),'White’s nearshore grade cannot accept the storm run');
    await page.keyboard.press('Escape');
    await grantFixtureHull(page,'corsair');
    await page.keyboard.press('b');
    await page.locator('[data-ship=corsair]').click();
    await page.waitForFunction(()=>sailQA.Boat.ship.id==='corsair');
    await visitOffice(page);
    await office(page,'start-squall').click(); await stage('search');
    const next=await page.evaluate(()=>({route:sailQA.OffshoreMail.live.route,snubber:!!sailQA.OffshoreMail.live.snubber,lines:sailQA.OffshoreMail.live.bearings.length}));
    assert.equal(next.route,'squall');
    assert.equal(next.snubber,towing,'the recovered hull supplies the next tow');
    assert.equal(next.lines,towing?0:1,'the messenger passes the next search a bearing');
    assert.deepEqual(errors,[]);
    console.log(towing?'拖艇返港':'载人返港',{outward,back,result});
    return result.last;
  } finally {await context.close();}
}
(async()=>{
  const browser=await launchBrowser();
  try {
    const ride=await play(browser,false), tow=await play(browser,true);
    assert.notDeepEqual(ride,tow);
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
