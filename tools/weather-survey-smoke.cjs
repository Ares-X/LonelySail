// Exercise the offline PortOffice and its IndexedDB boundaries for a survey watch.
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const {ensureUnderway}=require('./fleet-fixture.cjs');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {launchBrowser} = require('./browser.cjs');
const url=pathToFileURL(path.resolve(process.argv[2] || qaGamePath())).href+'?test';
const action=(page,key)=>page.locator('[data-office-key="weather-survey-'+key+'"]');

async function office(page) {
  await page.locator('#port-open').click();
  await page.getByRole('button',{name:'外海测候',exact:true}).click();
}

async function stationFixture(page,id,period=0) {
  // Controlled coordinates test boundaries separately from the driven voyage.
  await page.evaluate(({id,period})=>{
    const mark=sailQA.HARBOURS.find(port=>port.id===id) || sailQA.WeatherSurvey.site(id);
    sailQA.Waves.originX=mark.x+period*sailQA.Globe.width;sailQA.Waves.originZ=mark.z;sailQA.Boat.x=sailQA.Boat.z=0;
    sailQA.Boat.u=.7;sailQA.Boat.v=0;sailQA.Boat.ground=0;
    sailQA.Weather.sampleNatural();sailQA.Weather.advancePreview(0);
  },{id,period});
}

async function report() {
  const browser=await launchBrowser();
  const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  await context.route(/^https?:/,request=>request.abort());
  const page=await context.newPage(), errors=[];
  const boot=async (page,entry=url)=>{
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(entry);
    await ensureUnderway(page,true);
  };
  try {
    await boot(page);
    const legacy=await page.evaluate(async()=>{
      const backup=await sailQA.SaveArchive.snapshot();
      delete backup.account.weatherSurvey;
      const account=sailQA.SaveArchive.parse(JSON.stringify(backup)).account;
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
    const dropped=await page.evaluate(()=>sailQA.WeatherSurvey.active.id);
    await action(page,'abandon').tap();
    await page.locator('#decision').getByRole('button',{name:'放弃委托',exact:true}).tap();
    await action(page,'accept').tap();
    await action(page,'mark-channel-station').waitFor();
    const id=await page.evaluate(()=>sailQA.WeatherSurvey.active.id);
    assert.notEqual(dropped,id);
    await assert.rejects(page.evaluate(()=>sailQA.WeatherSurvey.deliver()),/先在测候区/);
    await assert.rejects(page.evaluate(()=>sailQA.WeatherSurvey.observe('channel-station')),/先驶入/);
    await action(page,'mark-channel-station').tap();
    await page.waitForFunction(()=>sailQA.byId('chart').open && sailQA.Chart.target===sailQA.WeatherSurvey.sites[0]);
    assert.equal(await page.evaluate(()=>sailQA.Chart.hits.some(mark=>mark.I===sailQA.WeatherSurvey.sites[0])),true);
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');

    await stationFixture(page,'south-station',1);
    const observe=action(page,'observe-south-station');
    const reason=observe.locator('..').locator('small');
    await page.evaluate(()=>{
      sailQA.Weather.setOverride(2);
      sailQA.Weather.update(5);
    });
    await office(page);
    assert.equal(await observe.isDisabled(),true);
    assert.match(await reason.innerText(),/等自然天气恢复/);
    await page.keyboard.press('Escape');
    await page.evaluate(()=>sailQA.Weather.setOverride(-1));
    await office(page);
    assert.equal(await observe.isDisabled(),true);
    assert.match(await reason.innerText(),/等自然天气恢复/);
    await page.keyboard.press('Escape');
    await page.evaluate(()=>{
      // Manual frames keep this station fixed. Let the real weather transition
      // settle before exercising the independent speed and grounding checks.
      for (let second=0;second<60;second++) sailQA.Weather.update(1);
      sailQA.Boat.u=8;
    });
    await office(page);
    assert.equal(await observe.isDisabled(),true);
    assert.match(await reason.innerText(),/降帆减速/);
    await page.keyboard.press('Escape');
    await page.evaluate(()=>{sailQA.Boat.u=.7;sailQA.Boat.ground=.5;});
    await office(page);
    assert.equal(await observe.isDisabled(),true);
    assert.match(await reason.innerText(),/水深至少 4 米/);
    await page.keyboard.press('Escape');
    await page.evaluate(()=>{sailQA.Boat.ground=0;});
    await office(page);
    assert.equal(await reason.innerText(),'可记录实况');
    await observe.tap();
    await action(page,'deliver').waitFor();
    const recorded=await page.evaluate(()=>structuredClone(sailQA.WeatherSurvey.active.reading));
    assert.equal(recorded.id,id+'/reading');
    assert.equal(recorded.site,'south-station');
    assert.equal(await page.evaluate(()=>sailQA.WeatherSurvey.inZone(sailQA.WeatherSurvey.sites[1],sailQA.WeatherSurvey.active.reading.x,
      sailQA.WeatherSurvey.active.reading.z)),true);
    assert.ok(await action(page,'deliver').isDisabled());
    await assert.rejects(page.evaluate(()=>sailQA.WeatherSurvey.observe('south-station')),/已经记下/);
    assert.equal(await page.locator('#office-tabs [data-office=weather-survey]').getAttribute('data-due'),null,'Away from the home port the survey desk is not marked');

    // A fresh tab can take over the same record, invalidating the previous watch.
    const contender=await context.newPage();
    await boot(contender,url+'&nostart');
    await stationFixture(contender,'home');
    await office(contender);
    await action(contender,'resume').tap();
    await action(contender,'deliver').waitFor();
    assert.ok(await action(contender,'deliver').isDisabled());
    await assert.rejects(page.evaluate(()=>sailQA.WeatherSurvey.deliver()),/状态已更新/);
    await page.keyboard.press('Escape');
    await stationFixture(page,'cape');
    await contender.keyboard.press('Escape');
    await stationFixture(contender,'cape');
    await office(contender);
    assert.equal(await contender.locator('#office-tabs [data-office=weather-survey]').getAttribute('data-due'),'','The home port marks the survey desk once the book can be handed in');
    const openVoyage=await contender.evaluate(()=>sailQA.SaveArchive.snapshot());
    await action(contender,'deliver').tap();
    await contender.waitForFunction(()=>sailQA.Ledger.state.weatherSurvey.receipt?.id);
    const settlement=await contender.evaluate(async()=>{
      const backup=await sailQA.SaveArchive.snapshot();
      return sailQA.SaveArchive.parse(JSON.stringify(backup)).account;
    });
    assert.equal(settlement.coins,legacy.coins+260);
    assert.deepEqual(settlement.freight,legacy.freight);
    assert.deepEqual(settlement.weatherSurvey.receipt,{id,port:'cape',reading:recorded,gross:260,net:260});
    await assert.rejects(contender.evaluate(()=>sailQA.WeatherSurvey.deliver()),/没有待办/);
    await page.waitForFunction(id=>sailQA.Ledger.state.weatherSurvey.receipt?.id===id,id);
    // Restoring a backup from this same tab must also release its old ownership.
    await page.close();
    await contender.evaluate(backup=>sailQA.SaveArchive.apply(backup,false),openVoyage);
    await action(contender,'resume').waitFor();
    const restored=await contender.evaluate(()=>({
      owner:sailQA.WeatherSurvey.active.owner,archiveId:sailQA.Ledger.state.archiveId,id:sailQA.WeatherSurvey.active.id,
      coins:sailQA.Ledger.state.coins,reading:sailQA.WeatherSurvey.active.reading
    }));
    assert.equal(restored.owner,restored.archiveId);
    assert.equal(restored.coins,legacy.coins);
    assert.equal(restored.id,id);
    assert.deepEqual(restored.reading,recorded);
    await assert.rejects(contender.evaluate(()=>sailQA.WeatherSurvey.deliver()),/状态已更新/);
    await action(contender,'resume').tap();
    await action(contender,'deliver').tap();
    await contender.waitForFunction(()=>sailQA.Ledger.state.weatherSurvey.receipt?.id);
    assert.equal(await contender.evaluate(()=>sailQA.Ledger.state.coins),settlement.coins);
    assert.deepEqual(errors,[]);
  } finally {await browser.close();}
  console.log('Offline weather survey, old backup, mapped waypoint, natural-weather guard, longitude wrap, cross-tab takeover and one port receipt passed.');
}
report().catch(error=>{console.error(error);process.exitCode=1;});
