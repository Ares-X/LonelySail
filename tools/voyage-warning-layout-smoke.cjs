'use strict';

const assert=require('node:assert/strict');
const {launchBrowser}=require('./browser.cjs');
const {renderBuild}=require('./build-game.cjs');

const cases=[
  {width:320,height:568,touch:true},
  {width:321,height:568,touch:true},
  {width:390,height:844,touch:true},
  {width:844,height:390,touch:true},
  {width:1280,height:720,touch:false},
];
// Use the three-digit bearing and two-digit countdown shown on passage.
const warning='巨浪 359° · 约 13 秒 · 退出船钓，收帆迎浪';

async function main() {
  const html=renderBuild(true).get('index.html').toString().replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'');
  const browser=await launchBrowser();
  try {
    for (const {width,height,touch} of cases) {
      const page=await browser.newPage({viewport:{width,height},hasTouch:touch,isMobile:touch});
      await page.route('**/*',route=>route.abort());
      await page.setContent(html);
      page.setDefaultTimeout(5000);
      const normal=await page.evaluate(()=>{
        document.documentElement.dataset.boot='ready';
        document.documentElement.dataset.underway='';
        document.querySelector('#hud').classList.add('underway');
        const toast=document.querySelector('#toast');
        toast.textContent='来浪逼近 · 已交还船舵';
        toast.style.opacity='1';
        const initial=toast.getBoundingClientRect().top;
        // Scripts are stripped above. Supply the live HUD measurements
        // normally published by the ResizeObserver in src/ui/hud.js.
        for(const [id,key] of [['sailing-top','top'],['actions','tools']]) {
          const box=document.getElementById(id).getBoundingClientRect();
          document.body.style.setProperty('--sailing-'+key+'-bottom',box.bottom+'px');
        }
        return {initial,top:toast.getBoundingClientRect().top,height:innerHeight,
          tools:document.getElementById('sailing-top').getBoundingClientRect().bottom};
      });
      // sailing-hud.css: 19% below the top, 28% once the compass drops to a second row.
      const normalFraction=width<=620?.28:.19;
      assert.ok(Math.abs(normal.initial-normal.height*normalFraction)<1 &&
        Math.abs(normal.top-Math.max(normal.initial,normal.tools+8))<1,
        JSON.stringify({width,height,normal,normalFraction}));
      const incoming=await page.evaluate(text=>{
        const alert=document.querySelector('#voyage-danger');
        const toast=document.querySelector('#toast');
        alert.querySelector('#wave-orders').textContent=text;
        alert.hidden=false;
        const a=alert.getBoundingClientRect(), t=toast.getBoundingClientRect();
        return {warningTop:a.top,warningBottom:a.bottom, toastTop:t.top, warningLeft:a.left,warningRight:a.right,
          width:innerWidth,height:innerHeight,pointerEvents:getComputedStyle(alert).pointerEvents,
          hit:!!document.elementFromPoint(a.left+a.width/2,a.top+a.height/2)?.closest('#voyage-danger')};
      },warning);
      const label=width+'x'+height+': '+JSON.stringify(incoming);
      console.log(label);
      assert.equal(incoming.width,width,label);
      assert.equal(incoming.height,height,label);
      assert.ok(incoming.toastTop-incoming.warningBottom>=6,label);
      assert.ok(incoming.warningTop>0 && incoming.warningLeft>=0 && incoming.warningRight<=width,label);
      assert.equal(incoming.pointerEvents,'none',label);
      assert.equal(incoming.hit,false,label);
      const orders=await page.evaluate(()=>{
        const alert=document.querySelector('#voyage-danger'), route=document.querySelector('#route'),
          mission=document.querySelector('#fog-watch'), toast=document.querySelector('#toast');
        route.hidden=false;
        route.lastElementChild.textContent='循标远航 · 灯岬港 · 2.8 海里';
        mission.hidden=false;
        mission.querySelector('strong').textContent='雾里的赭帆';
        mission.querySelector('p').textContent='跟着同行渔船，从薄雾里返回灯岬。';
        const r=route.getBoundingClientRect(), m=mission.getBoundingClientRect(),
          w=alert.getBoundingClientRect(), t=toast.getBoundingClientRect();
        route.hidden=mission.hidden=true;
        return {warningBottom:w.bottom,routeTop:r.top,routeBottom:r.bottom,missionTop:m.top,
          missionBottom:m.bottom,toastTop:t.top,toastBottom:t.bottom,viewportBottom:innerHeight};
      });
      // Active work, then navigation, then the passing note (#340).
      assert.ok(orders.missionTop-orders.warningBottom>=6 && orders.routeTop>=orders.missionBottom &&
        orders.toastTop>=orders.routeBottom && orders.toastBottom<=orders.viewportBottom,JSON.stringify({width,height,...orders}));
      // A second urgent line (flooding) pushes the card column down with it.
      const twoLines=await page.evaluate(()=>{
        const alert=document.querySelector('#voyage-danger'), mission=document.querySelector('#fog-watch');
        alert.querySelector('#wave-orders').textContent+='\n船舱进水 34% · 仍在上涨，进港修船'; alert.dataset.lines='2'; mission.hidden=false;
        const w=alert.getBoundingClientRect(), m=mission.getBoundingClientRect();
        mission.hidden=true; alert.querySelector('#wave-orders').textContent=alert.textContent.split('\n')[0]; alert.dataset.lines='1';
        return {warningBottom:w.bottom,warningHeight:w.height,missionTop:m.top};
      });
      assert.ok(twoLines.missionTop-twoLines.warningBottom>=6 && twoLines.warningHeight>40,JSON.stringify({width,height,...twoLines}));
      await page.evaluate(()=>{
        const hud=document.querySelector('#hud');
        hud.classList.add('hud-hidden');
      });
      assert.ok(await page.locator('#voyage-danger').isVisible(), 'Cinematic HUD still shows the warning');
      assert.equal(await page.locator('#toast').isVisible(),false);
      await page.evaluate(()=>{
        document.querySelector('#hud').classList.remove('hud-hidden');
        const control=document.querySelector('#deck-tools-toggle');
        control.dataset.clicks='0';
        control.addEventListener('click',()=>control.dataset.clicks='1',{once:true});
      });
      const control=page.locator('#deck-tools-toggle');
      if(touch) await control.tap(); else await control.click();
      assert.equal(await control.getAttribute('data-clicks'),'1');
      await page.locator('#deck-tools').evaluate(e=>e.hidePopover());
      await page.locator('#hud').evaluate(e=>e.classList.add('fishing-active'));
      assert.ok(await page.locator('#voyage-danger').isVisible(), 'Fishing still shows the warning');
      assert.equal(await page.locator('#toast').isVisible(),false);
      await page.locator('#hud').evaluate(e=>e.classList.remove('fishing-active'));
      await page.locator('#voyage-danger').evaluate(e=>e.hidden=true);
      const restored=await page.locator('#toast').evaluate(e=>e.getBoundingClientRect().top);
      assert.equal(restored,normal.top,'Normal feedback position is restored exactly');
      await page.close();
    }
  } finally { await browser.close(); }
}

main().catch(error=>{console.error(error);process.exitCode=1;});
