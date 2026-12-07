// Start at the dock, hear the rumour, judge a passing float and steer home with it.
'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright');
async function main() {
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL || 'chrome',
    args:process.platform==='darwin'?['--use-angle=metal']:[]});
  try {
    let page=await browser.newPage({viewport:{width:1000,height:760}});
    const errors=[]; page.on('pageerror',e=>errors.push(e.message));
    const visit=async()=>{
      await page.goto(pathToFileURL(path.resolve(__dirname,'..','lone_sail_v2.html')).href+'?test');
      await page.evaluate(()=>Ledger.ready.then(()=>true));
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
        await page.waitForFunction(()=>Freight.current()?.kind==='mail');
      }
      await action('listen').click();
      await page.waitForFunction(()=>Ledger.state.salvage.tipped);
      await page.locator('.shore-office').scrollIntoViewIfNeeded();
      if(!carryMail) await photo('渔港口信');
      await page.keyboard.press('Escape');
      await page.locator('#launch').click();
      const approach=await page.evaluate(()=>{
        let braking=false,grounded=false;
        for(let i=0;i<3600;i++){
          const f=ShoreSalvage.fix(0);
          if(!braking && f.range<21){
            window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyX',key:'x'})); braking=true;
          }
          if(f.alongside && f.slow){
            ShoreSalvage.hud(); GAME.render();
            return {side:f.side,knots:Math.hypot(Boat.u,Boat.v)*1.944,seconds:i/30,grounded,mark:Chart.target?.id};
          }
          GAME.step(1/30); grounded ||= Boat.ground>0;
        }
        throw Error('没有靠上失物，最后船位 '+JSON.stringify(ShoreSalvage.fix(0)));
      });
      assert.ok(!approach.grounded); assert.equal(approach.mark,carryMail?'cape':undefined);
      const opposite=approach.side==='port'?'starboard':'port';
      await page.locator('[data-hook='+opposite+']').click();
      await page.waitForFunction(()=>byId('toast').textContent.includes('伸错'));
      assert.equal(await page.evaluate(()=>Ledger.state.salvage.aboard),false);
      if(!carryMail) await photo('浮球靠舷');
      await page.locator('[data-hook='+approach.side+']').click();
      await page.waitForFunction(()=>Ledger.state.salvage.aboard);
      await page.keyboard.up('x');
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
        let n=0,turning=true; const dest=HARBOURS.find(p=>p.id==='home');
        for (;n<2800 && PortOffice.atPort()!==dest;n++){
          const fix=Chart.pilotage();
          if (Math.abs(angWrap(Boat.heading))<.35) turning=false;
          const bearing=turning?0:fix.aim ?? courseTo(dest).bearing;
          const error=angWrap(-bearing*Math.PI/180-Boat.heading)-1.8*Boat.yawRate;
          steer(Math.abs(error)<.035?'':error>0?'A':'D');
          for(let j=0;j<4;j++){GAME.step(1/30);grounded ||=Boat.ground>0;}
        }
        steer(''); GAME.render();
        return {port:PortOffice.atPort()?.id,seconds:n*4/30,grounded,x:Weather.absX(),z:Weather.absZ(),
          cargo:Ledger.state.freight.cargo?.id};
      });
      assert.equal(home.port,'home',JSON.stringify(home)); assert.ok(!home.grounded);
      return {approach,home};
    }
    const firstPage=page, first=await recover();
    page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true});
    page.on('pageerror',e=>errors.push(e.message));
    const other=await recover(true);
    await page.reload();
    await page.waitForFunction(()=>window.GAME && VoyageSurvival.loaded);
    const restored=await page.evaluate(()=>({port:PortOffice.atPort()?.id,x:Weather.absX(),z:Weather.absZ(),
      salvage:Ledger.state.salvage.aboard,cargo:Ledger.state.freight.cargo}));
    assert.equal(restored.port,'home','Reload keeps the home berth reached under sail');
    assert.ok(Math.hypot(restored.x-other.home.x,restored.z-other.home.z)<1,'Reload restores the last metre sailed');
    assert.ok(restored.salvage && restored.cargo.kind==='mail' && restored.cargo.id===other.home.cargo);
    await page.locator('#port-open').click();
    await action('sell').click();
    await page.waitForFunction(()=>Ledger.state.salvage.landed===1);
    assert.ok(await page.evaluate(()=>Ledger.state.coins===146 && Object.keys(Ledger.state.salvage.returned).length===0 &&
      Ledger.state.freight.cargo.kind==='mail' && Ledger.state.finance.entries[0].amount===26));
    assert.ok(!await page.evaluate(()=>Galley.sisterAt('cape',Ledger.state)));
    await photo('手机船具铺交割');
    await action('redeem').click();
    await page.waitForFunction(()=>Galley.sisterAt('cape',Ledger.state));
    assert.equal(await page.evaluate(()=>Ledger.state.coins),120,'赎回网浮按原价交还，一次解锁妹妹的托付');
    assert.equal(await action('redeem').count(),0);
    await page.close();
    page=firstPage;
    await page.locator('#port-open').click();
    await action('return').click();
    await page.waitForFunction(()=>Ledger.state.salvage.landed===1);
    await page.locator('.shore-office').scrollIntoViewIfNeeded();
    assert.ok(await page.evaluate(()=>Galley.sisterAt('cape',Ledger.state)));
    await photo('浮球归还');
    const saved=await page.evaluate(async()=>{
      let rejected=false;try {await ShoreSalvage.land(0,'home',false);}catch {rejected=true;}
      return {coins:Ledger.state.coins,rack:Ledger.state.salvage.returned.home,rejected,
        legacy:Ledger.readAccount({coins:120,freight:{completed:0}}).salvage,
        safe:ShoreSalvage.waters.every(([x,z])=>[-5,0,5].every(a=>[-5,0,5].every(b=>
          Islands.chartDepth(DEPARTURE.x+x+a,DEPARTURE.z+z+b)<=-4 && !harbourContact(DEPARTURE.x+x+a,DEPARTURE.z+z+b,0,1,3.5,1.2))))};
    });
    assert.equal(saved.coins,120); assert.deepEqual(saved.rack,['keepsake']); assert.ok(saved.rejected && saved.safe);
    assert.equal(saved.legacy.landed,0);
    await visit(); await page.locator('#port-open').click();
    await action('listen').click(); await page.waitForFunction(()=>Ledger.state.salvage.tipped);
    assert.ok(await page.evaluate(()=>Ledger.state.salvage.returned.home.includes('keepsake') && ShoreSalvage.find(1).kind==='reel' &&
      courseTo(ShoreSalvage.point(1),ShoreSalvage.point(0).x,ShoreSalvage.point(0).z).range>30));
    if(process.env.SALVAGE_PHOTOS) {
      await page.keyboard.press('Escape');
      // Frame the rendered bow from the water to document the permanent quay change.
      await page.evaluate(()=>{
        const p=HARBOURS[0], w=harbourWorks.home;
        const x=Globe.dx(p.x-Waves.originX)+w.x,z=p.z-Waves.originZ+w.z;
        Cam.pos=[x-7,3.3,z+10.5]; Cam.tgt=[x-.5,1.6,z+2.3];
        Cam.view=M4.lookAt(Cam.pos,Cam.tgt,[0,1,0]); Cam.vp=M4.mul(Cam.proj,Cam.view);
        const rotation=Cam.view.slice(); rotation[12]=rotation[13]=rotation[14]=0;
        Cam.invVProt=M4.inv(M4.mul(Cam.proj,rotation)); GAME.render();
      });
      await photo('驳船船头的禾字浮球');
    }
    assert.deepEqual(errors,[]); console.log({first,other,saved});
  } finally {await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
