'use strict';
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright-core');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const fs=require('node:fs/promises');
const assert=require('node:assert/strict');
const url=pathToFileURL(path.resolve(process.argv[2] || path.join(__dirname,'..','lone_sail_v2.html'))).href;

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
  await page.locator('[data-office-key="archaeology-'+(approach?'offing':'mark')+'"]').click();
  const plan=await page.evaluate(()=>Chart.pilotage().mode);
  assert.ok(['arrived','direct','tack'].includes(plan),plan);
  if(plan==='arrived') await page.keyboard.press('Escape');
  else await pilot(page);
  for(let lap=0;lap<55;lap++){
    const state=await page.evaluate(({stage,approach})=>{
      let ground=false, reached=false, n=0;
      const dest=approach?Archaeology.approaches[stage]:Archaeology.mark(stage);
      for(;n<420;n++){
        const next=Archaeology.condition(stage);
        reached=approach ? Archaeology.range(dest)<=dest.radius : stage===3 ? TempleView.near : !!next?.action;
        if(reached)break;
        if(stage===0 && !PassagePilot.target && next){Keys.KeyS=true;Keys.KeyX=true;}
        if(!PassagePilot.target && (n>=130 || stage!==0))break;
        GAME.step(.09,0);
        ground ||= Boat.ground>0;
      }
      resetInput();GAME.step(.001);Archaeology.hud();
      return {stage,approach,ground,reached,n,active:!!PassagePilot.target,mode:Chart.pilotage().mode,
        range:Math.round(Archaeology.range(dest)),clock:shipClock(),distance:Math.round(S.dist),
        region:SeaRegions.at(Weather.absX(),Weather.absZ())?.name || '公海'};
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
  throw Error('Could not reach the archive leg '+stage+'/'+approach);
}

async function shot(page,id){
  const dir=process.env.ARCHAEOLOGY_CAPTURE_DIR;
  if(!dir)return;
  await fs.mkdir(dir,{recursive:true});
  await page.evaluate(kind=>{
    if(kind==='book'){GAME.render();return;}
    const mark=kind==='bottle'?Archaeology.bottle():Archaeology.props[kind];
    Cam.mode=3;
    const x=Globe.dx(mark.x-Waves.originX), z=mark.z-Waves.originZ;
    if(kind==='bottle'){
      Cam.dbgPos=[x+4,2.2,z-5];Cam.dbgTgt=[x,.17,z];Cam.dbgFov=44;
    }else if(kind==='light'){
      Cam.dbgPos=[x+27,11,z+42];Cam.dbgTgt=[x,6,z];Cam.dbgFov=47;
    }else{
      Cam.dbgPos=[x+18,8,z+39];Cam.dbgTgt=[x,2.75,z];Cam.dbgFov=42;
    }
    Weather.hour=15;Sky.update(Weather.cur,15);
    Cam.update(0);GAME.render();
  },id);
  await page.screenshot({path:path.join(dir,id+'.png')});
}

(async()=>{
  const browser=await chromium.launch({headless:true,channel:process.env.CHROME_CHANNEL || 'chrome',
    args:process.platform==='darwin'?['--use-angle=metal']:[]});
  const failures=[];
  try{
    const page=await browser.newPage({viewport:{width:880,height:525},offline:true,reducedMotion:'reduce'});
    page.on('pageerror',error=>failures.push(error.message));
    await page.goto(url+'?test');
    await page.waitForFunction(()=>window.GAME && Ledger.loaded);
    await page.evaluate(()=>GAME.render());
    const saveFromBeforeArchaeology=await page.evaluate(async()=>{
      const snap=await SaveArchive.snapshot();
      delete snap.account.archaeology;
      return SaveArchive.parse(JSON.stringify(snap)).account.archaeology.finds;
    });
    assert.deepEqual(saveFromBeforeArchaeology,[]);
    await assert.rejects(page.evaluate(()=>Archaeology.find('bottle')),/够不着/);
    await page.locator('#launch').click();
    await page.keyboard.press('Digit1'); // Use the cockpit's fair-weather preview for a repeatable full passage.
    const snapshots=[];
    for(const [stage,approach] of [[0,false],[1,false],[2,true],[2,false],[3,true],[3,false]]){
      await navigate(page,stage,approach);
      if(approach)continue;
      if(stage===3){
        snapshots[3]=await page.evaluate(()=>SaveArchive.snapshot());
        await page.waitForFunction(()=>Archaeology.condition(3)?.action==='surface');
      }
      await page.locator('#archaeology-act').click();
      await page.waitForFunction(n=>Archaeology.progress()===n,stage+1);
      assert.equal(await page.evaluate(()=>Boat.ground),0);
      snapshots[stage]=await page.evaluate(()=>SaveArchive.snapshot());
    }
    assert.deepEqual(await page.evaluate(()=>Ledger.state.archaeology.finds.map(e=>e.id)),['bottle','tower','wreck','surface']);
    const waters=await page.evaluate(()=>{
      const {x,z}=Archaeology.sites[2];
      return SeaRegions.at(x,z)?.name;
    });
    assert.equal(waters,'云镜海');
    assert.equal((await page.evaluate(()=>SaveArchive.snapshot())).account.coins,120);
    await openLog(page);
    assert.equal(await page.locator('.archaeology-book details').count(),4);
    await page.locator('.archaeology-book details summary').last().click();
    assert.match(await page.locator('.archaeology-book details p').last().textContent(),/廊道/);
    await shot(page,'book');

    // Resume the last clue at the same coordinates. Storm/night prevents reading
    // through the waves, but the existing underwater camera remains available.
    await page.locator('#port-office .panel-close').click();
    await page.evaluate(async snap=>{
      await SaveArchive.apply(snap,false);
      Weather.hour=23;Sky.update(Weather.cur,23);Archaeology.hud();
    },snapshots[2]);
    assert.equal(await page.evaluate(()=>Archaeology.progress()),3);
    assert.equal(await page.locator('#archaeology-act').isVisible(),false);
    await page.keyboard.press('v');
    await page.evaluate(()=>{GAME.step(.01);GAME.render();Archaeology.hud();});
    await page.getByRole('button',{name:'临摹水下窑印'}).click();
    await page.waitForFunction(()=>Ledger.state.archaeology.finds[3]?.id==='below');
    await page.reload();
    await page.waitForFunction(()=>window.GAME && Ledger.loaded && Archaeology.progress()===4);
    assert.deepEqual(failures,[]);
    console.log('Entire clue trail, offshore waypoints, alternate underwater discovery and saved notebook passed.');

    // The same archived chart can be read in the harbour without visiting the old light.
    const alternate=await browser.newPage({viewport:{width:880,height:525},offline:true});
    await alternate.goto(url+'?test&nostart');
    await alternate.waitForFunction(()=>window.GAME && Ledger.loaded);
    await alternate.evaluate(async snap=>{await SaveArchive.apply(snap,false);GAME.render();},snapshots[0]);
    await alternate.keyboard.press('Digit1');
    await alternate.keyboard.press('g');
    await alternate.locator('#chart-coasts').click();
    await alternate.locator('#places .place').filter({hasText:'灯岬港'}).click();
    await pilot(alternate);
    for(let i=0;i<20 && !await alternate.evaluate(()=>PortOffice.atPort()?.id==='cape');i++){
      await alternate.evaluate(()=>{for(let n=0;n<300 && PortOffice.atPort()?.id!=='cape';n++) GAME.step(.075,0);});
    }
    assert.equal(await alternate.evaluate(()=>PortOffice.atPort()?.id),'cape');
    await openLog(alternate);
    await alternate.locator('[data-office-key="archaeology-lookup"]').click();
    await alternate.waitForFunction(()=>Ledger.state.archaeology.finds[1]?.id==='archive');
    assert.equal(await alternate.evaluate(()=>Archaeology.mark().id),'archaeology-wreck');
    await alternate.close();

    // Render each clue asset at the same world coordinates used by normal play.
    if(process.env.ARCHAEOLOGY_CAPTURE_DIR){
      await page.locator('#launch').click();
      await page.evaluate(snap=>SaveArchive.apply(snap,false),snapshots[0]);
      await shot(page,'light'); await shot(page,'wreck');
      await page.evaluate(()=>Ledger.change(draft=>{draft.archaeology.finds=[];}));
      await shot(page,'bottle');
    }
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
