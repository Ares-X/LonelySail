// Check the chart through pointer input, and the helm's time readout against actual simulated time.
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright');
const url=pathToFileURL(path.resolve(process.argv[2] || qaGamePath())).href;

(async()=>{
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL || 'chrome',
    args:process.platform==='darwin'?['--use-angle=metal']:[]});
  try {
    const page=await browser.newPage({viewport:{width:800,height:550}});
    const errors=[]; page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>{
      const raf=requestAnimationFrame.bind(window);
      window.requestAnimationFrame=fn=>fn.name==='frame'?0:raf(fn);
    });
    await page.goto(url+'?test');
    await page.locator('#launch').click();
    await page.locator('#chart-open').click();
    const stationary=await page.evaluate(async()=>{
      // The world chart opens first. Coastal landmarks load with the local chart.
      await Promise.all([sailQA.Chart.paper,sailQA.Chart.worldPlate].map(image=>image.decode()));
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      sailQA.UI.update(.5,sailQA.Weather.cur);
      const fields=['places','course-read','clock-read','rose','hour-hand','min-hand','helm-axis','manual-pace',
        'speed-read','rig-read','trim-read','trim-mode','wind-reading','heading-reading','status',
        'passage-start','passage-rate','passage-helm','pilot-note','chart-nearest','trial-card','route'];
      const observer=new MutationObserver(()=>{});
      for (const id of fields) observer.observe(sailQA.byId(id),{childList:true,subtree:true,attributes:true,characterData:true});
      for (let i=0;i<10;i++) sailQA.UI.update(.11,sailQA.Weather.cur);
      const count=observer.takeRecords().length; observer.disconnect();
      return count;
    });
    const box=await page.locator('#chart-plot').boundingBox(), x=box.x+box.width/2,y=box.y+box.height/2;
    await page.mouse.move(x,y); await page.mouse.down();
    const pan=await page.evaluate(async({x,y})=>{
      const draw=sailQA.Chart.draw, course=sailQA.courseTo, cx=sailQA.Chart.view.cx;
      let paints=0, courses=0;
      sailQA.Chart.draw=function(...args){paints++;return draw.apply(this,args);};
      sailQA.courseTo=function(...args){courses++;return course(...args);};
      try {
        for (let n=1;n<=12;n++) sailQA.Chart.plot.dispatchEvent(new PointerEvent('pointermove',
          {pointerId:1,isPrimary:true,clientX:x+n*2,clientY:y+n,buttons:1}));
        await new Promise(resolve=>requestAnimationFrame(resolve));
        return {paints,courses,moved:sailQA.Chart.view.cx!==cx};
      } finally {sailQA.Chart.draw=draw;sailQA.courseTo=course;}
    },{x,y});
    await page.mouse.up();
    await page.locator('#chart-coasts').click();
    await page.locator('#places button').filter({hasText:'灯岬港'}).click();
    await page.locator('#passage-rate').selectOption('24'); await page.locator('#passage-start').click();
    const sailing=await page.evaluate(()=>{
      const before=sailQA.S.simT, now=performance.now();
      sailQA.frame(now);sailQA.frame(now+300);sailQA.frame(now+600);
      sailQA.PassagePilot.sync();
      return {pace:(sailQA.S.simT-before)/.6,label:sailQA.byId('passage-helm').textContent,running:!!sailQA.PassagePilot.target,
        target:sailQA.byId('passage-rate').selectedOptions[0].textContent,gl:sailQA.gl.getError()};
    });
    console.log({stationary,pan,sailing});
    assert.equal(stationary,0,'unchanged helm and chart fields preserve their DOM nodes');
    assert.deepEqual(pan,{paints:1,courses:0,moved:true},'pointer events share one chart draw at the final position');
    assert.ok(sailing.running && sailing.pace>0 && sailing.pace<24);
    assert.ok(sailing.label.includes(Number(sailing.pace.toFixed(1))+'×'),sailing.label);
    assert.match(sailing.target,/最高.*24/);
    assert.equal(sailing.gl,0);assert.deepEqual(errors,[]);
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
