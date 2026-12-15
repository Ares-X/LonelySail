// Optional clutch assistance, exercised through held keyboard and touchscreen input.
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {launchBrowser} = require('./browser.cjs');

const entry=process.argv[2] || qaGamePath();
const game=/^(https?|file):/.test(entry)?new URL(entry):pathToFileURL(path.resolve(entry));
game.searchParams.set('test','');
game.searchParams.set('seed','27');
const capture=process.env.FISH_ASSIST_CAPTURE;
async function screenshot(page,name) {
  if (!capture) return;
  fs.mkdirSync(capture,{recursive:true});
  await page.screenshot({path:path.join(capture,name+'.png')});
}
async function ready(page) {
  await page.waitForFunction(()=>window.sailQA?.rendererReady && sailQA.Ledger.loaded,null,{timeout:90000});
  await page.evaluate(()=>sailQA.render());
}
// Start the same known fish at a bite. The normal strike, line spring, rail,
// input handlers and frame simulation own all subsequent state transitions.
function bite(id) {
  const f=sailQA.Fishing, species=f.species.find(s=>s.id===id), small=id==='scad';
  f.reset();
  const length=small?.3:2.1;
  f.rodId=small?'shore':'boat';
  f.catchFish={species,length,weight:species.mass*length**3,
    bite:{...sailQA.fishingConditions(),hour:12,ground:f.location().id,rod:f.rodId,bait:f.baitId,method:f.method}};
  f.target=f.castPoint(sailQA.FishingStation.origin,sailQA.FishingStation.bearing,small?7:12);
  f.floatDepth=.7;
  f.transition('bite',''); sailQA.FishingHUD.update(0);
}
function until(event) {
  const f=sailQA.Fishing, dt=1/60;
  for (let tick=0;tick<3600 && f.phase==='fight';tick++) {
    const crank=sailQA.FishingRodMotion.crank, spool=sailQA.FishingRodMotion.spool;
    sailQA.step(dt);
    const paying=f.assistSlipping && f.payoutRate>0 && f.windRate===0;
    const winding=!f.assistSlipping && f.windRate>0;
    if ((event==='pay' && paying) || (event==='wind' && winding) || (event==='net' && f.canLand)) {
      sailQA.FishingHUD.update(0); sailQA.render();
      return {tension:f.tension,payout:f.payoutRate,wind:f.windRate,
        crankMoved:sailQA.FishingRodMotion.crank!==crank,spoolMoved:sailQA.FishingRodMotion.spool!==spool,
        label:sailQA.byId('fish-verb').textContent,held:f.held,drag:f.dragIndex};
    }
  }
  throw Error(event+' not reached: '+JSON.stringify({phase:f.phase,line:f.lineOut,load:f.tension,message:f.message}));
}
async function run(browser,touch) {
  const page=await browser.newPage(touch?{hasTouch:true,isMobile:true,viewport:{width:430,height:900}}:{viewport:{width:1000,height:700}});
  try {
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    const act=touch?'tap':'click', url=new URL(game);
    url.searchParams.set('scene',touch?'fishing-ledge':'flying-fish');
    if (url.protocol==='file:') await page.context().setOffline(true);
    await page.goto(url.href); await ready(page);
    const kit=page.locator('#fish-kit'), setting=page.getByLabel('辅助控线');
    await page.locator('#fish-open')[act](); await kit[act]();
    assert.equal(await setting.inputValue(),'off');
    const original=touch?null:await page.evaluate(()=>sailQA.SaveArchive.snapshot());
    await setting.selectOption('on');
    await screenshot(page,touch?'touch-kit':'desktop-kit');
    if (!touch) {
      const backup=await page.evaluate(()=>sailQA.SaveArchive.snapshot());
      assert.equal(backup.storage['lone-sail.fishing-line-assist'],'on');
      for (const [archive,expected] of [[original,'off'],[backup,'on']]) {
        await Promise.all([page.waitForEvent('domcontentloaded'),page.evaluate(data=>sailQA.SaveArchive.apply(data),archive)]);
        await ready(page); await page.locator('#fish-open').click(); await kit.click();
        assert.equal(await setting.inputValue(),expected);
      }
    }
    await page.locator('#fish-kit-done')[act]();
    if (touch) {
      await page.locator('#fish-open').tap();
      await page.locator('#deck-tools-toggle').tap(); await page.locator('#anchor-drop').tap();
      assert.ok(await page.evaluate(()=>sailQA.Anchorage.point));
      await page.locator('#fish-open').tap();
    }
    await page.evaluate(()=>{sailQA.Weather.hour=12; sailQA.Weather.paused=true; sailQA.Weather.init(sailQA.OVR.find(p=>p.name==='无风')); sailQA.warm(1);});
    await page.evaluate(bite,'yellowfin');
    assert.equal(await page.evaluate(()=>{sailQA.warm(3); return sailQA.Fishing.phase;}),'lost','a bite still requires a strike');
    const action=page.locator('#fish-action');
    const cdp=touch?await page.context().newCDPSession(page):null;
    async function hold() {
      if (!touch) return page.keyboard.down('Space');
      const rect=await action.boundingBox();
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:rect.x+rect.width/2,y:rect.y+rect.height/2}]});
    }
    async function release() {
      if (!touch) return page.keyboard.up('Space');
      await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    }
    await page.evaluate(bite,'yellowfin');
    await hold();
    assert.equal(await page.evaluate(()=>sailQA.Fishing.phase),'fight');
    const paid=await page.evaluate(until,'pay');
    assert.ok(paid.held && paid.spoolMoved && !paid.crankMoved && paid.label==='辅助卸力中');
    await screenshot(page,touch?'anchored-payout':'keyboard-payout');
    const wound=await page.evaluate(until,'wind');
    assert.ok(wound.held && wound.crankMoved && wound.label==='收线中' && wound.drag===paid.drag && wound.tension<paid.tension);
    await page.evaluate(until,'pay'); await release();
    assert.deepEqual(await page.evaluate(()=>{sailQA.step(1/60); return [sailQA.Fishing.held,sailQA.Fishing.assistSlipping,sailQA.Fishing.windRate];}),[false,false,0]);
    await page.evaluate(bite,'yellowfin'); await hold(); await page.evaluate(until,'pay');
    const slack=await page.evaluate(()=>{
      const f=sailQA.Fishing;
      // Leave room as if the fish turned back, without releasing the real input.
      f.lineOut+=3;
      const before=f.lineOut;
      sailQA.step(1/60); sailQA.FishingHUD.update(0);
      return {phase:f.phase,held:f.held,loose:f.looseLine,tension:f.tension,pull:f.linePull,
        slipping:f.assistSlipping,wound:before-f.lineOut,wind:f.windRate,payout:f.payoutRate,
        label:sailQA.byId('fish-verb').textContent};
    });
    assert.ok(slack.phase==='fight' && slack.held && slack.loose>.08 && slack.tension>.52 && slack.pull===0,
      '辅助负控必须真实松线、仍按收线且残余竿身读数高：'+JSON.stringify(slack));
    assert.ok(!slack.slipping && slack.wound>0 && slack.wind>0 && slack.payout===0 && slack.label==='收线中',
      '松线时辅助不得拦住收余线：'+JSON.stringify(slack));
    await release();
    await page.evaluate(bite,'scad'); await hold(); await page.evaluate(until,'net');
    // Several usable net windows pass while the player holds only the reel.
    const rail=await page.evaluate(()=>{
      sailQA.warm(4);
      return {phase:sailQA.Fishing.phase,gearIdle:sailQA.Fishing.rail?.netAge===Infinity,count:sailQA.Fishing.records.scad?.count || 0,
        hold:sailQA.Ledger.state.fishMarket.hold.scad?.count || 0,anchored:!!sailQA.Anchorage.point};
    });
    assert.deepEqual(rail,{phase:'fight',gearIdle:true,count:0,hold:0,anchored:touch});
    await release();
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({input:touch?'touch':'keyboard',paid,wound,rail}));
  } finally {await page.close();}
}
(async()=>{
  const browser=await launchBrowser();
  try {await run(browser,false); await run(browser,true);} finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
