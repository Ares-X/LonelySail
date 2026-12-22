// Sail the surveyed approach and verify the dock, beacon and portable local ownership through browser controls.
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs/promises');
const {pathToFileURL}=require('node:url');
const {runBrowserSmoke} = require('./browser.cjs');
const href=pathToFileURL(path.resolve(process.argv[2] || qaGamePath())).href+
  '?test&scene=glass-lagoon&seed=154';

runBrowserSmoke(async browser=>{
    const page=await browser.newPage({viewport:{width:880,height:580},offline:true});
    const errors=[];page.on('pageerror',error=>{errors.push(error.message);console.error(error);});
    const open=async()=>{
      await page.locator('#deck-tools-toggle').click();
      await page.locator('#home-bay-open').click();
    };
    // A fast approach from the north used to hand over with the sail still drawing.
    await page.goto(href.replace('seed=154','seed=6629'));
    await page.evaluate(()=>sailQA.Ledger.ready);
    await page.evaluate(()=>{
      const {Boat,Waves,homeBayBerth:mark}=sailQA;
      Waves.originX=mark.x-Boat.x; Waves.originZ=mark.z+33-Boat.z;
      Boat.heading=-Math.PI; Boat.u=2.22; Boat.area=.96;
    });
    await page.locator('#deck-tools-toggle').click();
    await page.locator('#anchor-drop').click();
    await page.evaluate(()=>sailQA.UI.update(.2,sailQA.Weather.cur));
    assert.match(await page.locator('#anchor-retry').innerText(),/先收帆/);
    assert.doesNotMatch(await page.locator('#toast').textContent(),/先收帆/);
    await open();
    await page.locator('#home-bay-mark').click();
    await page.locator('#passage-start').click();
    const approach=await page.evaluate(()=>{
      const {Boat,PassagePilot,HomeBay}=sailQA;
      for(let i=0;i<1600 && PassagePilot.target;i++) sailQA.step(.05,0);
      return {range:HomeBay.range,speed:Math.hypot(Boat.u,Boat.v),area:Boat.area,active:!!PassagePilot.target};
    });
    assert.ok(!approach.active && approach.range<=12 && approach.speed<=.72 && approach.area<=.08,JSON.stringify(approach));
    await page.goto(href);
    await page.evaluate(()=>sailQA.Ledger.ready);
    const surveyed=await page.evaluate(()=>{
      const p=sailQA.homeBayBerth,b=sailQA.homeBayPier;
      const ax=p.x-108, az=p.z+39;
      const approach=sailQA.Globe.clearLeg(ax,az,p.x,p.z);
      const dock=sailQA.harbourContact(p.x+b.x,p.z+b.z,0,1,10,3);
      sailQA.Waves.originX=ax-sailQA.Boat.x;sailQA.Waves.originZ=az-sailQA.Boat.z;
      sailQA.Boat.heading=Math.atan2(p.x-ax,p.z-az);
      sailQA.Boat.u=2;sailQA.Boat.area=.8;sailQA.Cam.update(1);
      return {approach,depth:-sailQA.Islands.chartDepth(p.x,p.z),dock:!!dock,owned:sailQA.HomeBay.state.owned};
    });
    assert.ok(surveyed.approach && surveyed.depth>8 && surveyed.dock);
    assert.equal(surveyed.owned,false);
    await open();
    assert.match(await page.locator('#chart-destination').textContent(),/归帆湾/);
    await page.locator('#passage-start').click();
    const arrived=await page.evaluate(()=>{
      const begin=sailQA.HomeBay.range;
      // A normal pilot drives the hull through the real water from the chart marker.
      for (let i=0;i<3400 && sailQA.PassagePilot.target;i++) sailQA.step(.05,0);
      return {begin,speed:Math.hypot(sailQA.Boat.u,sailQA.Boat.v),area:sailQA.Boat.area,end:sailQA.HomeBay.range,ground:sailQA.Boat.ground,active:!!sailQA.PassagePilot.target,travel:sailQA.S.dist};
    });
    assert.ok(arrived.begin>100 && arrived.end<19 && arrived.travel>85 && arrived.ground===0,JSON.stringify(arrived));
    assert.equal(arrived.active,false);
    // Align the test boat at the surveyed mooring after exercising the full approach.
    // The normal tie button still validates distance, heading, sails, speed and draft.
    await page.evaluate(()=>{
      sailQA.Boat.area=.02; sailQA.Boat.u=.25; sailQA.Boat.v=0;
      sailQA.Waves.originX=sailQA.homeBayBerth.x-sailQA.Boat.x;sailQA.Waves.originZ=sailQA.homeBayBerth.z-sailQA.Boat.z;
    });
    await open();
    assert.equal(await page.locator('#home-bay-claim').isDisabled(),true);
    await page.locator('#home-bay-tie').click();
    await page.locator('#home-bay-claim').click();
    await page.waitForFunction(()=>sailQA.HomeBay.state.owned);
    await page.locator('#home-bay-light').click();
    await page.waitForFunction(()=>sailQA.HomeBay.state.lit);
    await page.locator('#home-bay-ornament').selectOption('shell');
    await page.waitForFunction(()=>sailQA.HomeBay.state.ornament==='shell');
    const data=await page.evaluate(()=>sailQA.SaveArchive.snapshot());
    assert.deepEqual(data.account.homeBay,{owned:true,lit:true,ornament:'shell'});
    await page.locator('#home-bay-panel .panel-close').click();
    await page.locator('#fish-open').click();
    const tied=await page.evaluate(()=>{
      const {Boat,Fishing,HomeBay,Weather}=sailQA;
      const x=Weather.absX(), z=Weather.absZ();
      sailQA.warm(2);
      return {held:HomeBay.held,phase:Fishing.phase,travel:Math.hypot(Weather.absX()-x,Weather.absZ()-z),area:Boat.area};
    });
    assert.deepEqual(tied,{held:true,phase:'ready',travel:0,area:.02});
    await page.keyboard.press('Escape');
    const lantern=await page.evaluate(()=>{
      const original=sailQA.HomeBay.collect;
      const glows=[];
      sailQA.HomeBay.collect=function(pass,objects,lights){
        const index=lights.length;
        original.call(this,pass,objects,lights);
        if(!pass.mirrored) glows.push(...lights.slice(index));
      };
      sailQA.Weather.hour=22;sailQA.Weather.hourTgt=null;
      const x=sailQA.Globe.dx(sailQA.homeBayShore.x-sailQA.Waves.originX), z=sailQA.homeBayShore.z-sailQA.Waves.originZ;
      sailQA.Cam.mode=3;sailQA.Cam.dbgPos=[x-65,12,z+22];sailQA.Cam.dbgTgt=[x+32,3.8,z-47];sailQA.Cam.dbgFov=44;
      for(let i=0;i<12;i++) sailQA.step(.05,.05);
      sailQA.S.t=100.19;
      sailQA.Sky.update(sailQA.Weather.cur,sailQA.Weather.hour);
      sailQA.Cam.update(.05);sailQA.render();
      sailQA.HomeBay.collect=original;
      return {glows,lod:!!sailQA.HomeBay.models?.towerLow};
    });
    assert.ok(lantern.glows.length && lantern.glows[0].intensity>.05 && lantern.lod,JSON.stringify(lantern));
    if(process.env.HOME_BAY_CAPTURE) {
      for (const [hour,suffix] of [[22,''],[17.7,'-dusk']]) {
        const picture=await page.evaluate(hour=>{
          sailQA.Weather.hour=hour;sailQA.Sky.update(sailQA.Weather.cur,hour);sailQA.render();
          return sailQA.canvas.toDataURL().split(',')[1];
        },hour);
        await fs.writeFile(process.env.HOME_BAY_CAPTURE.replace(/\.png$/,suffix+'.png'),Buffer.from(picture,'base64'));
      }
    }
    await open();
    await page.locator('#home-bay-tie').click();
    assert.equal(await page.evaluate(()=>sailQA.HomeBay.held),false);
    await page.locator('#home-bay-panel .panel-close').click();
    await page.evaluate(()=>{
      sailQA.Boat.heading=Math.atan2(-.88,.46); sailQA.Boat.u=.1;
      // Leave on the surveyed outbound reach with a repeatable beam wind.
      const wind=sailQA.Boat.heading+Math.PI*.52;
      sailQA.Weather.init(sailQA.OVR.find(preset=>preset.name==='晴朗'));
      sailQA.Weather.windBearing=()=>wind;
      sailQA.Waves.windAng=wind;
      sailQA.PassagePilot.departureHeading=sailQA.Boat.heading;
    });
    await page.keyboard.down('w');
    const departing=await page.evaluate(()=>{
      for(let i=0;i<240;i++) sailQA.step(.05,0);
      return {dist:sailQA.HomeBay.range,sail:sailQA.Boat.area,ground:sailQA.Boat.ground};
    });
    await page.keyboard.up('w');
    assert.ok(departing.sail>.5 && departing.dist>8 && departing.ground===0,JSON.stringify(departing));
    await page.locator('#fish-open').click();
    const free=await page.evaluate(()=>{
      const {Boat,Fishing,HomeBay,Weather}=sailQA;
      const x=Weather.absX(), z=Weather.absZ();
      sailQA.warm(1);
      return {held:HomeBay.held,phase:Fishing.phase,travel:Math.hypot(sailQA.Globe.dx(Weather.absX()-x),Weather.absZ()-z),area:Boat.area};
    });
    assert.ok(!free.held && free.phase==='ready' && free.travel>.15 && free.area===departing.sail,JSON.stringify(free));
    await page.keyboard.press('Escape');
    await page.reload();
    await page.waitForFunction(()=>window.sailQA?.Ledger);
    await page.evaluate(()=>sailQA.Ledger.ready);
    assert.deepEqual(await page.evaluate(()=>sailQA.HomeBay.state),data.account.homeBay);
    await page.evaluate(async data=>{
      await sailQA.Ledger.change(account=>{account.homeBay=sailQA.AccountSchema.fresh().homeBay;});
      await sailQA.SaveArchive.apply(data,false);
    },data);
    assert.deepEqual(await page.evaluate(()=>sailQA.HomeBay.state),data.account.homeBay);
    assert.deepEqual(errors,[]);
    console.log({surveyed,arrived,lantern,tied,departing,free});
});
