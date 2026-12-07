// Sail from the normal harbour, read two replies and bring the postal crew home.
// Simulation time is advanced between real inputs. Neither hull is moved by the test.
'use strict';
const {grantFixtureHull,waitForFixtureHull}=require('./fleet-fixture.cjs');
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
  await page.waitForFunction(()=>PassagePilot.target!==null);
}

async function readWhileRinging(page,touch) {
  const paper=deck(page,'paper'), plot=page.locator('#mail-plot');
  if (touch) await paper.tap();
  else { await paper.focus(); await page.keyboard.press('Enter'); }
  await plot.waitFor();
  assert.match(await page.locator('.mail-paper-place').innerText(),/航行已暂停/);
  const position=()=>page.evaluate(()=>[S.simT,S.dist,Boat.x,Boat.z,Boat.heading,OffshoreMail.live.hull.x,OffshoreMail.live.hull.z]);
  const before=await position();
  await page.evaluate(()=>advanceFrame(.2));
  assert.deepEqual(await position(),before,'both boats must stay in place while reading');
  // The visibility event mirrors switching away with the chart still open.
  await page.evaluate(()=>{
    Object.defineProperty(document,'hidden',{configurable:true,value:true});
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.waitForFunction(()=>Snd.ctx.state==='suspended',null,{polling:20});
  await page.evaluate(()=>{
    delete document.hidden;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.waitForFunction(()=>Snd.ctx.state==='running');
  await page.waitForFunction(()=>!Mailwatch.echoTimer && byId('mail-paper-reply').textContent.includes('两声回铃'));
  await page.waitForFunction(()=>window.finishedMailBells===2);
  assert.deepEqual(await position(),before,'listening must not resume either boat');
  assert.equal(await page.evaluate(()=>OffshoreMail.live.bearings.length),1);
  if (touch) await page.locator('#mail-paper-close').tap();
  else await page.keyboard.press('Escape');
  await page.waitForFunction(()=>!byId('mail-paper').open);
  const resumed=await page.evaluate(()=>{
    const t=S.simT;
    advanceFrame(.05);
    return [S.simT-t,manualPace.fast && manualPace.available()?3:1];
  });
  assert.ok(Math.abs(resumed[0]-.05*resumed[1])<1e-6,'the selected hand-sailing pace returns');

  // Read the same fix with a 24x passage active, then hand the helm back.
  await showMap(page); await startPilot(page);
  await page.evaluate(()=>advanceFrame(.12));
  const route=await page.evaluate(()=>[PassagePilot.target.id,PassagePilot.effectiveRate,PassagePilot.rate]);
  await paper.click();
  const piloting=await position();
  await page.evaluate(()=>advanceFrame(.2));
  assert.deepEqual(await position(),piloting);
  await page.locator('#mail-paper-close').click();
  assert.deepEqual(await page.evaluate(()=>[PassagePilot.target.id,PassagePilot.effectiveRate,PassagePilot.rate]),route);
  assert.equal(route[2],24);
  await page.evaluate(()=>advanceFrame(.05));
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
        if (!!Keys['Key'+key]!==down) window.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code:'Key'+key,key:key.toLowerCase()}));
      }
      let reached=false, ground=false, n=0, shorten=false, resumePilot=false;
      for(;n<500;n++){
        const trip=OffshoreMail.live, fix=OffshoreMail.fix();
        if (leg.towing && trip.stage==='aboard') break;
        let dest=leg.point, keep=.87, aim;
        if (leg.kind==='out' || leg.kind==='home') {
          dest=Chart.target; reached=leg.kind==='out' ? courseTo(dest).range<290 : fix.canLand;
          shorten=leg.kind==='home' && trip.stage==='tow' && trip.line==='long' && fix.homeRange<105 && fix.range<15 && Math.abs(Boat.u)<1.5;
          if (reached || shorten) break;
          if (PassagePilot.target) {
            press('X',trip.stage==='tow' && (fix.strain>.55 || (Keys.KeyX && fix.strain>.35)));
            GAME.step(.05,0); ground ||=Boat.ground>0; continue;
          }
          if (trip.stage==='tow') keep=fix.homeRange<110 ? .42 : .64;
          const chart=Chart.pilotage();
          aim=chart.aim==null?undefined:-chart.aim*radiansPerDegree;
        } else if (leg.kind==='board') {
          const hull=trip.hull, offset=leg.offset;
          dest={x:hull.x+offset.x,z:hull.z+offset.z};
          reached=trip.stage==='search' ? fix.canBoard : fix.canTow;
          keep=fix.range<16 ? .34 : fix.range<38 ? .56 : .93;
        } else {
          const dx=Globe.dx(Weather.absX()-leg.from.x), dz=Weather.absZ()-leg.from.z;
          reached=Math.hypot(dx,dz)>=148 && Math.abs(dx*Math.cos(leg.angle)-dz*Math.sin(leg.angle))>=112;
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
        const towLoad=trip.stage==='tow' && (fix.strain>.55 || Math.hypot(Boat.u,Boat.v)>3.2);
        press('X',towLoad || (leg.kind==='board' && fix.range<23 && Math.hypot(Boat.u,Boat.v)>1.15));
        GAME.step(.05,0); ground ||=Boat.ground>0;
      }
      if (leg.kind==='home' && OffshoreMail.live.stage==='tow' && !PassagePilot.target && OffshoreMail.fix().homeRange>210 &&
          OffshoreMail.strain<.42 && ['direct','tack'].includes(Chart.pilotage().mode)) resumePilot=true;
      if (reached || resumePilot) resetInput();
      GAME.step(.001); UI.t=0; UI.update(.12,Weather.cur); Mailwatch.update();
      const f=OffshoreMail.fix();
      return {reached,shorten,resumePilot,ground,n,pilot:!!PassagePilot.target,stage:OffshoreMail.live?.stage,range:Math.round(f.range),home:Math.round(f.homeRange),
        speed:Math.hypot(Boat.u,Boat.v).toFixed(1),area:Boat.area.toFixed(2),leg:Chart.pilotage().mode,chart:Chart.target?.name,port:PortOffice.atPort()?.id};
    },leg);
    total+=last.n*.05;
    if (process.env.MAIL_TRACE && leg.towing && total%100<25) console.log('towTrace',total,JSON.stringify(await page.evaluate(()=>{
      const p=Chart.pilotage(), fix=OffshoreMail.fix();
      return {clock:S.wt,sim:S.simT,spd:Boat.u,wind:Weather.cur.wind,risk:SeaRisk.current.id,from:Weather.windBearing(Weather.cur.storm),
        heading:Boat.heading,aim:PassagePilot.heading,pilot:!!PassagePilot.target,tack:p.tack,mode:p.mode,x:Weather.absX(),z:Weather.absZ(),
        goal:Chart.target?.name,d:fix.homeRange,strain:fix.strain,watch:PassagePilot.towWatch,phase:VoyageSurvival.phase,
        bearing:p.aim,turn:p.turn,waypoint:p.points?.[0],wpt:p.nav?.range};
    })));

    assert.ok(!last.ground,'Grounded on '+leg.kind+' '+JSON.stringify(last));
    if (leg.towing && last.stage==='aboard') {
      assert.ok(++recoveries<=2,'The line kept slipping under load');
      await approach(page); await deck(page,'tow').click();
      await page.waitForFunction(()=>OffshoreMail.live.stage==='tow');
      await showMap(page); await startPilot(page); continue;
    }
    if (last.resumePilot && !last.reached) {
      assert.ok(++changes<36,'Too many passage handovers '+JSON.stringify(last));
      await showMap(page); await startPilot(page);
    }
    if (last.shorten) {
      await deck(page,'line').click();
      await page.waitForFunction(()=>OffshoreMail.live.line==='short');
    }
    if (!pictured && leg.kind==='home' && last.stage==='tow' && last.range>20 && +last.speed>1) {
      pictured=true;
      const glance=deck(page,'glance');
      await glance.click(); await page.waitForFunction(()=>document.querySelector('[data-mail-action=glance]').getAttribute('aria-pressed')==='true');
      await page.evaluate(()=>advanceFrame(.04));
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
    const f=OffshoreMail.fix(), a=f.bearing*radiansPerDegree;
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
  const ready=()=>page.evaluate(()=>Ledger.ready.then(()=>true));
  const stage=name=>page.waitForFunction(s=>OffshoreMail.live?.stage===s,name);
  try {
    await page.goto(game); await ready();
    if (!towing) {
      await grantFixtureHull(page,'junk');
      await page.keyboard.press('b');
      await page.locator('[data-ship=junk]').click();
      await waitForFixtureHull(page,'junk');
    }
    assert.equal(await page.evaluate(()=>Boat.ship.id),towing?'sloop':'junk');
    await visitOffice(page);
    const migrated=await page.evaluate(()=>{
      const old=Ledger.fresh(); old.coins=137; delete old.offshoreMail;
      const read=Ledger.readAccount(old); return {active:read.offshoreMail.active,coins:read.coins};
    });
    assert.deepEqual(migrated,{active:null,coins:137});
    await office(page,'start-mirror').click(); await stage('search');
    await showMap(page); await startPilot(page);
    const outward=await move(page,{kind:'out',limit:3000});
    await page.evaluate(()=>{
      const tone=Snd.tone;
      window.finishedMailBells=0;
      Snd.tone=function(...args) {
        const voice=tone.apply(this,args);
        if (args[2]===636) voice.addEventListener('ended',()=>{
          if (++window.finishedMailBells===2) Snd.tone=tone;
        },{once:true});
        return voice;
      };
    });
    await deck(page,'sound').click();
    await page.waitForFunction(()=>OffshoreMail.live.bearings.length===1);
    await readWhileRinging(page,!towing);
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
    const pencil=await page.evaluate(()=>{
      // Mark the intersection measured from the two compass readings, without using the boat position.
      const [a,b]=OffshoreMail.live.bearings;
      const first=a.bearing*radiansPerDegree, second=b.bearing*radiansPerDegree;
      const dx=Globe.dx(b.x-a.x), dz=b.z-a.z, cross=Math.sin(second-first);
      if (Math.abs(cross)<.21) return null;
      const along=(dx*Math.cos(second)+dz*Math.sin(second))/cross;
      const v=Mailwatch.view, plot=byId('mail-plot').getBoundingClientRect();
      return {x:(v.tx+v.scale*along*Math.sin(first))*plot.width/450,
        y:(v.ty-v.scale*along*Math.cos(first))*plot.height/226};
    });
    assert.ok(pencil,'Bearings should cross on the sheet: '+JSON.stringify(bearings));
    await page.locator('#mail-plot').click({position:pencil});
    await page.waitForFunction(()=>!!OffshoreMail.live.guess);
    await photograph(page,(towing?'桌面':'手机')+'-两次听向');
    await page.locator('#mail-paper-close').click();
    await approach(page); await photograph(page,(towing?'桌面':'手机')+'-靠上邮艇');
    await deck(page,'board').click(); await stage('aboard');
    if (towing) {
      await deck(page,'tow').click(); await stage('tow');
      assert.equal(await page.evaluate(()=>OffshoreMail.live.line),'long');
      await deck(page,'line').click(); await page.waitForFunction(()=>OffshoreMail.live.line==='short');
      const paid=await page.evaluate(()=>{GAME.step(.1,0); return OffshoreMail.live.hull.lineOut;});
      assert.ok(paid>19 && paid<20,'The crew should only start hauling the long line in the first instant');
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
    const back=await move(page,{kind:'home',towing,limit:2800});
    if (towing && process.env.MAIL_PHOTOS) {
      await deck(page,'glance').click();
      await page.evaluate(()=>advanceFrame(.04));
      await photograph(page,'拖艇-泊区接缆');
      await deck(page,'glance').click();
    }
    await visitOffice(page);
    const before=await page.evaluate(()=>Ledger.state.coins);
    await office(page,'land').click();
    await page.waitForFunction(()=>!Ledger.state.offshoreMail.active);
    const result=await page.evaluate(()=>({coins:Ledger.state.coins,last:Ledger.state.offshoreMail.last}));
    assert.equal(result.last.outcome,towing?'tow':'ride');
    assert.equal(result.coins,before+result.last.pay);
    await page.evaluate(()=>OffshoreMail.act('land').catch(()=>{}));
    assert.equal(await page.evaluate(()=>Ledger.state.coins),result.coins);
    assert.deepEqual(await page.evaluate(()=>Ledger.state.offshoreMail.log.mirror),result.last);
    await photograph(page,(towing?'拖艇':'载人')+'-港口回信');
    await page.reload(); await ready(); await visitOffice(page);
    assert.ok(await office(page,'land').count()===0 || await office(page,'land').isDisabled());
    assert.deepEqual(await page.evaluate(()=>({coins:Ledger.state.coins,last:Ledger.state.offshoreMail.last})),result);
    assert.ok(await office(page,'start-squall').isDisabled(),'White’s nearshore grade cannot accept the storm run');
    await page.keyboard.press('Escape');
    await grantFixtureHull(page,'corsair');
    await page.keyboard.press('b');
    await page.locator('[data-ship=corsair]').click();
    await page.waitForFunction(()=>Boat.ship.id==='corsair');
    await visitOffice(page);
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
