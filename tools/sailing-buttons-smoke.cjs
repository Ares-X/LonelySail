// Operate the production HUD through keyboard, pointer and assistive button activation.
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright');
const url=pathToFileURL(path.resolve(process.argv[2] || qaGamePath())).href;

async function exercise(page) {
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  await page.goto(url);
  await page.locator('#launch').tap();
  await page.waitForFunction(()=>sailQA.underway && document.documentElement.dataset.boot==='ready');
  await page.locator('#rig-toggle').tap();
  await page.locator('#trim-mode').tap(); // Reveal both sheet buttons on a touch-sized screen.
  const button=code=>page.locator('[data-steer="'+code+'"]');
  const held=code=>page.evaluate(code=>!!sailQA.Keys[code],code);
  const action={KeyS:'sail',KeyW:'ahead',KeyA:'steer',KeyD:'steer',KeyQ:'sheet',KeyE:'sheet',KeyX:'spill'};
  for (const key of ['Enter','Space']) {
    for (const [code,field] of Object.entries(action)) {
      const element=button(code);
      assert.ok(await element.isVisible(),code);
      await element.focus();
      await page.keyboard.down(key);
      assert.equal(await held(code),true,key+' '+code);
      await page.waitForFunction(([field,sign])=>Number(sailQA.input[field])*sign>0,[field,['KeyD','KeyQ','KeyS'].includes(code)?-1:1]);
      await page.keyboard.up(key);
      assert.equal(await held(code),false,'release '+key+' '+code);
    }
  }

  const sail=button('KeyS');
  await sail.focus(); await page.keyboard.down('Enter');
  const target=await page.evaluate(()=>sailQA.keyHalyard.target);
  await page.keyboard.down('Enter'); // Repeat must not order another fifth of the sail.
  assert.equal(await page.evaluate(()=>sailQA.keyHalyard.target),target);
  await page.keyboard.press('Tab');
  assert.equal(await held('KeyS'),false);
  assert.equal(await page.evaluate(()=>sailQA.keyHalyard.target),null);
  await page.keyboard.up('Enter');

  const rudder=button('KeyA');
  const box=await rudder.boundingBox();
  await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
  await page.mouse.down();
  await rudder.focus(); await page.keyboard.down('Space');
  await page.keyboard.down('a');
  await page.mouse.up(); await page.keyboard.up('a');
  assert.equal(await held('KeyA'),true);
  await page.keyboard.up('Space'); assert.equal(await held('KeyA'),false);
  await page.mouse.down(); await page.keyboard.down('Enter'); await page.keyboard.up('Enter');
  assert.equal(await held('KeyA'),true);
  await page.mouse.up();
  assert.equal(await held('KeyA'),false,'mouse up must not issue a second order');

  // A second contact can move focus or select automatic trim without dropping the first.
  const cdp=await page.context().newCDPSession(page);
  const point=async(locator,id)=>{
    const r=await locator.boundingBox();
    return {x:r.x+r.width/2,y:r.y+r.height/2,id};
  };
  const left=await point(rudder,1), sheet=await point(button('KeyQ'),2);
  const touch=(type,touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
  await touch('touchStart',[left]); await touch('touchStart',[left,sheet]);
  assert.equal(await held('KeyA'),true); assert.equal(await held('KeyQ'),true);
  await page.keyboard.press('r');
  assert.equal(await held('KeyQ'),false);
  assert.equal(await held('KeyA'),true);
  await touch('touchCancel',[]);
  assert.equal(await held('KeyA'),false);

  const spill=button('KeyX');
  await spill.focus(); await page.keyboard.down('Enter');
  await page.keyboard.press('Escape'); assert.equal(await held('KeyX'),false);
  await page.keyboard.down('Enter'); assert.equal(await held('KeyX'),false,'repeat after cancellation');
  await page.keyboard.up('Enter');
  await spill.evaluate(el=>el.click());
  assert.equal(await held('KeyX'),true);
  await page.waitForFunction(()=>sailQA.Boat.spill>.015);
  await page.waitForFunction(()=>!sailQA.Keys.KeyX);
  await page.waitForFunction(()=>!sailQA.input.spill);
  await sail.focus(); await page.keyboard.down('Space');
  await page.keyboard.press('h');
  await page.waitForSelector('#help[open]');
  assert.equal(await held('KeyS'),false);
  await page.keyboard.up('Space'); await page.keyboard.press('Escape');

  await sail.focus(); await page.keyboard.down('Enter');
  await page.locator('#rig-toggle').tap();
  assert.ok(await sail.isHidden());
  assert.equal(await held('KeyS'),false); await page.keyboard.up('Enter');
  await spill.focus(); await page.keyboard.down('Space');
  // Playwright normally emulates permanent page focus; exercise an actual tab switch.
  await cdp.send('Emulation.setFocusEmulationEnabled',{enabled:false});
  const other=await page.context().newPage();
  await other.bringToFront();
  await page.waitForFunction(()=>!document.hasFocus() && !sailQA.Keys.KeyX);
  await page.bringToFront(); await other.close();
  await page.keyboard.up('Space');
  assert.deepEqual(errors,[]);
  assert.equal(await page.evaluate(()=>sailQA.gl.getError()),0);
}
(async()=>{
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',args:process.platform==='darwin'?['--use-angle=metal']:[]});
  try {
    const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
    await exercise(await context.newPage());
    console.log('Seven sail controls accept Enter and Space; pointer, shortcut and assistive presses release independently on the live voyage.');
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
