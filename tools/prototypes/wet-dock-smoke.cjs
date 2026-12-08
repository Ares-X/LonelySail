'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {launchBrowser}=require('../browser.cjs');

function compare(a,b,{xA=0,xB=xA,width=384}={}) {
  let changed=0, max=0;
  for(let y=0;y<432;y++)for(let x=2;x<width-2;x++){
    let d=0;
    for(let k=0;k<3;k++)d=Math.max(d,Math.abs(a[(y*768+x+xA)*4+k]-b[(y*768+x+xB)*4+k]));
    if(d>2)changed++;
    max=Math.max(max,d);
  }
  return {changed,max};
}

(async()=>{
  const browser=await launchBrowser();
  try{
    const page=await browser.newPage({viewport:{width:1000,height:740}});
    const errors=[],requests=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('request',r=>{if(/^https?:/.test(r.url()))requests.push(r.url());});
    const target=pathToFileURL(path.join(__dirname,'wet-dock.html'));
    target.search='qa=1';
    await page.goto(target.href);
    const run=()=>page.evaluate(()=>wetDockQA.pixels());
    const state=()=>page.evaluate(()=>wetDockQA.state());
    const wet=await run();
    assert.ok((await state()).wet>.6);
    await page.getByRole('button',{name:'停雨'}).click();
    const afterStop=await state();
    assert.equal(afterStop.rain,0);
    assert.equal(afterStop.wet,.7,'Stopping rain must not instantly dry boards');
    await page.evaluate(()=>wetDockQA.advance(11));
    const drying=await state();
    assert.ok(drying.wet>0.2 && drying.wet<0.3);
    const dryingFrame=await run();
    await page.getByRole('button',{name:'重置干地'}).click();
    const dry=await run();
    assert.equal((await state()).wet,0);
    const wetContrast=compare(wet,wet,{xB:384});
    assert.ok(wetContrast.changed>10000,'Wet material must visibly differ');
    assert.equal(compare(wet,dry).changed,0,'Dry control must not change with weather');
    assert.equal(compare(dry,dry,{xB:384}).changed,0,'Reset sides must agree');
    assert.ok(compare(wet,dryingFrame,{xA:384}).changed>1000,'Drydown must redraw the candidate');
    await page.getByRole('slider',{name:'镜头'}).press('ArrowRight');
    assert.ok((await state()).yaw>0);
    const moved=await run();
    assert.ok(compare(dry,moved).changed>1000,'Camera control should change the view');
    await page.getByRole('button',{name:'下雨'}).click();
    await page.evaluate(()=>wetDockQA.advance(7));
    assert.ok((await state()).wet>.8,'Rain should wet the deck again');
    if(process.env.WET_DOCK_SCREENSHOT)await page.screenshot({path:process.env.WET_DOCK_SCREENSHOT});
    await page.setViewportSize({width:390,height:740});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),390);
    assert.equal(await page.evaluate(()=>wetDockQA.error()),0);
    assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
    console.log('wet dock: A/B, unchanged dry control, drydown, reset, camera, mobile layout, no network/GL errors',wetContrast);
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
