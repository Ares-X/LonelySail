// Start at the dock, hear the rumour, judge a passing float and steer home with it.
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {launchBrowser} = require('./browser.cjs');
const {waitForVoyageFrame} = require('./game-ready.cjs');

async function checkSloopNailChest(browser) {
  const url=pathToFileURL(qaGamePath()).href+'?test&nostart&seed=154';
  for (const [side,kind,origin] of [['port','mail','home'],['starboard','glass','home'],['port','glass','cape']]) {
    const context=await browser.newContext({offline:true,viewport:{width:1000,height:760}});
    try {
      const page=await context.newPage(), errors=[];
      page.on('pageerror',error=>errors.push(error.message));
      await page.goto(url); await waitForVoyageFrame(page);
      const approach=await page.evaluate(async({side,kind,origin})=>{
        const q=sailQA, initial=q.voyagePosition(), target=q.ShoreSalvage.point(2);
        await q.Ledger.change(d=>{
          d.salvage.landed=2; d.salvage.tipped=true;
          d.freight.cargo={id:'nail-chest-cargo',owner:q.Freight.owner,kind,origin,
            destination:origin==='home'?'cape':'home',x:initial.x,z:initial.z,elapsed:0,condition:1};
        });
        q.returnToVoyage({...initial,x:target.x+(side==='port'?-2.65:2.65),z:target.z-5.28,heading:0,u:1.6,v:0,area:0,hour:11});
        q.Weather.setOverride(0);
        const previous=q.ShoreSalvage.paint;
        q.ShoreSalvage.paint=function(P,item,model){
          if(item==='box') window.chestPose=Array.from(model);
          previous.call(this,P,item,model);
        };
        const start=q.ShoreSalvage.fix(2);
        for(let i=0;i<160;i++){
          const where=q.ShoreSalvage.fix(2);
          if(where.alongside && where.slow && where.side===side && where.fore<=2.8){
            q.ShoreSalvage.hud(); q.render();
            return {start,floating:window.chestPose};
          }
          q.step(1/30);
          if(q.Boat.ground) throw Error('The salvage approach ran aground');
        }
        throw Error('The box never drew alongside');
      },{side,kind,origin});
      assert.ok(!approach.start.alongside);
      await page.locator('[data-hook='+side+']').click();
      await page.waitForFunction(()=>sailQA.Ledger.state.salvage.aboard);
      const first=await page.evaluate(()=>{
        sailQA.render();return window.chestPose;
      });
      assert.ok(first.every((v,i)=>Math.abs(v-approach.floating[i])<.0001),'First drawn pose inherits the floating pose');
      const story=page.locator('#story-dialogue:popover-open #story-skip');
      if(await story.isVisible()) await story.click();
      const berth=await page.evaluate(()=>{
        for(let i=0;i<58;i++) sailQA.step(1/30);
        sailQA.render();
        sailQA.VoyageSurvival.checkpoint(true);
        return Array.from(sailQA.M4.mul(sailQA.Boat.inv,window.chestPose));
      });
      const [x,y,z]=berth.slice(12,15);
      assert.ok(x<-.40 && y>1.30 && z>2.88 && z<2.94,'The chest rests left of center on the forward cap rails');
      await page.reload(); await waitForVoyageFrame(page);
      const restored=await page.evaluate(()=>{
        let berth;
        const q=sailQA, previous=q.ShoreSalvage.paint;
        q.ShoreSalvage.paint=function(P,item,model){
          if(item==='box') berth=Array.from(q.M4.mul(q.Boat.inv,model));
          previous.call(this,P,item,model);
        };
        q.render();
        return {berth,salvage:q.Ledger.state.salvage,cargo:q.Ledger.state.freight.cargo};
      });
      assert.ok(restored.salvage.aboard && restored.salvage.landed===2);
      assert.ok(restored.berth.every((v,i)=>Math.abs(v-berth[i])<.0001),'Reload keeps the box on the cap rails');
      assert.equal(restored.cargo.kind,kind); assert.equal(restored.cargo.origin,origin);
      assert.deepEqual(errors,[]);
    } finally { await context.close(); }
  }
}

async function main() {
  const browser=await launchBrowser();
  try {
    let page=await browser.newPage({viewport:{width:1000,height:760}});
    const errors=[]; page.on('pageerror',e=>errors.push(e.message));
    const visit=async()=>{
      // The opening is one of seven live harbour passages; keep the same noon breeze each visit.
      await page.goto(pathToFileURL(qaGamePath()).href+'?test&seed=154');
      await waitForVoyageFrame(page);
      await page.evaluate(()=>sailQA.Ledger.ready.then(()=>true));
    };
    const action=key=>page.locator('[data-office-key=salvage-'+key+']');
    const photo=async(name)=>{
      if (process.env.SALVAGE_PHOTOS) await page.screenshot({path:path.join(process.env.SALVAGE_PHOTOS,name+'.png')});
    };
    async function recover(carryMail=false) {
      await visit();
      await page.locator('#port-open').click();
      if(carryMail) {
        await page.locator('.freight-counter summary').click();
        await page.locator('[data-office-key=accept-mail]').click();
        await page.waitForFunction(()=>sailQA.Freight.current()?.kind==='mail');
      }
      await action('listen').click();
      await page.waitForFunction(()=>sailQA.Ledger.state.salvage.tipped);
      await page.locator('.shore-office').scrollIntoViewIfNeeded();
      if(!carryMail) await photo('渔港口信');
      await page.keyboard.press('Escape');
      await page.locator('#launch').click();
      const approach=await page.evaluate(()=>{
        let held='',grounded=false;
        const key=(type,k)=>window.dispatchEvent(new KeyboardEvent(type,{code:'Key'+k,key:k.toLowerCase()}));
        const press=(k,on)=>{ if(held.includes(k)===on) return; key(on?'keydown':'keyup',k); held=on?held+k:held.replace(k,''); };
        for(let i=0;i<3600;i++){
          const f=sailQA.ShoreSalvage.fix(0), {ship}=sailQA.Boat;
          if(f.alongside && f.slow){
            sailQA.ShoreSalvage.hud(); sailQA.render();
            return {side:f.side,knots:Math.hypot(sailQA.Boat.u,sailQA.Boat.v)*1.944,seconds:i/30,grounded,mark:sailQA.Chart.target?.id};
          }
          // Aim just beside the float so it slides along the hull; brake only while it is still ahead, else run on and come round.
          const past=f.fore<-Math.max(4.2,ship.length*.4);
          press('X',f.range<21 && !past);
          const bearing=sailQA.courseTo(sailQA.ShoreSalvage.point(0)).bearing+Math.atan(6/Math.max(f.range,6))*180/Math.PI;
          const error=sailQA.angWrap(-bearing*Math.PI/180-sailQA.Boat.heading)-1.8*sailQA.Boat.yawRate;
          press('A',error>.035); press('D',error<-.035);
          sailQA.step(1/30); grounded ||= sailQA.Boat.ground>0;
        }
        throw Error('没有靠上失物，最后船位 '+JSON.stringify(sailQA.ShoreSalvage.fix(0)));
      });
      assert.ok(!approach.grounded); assert.equal(approach.mark,carryMail?'cape':undefined);
      const opposite=approach.side==='port'?'starboard':'port';
      await page.locator('[data-hook='+opposite+']').click();
      await page.waitForFunction(()=>sailQA.byId('toast').textContent.includes('伸错'));
      assert.equal(await page.evaluate(()=>sailQA.Ledger.state.salvage.aboard),false);
      if(!carryMail) await photo('浮球靠舷');
      await page.locator('[data-hook='+approach.side+']').click();
      await page.waitForFunction(()=>sailQA.Ledger.state.salvage.aboard);
      // The pickup story pauses simulation. Dismiss it before steering home.
      const pickupStory=page.locator('#story-dialogue:popover-open #story-skip');
      if(await pickupStory.isVisible()) await pickupStory.click();
      await page.evaluate(()=>['X','A','D'].forEach(k=>window.dispatchEvent(new KeyboardEvent('keyup',{code:'Key'+k,key:k.toLowerCase()}))));
      await page.locator('#port-open').click();
      assert.equal(await action('sell').count(),0);
      // Chart the real home mooring. The compass bearing drives ordinary A/D input.
      await page.locator('[data-office-key=mark-home]').click();
      await page.keyboard.press('Escape');
      const home=await page.evaluate(async()=>{
        let held='',grounded=false;
        function steer(next) {
          if (next===held) return;
          if (held) window.dispatchEvent(new KeyboardEvent('keyup',{code:'Key'+held,key:held.toLowerCase()}));
          if (next) window.dispatchEvent(new KeyboardEvent('keydown',{code:'Key'+next,key:next.toLowerCase()}));
          held=next;
        }
        let n=0,turning=true; const dest=sailQA.HARBOURS.find(p=>p.id==='home');
        for (;n<2800 && sailQA.harbourAt()!==dest;n++){
          const fix=sailQA.Chart.pilotage();
          if (Math.abs(sailQA.angWrap(sailQA.Boat.heading))<.35) turning=false;
          const bearing=turning?0:fix.aim ?? sailQA.courseTo(dest).bearing;
          const error=sailQA.angWrap(-bearing*Math.PI/180-sailQA.Boat.heading)-1.8*sailQA.Boat.yawRate;
          steer(Math.abs(error)<.035?'':error>0?'A':'D');
          for(let j=0;j<4;j++){sailQA.step(1/30);grounded ||=sailQA.Boat.ground>0;}
        }
        steer(''); sailQA.render();
        return {port:sailQA.harbourAt()?.id,seconds:n*4/30,grounded,x:sailQA.Weather.absX(),z:sailQA.Weather.absZ(),
          cargo:sailQA.Ledger.state.freight.cargo?.id};
      });
      assert.equal(home.port,'home',JSON.stringify(home)); assert.ok(!home.grounded);
      return {approach,home};
    }
    const firstPage=page, first=await recover();
    page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true});
    page.on('pageerror',e=>errors.push(e.message));
    const other=await recover(true);
    await page.reload();
    await page.waitForFunction(()=>window.sailQA?.rendererReady && sailQA.VoyageSurvival.loaded);
    const restored=await page.evaluate(()=>({port:sailQA.harbourAt()?.id,x:sailQA.Weather.absX(),z:sailQA.Weather.absZ(),
      salvage:sailQA.Ledger.state.salvage.aboard,cargo:sailQA.Ledger.state.freight.cargo}));
    assert.equal(restored.port,'home','Reload keeps the home berth reached under sail');
    assert.ok(Math.hypot(restored.x-other.home.x,restored.z-other.home.z)<1,'Reload restores the last metre sailed');
    assert.ok(restored.salvage && restored.cargo.kind==='mail' && restored.cargo.id===other.home.cargo);
    await page.locator('#port-open').click();
    await action('sell').click();
    await page.waitForFunction(()=>sailQA.Ledger.state.salvage.landed===1);
    assert.ok(await page.evaluate(()=>sailQA.Ledger.state.coins===146 && Object.keys(sailQA.Ledger.state.salvage.returned).length===0 &&
      sailQA.Ledger.state.freight.cargo.kind==='mail' && sailQA.Ledger.state.finance.entries[0].amount===26));
    assert.ok(!await page.evaluate(()=>sailQA.Galley.sisterAt('cape',sailQA.Ledger.state)));
    await photo('手机船具铺交割');
    await action('redeem').click();
    await page.waitForFunction(()=>sailQA.Galley.sisterAt('cape',sailQA.Ledger.state));
    assert.equal(await page.evaluate(()=>sailQA.Ledger.state.coins),120,'赎回网浮按原价交还，一次解锁妹妹的托付');
    assert.equal(await action('redeem').count(),0);
    await page.close();
    page=firstPage;
    await page.locator('#port-open').click();
    await action('return').click();
    await page.waitForFunction(()=>sailQA.Ledger.state.salvage.landed===1);
    await page.locator('.shore-office').scrollIntoViewIfNeeded();
    assert.ok(await page.evaluate(()=>sailQA.Galley.sisterAt('cape',sailQA.Ledger.state)));
    await photo('浮球归还');
    const saved=await page.evaluate(async()=>{
      let rejected=false;try {await sailQA.ShoreSalvage.land(0,'home',false);}catch {rejected=true;}
      return {coins:sailQA.Ledger.state.coins,rack:sailQA.Ledger.state.salvage.returned.home,rejected,
        legacy:sailQA.AccountSchema.readAccount({coins:120,freight:{completed:0}}).salvage,
        safe:sailQA.ShoreSalvage.waters.every(([x,z])=>[-5,0,5].every(a=>[-5,0,5].every(b=>
          sailQA.Islands.chartDepth(sailQA.DEPARTURE.x+x+a,sailQA.DEPARTURE.z+z+b)<=-4 && !sailQA.harbourContact(sailQA.DEPARTURE.x+x+a,sailQA.DEPARTURE.z+z+b,0,1,3.5,1.2))))};
    });
    assert.equal(saved.coins,120); assert.deepEqual(saved.rack,['keepsake']); assert.ok(saved.rejected && saved.safe);
    assert.equal(saved.legacy.landed,0);
    await visit(); await page.locator('#port-open').click();
    await action('listen').click(); await page.waitForFunction(()=>sailQA.Ledger.state.salvage.tipped);
    assert.ok(await page.evaluate(()=>sailQA.Ledger.state.salvage.returned.home.includes('keepsake') && sailQA.ShoreSalvage.find(1).kind==='reel' &&
      sailQA.courseTo(sailQA.ShoreSalvage.point(1),sailQA.ShoreSalvage.point(0).x,sailQA.ShoreSalvage.point(0).z).range>30));
    if(process.env.SALVAGE_PHOTOS) {
      await page.keyboard.press('Escape');
      // Frame the rendered bow from the water to document the permanent quay change.
      await page.evaluate(()=>{
        const p=sailQA.HARBOURS[0], w=sailQA.harbourWorks.home;
        const x=sailQA.Globe.dx(p.x-sailQA.Waves.originX)+w.x,z=p.z-sailQA.Waves.originZ+w.z;
        sailQA.Cam.pos=[x-7,3.3,z+10.5]; sailQA.Cam.tgt=[x-.5,1.6,z+2.3];
        sailQA.Cam.view=sailQA.M4.lookAt(sailQA.Cam.pos,sailQA.Cam.tgt,[0,1,0]); sailQA.Cam.vp=sailQA.M4.mul(sailQA.Cam.proj,sailQA.Cam.view);
        const rotation=sailQA.Cam.view.slice(); rotation[12]=rotation[13]=rotation[14]=0;
        sailQA.Cam.invVProt=sailQA.M4.inv(sailQA.M4.mul(sailQA.Cam.proj,rotation)); sailQA.render();
      });
      await photo('驳船船头的禾字浮球');
    }
    await checkSloopNailChest(browser);
    assert.deepEqual(errors,[]); console.log({first,other,saved});
  } finally {await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
