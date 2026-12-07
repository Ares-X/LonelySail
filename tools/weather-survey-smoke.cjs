// Exercise the offline PortOffice and its IndexedDB boundaries for a survey watch.
'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright-core');
const url=pathToFileURL(path.resolve(process.argv[2] || path.join(__dirname,'..','lonelysail.html'))).href+'?test';
const action=(page,key)=>page.locator('[data-office-key="weather-survey-'+key+'"]');

async function office(page) {
  await page.locator('#port-open').click();
  await page.getByRole('button',{name:'外海测候',exact:true}).click();
}

async function stationFixture(page,id,period=0) {
  // Controlled coordinates test boundaries separately from the driven voyage.
  await page.evaluate(({id,period})=>{
    const mark=HARBOURS.find(port=>port.id===id) || WeatherSurvey.site(id);
    Waves.originX=mark.x+period*Globe.width;Waves.originZ=mark.z;Boat.x=Boat.z=0;
    Boat.u=.7;Boat.v=0;Boat.ground=0;
    if (!underway) setSail();
    Boat.u=.7;
    Weather.sampleNatural();Weather.advancePreview(0);
  },{id,period});
}

async function report() {
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL || 'chrome',
    args:process.platform==='darwin'?['--use-angle=metal']:[]});
  const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  await context.route(/^https?:/,request=>request.abort());
  const page=await context.newPage(), errors=[];
  const boot=async page=>{
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(url);
    await page.waitForFunction(()=>window.GAME && Ledger.loaded);
  };
  try {
    await boot(page);
    const legacy=await page.evaluate(async()=>{
      const backup=await SaveArchive.snapshot();
      delete backup.account.weatherSurvey;
      const account=SaveArchive.parse(JSON.stringify(backup)).account;
      return {coins:account.coins,freight:account.freight,candidate:account.weatherSurvey};
    });
    assert.equal(legacy.coins,120);
    assert.deepEqual(legacy.candidate,{version:1,active:null,receipt:null});
    await office(page);
    assert.equal(await action(page,'accept').isEnabled(),false);
    await page.keyboard.press('Escape');
    await stationFixture(page,'cape');
    await office(page);
    await action(page,'accept').tap();
    await action(page,'mark-channel-station').waitFor();
    const dropped=await page.evaluate(()=>WeatherSurvey.active.id);
    await action(page,'abandon').tap();
    await page.locator('#decision').getByRole('button',{name:'放弃委托',exact:true}).tap();
    await action(page,'accept').tap();
    await action(page,'mark-channel-station').waitFor();
    const id=await page.evaluate(()=>WeatherSurvey.active.id);
    assert.notEqual(dropped,id);
    await assert.rejects(page.evaluate(()=>WeatherSurvey.deliver()),/先在测候区/);
    await assert.rejects(page.evaluate(()=>WeatherSurvey.observe('channel-station')),/先驶入/);
    await action(page,'mark-channel-station').tap();
    await page.waitForFunction(()=>byId('chart').open && Chart.target===WeatherSurvey.sites[0]);
    assert.equal(await page.evaluate(()=>Chart.hits.some(mark=>mark.I===WeatherSurvey.sites[0])),true);
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');

    await stationFixture(page,'south-station',1);
    await page.evaluate(()=>Weather.setOverride(2));
    await office(page);
    assert.ok(await action(page,'observe-south-station').isDisabled());
    await page.keyboard.press('Escape');
    await page.evaluate(()=>{Weather.setOverride(-1);Boat.u=8;});
    await office(page);
    assert.ok(await action(page,'observe-south-station').isDisabled());
    await page.keyboard.press('Escape');
    await page.evaluate(()=>{Boat.u=.7;Boat.ground=.5;});
    await office(page);
    assert.ok(await action(page,'observe-south-station').isDisabled());
    await page.keyboard.press('Escape');
    await page.evaluate(()=>{Boat.ground=0;});
    await office(page);
    await action(page,'observe-south-station').tap();
    await action(page,'deliver').waitFor();
    const recorded=await page.evaluate(()=>structuredClone(WeatherSurvey.active.reading));
    assert.equal(recorded.id,id+'/reading');
    assert.equal(recorded.site,'south-station');
    assert.equal(await page.evaluate(()=>WeatherSurvey.inZone(WeatherSurvey.sites[1],WeatherSurvey.active.reading.x,
      WeatherSurvey.active.reading.z)),true);
    assert.ok(await action(page,'deliver').isDisabled());
    await assert.rejects(page.evaluate(()=>WeatherSurvey.observe('south-station')),/已经记下/);

    // A fresh tab can take over the same record, invalidating the previous watch.
    const contender=await context.newPage();
    await boot(contender);
    await stationFixture(contender,'home');
    await office(contender);
    await action(contender,'resume').tap();
    await action(contender,'deliver').waitFor();
    assert.ok(await action(contender,'deliver').isDisabled());
    await assert.rejects(page.evaluate(()=>WeatherSurvey.deliver()),/状态已更新/);
    await page.keyboard.press('Escape');
    await stationFixture(page,'cape');
    await contender.keyboard.press('Escape');
    await stationFixture(contender,'cape');
    await office(contender);
    const openVoyage=await contender.evaluate(()=>SaveArchive.snapshot());
    await action(contender,'deliver').tap();
    await contender.waitForFunction(()=>Ledger.state.weatherSurvey.receipt?.id);
    const settlement=await contender.evaluate(async()=>{
      const backup=await SaveArchive.snapshot();
      return SaveArchive.parse(JSON.stringify(backup)).account;
    });
    assert.equal(settlement.coins,legacy.coins+150);
    assert.deepEqual(settlement.freight,legacy.freight);
    assert.deepEqual(settlement.weatherSurvey.receipt,{id,port:'cape',reading:recorded,gross:150,net:150});
    await assert.rejects(contender.evaluate(()=>WeatherSurvey.deliver()),/没有待办/);
    await page.waitForFunction(id=>Ledger.state.weatherSurvey.receipt?.id===id,id);
    // Restoring a backup from this same tab must also release its old ownership.
    await page.close();
    await contender.evaluate(backup=>SaveArchive.apply(backup,false),openVoyage);
    await action(contender,'resume').waitFor();
    const restored=await contender.evaluate(()=>({
      owner:WeatherSurvey.active.owner,archiveId:Ledger.state.archiveId,id:WeatherSurvey.active.id,
      coins:Ledger.state.coins,reading:WeatherSurvey.active.reading
    }));
    assert.equal(restored.owner,restored.archiveId);
    assert.equal(restored.coins,legacy.coins);
    assert.equal(restored.id,id);
    assert.deepEqual(restored.reading,recorded);
    await assert.rejects(contender.evaluate(()=>WeatherSurvey.deliver()),/状态已更新/);
    await action(contender,'resume').tap();
    await action(contender,'deliver').tap();
    await contender.waitForFunction(()=>Ledger.state.weatherSurvey.receipt?.id);
    assert.equal(await contender.evaluate(()=>Ledger.state.coins),settlement.coins);
    assert.deepEqual(errors,[]);
  } finally {await browser.close();}
  console.log('Offline weather survey, old backup, mapped waypoint, natural-weather guard, longitude wrap, cross-tab takeover and one port receipt passed.');
}
report().catch(error=>{console.error(error);process.exitCode=1;});
