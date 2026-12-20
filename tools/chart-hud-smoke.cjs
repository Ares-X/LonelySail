// Check the chart through pointer input, and the helm's time readout against actual simulated time.
'use strict';
const {qaGameURL} = require('./qa-build.cjs');
const {ensureUnderway}=require('./fleet-fixture.cjs');
const assert=require('node:assert/strict');
const {runBrowserSmoke} = require('./browser.cjs');
const url=qaGameURL(process.argv[2]);

runBrowserSmoke(async browser=>{
    const page=await browser.newPage({viewport:{width:800,height:550},hasTouch:true});
    const errors=[]; page.on('pageerror',e=>errors.push(e.message));
    await page.goto(url+'?test');
    await ensureUnderway(page);
    await page.locator('#chart-open').click();
    const stationary=await page.evaluate(async()=>{
      await Promise.all([sailQA.Chart.paper,sailQA.Chart.paintings].map(image=>image.decode()));
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      sailQA.UI.update(.5,sailQA.Weather.cur);
      const fields=['places','course-read','clock-read','weather-read','compass-scale','course-mark','wind-mark','helm-axis','manual-pace',
        'speed-read','rig-read','trim-read','trim-mode','wind-reading','heading-reading','status',
        'passage-start','passage-rate','passage-helm','pilot-note','chart-nearest','trial-card','route'];
      const observer=new MutationObserver(()=>{});
      for (const id of fields) observer.observe(sailQA.byId(id),{childList:true,subtree:true,attributes:true,characterData:true});
      for (let i=0;i<10;i++) sailQA.UI.update(.11,sailQA.Weather.cur);
      const count=observer.takeRecords().length; observer.disconnect();
      return count;
    });
    const reprints=await page.evaluate(()=>{
      const chart=sailQA.Chart, context=chart.atlas.getContext('2d'), clear=context.clearRect;
      let count=0;
      context.clearRect=function(...args){count++;return clear.apply(this,args);};
      try {
        chart.draw();chart.draw(true);
        return [chart.atlas.width===chart.plot.width && chart.atlas.width>0,count];
      } finally {context.clearRect=clear;}
    });
    assert.deepEqual(reprints,[true,0],'Navigation updates reuse the printed chart');
    const box=await page.locator('#chart-plot').boundingBox();
    const drag=async(x,y,dx,dy)=>{
      await page.mouse.move(x,y);await page.mouse.down();
      await page.mouse.move(x+dx,y+dy,{steps:5});await page.mouse.up();
    };
    const view=()=>page.evaluate(()=>sailQA.Chart.view);
    const start=await view();
    const clearPoint=await page.evaluate(()=>{
      const chart=sailQA.Chart, v=chart.view;
      for(let x=v.l+12;x<v.w/2;x+=14) for(let y=v.t+12;y<v.b-12;y+=14) {
        if (!chart.markAt(x,y) && !chart.labels.some(label=>chart.onLabel(label,x,y))) return {x,y};
      }
    });
    await drag(box.x+clearPoint.x,box.y+clearPoint.y,80,0);
    await page.waitForFunction(cx=>sailQA.Chart.view.cx!==cx,start.cx);
    assert.deepEqual(await page.evaluate(()=>[sailQA.Chart.world,sailQA.Chart.target]),[true,null]);
    await page.locator('#chart-world').click();
    // Several small trackpad events in the same frame must all count, at the same anchor.
    const zoomed=await page.evaluate(async()=>{
      const {Chart,Globe}=sailQA, rect=Chart.plot.getBoundingClientRect();
      const before=Chart.view;
      const dx=Math.round(rect.left+before.w/2+37)-rect.left-before.w/2;
      const dy=Math.round(rect.top+before.h/2-18)-rect.top-before.h/2;
      const x=before.cx-dx/before.scale, z=before.cz-dy/before.scale;
      const scroll=deltaY=>Chart.plot.dispatchEvent(new WheelEvent('wheel',{
        clientX:rect.left+before.w/2+dx,clientY:rect.top+before.h/2+dy,deltaY,cancelable:true
      }));
      scroll(-6);
      const step=Chart.pan.scale/before.scale;
      for(let i=1;i<40;i++) scroll(-6);
      await new Promise(requestAnimationFrame);
      const v=Chart.view;
      const drift=Math.hypot(Globe.dx(v.cx-x)*v.scale-dx,(v.cz-z)*v.scale-dy);
      const crossed=!Chart.world;
      scroll(240);
      await new Promise(requestAnimationFrame);
      return {step,crossed,ratio:v.scale/before.scale,drift,roundtrip:Chart.view.scale/before.scale};
    });
    assert.ok(zoomed.step>1 && zoomed.step<1.1);
    assert.ok(zoomed.crossed && Math.abs(zoomed.ratio-zoomed.step**40)<1e-6 && zoomed.drift<.5);
    assert.ok(Math.abs(zoomed.roundtrip-1)<1e-6);
    // A pinch smaller than the old 28% threshold also translates its midpoint.
    const session=await page.context().newCDPSession(page);
    const midX=Math.round(box.x+box.width/2),midY=Math.round(box.y+box.height/2);
    const touch=(type,touchPoints)=>session.send('Input.dispatchTouchEvent',{type,touchPoints});
    await touch('touchStart',[{x:midX-40,y:midY,id:1},{x:midX+40,y:midY,id:2}]);
    await touch('touchMove',[{x:midX-32,y:midY,id:1},{x:midX+64,y:midY,id:2}]);
    await touch('touchEnd',[]);
    await page.waitForFunction(scale=>sailQA.Chart.view.scale>scale*1.1,start.scale);
    const pinched=await view();
    assert.ok(Math.abs(pinched.scale/start.scale-1.2)<.01);
    assert.ok(Math.abs((pinched.cx-start.cx)*pinched.scale-16)<1);
    await page.locator('#chart-world').click();
    const entry=await page.evaluate(()=>{
      const label=sailQA.Chart.labels.find(label=>label.I?.id==='star-tide');
      return [(label.left+label.right)/2,(label.top+label.bottom)/2];
    });
    await page.mouse.click(box.x+entry[0],box.y+entry[1]);
    assert.equal(await page.locator('#chart-title').textContent(),'星潮海');
    const scale=await page.evaluate(()=>sailQA.Chart.view.scale);
    await page.mouse.move(box.x+box.width*.6,box.y+box.height*.45);
    await page.mouse.wheel(0,-120);
    await page.waitForFunction(scale=>sailQA.Chart.view.scale>scale,scale);
    await page.mouse.click(box.x+box.width*.5,box.y+box.height*.5,{button:'right'});
    assert.equal(await page.locator('#chart-title').textContent(),'世界航海图');
    await page.locator('#chart-local').click();
    const label=await page.evaluate(()=>{
      const label=sailQA.Chart.labels.find(label=>label.I);
      return [(label.left+label.right)/2,(label.top+label.bottom)/2];
    });
    const local=await page.evaluate(()=>sailQA.Chart.view.cx);
    await drag(box.x+label[0],box.y+label[1],40,35);
    assert.notEqual((await view()).cx,local,'dragging from a label pans without selecting');
    assert.equal(await page.evaluate(()=>sailQA.Chart.target.id),'star-tide');
    const heading=await page.locator('#chart-title').boundingBox();
    await drag(heading.x+3,heading.y+heading.height/2,heading.width-4,0);
    assert.equal(await page.evaluate(()=>getSelection().toString()),'');
    const x=box.x+box.width*.44,y=box.y+box.height*.47;
    await page.mouse.move(x,y);await page.mouse.down();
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
    await page.locator('#chart-local').click();
    await page.locator('#chart-index').click();
    await page.waitForFunction(w=>sailQA.Chart.view.w>w,box.width);
    const harbour=await page.evaluate(()=>{
      const {Chart}=sailQA, rect=Chart.plot.getBoundingClientRect();
      const art=Chart.hits.find(hit=>hit.I.id==='home').art;
      return [rect.left+(art.left+art.right)/2,rect.top+(art.top+art.bottom)/2];
    });
    await page.mouse.click(...harbour);
    assert.equal(await page.locator('#chart-aside').isVisible(),true);
    assert.equal(await page.evaluate(()=>sailQA.Chart.target.id),'home');
    await page.locator('#chart-coasts').click();
    await page.locator('#places button').filter({hasText:'灯岬港'}).click();
    await page.locator('#passage-rate').selectOption('24'); await page.locator('#passage-start').click();
    const sailing=await page.evaluate(()=>{
      const before=sailQA.S.simT, now=performance.now();
      sailQA.frame(now);sailQA.frame(now+300);sailQA.frame(now+600);
      sailQA.PassagePilot.sync();
      return {pace:(sailQA.S.simT-before)/.6,label:sailQA.byId('passage-helm').textContent,running:!!sailQA.PassagePilot.target,
        target:sailQA.byId('passage-rate').selectedOptions[0].textContent};
    });
    console.log({stationary,pan,sailing});
    assert.equal(stationary,0,'unchanged helm and chart fields preserve their DOM nodes');
    assert.deepEqual(pan,{paints:1,courses:0,moved:true},'pointer events share one chart draw at the final position');
    assert.ok(sailing.running && sailing.pace>0 && sailing.pace<24);
    assert.ok(sailing.label.includes(Number(sailing.pace.toFixed(1))+'×'),sailing.label);
    assert.match(sailing.target,/最高.*24/);
    const estimates=await page.evaluate(()=>{
      const {Chart,Weather,PassagePilot,byId}=sailQA;
      function read(wind,knots) {
        Weather.cur.wind=wind;
        PassagePilot.cruiseSpeed=knots/1.944;
        Chart.updateRoute();
        return byId('route').lastElementChild.textContent;
      }
      return {lull:read(2,.7),slow:read(2,1),moving:read(2,4),turn:read(6,.7),starting:read(6,.2)};
    });
    for (const text of [estimates.lull,estimates.slow]) {
      assert.match(text,/灯岬港.*风弱/);
      assert.doesNotMatch(text,/分钟/);
    }
    assert.match(estimates.moving,/约 \d+ (分钟|秒)/);
    assert.match(estimates.turn,/等船提速/);
    assert.doesNotMatch(estimates.turn,/风弱|分钟/);
    assert.match(estimates.starting,/等船提速/);
    assert.deepEqual(errors,[]);
});
