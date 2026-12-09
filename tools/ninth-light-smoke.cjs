// Real story controls and IndexedDB transactions. Coordinates and previously
// completed coastal/postal work are fixtures; the existing camp-voyage smoke
// separately drives the sailing, anchoring and walking route with normal input.
'use strict';

const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {launchBrowser}=require('./browser.cjs');
const {qaGamePath}=require('./qa-build.cjs');
const {ensureUnderway}=require('./fleet-fixture.cjs');

const entry=pathToFileURL(path.resolve(process.argv[2] || qaGamePath()));
entry.search='?test&nostart&seed=154&graphics=safe';
const blank={letter:false,pine:null,compared:false,mail:null,note:null,tracking:true,relic:null,eastStation:null,northStation:null,northSource:null,longisles:{fishSecond:null,fishReport:false,oar:null,oarReturn:null},homeward:{site:null,legs:[],active:null,filed:false},
  migration:{star:null,fish:null,archived:false,compared:false},routes:{whale:null,east:null,west:null,north:null},
  ending:{south:null,west:null,archive:false,first:null,choice:null}};
const action=(page,key)=>page.locator('[data-office-key="story-'+key+'"]');
const shots=process.env.STORY_QA_DIR;

async function state(page) {
  return page.evaluate(async()=>{
    await sailQA.Ledger.reload();
    const {ninthLight,coins,revision,freight,offshoreMail}=sailQA.Ledger.state;
    return {book:structuredClone(ninthLight),coins,revision,
      freight:structuredClone(freight),mail:structuredClone(offshoreMail)};
  });
}

async function boot(page,url=entry.href) {
  await page.goto(url,{waitUntil:'domcontentloaded',timeout:120000});
  await ensureUnderway(page,true);
  await page.waitForFunction(()=>!!sailQA.NinthLight);
}

async function atPort(page,id='cape') {
  await page.evaluate(id=>{
    for (const panel of document.querySelectorAll('dialog[open]')) panel.close();
    if (sailQA.CampShore.active) sailQA.CampShore.returnToBoat();
    if (sailQA.Anchorage.point) sailQA.Anchorage.raise(true);
    const port=sailQA.HARBOURS.find(p=>p.id===id);
    sailQA.Waves.originX=port.x; sailQA.Waves.originZ=port.z;
    sailQA.Boat.x=sailQA.Boat.z=sailQA.Boat.u=sailQA.Boat.v=0;
    sailQA.Boat.area=0; sailQA.Boat.ground=0;
    sailQA.PortOffice.refresh();
  },id);
}

async function office(page) {
  if (!await page.locator('#port-office').evaluate(el=>el.open)) await page.locator('#port-open').tap();
  await page.locator('[data-office="story"]').tap();
}

async function nearBench(page,near=true) {
  await page.evaluate(near=>{
    sailQA.CampShore.player=sailQA.PineCampSite.world(...(near?[-1.3,2.25]:[2.4,-7]));
    sailQA.CampLife.refresh(0);
    sailQA.CampShore.syncSeat();
  },near);
}

async function island(page) {
  const berth=await page.evaluate(()=>{
    for (const panel of document.querySelectorAll('dialog[open]')) panel.close();
    if (sailQA.CampShore.active) sailQA.CampShore.returnToBoat();
    if (sailQA.Anchorage.point) sailQA.Anchorage.raise(true);
    const point=sailQA.PineCampSite.landingWater;
    sailQA.Waves.originX=point.x; sailQA.Waves.originZ=point.z;
    sailQA.Boat.heading=0; sailQA.Boat.x=0; sailQA.Boat.z=-sailQA.Anchorage.bow;
    sailQA.Boat.area=0; sailQA.Boat.u=sailQA.Boat.v=0; sailQA.Boat.ground=0;
    sailQA.Weather.setOverride(sailQA.OVR.findIndex(p=>p.name==='微风'));
    for (let i=0;i<60;i++) sailQA.Weather.update(1);
    sailQA.Anchorage.drop();
    return {anchor:sailQA.Anchorage.point,canLand:!!sailQA.CampShore.canLand(),
      storm:sailQA.Weather.cur.storm,wind:sailQA.Weather.cur.wind,waves:sailQA.Waves.Hs};
  });
  assert.ok(berth.anchor && berth.canLand,JSON.stringify(berth));
  await page.locator('#shore-land').tap();
  await page.waitForFunction(()=>sailQA.CampShore.active);
  await nearBench(page,false);
  assert.equal(await page.locator('#ninth-light-pine-open').isVisible(),false,
    'The notebook is not reachable from the landing beach');
  await nearBench(page);
  assert.equal(await page.locator('#ninth-light-pine-open').isVisible(),true);
  await page.locator('#ninth-light-pine-open').tap();
  await page.locator('[data-office="story"][aria-pressed="true"]').waitFor();
}

async function choose(page,key,predicate) {
  await action(page,key).tap();
  await page.waitForFunction(predicate,null,{polling:50});
  await page.waitForFunction(()=>!sailQA.PortOffice.busy,null,{polling:50});
}

// Coordinates and low sea state are fixtures; the hook and persistence are real.
async function readFloat(page,id) {
  const field=id+'Station', before=await state(page);
  await action(page,id+'-station-map').tap();
  await page.locator('#chart').waitFor();
  const mark=await page.evaluate(()=>{
    const p=sailQA.Chart.target;
    return {id:p.id,x:p.x,z:p.z,clear:[[0,0],[24,0],[-24,0],[0,24],[0,-24]].every(([a,b])=>
      sailQA.Globe.clearLeg(p.x,p.z,p.x+a,p.z+b))};
  });
  assert.equal(mark.id,'record-'+id);
  assert.equal(mark.clear,true);
  async function approach(side,rough=false,click=false) {
    await page.evaluate(async({mark,id,side,rough,click})=>{
      for(const panel of document.querySelectorAll('dialog[open]')) panel.close();
      const boat=sailQA.Boat;
      sailQA.Waves.originX=mark.x;sailQA.Waves.originZ=mark.z;
      boat.heading=0;boat.x=Math.max(2,boat.ship.beam*.5);boat.z=0;
      boat.area=0;boat.u=boat.v=0;boat.ground=0;
      sailQA.Waves.Hs=rough?3:1.2;
      sailQA.ShoreSalvage.hud();
      if (click) document.querySelector('#shore-watch [data-hook="starboard"]').click();
      else await sailQA.ShoreSalvage.hookStation(id,side);
    },{mark,id,side,rough,click});
  }
  await approach('port');
  assert.equal((await state(page)).book[field],null,'wrong side must not copy a page');
  await approach('starboard',true);
  assert.equal((await state(page)).book[field],null,'rough sea must not copy a page');
  await approach('starboard',false,true);
  await page.waitForFunction(field=>!!sailQA.Ledger.state.ninthLight[field] && !sailQA.ShoreSalvage.busy,field);
  const after=await state(page);
  assert.equal(after.coins,before.coins);
  assert.equal(after.book[field].x,mark.x);assert.equal(after.book[field].z,mark.z);
  // The float remains on the water after copying; later visitors can find it.
  assert.equal(await page.evaluate(()=>!!sailQA.ShoreSalvage.nearbyStation()),true);
  return after.book[field];
}

async function capture(page,name) {
  if (!shots) return;
  await fs.mkdir(shots,{recursive:true});
  await page.screenshot({path:path.join(shots,name+'.png')});
}

async function checkLayout(page) {
  const layout=await page.locator('#port-office').evaluate(panel=>{
    const content=panel.querySelector('#office-content'), title=panel.querySelector('#office-title');
    const r=panel.getBoundingClientRect();
    return {left:r.left,right:r.right,width:innerWidth,overflow:content.scrollWidth-content.clientWidth,
      titleOverflow:title.scrollWidth-title.clientWidth};
  });
  assert.ok(layout.left>=-1 && layout.right<=layout.width+1 && layout.overflow<=1 && layout.titleOverflow<=1,JSON.stringify(layout));
}

async function run() {
  const options=process.env.BROWSER_BIN?{executablePath:process.env.BROWSER_BIN,
    args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']}:{};
  const browser=await launchBrowser(options);
  const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,offline:true});
  context.setDefaultNavigationTimeout(120000);
  context.setDefaultTimeout(20000);
  const errors=[];
  context.on('page',page=>page.on('pageerror',error=>errors.push(error.message)));
  const page=await context.newPage();
  try {
    await boot(page);
    await atPort(page,'home');
    await office(page);
    assert.deepEqual((await state(page)).book,blank);
    assert.equal(await action(page,'accept').isDisabled(),true);
    await assert.rejects(page.evaluate(()=>sailQA.NinthLight.accept()),/先跑一趟船|鱼获|见闻/);

    // Importing an older archive adds the new section without replaying work.
    const legacy=await page.evaluate(async()=>{
      const backup=await sailQA.SaveArchive.snapshot();
      delete backup.account.ninthLight;
      backup.account.coins=421; backup.account.freight.completed=2;
      await sailQA.SaveArchive.apply(backup,false);
      return {book:sailQA.Ledger.state.ninthLight,coins:sailQA.Ledger.state.coins,
        completed:sailQA.Ledger.state.freight.completed};
    });
    assert.deepEqual(legacy,{book:blank,coins:421,completed:2});
    await office(page);
    assert.equal(await action(page,'accept').isEnabled(),true);
    const browsed=await state(page);
    await page.evaluate(()=>{for(let i=0;i<8;i++) sailQA.PortOffice.refresh();});
    assert.equal((await state(page)).revision,browsed.revision,'Reading the story must not write to storage');

    // Reset only the completed-work fixture. An early island visit itself is
    // enough to introduce the letter; exploration must not require a freight job.
    await page.evaluate(()=>sailQA.Ledger.change(draft=>{draft.freight.completed=0;}));
    assert.equal(await action(page,'accept').isDisabled(),true);
    await island(page);
    const beforeWalk=await state(page);
    const queued=await page.evaluate(async()=>{
      const pending=sailQA.NinthLight.findPine('copy');
      sailQA.CampShore.player=sailQA.PineCampSite.world(2.4,-7);
      sailQA.CampLife.refresh(0);
      try {await pending;return false;} catch {return true;}
    });
    assert.equal(queued,true,'Walking away before the transaction prevents remote collection');
    assert.deepEqual(await state(page),beforeWalk);
    await nearBench(page);
    await page.evaluate(()=>sailQA.PortOffice.refresh());

    // Two already-open menus contend for the same first discovery. Keep their
    // actual button handles so a refresh cannot silently replace the stale UI.
    const contender=await context.newPage();
    await boot(contender);
    await island(contender);
    const copy=await action(page,'pine-copy').elementHandle();
    const original=await action(contender,'pine-original').elementHandle();
    assert.ok(copy && original);
    await Promise.all([copy.evaluate(button=>button.click()),original.evaluate(button=>button.click())]);
    await Promise.all([page,contender].map(p=>p.waitForFunction(()=>!sailQA.PortOffice.busy && !!sailQA.Ledger.state.ninthLight.pine)));
    const chosen=await state(page), other=await state(contender);
    assert.ok(['copy','original'].includes(chosen.book.pine));
    assert.equal(chosen.book.letter,false);
    assert.deepEqual(other.book,chosen.book);
    await contender.evaluate(source=>sailQA.NinthLight.findPine(source),chosen.book.pine==='copy'?'original':'copy');
    assert.deepEqual((await state(contender)).book,chosen.book,'A stale choice cannot replace the first island choice');
    assert.equal((await state(contender)).coins,421);
    await contender.close();
    await page.evaluate(()=>sailQA.PortOffice.refresh());
    await choose(page,'note-welcome',()=>sailQA.Ledger.state.ninthLight.note==='welcome');
    assert.equal(await page.locator('#office-place').innerText(),'手记 · 岸上');
    assert.equal(await page.locator('#port-office .panel-close').getAttribute('aria-label'),'回到营地');
    await checkLayout(page);
    await capture(page,'ninth-light-island');

    await atPort(page,'home');
    await office(page);
    assert.equal(await action(page,'accept').isEnabled(),true,'The actual island discovery qualifies without another coastal job');
    await choose(page,'accept',()=>sailQA.Ledger.state.ninthLight.letter);
    assert.equal(await action(page,'compare').isDisabled(),true);
    await assert.rejects(page.evaluate(()=>sailQA.NinthLight.compare()),/灯岬|原来那座港/);
    await atPort(page);
    await office(page);
    await choose(page,'compare',()=>sailQA.Ledger.state.ninthLight.compared);
    await assert.rejects(page.evaluate(()=>sailQA.NinthLight.mail('captain')),/阿穗|信袋|还没到港/);

    // The old postal receipt is an existing-domain fixture, not a second
    // payment. The chapter must recognise both its origin and towing choice.
    await page.evaluate(()=>sailQA.Ledger.change(draft=>{
      draft.offshoreMail.log.mirror={id:'story-smoke-mail',route:'mirror',outcome:'tow',
        port:'home',bearings:2,pay:96,withheld:0};
    }));
    await choose(page,'mail-captain',()=>sailQA.Ledger.state.ninthLight.mail==='captain');
    // Actual fourth-chapter archive controls, not a simulated story-completion flag.
    assert.equal(await action(page,'migration-compare').count(),0);
    await choose(page,'migration-archive',()=>sailQA.Ledger.state.ninthLight.migration.archived);
    await choose(page,'migration-compare',()=>sailQA.Ledger.state.ninthLight.migration.compared);
    assert.equal(await action(page,'east-map').isVisible(),true);
    assert.equal(await action(page,'west-map').isVisible(),true);
    await capture(page,'ninth-light-migration');
    // Longisles independent story: use actual sighting records as fixtures,
    // then exercise the actual harbour report and map/ship-hook/return controls.
    await page.evaluate(()=>sailQA.Ledger.change(draft=>{
      const water=sailQA.SeaRegions.places.find(s=>s.id==='flying-fish');
      const first={source:'note',title:'飞鱼掠浪',clock:'12:00',x:water.x,z:water.z,bearing:350};
      draft.ninthLight.migration.fish=first;
      draft.ninthLight.longisles.fishSecond={...first,x:first.x+700,bearing:10};
    }));
    await page.evaluate(()=>sailQA.PortOffice.refresh());
    await action(page,'page-longisles-fish').tap();
    await choose(page,'longisles-fish-report',()=>sailQA.Ledger.state.ninthLight.longisles.fishReport);
    await action(page,'page-longisles-oar').tap();
    await action(page,'longisles-oar-map').tap();
    await page.locator('#chart').waitFor();
    const oar=await page.evaluate(()=>{
      const p=sailQA.Chart.target;
      return {id:p.id,x:p.x,z:p.z,clear:sailQA.Globe.clearLeg(p.x,p.z,p.x,p.z)};
    });
    assert.equal(oar.id,'longisles-oar');assert.equal(oar.clear,true);
    const beforeOar=await state(page);
    await page.evaluate(p=>{
      for (const panel of document.querySelectorAll('dialog[open]')) panel.close();
      const boat=sailQA.Boat;
      sailQA.Waves.originX=p.x;sailQA.Waves.originZ=p.z;
      boat.heading=0;boat.x=Math.max(2,boat.ship.beam*.5);boat.z=0;
      boat.area=0;boat.u=boat.v=0;boat.ground=0;
      sailQA.Waves.Hs=1;
      sailQA.ShoreSalvage.hud();
    },oar);
    assert.equal(await page.locator('#shore-watch').getAttribute('data-target'),'longisles-oar');
    await page.evaluate(()=>sailQA.ShoreSalvage.hookOar('port'));
    assert.equal((await state(page)).book.longisles.oar,null);
    await page.evaluate(p=>{
      const boat=sailQA.Boat;
      sailQA.Waves.originX=p.x;sailQA.Waves.originZ=p.z;
      boat.heading=0;boat.x=Math.max(2,boat.ship.beam*.5);boat.z=0;
      boat.area=0;boat.u=boat.v=0;boat.ground=0;sailQA.Waves.Hs=1;
      sailQA.ShoreSalvage.hud();
      document.querySelector('#shore-watch [data-hook="starboard"]').click();
    },oar);
    await page.waitForFunction(()=>!!sailQA.Ledger.state.ninthLight.longisles.oar);
    await atPort(page,'home');await office(page);
    if (!await action(page,'longisles-oar-return').isVisible()) await action(page,'page-longisles-oar').tap();
    await choose(page,'longisles-oar-return',()=>sailQA.Ledger.state.ninthLight.longisles.oarReturn==='forward');
    assert.equal((await state(page)).coins,beforeOar.coins);
    await atPort(page,'cape');await office(page);
    // The six positions, distance and clock are fixtures. Map target selection,
    // seabed checks, actual buttons and Ledger persistence are production code.
    const beforeWind=await state(page);
    await action(page,'page-homeward-wind').tap();
    assert.equal(await action(page,'homeward-record-north').isDisabled(),true);
    for (const direction of ['north','south']) {
      for (let index=0;index<3;index++) {
        await action(page,'homeward-map-'+direction).tap();
        await page.locator('#chart').waitFor();
        const point=await page.evaluate(()=>{
          const target=sailQA.Chart.target;
          return {id:target.id,x:target.x,z:target.z,clear:sailQA.Globe.clearLeg(target.x,target.z,target.x,target.z)};
        });
        assert.ok(point.id.startsWith('homeward-') && point.clear);
        await page.evaluate(p=>{
          for (const panel of document.querySelectorAll('dialog[open]')) panel.close();
          const boat=sailQA.Boat;
          sailQA.Waves.originX=p.x;sailQA.Waves.originZ=p.z;
          boat.x=boat.z=boat.u=boat.v=0;boat.area=0;boat.ground=0;
          sailQA.Weather.setOverride(-1);sailQA.Weather.preview.amount=0;
          sailQA.S.dist+=650;sailQA.S.wt+=60;
        },point);
        await office(page);
        if (!await action(page,'homeward-record-'+direction).isVisible()) await action(page,'page-homeward-wind').tap();
        await action(page,'homeward-record-'+direction).tap();
        await page.waitForFunction(()=>!sailQA.PortOffice.busy);
        const record=(await state(page)).book.homeward;
        assert.equal(index===2?record.legs.at(-1).samples.length:record.active?.samples.length,index+1);
      }
    }
    assert.equal((await state(page)).book.homeward.legs.length,2);
    assert.equal(await action(page,'homeward-file').isDisabled(),true);
    await atPort(page,'cape');await office(page);
    if (!await action(page,'homeward-file').isVisible()) await action(page,'page-homeward-wind').tap();
    await choose(page,'homeward-file',()=>sailQA.Ledger.state.ninthLight.homeward.filed);
    assert.equal((await state(page)).coins,beforeWind.coins);
    // An already-delivered survey is a fixture for the existing commission,
    // but the story comparison and chart navigation are real UI operations.
    await page.evaluate(()=>sailQA.Ledger.change(draft=>{
      const squall=sailQA.SeaRegions.places[5], id='squall-observation-v1/'+'a'.repeat(32);
      draft.weatherSurvey.receipt={id,port:'cape',gross:260,net:260,reading:{
        id:id+'/reading',site:'south-station',x:squall.x+3100,z:squall.z-4400,
        hour:8,time:10,wind:5,from:90,waves:1,rain:0,fog:0
      }};
    }));
    await choose(page,'west-survey',()=>sailQA.Ledger.state.ninthLight.routes.west==='survey');
    // The actual map target must be safely sounded. Position is a fixture;
    // use the existing shore HUD and live hook transaction (not a save edit).
    await action(page,'relic-map').tap();
    await page.locator('#chart').waitFor();
    const relic=await page.evaluate(()=>{
      const p=sailQA.Chart.target;
      return {id:p.id,x:p.x,z:p.z,clear:sailQA.Globe.clearLeg(p.x,p.z,p.x,p.z)};
    });
    assert.equal(relic.id,'sextant-case');assert.equal(relic.clear,true);
    const beforeRelic=await state(page);
    await page.evaluate(relic=>{
      for (const panel of document.querySelectorAll('dialog[open]')) panel.close();
      const boat=sailQA.Boat;
      sailQA.Waves.originX=relic.x;sailQA.Waves.originZ=relic.z;
      boat.heading=0;boat.x=Math.max(2,boat.ship.beam*.5);boat.z=0;
      boat.area=0;boat.u=boat.v=0;boat.ground=0;
      sailQA.ShoreSalvage.hud();
    },relic);
    assert.equal(await page.locator('#shore-watch').getAttribute('data-target'),'relic');
    // Wrong-side hook does not write; correct-side hook uses the same DOM as ordinary salvage.
    await page.evaluate(async()=>{await sailQA.ShoreSalvage.hookRelic('port');});
    assert.equal((await state(page)).book.relic,null);
    await page.evaluate(async relic=>{
      const boat=sailQA.Boat;
      sailQA.Waves.originX=relic.x;sailQA.Waves.originZ=relic.z;
      boat.heading=0;boat.x=Math.max(2,boat.ship.beam*.5);boat.z=0;
      boat.area=0;boat.u=boat.v=0;boat.ground=0;
      sailQA.ShoreSalvage.hud();
      document.querySelector('#shore-watch [data-hook="starboard"]').click();
    },relic);
    await page.waitForFunction(()=>!!sailQA.Ledger.state.ninthLight.relic && !sailQA.ShoreSalvage.busy);
    assert.equal((await state(page)).coins,beforeRelic.coins);
    await atPort(page);await office(page);
    await choose(page,'west-relic',()=>sailQA.Ledger.state.ninthLight.routes.west==='relic');
    await choose(page,'north-west',()=>sailQA.Ledger.state.ninthLight.routes.north==='west');
    assert.equal((await state(page)).book.routes.east,null,'East route is optional');
    await action(page,'north-map').tap();
    assert.equal(await page.evaluate(()=>sailQA.Chart.target?.id),'polar-drift');
    await page.evaluate(()=>document.getElementById('chart').close());
    await office(page);
    await checkLayout(page);
    await capture(page,'ninth-light-north-west');
    // Sounded chart target and live field guards; coordinates and the calm
    // wave state are fixtures, not a test of the entire polar voyage.
    await assert.rejects(page.evaluate(()=>sailQA.NinthLight.observeIce('south')),/冰缘测候区/);
    await assert.rejects(page.evaluate(()=>sailQA.NinthLight.northernArchive()),/冰缘/);
    await action(page,'ice-map-south').tap();
    await page.locator('#chart').waitFor();
    const ice=await page.evaluate(()=>{const target=sailQA.Chart.target;return {id:target.id,x:target.x,z:target.z};});
    assert.equal(ice.id,'ice-south');
    await page.evaluate(ice=>{
      for(const panel of document.querySelectorAll('dialog[open]')) panel.close();
      sailQA.Waves.originX=ice.x;sailQA.Waves.originZ=ice.z;
      sailQA.Boat.x=sailQA.Boat.z=sailQA.Boat.u=sailQA.Boat.v=0;
      sailQA.Boat.area=0;sailQA.Boat.ground=0;
      sailQA.Weather.setOverride(-1);sailQA.Weather.preview.amount=0;
      sailQA.Waves.Hs=1.2;
    },ice);
    await office(page);
    // Set deterministic conditions immediately before the real DOM click.
    await page.evaluate(()=>{
      sailQA.Boat.u=sailQA.Boat.v=0;sailQA.Waves.Hs=1.2;
      sailQA.Weather.setOverride(-1);sailQA.Weather.preview.amount=0;
      sailQA.PortOffice.refresh();
    });
    await choose(page,'ice-read-south',()=>!!sailQA.Ledger.state.ninthLight.ending.south);
    assert.equal((await state(page)).book.ending.archive,false);
    await readFloat(page,'north');
    await atPort(page);
    await office(page);
    await choose(page,'north-archive',()=>sailQA.Ledger.state.ninthLight.ending.archive);
    assert.equal((await state(page)).book.northSource,'station');
    await choose(page,'finish-private',()=>sailQA.Ledger.state.ninthLight.ending.choice?.kind==='private');
    await choose(page,'finish-warning',()=>sailQA.Ledger.state.ninthLight.ending.choice?.kind==='warning');
    assert.equal((await state(page)).book.ending.first.kind,'private');
    await capture(page,'ninth-light-finale');
    const completed=await state(page);
    assert.equal(completed.coins,421);
    assert.equal(completed.freight.completed,0);
    assert.equal(completed.mail.log.mirror.outcome,'tow');
    await choose(page,'track',()=>!sailQA.Ledger.state.ninthLight.tracking);
    await capture(page,'ninth-light-mail');
    await checkLayout(page);

    const backup=await page.evaluate(()=>sailQA.SaveArchive.snapshot());
    assert.deepEqual(backup.account.ninthLight,{...completed.book,tracking:false});
    await page.evaluate(async backup=>{
      await sailQA.Ledger.change(draft=>{draft.ninthLight=sailQA.AccountSchema.fresh().ninthLight;});
      await sailQA.SaveArchive.apply(backup,false);
    },backup);
    assert.deepEqual((await state(page)).book,backup.account.ninthLight);
    await boot(page);
    assert.deepEqual((await state(page)).book,backup.account.ninthLight,'Reload preserves chapter and player choices');

    // The existing practice prefix must keep story writes out of this account.
    const practice=new URL(entry.href); practice.searchParams.set('practice','story-smoke');
    await boot(page,practice.href);
    assert.deepEqual((await state(page)).book,blank);
    await page.evaluate(()=>sailQA.Ledger.change(draft=>{draft.freight.completed=1;}));
    await atPort(page);
    await office(page);
    await choose(page,'accept',()=>sailQA.Ledger.state.ninthLight.letter);
    await choose(page,'pine-archive',()=>sailQA.Ledger.state.ninthLight.pine==='archive');
    await choose(page,'compare',()=>sailQA.Ledger.state.ninthLight.compared);
    await choose(page,'mail-archive',()=>sailQA.Ledger.state.ninthLight.mail==='archive');
    assert.equal((await state(page)).coins,120);
    // A field-note fixture represents a prior successful observation. This
    // checks the real harbour comparison, chart marker and save restoration;
    // it does not substitute for a camera-render acceptance test.
    await page.evaluate(()=>sailQA.Ledger.change(draft=>{
      const star=sailQA.SeaRegions.places.find(sea=>sea.id==='star-tide');
      draft.ninthLight.migration.star={title:'星潮夜游',source:'note',clock:'00:48',x:star.x,z:star.z,bearing:72};
    }));
    await choose(page,'migration-compare',()=>sailQA.Ledger.state.ninthLight.migration.compared);
    assert.equal((await state(page)).book.migration.archived,false);
    await choose(page,'east-archive',()=>sailQA.Ledger.state.ninthLight.routes.east==='archive');
    await choose(page,'north-east',()=>sailQA.Ledger.state.ninthLight.routes.north==='east');
    // An earlier camera observation is represented by a fixture; rendering
    // acceptance for the actual whale capture remains a separate test.
    await page.evaluate(()=>sailQA.Ledger.change(draft=>{
      const sea=sailQA.SeaRegions.places.find(s=>s.id==='lantern-gyre');
      draft.ninthLight.routes.whale={title:'鲸背出水',source:'note',clock:'08:30',x:sea.x,z:sea.z,bearing:32};
    }));
    await action(page,'remaining-routes').tap();
    await choose(page,'east-field',()=>sailQA.Ledger.state.ninthLight.routes.east==='field');
    await readFloat(page,'east');
    await atPort(page);await office(page);
    if (!await action(page,'east-station').isVisible()) await action(page,'remaining-routes').tap();
    await choose(page,'east-station',()=>sailQA.Ledger.state.ninthLight.routes.east==='station');
    assert.equal((await state(page)).book.routes.west,null,'West route is optional');
    assert.equal((await state(page)).book.routes.north,'east');
    await action(page,'whale-mark').tap();
    assert.equal(await page.evaluate(()=>sailQA.Chart.target?.id),'route-whale');
    await page.evaluate(()=>document.getElementById('chart').close());
    await office(page);
    await checkLayout(page);
    await action(page,'migration-mark-star').tap();
    await page.locator('#chart').waitFor();
    assert.equal(await page.evaluate(()=>sailQA.Chart.target?.id),'migration-star');
    await page.evaluate(()=>document.getElementById('chart').close());
    await island(page);
    await choose(page,'pine-original',()=>sailQA.Ledger.state.ninthLight.pine==='original');
    await choose(page,'note-weather',()=>sailQA.Ledger.state.ninthLight.note==='weather');
    assert.equal((await state(page)).book.mail,'archive','A later island visit enriches the source without resetting later progress');
    await boot(page);
    assert.deepEqual((await state(page)).book,backup.account.ninthLight,'Practice story choices leave the formal account intact');
    assert.equal((await state(page)).coins,421);
    assert.deepEqual(errors,[]);
    console.log('Ninth Light: real harbour and island controls, old archive, early discovery, movement race, cross-tab choice, chapters 1–8 and public-cape finale, east/west alternatives and prior-observation routes, backup/reload, practice isolation and mobile layout passed.');
  } finally {
    await context.close();
    await browser.close();
  }
}

run().catch(error=>{console.error(error);process.exitCode=1;});
