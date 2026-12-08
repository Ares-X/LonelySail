'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const tools=path.resolve(process.cwd(),'tools');
const {launchBrowser}=require(path.join(tools,'browser.cjs'));
const game=pathToFileURL(require(path.join(tools,'qa-build.cjs')).qaGamePath()).href;
const cases=[
  {label:'healthy',mode:'full',fail:null},
  {label:'draw-off-mirror-fault',mode:'drawOff',fail:'mirror'},
  {label:'omit-mirror-fault',mode:'omit',fail:'mirror'},
  {label:'omit-required-fault',mode:'omit',fail:'scene'},
];
(async()=>{
  const browser=await launchBrowser();
  try{
    for(const config of cases){
      const page=await browser.newPage({viewport:{width:640,height:360},deviceScaleFactor:1});
      const errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      try {
        await page.addInitScript(config=>{window.__lonelySailColdMirrorQA={...config,events:[],rejected:false};},config);
        await page.goto(game+'?practice&scene=16&seed=328&graphics=safe',{waitUntil:'commit',timeout:70000});
        await page.locator('html:is([data-boot=ready],[data-boot=error])').waitFor({state:'attached',timeout:90000});
        let state=await page.locator('html').getAttribute('data-boot');
        assert.equal(state,'ready',config.label);
        if (!(await page.locator('html[data-underway]').count())) await page.locator('#launch').press('Enter',{timeout:18000});
        await page.locator('html[data-underway]').waitFor({state:'attached',timeout:30000});
        const out=await page.evaluate(()=>{
          const {RT,PR,gl}=sailQA;
          return {events:window.__lonelySailColdMirrorQA.events,canvas:[RT.w,RT.h],mirror:!!RT.mirrorFBO,
            format:sailQA.COLOR_FORMAT_NAME,shader:gl.getUniform(PR.ocean.p,PR.ocean.u.uSceneMirrorEnabled),
            lost:gl.isContextLost(),error:gl.getError(),underway:document.documentElement.hasAttribute('data-underway')};
        });
        console.log(JSON.stringify({config,...out}));
        assert.ok(out.underway && !out.lost && out.error===0);
        assert.deepEqual(errors,[]);
        const early=out.events.filter(e=>e.phase==='loading');
        assert.ok(early.length,config.label+' must exercise a before-ready allocation');
        const firstValidScene=early.find(e=>e.kind==='scene'&&!e.reject);
        assert.ok(firstValidScene,config.label+' scene accepted before ready');
        const expected=config.mode==='full'?1:0;
        assert.equal(out.shader,expected);
        if(config.mode==='omit')assert.equal(out.mirror,false);
        if(config.mode==='omit' && config.fail==='mirror') assert.equal(early.some(e=>e.kind==='mirror'||e.reject),false);
        else if(config.fail!==null) assert.ok(early.some(e=>e.kind===config.fail&&e.reject));
        const shouldShrink=config.label==='draw-off-mirror-fault'||config.label==='omit-required-fault';
        if(shouldShrink)assert.ok(firstValidScene.canvas[0]<640);
        else assert.deepEqual(firstValidScene.canvas,[640,360]);
      }finally{await page.close();}
    }
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
