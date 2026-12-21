// Exercise the sailing panels and the two-finger camera without synthesizing game actions.
'use strict';
const {qaGameURL} = require('./qa-build.cjs');
const {waitForGameControls,waitForVoyageFrame} = require('./game-ready.cjs');
const assert=require('node:assert/strict');
const {runBrowserSmoke} = require('./browser.cjs');
const url=qaGameURL(process.argv[2]);
async function openManualVoyage(page,query='') {
  await page.goto(url+'?test'+query);
  await waitForGameControls(page);
}
async function elapsed(page) {
  return page.evaluate(()=>{
    const t=sailQA.S.simT;
    for(let i=0;i<12;i++) sailQA.step(1/30);
    return sailQA.S.simT-t;
  });
}
async function checkPausedResize(browser,onDeck=false) {
  const page=await browser.newPage({viewport:{width:1200,height:800}});
  const read=()=>page.evaluate(()=>({time:sailQA.S.simT,view:Array.from(sailQA.Cam.view),
    pos:sailQA.Cam.pos.slice(),lens:[sailQA.Cam.proj[5],sailQA.Cam.proj[8],sailQA.Cam.proj[9]],
    ratio:sailQA.Cam.proj[0]*sailQA.RT.w/(sailQA.Cam.proj[5]*sailQA.RT.h)}));
  try {
    await page.goto(url+(onDeck?'?test&practice&scene=04&seed=9848':'?test&scene=fishing-ledge&seed=154'));
    await waitForVoyageFrame(page);
    if(onDeck){
      await page.keyboard.press('l');
      await page.locator('[data-deck-station=bow]').click();
      await page.waitForFunction(()=>sailQA.DeckWalk.station==='bow' && !sailQA.DeckWalk.cut);
    }
    await page.evaluate(()=>{sailQA.warm(.1);sailQA.render();});
    await page.keyboard.press('h');
    const frozen=await read();
    for (const size of [{width:600,height:800},{width:1400,height:650},{width:1200,height:800}]) {
      await page.setViewportSize(size);
      await page.waitForFunction(()=>{
        sailQA.frame(performance.now());
        return !sailQA.RT.confirming && Math.abs(sailQA.RT.w/sailQA.RT.h-innerWidth/innerHeight)<.005;
      });
      const resized=await read();
      assert.ok(Math.abs(resized.ratio-1)<1e-6,'paused projection stretches the scene');
      assert.deepEqual({...resized,ratio:frozen.ratio},frozen,'resize must preserve the frozen camera and clock');
    }
    await page.keyboard.press('Escape');
    await page.evaluate(()=>sailQA.frame(performance.now()));
    const resumed=await read();
    assert.deepEqual({...resumed,ratio:frozen.ratio},frozen,'the first resumed frame must not jump');
    assert.ok(Math.abs(resumed.ratio-1)<1e-6);
    await page.evaluate(()=>sailQA.frame(performance.now()+16));
    assert.ok((await read()).time>frozen.time);
  } finally { await page.close(); }
}
async function checkTitlePanels(page) {
  const launchHint=page.locator('#launch-hint'), toast=page.locator('#toast');
  assert.ok(await launchHint.isVisible());
  for (const [key,id] of [['h','help'],['g','chart'],['k','port-office']]) {
    await page.evaluate(()=>sailQA.UI.toast('航行提示'));
    await page.keyboard.press(key);
    assert.ok(await page.locator('#'+id).isVisible());
    assert.ok(await launchHint.isHidden());
    assert.ok(await toast.isHidden());
    if (id==='port-office') {
      await page.evaluate(()=>sailQA.Ledger.ready);
      assert.equal(await page.locator('#office-title').innerText(),'起航港');
      assert.equal(await page.locator('#office-place').innerText(),'港务 · 港区内');
      const otherPositions=await page.evaluate(()=>{
        const [home,cape]=sailQA.HARBOURS, {x,z}=sailQA.Boat;
        try {
          return [cape,{x:home.x,z:home.z+home.radius+10}].map(p=>{
            sailQA.Boat.x=sailQA.Globe.dx(p.x-sailQA.Waves.originX); sailQA.Boat.z=p.z-sailQA.Waves.originZ;
            sailQA.PortOffice.refresh();
            return [sailQA.byId('office-title').textContent,sailQA.byId('office-place').textContent];
          });
        } finally {Object.assign(sailQA.Boat,{x,z}); sailQA.PortOffice.refresh();}
      });
      assert.deepEqual(otherPositions,[['灯岬港','港务 · 港区内'],['海上翻看','港务 · 航行中']]);
    }
    await page.keyboard.press('Escape');
    assert.ok(await launchHint.isVisible());
    assert.ok(await toast.isVisible());
  }
}
async function checkSailingTop(page) {
  for (const language of ['zh','en']) {
    if (language==='en') {
      await page.setViewportSize({width:390,height:844});
      await page.locator('#deck-tools-toggle').press('Enter');
      await page.locator('#help-open').press('Enter');
      await page.getByRole('button',{name:'设置',exact:true}).click();
      await page.locator('#game-language').selectOption('en');
      await page.keyboard.press('Escape');
    }
    assert.equal(await page.locator('html').getAttribute('data-game-language'),language);
    for (const width of [320,390,800,1024,1440]) {
      await page.setViewportSize({width,height:width<621?844:width<1440?550:900});
      await page.waitForFunction(()=>{
        const head=document.getElementById('sailing-top').getBoundingClientRect();
        return Math.abs(parseFloat(getComputedStyle(document.body).getPropertyValue('--sailing-top-bottom'))-head.bottom)<.5;
      });
      const failures=await page.evaluate(()=>{
        const rect=el=>el.getBoundingClientRect();
        const buttons=[...document.querySelectorAll('#actions .hud-button')].filter(el=>rect(el).height);
        const heading=rect(document.getElementById('compass'));
        const mast=rect(document.getElementById('masthead'));
        const telemetry=rect(document.getElementById('telemetry-corner'));
        const overlap=(a,b)=>Math.min(a.right,b.right)>Math.max(a.left,b.left)+.5 &&
          Math.min(a.bottom,b.bottom)>Math.max(a.top,b.top)+.5;
        const labels=buttons.flatMap(el=>{
          const bounds=rect(el), label=document.createRange();
          label.selectNodeContents(el);
          return [...label.getClientRects()].some(r=>r.width && (r.left<bounds.left-.5||r.right>bounds.right+.5))?[el.id]:[];
        });
        const controls=buttons.filter(el=>{
          const b=rect(el);
          return b.left<0||b.right>innerWidth||b.width<44||b.height<44||overlap(b,heading)||overlap(b,mast)||overlap(b,telemetry)||
            !el.contains(document.elementFromPoint(b.left+b.width/2,b.top+b.height/2));
        }).map(el=>el.id);
        const warningTop=parseFloat(getComputedStyle(document.getElementById('voyage-danger')).top);
        const toastTop=rect(document.getElementById('toast')).top;
        return [buttons.length,overlap(heading,mast),heading.bottom<=Math.min(warningTop,toastTop),controls,labels,document.documentElement.scrollWidth-innerWidth];
      });
      assert.deepEqual(failures,[6,false,true,[],[],0],language+' sailing HUD at '+width);
    }
    console.log(language+' sailing HUD: 5 widths passed');
  }
  await page.setViewportSize({width:800,height:550});
  const menu=page.locator('#deck-tools'), toggle=page.locator('#deck-tools-toggle');
  await toggle.press('Enter');
  await menu.waitFor({state:'visible'});
  const [menuBox,toggleBox]=await Promise.all([menu.boundingBox(),toggle.boundingBox()]);
  assert.ok(menuBox.y>=toggleBox.y+toggleBox.height && menuBox.y+menuBox.height<=550,
    'the keyboard-opened menu stays below its trigger and inside the viewport');
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(()=>document.activeElement.id),'deck-tools-toggle');
}

// A modeless Free sheet leaves the sea live without trapping the helm outside it (#1173).
async function checkFreePanelHelm(browser) {
  const page=await browser.newPage({viewport:{width:800,height:550}});
  try {
    await page.goto(url+'?voyage=free');
    await waitForVoyageFrame(page);
    const open=page.locator('#free-open'), panel=page.locator('#free-sail'), launch=page.locator('#launch');
    if (!await page.evaluate(()=>sailQA.underway)) await launch.click();
    await page.locator('html[data-underway]').waitFor({state:'attached'});
    await checkSailingTop(page);
    await open.click();
    await panel.waitFor({state:'visible'});
    assert.deepEqual(await panel.evaluate(el=>[el.matches(':modal'),document.activeElement.id]),[false,'free-weather']);

    // Native focus within the sheet must not send helm shortcuts, even from a range
    // (not already filtered by the global select/text-field guard).
    await page.keyboard.press('Tab');
    const hour=page.locator('#free-hour');
    assert.equal(await page.evaluate(()=>document.activeElement.id),'free-hour');
    const hourBefore=await hour.inputValue();
    await page.keyboard.down('a');
    try { assert.equal(await page.evaluate(()=>!!sailQA.Keys.KeyA),false); }
    finally { await page.keyboard.up('a'); }
    assert.equal(await hour.inputValue(),hourBefore);

    // Leave the nonmodal sheet open and give the actual sea canvas focus.
    const focusSea=async()=>{
      await page.locator('#c').click({position:{x:370,y:215}});
      assert.equal(await page.evaluate(()=>document.activeElement.id),'c');
      assert.ok(await panel.isVisible());
    };
    await focusSea();
    const started=await page.evaluate(()=>sailQA.S.simT);
    await page.keyboard.down('a');
    try {
      await page.waitForFunction(t=>sailQA.S.simT>t+.12,started);
      assert.deepEqual(await page.evaluate(()=>[!!sailQA.Keys.KeyA,sailQA.input.steer>0]),[true,true]);
    } finally { await page.keyboard.up('a'); }
    await page.keyboard.press('Escape');
    await panel.waitFor({state:'hidden'});
    assert.equal(await page.evaluate(()=>document.activeElement.id),'free-open');

    // Keep the old true-modal pause and shortcut guard.
    await page.keyboard.press('h');
    await page.waitForSelector('#help[open]');
    const paused=await page.evaluate(()=>sailQA.S.simT);
    await page.keyboard.down('a');
    try {
      await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
      assert.deepEqual(await page.evaluate(()=>[sailQA.S.simT,!!sailQA.Keys.KeyA]),[paused,false]);
    } finally { await page.keyboard.up('a'); }
    await page.keyboard.press('Escape');
    await page.locator('#help').waitFor({state:'hidden'});
  } finally { await page.close(); }
}
async function checkLegacyDeckTools(browser) {
  const page=await browser.newPage({hasTouch:true,viewport:{width:390,height:844}});
  const errors=[]; page.on('pageerror',e=>errors.push(e.message));
  try {
    await page.addInitScript(()=>{
      for (const key of ['showPopover','hidePopover','togglePopover']) delete HTMLElement.prototype[key];
      // Old engines ignore the declarative attributes as well as lacking the methods.
      const observer=new MutationObserver(()=>{
        const panel=document.getElementById('deck-tools'), toggle=document.getElementById('deck-tools-toggle');
        if (!panel || !toggle) return;
        panel.removeAttribute('popover'); toggle.removeAttribute('popovertarget');
        observer.disconnect();
      });
      observer.observe(document,{subtree:true,childList:true});
    });
    await openManualVoyage(page);
    const toggle=page.locator('#deck-tools-toggle'), panel=page.locator('#deck-tools');
    assert.ok(await panel.isHidden());
    await toggle.tap();
    assert.ok(await panel.isVisible());
    assert.equal(await toggle.getAttribute('aria-expanded'),'true');
    await page.keyboard.press('End');
    assert.ok(await page.evaluate(()=>document.activeElement===sailQA.byId('deck-tools').lastElementChild));
    await page.keyboard.press('Escape');
    assert.ok(await panel.isHidden());
    assert.equal(await page.evaluate(()=>document.activeElement.id),'deck-tools-toggle');
    await toggle.tap(); await page.locator('#help-open').tap();
    assert.ok(await page.locator('#help').isVisible());
    assert.equal(await toggle.getAttribute('aria-expanded'),'false');
    await page.keyboard.press('Escape');
    await toggle.tap(); await page.touchscreen.tap(120,400);
    assert.ok(await panel.isHidden());
    assert.deepEqual(errors,[]);
  } finally {await page.close();}
}
// The first finger owns the look gesture until it lifts or is cancelled.
// The browser may implicitly capture the second finger on the same element.
async function checkShoreLook(page,client,scene) {
  const send=(type,...touchPoints)=>client.send('Input.dispatchTouchEvent',{type,touchPoints});
  const read=()=>page.evaluate(key=>{
    const {yaw,pitch}=sailQA[key];
    return [yaw,pitch];
  },scene);
  const second={x:265,y:320,id:2};
  let first={x:110,y:320,id:1};
  const turn=async()=>{
    const [yaw,pitch]=await read();
    first={...first,x:first.x+17,y:first.y+5};
    await send('touchMove',first);
    await page.waitForFunction(([key,yaw])=>sailQA[key].yaw!==yaw,[scene,yaw]);
    const [a,b]=await read();
    const tilt=scene==='CampShore'?-.0175:.02;
    assert.ok(Math.abs(a-yaw+.068)<.001 && Math.abs(b-pitch-tilt)<.001,JSON.stringify({scene,yaw,pitch,a,b}));
  };
  await send('touchStart',first);
  await turn();
  await send('touchStart',second);
  await turn();
  const before=await read();
  await send('touchMove',{...second,x:295});
  await send('touchEnd',{...second,x:295});
  assert.deepEqual(await read(),before);
  await turn();
  await send('touchStart',second);
  const last=await read();
  await send('touchCancel');
  assert.deepEqual(await read(),last);
  await send('touchStart',first);
  await turn();
  await send('touchEnd');
}
runBrowserSmoke(async browser=>{
    const page=await browser.newPage({hasTouch:true,viewport:{width:390,height:844}});
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await openManualVoyage(page);
    await checkTitlePanels(page);
    await page.locator('#launch').tap(); await elapsed(page);
    await page.getByRole('button',{name:'原速 1×',exact:true}).tap();
    await page.getByRole('button',{name:'快航 3×',exact:true}).tap();
    assert.equal(await page.getByRole('button',{name:'原速 1×',exact:true}).getAttribute('aria-pressed'),'false');
    const menu=page.locator('#deck-tools-toggle');
    await menu.tap();
    await page.waitForFunction(()=>document.getElementById('deck-tools-toggle').getAttribute('aria-expanded')==='true');
    await page.locator('#deck-camera').tap(); await page.locator('#nature-stow').tap();
    assert.equal(await page.evaluate(()=>document.activeElement.id),'deck-tools-toggle');
    assert.equal(await menu.getAttribute('aria-expanded'),'false');
    for (const [key,id] of [['h','help'],['b','fleet'],['g','chart']]) {
      await page.keyboard.press(key);
      assert.ok(await page.locator('#'+id).isVisible());
      assert.equal(await elapsed(page),0);
      await page.keyboard.press('Escape');
      assert.ok(await elapsed(page)>.39);
    }
    // On a non-QWERTY layout this physical rudder key must not also open the chart.
    await page.evaluate(()=>{
      for(const type of ['keydown','keyup']) dispatchEvent(new KeyboardEvent(type,{key:'g',code:'KeyA',bubbles:true}));
    });
    assert.ok(await page.locator('#chart').isHidden());
    await page.keyboard.press('g'); await page.locator('#chart-coasts').tap();
    await page.getByRole('button',{name:/灯岬港/}).tap();
    await page.locator('#passage-start').tap(); await page.keyboard.press('g');
    assert.ok(await elapsed(page)>.39);
    assert.equal(await page.evaluate(()=>sailQA.PassagePilot.target.id),'cape');
    await page.keyboard.press('Escape'); await page.keyboard.press('a');

    const client=await page.context().newCDPSession(page);
    await page.evaluate(() => getSelection()?.removeAllRanges());
    const canvasStyle = await page.locator('#c').evaluate(el => {
      const css=getComputedStyle(el);
      return {select:css.userSelect, touch:css.touchAction,
        callout:CSS.supports('-webkit-touch-callout','none') ? css.getPropertyValue('-webkit-touch-callout') : null};
    });
    assert.equal(canvasStyle.select,'none');
    assert.equal(canvasStyle.touch,'none');
    if (canvasStyle.callout!==null) assert.equal(canvasStyle.callout,'none');
    assert.equal(await page.evaluate(()=>document.elementFromPoint(195,320).id),'c');
    await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:195,y:320,id:1}]});
    try {
      // Chrome checks the DOM-side interaction only. Native Safari callouts need a device.
      // eslint-disable-next-line no-restricted-syntax -- hold the touch past the long-press threshold
      await page.waitForTimeout(750);
      assert.notEqual(await page.evaluate(()=>getSelection()?.isCollapsed),false);
    } finally {
      await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    }
    const pinch=async()=>{
      const points=gap=>[0,1].map(i=>({x:195+(i?1:-1)*gap,y:320,id:i+1}));
      const send=(type,touchPoints)=>client.send('Input.dispatchTouchEvent',{type,touchPoints});
      assert.ok(await page.evaluate(()=>[155,235].every(x=>document.elementFromPoint(x,320).id==='c')));
      await send('touchStart',points(40)); await send('touchMove',points(60)); await send('touchEnd',[]);
    };
    // CDP accepts a named ended contact: the other finger stays down.
    const pinchThenDrag=async(keep,fishing=false)=>{
      const send=(type,touchPoints)=>client.send('Input.dispatchTouchEvent',{type,touchPoints});
      const points=[{x:135,y:320,id:1},{x:255,y:320,id:2}];
      const remaining=points[keep], released=points[1-keep];
      const read=()=>page.evaluate(fishing=>fishing?sailQA.FishingStation.aim:sailQA.Cam.yawOff,fishing);
      const before=await read();
      const dx=fishing && before>.9 ? -30 : 30;
      try {
        await send('touchStart',[{x:155,y:320,id:1},{x:235,y:320,id:2}]);
        await send('touchMove',points);
        await page.waitForFunction(()=>sailQA.drag?.second &&
          Math.abs(Math.abs(sailQA.drag.x-sailQA.drag.second.x)-120)<1);
        await send('touchEnd',[released]);
        await page.waitForFunction(x=>sailQA.drag && !sailQA.drag.second &&
          Math.abs(sailQA.drag.x-x)<1,remaining.x);
        assert.equal(await read(),before,'lifting a finger must not rotate or aim');
        await send('touchMove',[{...remaining,x:remaining.x+dx}]);
        await page.waitForFunction(x=>sailQA.drag && Math.abs(sailQA.drag.x-x)<1,remaining.x+dx);
        const after=await read();
        if (fishing) assert.ok(Math.abs(after-Math.max(-1.08,Math.min(1.08,before+dx*.004)))<.005);
        else assert.ok(Math.abs(Math.abs(after-before)-.15)<.005);
      } finally {
        await send('touchCancel',[]);
      }
      await page.waitForFunction(()=>sailQA.drag===null);
    };
    const start=await page.evaluate(()=>[sailQA.Cam.dist,sailQA.Cam.yawOff]);
    await pinch();
    const end=await page.evaluate(()=>[sailQA.Cam.dist,sailQA.Cam.yawOff]);
    assert.ok(Math.abs(end[0]-start[0]*2/3)<.01);assert.equal(end[1],start[1]);
    for(const keep of [0,1]) await pinchThenDrag(keep);
    await page.keyboard.press('f');
    const aim=await page.evaluate(()=>sailQA.FishingStation.aim);
    await pinch();
    assert.equal(await page.evaluate(()=>sailQA.FishingStation.aim),aim);
    assert.ok(await page.evaluate(()=>sailQA.FishingStation.lensScale>1.4));
    for(const keep of [0,1]) await pinchThenDrag(keep,true);
    await openManualVoyage(page,'&scene=19');
    await menu.tap();
    await page.waitForFunction(()=>sailQA.byId('deck-tools-toggle').getAttribute('aria-expanded')==='true');
    await page.keyboard.press('Escape');
    assert.ok(await page.locator('#deck-tools').isHidden());
    assert.ok(await page.evaluate(()=>sailQA.TempleView.active),'closing the menu must keep the current view');
    const original=await page.evaluate(()=>[sailQA.TempleView.distance,sailQA.TempleView.yaw]);
    await pinch();
    assert.ok(await page.evaluate(()=>sailQA.TempleView.active));
    const temple=await page.evaluate(()=>[sailQA.TempleView.distance,sailQA.TempleView.yaw]);
    assert.ok(temple[0]<original[0]);assert.equal(temple[1],original[1]);
    await openManualVoyage(page,'&seed=154&nostart');
    await page.locator('#port-open').tap();
    await page.locator('#shore-open').tap();
    await checkShoreLook(page,client,'ShoreVisit');
    await page.locator('#shore-back').tap();
    await openManualVoyage(page,'&scene=pine-camp&seed=154');
    await waitForVoyageFrame(page);
    await menu.tap();
    await page.locator('#anchor-drop').tap();
    await page.locator('#shore-land').tap();
    await checkShoreLook(page,client,'CampShore');
    await page.locator('#shore-return').tap();
    // Verify the same pause boundary on the ordinary browser animation loop.
    await page.goto(url);
    await waitForVoyageFrame(page);
    await page.locator('#launch').tap({timeout:90000});
    await page.locator('html[data-underway]').waitFor({state:'attached'});
    await page.keyboard.press('h');
    await page.waitForSelector('#help[open]');
    const paused=await page.evaluate(()=>sailQA.S.simT);
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    assert.equal(await page.evaluate(()=>sailQA.S.simT),paused);
    await page.keyboard.press('Escape');
    await page.waitForFunction(time=>sailQA.S.simT>time,paused);
    assert.deepEqual(errors,[]);
    await page.close();
    await checkPausedResize(browser);
    await checkPausedResize(browser,true);
    await checkLegacyDeckTools(browser);
    await checkFreePanelHelm(browser);
    console.log('Manual panels pause, pilot chart sails, shortcuts and focus hold, pinch zoom works in sailing, fishing and diving.');
});
