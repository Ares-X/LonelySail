// Exercise canvas sizing through the sailing frame and the player's quality controls.
'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const game = pathToFileURL(path.resolve(process.argv[2] || path.join(__dirname, '..', 'lonelysail.html'))).href;
const dimensions = page => page.evaluate(() => [canvas.width, canvas.height]);

(async () => {
  const browser = await chromium.launch({channel: process.env.CHROME_CHANNEL || 'chrome',
    args: process.platform === 'darwin' ? ['--use-angle=metal'] : []});
  try {
    const page = await browser.newPage({viewport: {width: 3840, height: 2160}});
    await page.context().setOffline(true);
    const errors = [];
    page.on('pageerror', err => errors.push(err.message));
    await page.addInitScript(() => {
      const request = window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame = cb => {
        if (cb.name !== 'frame') return request(cb);
        window.drawSailingFrame = cb;
        return 0;
      };
    });
    await page.goto(game + '?scene=12');
    await page.waitForFunction(() => typeof window.drawSailingFrame === 'function');
    assert.deepEqual(await dimensions(page), [1920, 1080]);
    const windows = await page.evaluate(() => {
      let reads = 0;
      for (const prop of ['clientWidth', 'clientHeight']) {
        const getter = Object.getOwnPropertyDescriptor(Element.prototype, prop).get;
        Object.defineProperty(canvas, prop, {configurable: true, get() { reads++; return getter.call(this); }});
      }
      let now = performance.now();
      window.drawSailingFrame(now);
      const originalRender = render, originalAdvance = advanceFrame;
      // Replay sustained cadence without submitting hundreds of synthetic GPU frames.
      render = resize; advanceFrame = () => {};
      function draw(interval, count) {
        for (let i = 0; i < count; i++) window.drawSailingFrame(now += typeof interval==='function' ? interval() : interval);
        return [RT.w, RT.h];
      }
      try {
        const afterSleep = draw(1500, 1);
        const slow = draw(()=>({6:45,5:34,4:24}[RenderResolution.level]), 125);
        const shortRecovery = draw(16, 130);
        const fast = draw(16, 1100);
        return {afterSleep, slow, shortRecovery, fast, reads, error: gl.getError()};
      } finally { render = originalRender; advanceFrame = originalAdvance; }
    });
    assert.deepEqual(windows, {afterSleep: [1920,1080], slow: [1280,720],
      shortRecovery: [1280,720], fast: [1920,1080], reads: 0, error: 0});

    const cadence=await page.evaluate(()=>{
      function run(intervals,cpu,gpu) {
        RenderResolution.observe(0);
        RenderResolution.level=6;
        const levels=[6];
        for(let i=0;i<400;i++){
          RenderResolution.observe(intervals(i),cpu,gpu);
          if(levels.at(-1)!==RenderResolution.level) levels.push(RenderResolution.level);
        }
        return levels;
      }
      return {
        cpu:run(()=>.040,.030,null),
        capped:run(()=>1/30,0,.009),
        unknown:run(()=>1/30,0,null),
        isolated:run(i=>i%15===0?.25:1/60,0,null),
        longStalls:run(()=>.8,.01,null),
        cpuStalls:run(()=>.8,.6,null)
      };
    });
    assert.deepEqual(cadence,{cpu:[6],capped:[6],unknown:[6,5,6],isolated:[6],
      longStalls:[6,5,4],cpuStalls:[6]});

    await page.keyboard.press('h');
    await page.locator('#help summary').filter({hasText:'声音与画质'}).click();
    await page.locator('#auto-quality').uncheck();
    await page.locator('#qual').focus();
    await page.keyboard.press('Home'); await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight');
    await page.evaluate(() => GAME.render());
    assert.deepEqual(await dimensions(page), [2304,1296]);
    await page.reload();
    assert.equal(await page.locator('#auto-quality').isChecked(), false);
    assert.deepEqual(await dimensions(page), [2304,1296]);
    await page.keyboard.press('h');
    await page.locator('#help summary').filter({hasText:'声音与画质'}).click();
    await page.locator('#auto-quality').check();
    await page.locator('#eco-quality').check();
    await page.reload();
    assert.deepEqual(await dimensions(page), [1920,1080]);
    assert.equal(await page.locator('#qual').isDisabled(), true);
    assert.equal(await page.locator('#eco-quality').isChecked(), true);
    await page.waitForFunction(()=>window.GAME && !startupPrograms);
    const ecoBudgets=await page.evaluate(()=>{
      function sample(initial,interval,gpu){
        RenderResolution.observe(0);
        RenderResolution.level=initial;
        const levels=[initial];
        for(let i=0;i<900;i++){
          const level=RenderResolution.level;
          RenderResolution.observe(interval(level),.001,typeof gpu==='function' ? gpu(level) : gpu);
          if(levels.at(-1)!==RenderResolution.level) levels.push(RenderResolution.level);
        }
        return levels;
      }
      return {
        onBudget:sample(6,()=>1/30,.020),
        withoutTimer:sample(6,()=>1/30,null),
        recovered:sample(4,()=>1/30,.020),
        overloaded:sample(6,level=>level===6?.050:1/30,level=>level===6?.042:.029)
      };
    });
    assert.deepEqual(ecoBudgets,{onBudget:[6],withoutTimer:[6],recovered:[4,5,6],overloaded:[6,5]});

    const capped=await page.evaluate(()=>{
      RenderResolution.automatic=false;
      GAME.render();
      const draw=render;
      try{
        let presented=0;
        render=()=>presented++;
        return [30,60,72,90,120].map(hz=>{
          resetVoyageClock();
          const before=S.simT, now=performance.now();
          presented=0;
          for(let i=0;i<=2*hz;i++)window.drawSailingFrame(now+i*1000/hz);
          return {hz,presented,simulated:S.simT-before};
        });
      }finally{render=draw;}
    });
    for(const result of capped){
      assert.ok(result.presented>=59 && result.presented<=61,JSON.stringify(result));
      assert.ok(result.simulated>=1.96 && result.simulated<=2.04,JSON.stringify(result));
    }
    await page.close();

    const phone = await browser.newPage({viewport:{width:390,height:844}, deviceScaleFactor:3, isMobile:true, hasTouch:true});
    phone.on('pageerror', err => errors.push(err.message));
    await phone.addInitScript(() => {
      const getExtension = WebGL2RenderingContext.prototype.getExtension;
      WebGL2RenderingContext.prototype.getExtension = function(name) {
        return name === 'EXT_color_buffer_float' ? null : getExtension.call(this, name);
      };
    });
    await phone.goto(game + '?test&scene=09');
    assert.equal(await phone.evaluate(() => HAS_FLOAT), false);
    assert.deepEqual(await dimensions(phone), [780,1688]);
    await phone.setViewportSize({width:844,height:390});
    await phone.waitForFunction(() => { GAME.render(); return canvas.width === 1688 && canvas.height === 780; });
    const profiles=await phone.evaluate(()=>{
      // Hold pixel work constant to prove that changing quality also scales
      // geometry and offscreen targets, even on the 8-bit fallback path.
      RenderResolution.automatic=false;
      RenderResolution.density=()=>2;
      const meshes=[];
      const profiles=[1,.85,.5,1].map(scale=>{
        RT.quality=scale;
        GAME.render();
        const mesh=currentOceanMesh();
        meshes.push(mesh);
        return {pixels:[RT.w,RT.h],vertices:mesh.vertexCount,mirror:RT.mirrorW,mist:RT.mistW,
          bloom:RT.bl[0].w,ms:!!RT.ms};
      });
      return {profiles,reused:meshes[0]===meshes[3]};
    });
    const [high,medium,low,highAgain]=profiles.profiles;
    assert.deepEqual(high,highAgain);
    assert.equal(profiles.reused,true,'returning to an existing quality tier must reuse its ocean VAO');
    assert.deepEqual(high.pixels,low.pixels);
    assert.ok(high.vertices>medium.vertices && medium.vertices>low.vertices && low.vertices<high.vertices*.5);
    assert.ok(high.mirror>medium.mirror && medium.mirror>low.mirror);
    assert.ok(high.mist>medium.mist && medium.mist>low.mist);
    assert.equal(low.bloom,high.bloom/2);
    assert.equal(low.ms,false);
    assert.equal(await phone.evaluate(() => gl.getError()), 0);
    assert.deepEqual(errors, []);
    console.log('4K 自动画质、连续长帧与恢复、手动设置、30 帧节能模式及手机 RGBA8 横竖屏通过');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
