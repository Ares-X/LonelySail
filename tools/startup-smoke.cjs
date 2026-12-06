// A slow shader link must leave the launch controls available and render once the driver is ready.
'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright');
const game=pathToFileURL(path.resolve(process.argv[2] || path.join(__dirname,'..','lone_sail_v2.html'))).href;

async function check(browser,mode) {
  const page=await browser.newPage({viewport:{width:900,height:600}});
  try {
    await page.addInitScript(mode=>{
      const api=WebGL2RenderingContext.prototype;
      const getExt=api.getExtension, query=api.getProgramParameter, link=api.linkProgram;
      const probe=window.bootProbe={links:0,firstCheck:0,polls:0,release:false};
      api.getExtension=function(name) {
        if (name==='KHR_parallel_shader_compile' && mode==='fallback') return null;
        return getExt.call(this,name);
      };
      api.linkProgram=function(p) { probe.links++; return link.call(this,p); };
      api.getProgramParameter=function(p,parameter) {
        if (parameter===this.LINK_STATUS && !probe.firstCheck) probe.firstCheck=probe.links;
        if (parameter===0x91B1 && mode==='parallel') { // COMPLETION_STATUS_KHR
          probe.polls++;
          if (!probe.release) return false;
        }
        return query.call(this,p,parameter);
      };
      if (mode==='invalid') {
        const source=api.shaderSource;
        api.shaderSource=function(shader,text) {
          return source.call(this,shader,!probe.links?text+'\n#error startup_regression\n':text);
        };
      }
    },mode);
    await page.goto(game);
    if (mode==='invalid') {
      const detail=page.locator('#err');
      await detail.waitFor({state:'visible'});
      assert.match(await detail.textContent(),/Shader sky\.(vs|fs)/);
      assert.equal(await page.evaluate(()=>!!window.GAME),false);
      return;
    }
    if (mode==='parallel') {
      const native=await page.evaluate(()=>!!parallelCompile);
      if(native) {
        await page.waitForFunction(()=>bootProbe.polls>0);
        await page.locator('#launch').click();
        assert.deepEqual(await page.evaluate(()=>[!!window.GAME,underway]),[false,true]);
        await page.keyboard.press('h');
        const stopped=await page.evaluate(()=>{
          const draw=render;
          bootProbe.frames=0;
          render=(...args)=>{draw(...args); bootProbe.frames++;};
          bootProbe.release=true;
          return S.simT;
        });
        await page.waitForFunction(()=>bootProbe.frames===1);
        assert.ok(await page.locator('#help').isVisible());
        await page.setViewportSize({width:720,height:480});
        await page.waitForFunction(()=>canvas.width===720 && canvas.height===480);
        await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
        assert.deepEqual(await page.evaluate(()=>[S.simT,bootProbe.frames]),[stopped,2]);
        await page.keyboard.press('Escape');
      }
    }
    await page.waitForFunction(()=>!!window.GAME);
    if(!await page.evaluate(()=>underway)) await page.locator('#launch').click();
    const last=await page.evaluate(()=>GAME.S.simT);
    await page.waitForFunction(t=>GAME.S.simT>t,last);
    await page.waitForFunction(()=>coastMaterials.ready);
    const result=await page.evaluate(()=>({firstCheck:bootProbe.firstCheck,error:gl.getError(),message:document.getElementById('err').textContent}));
    assert.ok(result.firstCheck>=20,JSON.stringify(result));
    assert.equal(result.error,0); assert.equal(result.message,'');
  } finally { await page.close(); }
}
(async()=>{
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL || 'chrome',args:process.platform==='darwin'?['--use-angle=metal']:[]});
  try { for (const mode of ['parallel','fallback','invalid']) await check(browser,mode); }
  finally { await browser.close(); }
  console.log('Startup passed for parallel and fallback rendering, input during compilation and shader diagnostics.');
})().catch(e=>{console.error(e);process.exitCode=1;});
