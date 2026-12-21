const {launchBrowser}=require('../tools/browser.cjs'),{approach,tick,offline}=require('../tools/camp-voyage-smoke.cjs'),{applyFixedQuality,seedGame}=require('../tools/performance-scenes.cjs'),fs=require('fs');
const slot=require('../tools/gpu-lock.cjs').acquireGpuSlot('松岛草根与岸坡 #269');
(async()=>{
 const browser=await launchBrowser();
 try{
 const page=await browser.newPage({viewport:{width:1280,height:720}});
 const dir='output/ground/walk';fs.mkdirSync(dir,{recursive:true});
 page.on('pageerror',console.error);
 page.on('console',m=>{if(m.type()==='error')console.error(m.text().slice(0,280))});
 await page.addInitScript(seedGame,6629);await page.goto(offline+'?test&scene=08&seed=6629');
 await page.waitForFunction(()=>window.sailQA?.rendererReady&&sailQA.sleeperReady!==false);
 await page.evaluate(applyFixedQuality,{quality:2,renderScale:1});
 console.log(await approach(page));
 await page.locator('#shore-land').click();await tick(page,1.4);
 await page.waitForFunction(()=>{sailQA.render();return sailQA.harbourRenderer.camp.assetState==='ready'});
 await page.evaluate(()=>{
 const q=sailQA,A=q.Weather; A.hour=12;A.init(q.OVR.find(w=>w.name==='晴朗'));A.paused=true;
 q.CampShore.face(q.PineCampSite.world(5.4,-3),-.35);
 q.Cam.update(0);q.Sky.update(A.cur,A.hour);q.render();
 });
 const where=()=>page.evaluate(()=>{const q=sailQA,h=q.CampShore;return [h.active,q.PineCampSite.local(h.player.x,h.player.z),q.rendererInfo.actual,q.Weather.hour]});
 console.log(await where());
 await page.screenshot({path:dir+'/landing.png'});
 await page.keyboard.down('w');
 for(let i=0;i<120;i++){
  if(i===85){await page.keyboard.up('w');await page.keyboard.down('a')}
  const jpg=await page.evaluate(()=>{const q=sailQA;q.step(1/24);if(!q.render())throw Error('render failed');return q.canvas.toDataURL('image/jpeg',.96).split(',')[1]});
  fs.writeFileSync(dir+'/'+String(i).padStart(4,'0')+'.jpg',Buffer.from(jpg,'base64'));
 }
 await page.keyboard.up('a');console.log(await where());
 await page.screenshot({path:dir+'/woods.png'});
 }finally{await browser.close()}
})().finally(()=>slot.release())
