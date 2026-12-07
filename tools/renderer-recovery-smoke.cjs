// Exercise the shipped WebGL entry point in an isolated browser profile.
'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const url = pathToFileURL(path.resolve(process.argv[2] || path.join(__dirname,'..','lone_sail_v2.html'))).href;

async function contextRestore(page) {
  await page.goto(url);
  await page.waitForFunction(() => !!window.GAME);
  await page.locator('#launch').click();
  await page.waitForFunction(() => S.simT > 1 && Snd.ctx?.state === 'running');
  await page.keyboard.press('h');
  await page.locator('#help[open]').waitFor();
  const saved = await page.evaluate(async () => {
    await Ledger.ready;
    await Ledger.change(draft => { draft.coins += 7; });
    await Freight.start('mail');
    window.loss = gl.getExtension('WEBGL_lose_context');
    // Leave some progress in the live cargo, between its periodic checkpoints.
    const cargo=Freight.current();
    cargo.elapsed=5.5; Freight.sinceSave=.5;
    loss.loseContext();
    return {coins:Ledger.state.coins,id:cargo.id,elapsed:cargo.elapsed};
  });
  await page.locator('#err button').waitFor();
  assert.equal(await page.locator('dialog[open]').count(),0,'the retry stays reachable over a modal');
  const time = await page.evaluate(() => S.simT);
  await page.locator('#c').dispatchEvent('pointerdown');
  await page.waitForTimeout(250);
  assert.deepEqual(await page.evaluate(() => [S.simT, gl.isContextLost(), Snd.ctx.state]), [time,true,'suspended']);
  await Promise.all([page.waitForEvent('load'), page.evaluate(() => loss.restoreContext())]);
  await page.waitForFunction(() => window.GAME && Ledger.loaded);
  assert.deepEqual(await page.evaluate(() => {
    const cargo=Ledger.state.freight.cargo;
    return [graphicsRecoveryMode,Ledger.state.coins,cargo.id,cargo.elapsed,gl.isContextLost(),document.querySelector('#err').textContent];
  }),[true,saved.coins,saved.id,saved.elapsed,false,'']);

  await page.locator('#launch').click();
  await page.waitForFunction(()=>S.dist>1);
  await page.keyboard.down('a');
  await page.waitForFunction(()=>Math.abs(Boat.rudder)>.1);
  await page.keyboard.up('a');
  await page.evaluate(() => {
    window.loss=gl.getExtension('WEBGL_lose_context');
    window.secondDocument=performance.timeOrigin;
    loss.loseContext();
  });
  await page.locator('#err button').waitFor();
  await page.evaluate(() => loss.restoreContext());
  await page.waitForFunction(()=>!gl.isContextLost());
  await page.waitForTimeout(350);
  assert.equal(await page.evaluate(()=>window.secondDocument===performance.timeOrigin),true);
  assert.match(await page.locator('#err').textContent(),/再次/);
  await Promise.all([page.waitForEvent('load'),page.locator('#err button').click()]);
  await page.waitForFunction(()=>window.GAME && Ledger.loaded);
  assert.deepEqual(await page.evaluate(()=>[graphicsRecoveryMode,Ledger.state.coins,gl.getError()]),[true,saved.coins,0]);
  await page.keyboard.press('h');
  await page.locator('#help[open]').waitFor();
  await page.getByText('声音与画质',{exact:true}).click();
  await Promise.all([page.waitForEvent('load'),page.locator('#graphics-normal').click()]);
  await page.waitForFunction(()=>window.GAME && Ledger.loaded);
  assert.deepEqual(await page.evaluate(()=>[graphicsRecoveryMode,Ledger.state.coins,gl.getError()]),[false,saved.coins,0]);
  console.log('One automatic recovery, then a manual retry. Helm, cargo checkpoint, balance and quality reset survive.');
}

async function blockedSessionStorage(page) {
  await page.addInitScript(()=>{
    Object.defineProperty(window,'sessionStorage',{get(){ throw new DOMException('blocked','SecurityError'); }});
  });
  await page.goto(url+'?scene=13#sea');
  await page.waitForFunction(()=>window.GAME && underway);
  await page.evaluate(()=>{ window.loss=gl.getExtension('WEBGL_lose_context'); loss.loseContext(); });
  await page.locator('#err button').waitFor();
  const reload=page.waitForEvent('load');
  await page.evaluate(()=>loss.restoreContext());
  await reload;
  await page.waitForFunction(()=>window.GAME && underway && S.dist>1);
  assert.deepEqual(await page.evaluate(()=>[graphicsRecoveryMode,voyage.id,location.hash,gl.getError()]),[true,'13','#sea',0]);
  console.log('A session with blocked storage can restore the same night voyage using the URL fallback.');
}

async function frameFailures(page) {
  await page.addInitScript(() => {
    const raf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = callback => {
      if (callback.name !== 'frame') return raf(callback);
      window.nextFrame = callback;
      return 0;
    };
  });
  await page.goto(url);
  await page.waitForFunction(() => !!window.GAME);
  await page.locator('#launch').click();
  const states = await page.evaluate(() => {
    let clock = performance.now(), inject = false;
    const draw = render;
    render = () => { if (inject) throw new Error('test frame failure'); draw(); };
    return [true,false,true,true,true].map(fail => {
      inject = fail;
      const callback = window.nextFrame;
      window.nextFrame = null;
      callback(clock += 30);
      return [!!window.nextFrame, !!document.querySelector('#err').textContent];
    });
  });
  assert.deepEqual(states,[[true,true],[true,false],[true,true],[true,true],[false,true]]);
  assert.equal(await page.locator('#err details').getAttribute('open'),null);
  assert.match(await page.locator('#err pre').textContent(),/test frame failure/);
  await Promise.all([page.waitForEvent('load'),page.locator('#err button').click()]);
  assert.equal(await page.locator('#err').textContent(),'');
  console.log('A healthy frame recovers. Three consecutive frame failures pause with diagnostics and a usable reload.');
}

async function framebufferFailures(page) {
  await page.addInitScript(() => {
    const check = WebGL2RenderingContext.prototype.checkFramebufferStatus;
    WebGL2RenderingContext.prototype.checkFramebufferStatus = function(target) {
      if (location.search.includes('failRain') && this.getParameter(this.DRAW_BUFFER1) === this.COLOR_ATTACHMENT1)
        return this.FRAMEBUFFER_UNSUPPORTED;
      const type = this.getFramebufferAttachmentParameter(target,this.COLOR_ATTACHMENT0,this.FRAMEBUFFER_ATTACHMENT_OBJECT_TYPE);
      if (type === this.RENDERBUFFER) {
        const color = this.getFramebufferAttachmentParameter(target,this.COLOR_ATTACHMENT0,this.FRAMEBUFFER_ATTACHMENT_OBJECT_NAME);
        const prior = this.getParameter(this.RENDERBUFFER_BINDING);
        this.bindRenderbuffer(this.RENDERBUFFER,color);
        const samples = this.getRenderbufferParameter(this.RENDERBUFFER,this.RENDERBUFFER_SAMPLES);
        this.bindRenderbuffer(this.RENDERBUFFER,prior);
        if (samples > 0) {
          window.rejectedSamples = samples;
          return this.FRAMEBUFFER_UNSUPPORTED;
        }
      }
      return check.call(this,target);
    };
  });
  await page.goto(url+'?test');
  await page.waitForFunction(() => !!window.GAME);
  const result = await page.evaluate(() => {
    let copies=0;
    const blit=gl.blitFramebuffer;
    gl.blitFramebuffer=function(...args){copies++;return blit.apply(this,args);};
    try {GAME.step(1/30); GAME.render();} finally {gl.blitFramebuffer=blit;}
    gl.bindFramebuffer(gl.FRAMEBUFFER,RT.sceneFBO);
    const depthType=gl.getFramebufferAttachmentParameter(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.FRAMEBUFFER_ATTACHMENT_OBJECT_TYPE);
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    return [window.rejectedSamples,RT.ms===null,depthType===gl.TEXTURE,copies,gl.getError(),document.querySelector('#err').textContent];
  });
  assert.ok(result[0]>0,'test backend must offer an MSAA sample count');
  assert.deepEqual(result.slice(1),[true,true,0,0,'']);
  await page.goto(url+'?test&failRain');
  await page.locator('#err button').waitFor();
  assert.match(await page.locator('#err').textContent(),/雨幕.*0x8cdd/s);
  assert.equal(await page.locator('#err button').count(),1);
  assert.equal(await page.evaluate(() => !!window.GAME),false);
  console.log('An incomplete MSAA target falls back to a real single-sample frame. An unsupported rain target stops before drawing.');
}

(async () => {
  const browser = await chromium.launch({channel:process.env.CHROME_CHANNEL || 'chrome',
    args:process.platform === 'darwin' ? ['--use-angle=metal'] : []});
  try {
    for (const check of [contextRestore,blockedSessionStorage,frameFailures,framebufferFailures]) {
      const page = await browser.newPage({viewport:{width:720,height:440}});
      try { await check(page); } finally { await page.close(); }
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode=1; });
