'use strict';
const {qaGameURL} = require('./qa-build.cjs');
const {launchBrowser} = require('./browser.cjs');
const path=require('node:path');
const fs=require('node:fs/promises');
const assert=require('node:assert/strict');
const url=qaGameURL(process.argv[2]);

async function openLog(page){
  if(!await page.locator('#port-office').evaluate(el=>el.open)) await page.locator('#port-open').click();
  await page.locator('[data-office="journal"]').click();
}
async function pilot(page){
  await page.locator('#passage-rate').selectOption('24');
  await page.locator('#passage-start').click();
}
async function navigate(page,stage,approach){
  await openLog(page);
  if(stage===2 && approach){
    assert.match(await page.locator('.archaeology-book > p').textContent(),/西南偏西/);
    const bearings=await page.evaluate(()=>{
      const {x,z}=sailQA.Archaeology.approaches[2];
      return [sailQA.Archaeology.mark(2),sailQA.Archaeology.props.wreck].map(place=>sailQA.courseTo(place,x,z).bearing);
    });
    // The chart mark is in deep water, separate from the mast. Both must lie WSW of the offing.
    for(const bearing of bearings) assert.ok(Math.abs(bearing-247.5)<=11.25,'Expected WSW, got '+bearing+'°');
  }
  await page.locator('[data-office-key="archaeology-'+(approach?'offing':'mark')+'"]').click();
  if(stage===2 && approach) assert.match(await page.locator('#chart-note').textContent(),/西南偏西/);
  const plan=await page.evaluate(()=>sailQA.Chart.pilotage().mode);
  assert.ok(['arrived','direct','tack'].includes(plan),plan);
  if(plan==='arrived') await page.keyboard.press('Escape');
  else await pilot(page);
  let state;
  for(let lap=0;lap<55;lap++){
    state=await page.evaluate(({stage,approach})=>{
      let ground=false, reached=false, n=0;
      const dest=approach?sailQA.Archaeology.approaches[stage]:sailQA.Archaeology.mark(stage);
      for(;n<420;n++){
        const next=sailQA.Archaeology.condition(stage);
        reached=approach ? sailQA.Archaeology.range(dest)<=dest.radius : stage===3 ? sailQA.TempleView.near : !!next?.action;
        if(reached)break;
        if(stage===0 && !sailQA.PassagePilot.target && next){sailQA.Keys.KeyS=true;sailQA.Keys.KeyX=true;}
        if(!sailQA.PassagePilot.target && (n>=130 || stage!==0))break;
        sailQA.step(.09,0);
        ground ||= sailQA.Boat.ground>0;
      }
      sailQA.resetInput();sailQA.step(.001);sailQA.Archaeology.hud();
      return {stage,approach,ground,reached,n,active:!!sailQA.PassagePilot.target,mode:sailQA.Chart.pilotage().mode,
        range:Math.round(sailQA.Archaeology.range(dest)),clock:sailQA.shipClock(),distance:Math.round(sailQA.S.dist),
        region:sailQA.SeaRegions.at(sailQA.Weather.absX(),sailQA.Weather.absZ())?.name || '公海',
        at:[sailQA.Weather.absX()-sailQA.DEPARTURE.x,sailQA.Weather.absZ()-sailQA.DEPARTURE.z].map(Math.round),notice:sailQA.byId('toast').textContent};
    },{stage,approach});
    assert.equal(state.ground,false,'Grounding on the archaeology passage '+JSON.stringify(state));
    if(state.reached){
      console.log(state);
      return;
    }
    if(!state.active && ['direct','tack'].includes(state.mode)){
      await page.keyboard.press('g'); await pilot(page);
    } else if(!state.active && !state.n) throw Error('No route progress '+JSON.stringify(state));
  }
  throw Error('Could not reach the archive leg '+stage+'/'+approach+' '+JSON.stringify(state));
}

async function shot(page,id){
  const dir=process.env.ARCHAEOLOGY_CAPTURE_DIR;
  if(!dir)return;
  await fs.mkdir(dir,{recursive:true});
  await page.evaluate(kind=>{
    if(kind==='book'){sailQA.render();return;}
    const mark=kind==='bottle'?sailQA.Archaeology.bottle():sailQA.Archaeology.props[kind];
    sailQA.Cam.mode=3;
    const x=sailQA.Globe.dx(mark.x-sailQA.Waves.originX), z=mark.z-sailQA.Waves.originZ;
    if(kind==='bottle'){
      sailQA.Cam.dbgPos=[x+4,2.2,z-5];sailQA.Cam.dbgTgt=[x,.17,z];sailQA.Cam.dbgFov=44;
    }else if(kind==='light'){
      sailQA.Cam.dbgPos=[x+27,11,z+42];sailQA.Cam.dbgTgt=[x,6,z];sailQA.Cam.dbgFov=47;
    }else{
      sailQA.Cam.dbgPos=[x+18,8,z+39];sailQA.Cam.dbgTgt=[x,2.75,z];sailQA.Cam.dbgFov=42;
    }
    sailQA.Weather.hour=15;sailQA.Sky.update(sailQA.Weather.cur,15);
    sailQA.Cam.update(0);sailQA.render();
  },id);
  await page.screenshot({path:path.join(dir,id+'.png')});
}

(async()=>{
  const browser=await launchBrowser();
  const failures=[];
  try{
    const page=await browser.newPage({viewport:{width:880,height:525},offline:true,reducedMotion:'reduce'});
    page.on('pageerror',error=>failures.push(error.message));
    // The opening is one of seven live harbour passages. Keep the seeded noon breeze: the
    // night passage reaches the temple after dark, when there is nothing to bring up.
    await page.goto(url+'?test&seed=154');
    await page.waitForFunction(()=>window.sailQA?.rendererReady && sailQA.Ledger.loaded);
    await page.evaluate(()=>sailQA.render());
    // Current archives require the journal section (#916). Distinguish a new,
    // empty journal from an incomplete backup.
    assert.deepEqual(await page.evaluate(async()=>{
      const snap=await sailQA.SaveArchive.snapshot();
      return sailQA.SaveArchive.parse(JSON.stringify(snap)).account.archaeology.finds;
    }),[]);
    await assert.rejects(page.evaluate(async()=>{
      const snap=await sailQA.SaveArchive.snapshot();
      delete snap.account.archaeology;
      sailQA.SaveArchive.parse(JSON.stringify(snap));
    }),/账本分节格式无效：archaeology/);
    await assert.rejects(page.evaluate(()=>sailQA.Archaeology.find('bottle')),/够不着/);
    await page.locator('#launch').click();
    await page.keyboard.press('Digit1'); // Use the cockpit's fair-weather preview for a repeatable full passage.
    const snapshots=[];
    for(const [stage,approach] of [[0,false],[1,false],[2,true],[2,false],[3,true],[3,false]]){
      await navigate(page,stage,approach);
      if(approach)continue;
      if(stage===3){
        snapshots[3]=await page.evaluate(()=>sailQA.SaveArchive.snapshot());
        // The temple lies a long crossing out. Arriving before dawn, wait for first light.
        await page.evaluate(()=>{
          if (sailQA.Sky.sunDir[1]<=.02) {
            sailQA.Weather.jumpHour(7.5);
            for (let i=0;i<200;i++) sailQA.step(.05,0);
          }
          sailQA.Archaeology.hud();
        });
        await page.waitForFunction(()=>sailQA.Archaeology.condition(3)?.action==='surface');
      }
      await page.locator('#archaeology-act').click();
      await page.waitForFunction(n=>sailQA.Archaeology.progress()===n,stage+1);
      assert.equal(await page.evaluate(()=>sailQA.Boat.ground),0);
      snapshots[stage]=await page.evaluate(()=>sailQA.SaveArchive.snapshot());
    }
    assert.deepEqual(await page.evaluate(()=>sailQA.Ledger.state.archaeology.finds.map(e=>e.id)),['bottle','tower','wreck','surface']);
    const waters=await page.evaluate(()=>{
      const {x,z}=sailQA.Archaeology.sites[2];
      return sailQA.SeaRegions.at(x,z)?.name;
    });
    assert.equal(waters,'云镜海');
    assert.equal((await page.evaluate(()=>sailQA.SaveArchive.snapshot())).account.coins,120);
    await openLog(page);
    assert.equal(await page.locator('.archaeology-book details').count(),4);
    await page.locator('.archaeology-book details summary').last().click();
    assert.match(await page.locator('.archaeology-book details p').last().textContent(),/廊道/);
    await shot(page,'book');

    // Resume the last clue at the same coordinates. Storm/night prevents reading
    // through the waves, but the existing underwater camera remains available.
    await page.locator('#port-office .panel-close').click();
    await page.evaluate(async snap=>{
      await sailQA.SaveArchive.apply(snap,false);
      sailQA.Weather.hour=23;sailQA.Sky.update(sailQA.Weather.cur,23);sailQA.Archaeology.hud();
    },snapshots[2]);
    assert.equal(await page.evaluate(()=>sailQA.Archaeology.progress()),3);
    assert.equal(await page.locator('#archaeology-act').isVisible(),false);
    await page.keyboard.press('v');
    await page.evaluate(()=>{sailQA.step(.01);sailQA.render();sailQA.Archaeology.hud();});
    await page.getByRole('button',{name:'临摹水下窑印'}).click();
    await page.waitForFunction(()=>sailQA.Ledger.state.archaeology.finds[3]?.id==='below');
    await page.reload();
    await page.waitForFunction(()=>window.sailQA?.rendererReady && sailQA.Ledger.loaded && sailQA.Archaeology.progress()===4);
    assert.deepEqual(failures,[]);
    console.log('Entire clue trail, offshore waypoints, alternate underwater discovery and saved notebook passed.');

    // The same archived chart can be read in the harbour without visiting the old light.
    const alternate=await browser.newPage({viewport:{width:880,height:525},offline:true});
    await alternate.goto(url+'?test&nostart');
    await alternate.waitForFunction(()=>window.sailQA?.rendererReady && sailQA.Ledger.loaded);
    await alternate.evaluate(async snap=>{await sailQA.SaveArchive.apply(snap,false);sailQA.render();},snapshots[0]);
    await alternate.keyboard.press('Digit1');
    await alternate.keyboard.press('g');
    await alternate.locator('#chart-coasts').click();
    await alternate.locator('#places .place').filter({hasText:'灯岬港'}).click();
    await pilot(alternate);
    for(let i=0;i<100 && !await alternate.evaluate(()=>sailQA.harbourAt()?.id==='cape');i++){
      await alternate.evaluate(()=>{for(let n=0;n<300 && sailQA.harbourAt()?.id!=='cape';n++) sailQA.step(.075,0);});
    }
    assert.equal(await alternate.evaluate(()=>sailQA.harbourAt()?.id),'cape');
    await openLog(alternate);
    await alternate.locator('[data-office-key="archaeology-lookup"]').click();
    await alternate.waitForFunction(()=>sailQA.Ledger.state.archaeology.finds[1]?.id==='archive');
    assert.equal(await alternate.evaluate(()=>sailQA.Archaeology.mark().id),'archaeology-wreck');
    await alternate.close();

    // Render each clue asset at the same world coordinates used by normal play.
    if(process.env.ARCHAEOLOGY_CAPTURE_DIR){
      await page.locator('#launch').click();
      await page.evaluate(snap=>sailQA.SaveArchive.apply(snap,false),snapshots[0]);
      await shot(page,'light'); await shot(page,'wreck');
      await page.evaluate(()=>sailQA.Ledger.change(draft=>{draft.archaeology.finds=[];}));
      await shot(page,'bottle');
    }
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
