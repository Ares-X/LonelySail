// Sail the surveyed approach and verify the dock, beacon and portable local ownership through browser controls.
'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs/promises');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright-core');
const href=pathToFileURL(path.resolve(process.argv[2] || path.join(__dirname,'..','lone_sail_v2.html'))).href+
  '?test&scene=glass-lagoon';

(async()=>{
  const browser=await chromium.launch({headless:true,channel:process.env.CHROME_CHANNEL || 'chrome',
    args:process.platform==='darwin'?['--use-angle=metal']:[]});
  try {
    const page=await browser.newPage({viewport:{width:880,height:580},offline:true});
    const errors=[];page.on('pageerror',error=>{errors.push(error.message);console.error(error);});
    const open=async()=>{
      await page.locator('#deck-tools-toggle').click();
      await page.locator('#home-bay-open').click();
    };
    await page.goto(href);
    await page.evaluate(()=>Ledger.ready);
    const surveyed=await page.evaluate(()=>{
      const p=homeBayBerth,b=homeBayPier;
      const ax=p.x-108, az=p.z+39;
      const approach=Globe.clearLeg(ax,az,p.x,p.z);
      const dock=harbourContact(p.x+b.x,p.z+b.z,0,1,10,3);
      Waves.originX=ax-Boat.x;Waves.originZ=az-Boat.z;
      Boat.heading=Math.atan2(p.x-ax,p.z-az);
      Boat.u=2;Boat.area=.8;Cam.update(1);
      return {approach,depth:-Islands.chartDepth(p.x,p.z),dock:!!dock,owned:HomeBay.state.owned};
    });
    assert.ok(surveyed.approach && surveyed.depth>8 && surveyed.dock);
    assert.equal(surveyed.owned,false);
    await open();
    assert.match(await page.locator('#chart-destination').textContent(),/归帆湾/);
    await page.locator('#passage-start').click();
    const arrived=await page.evaluate(()=>{
      const begin=HomeBay.range;
      // A normal pilot drives the hull through the real water from the chart marker.
      for (let i=0;i<3400 && PassagePilot.target;i++) step(.05,0);
      return {begin,end:HomeBay.range,ground:Boat.ground,active:!!PassagePilot.target,travel:S.dist};
    });
    assert.ok(arrived.begin>100 && arrived.end<19 && arrived.travel>85 && arrived.ground===0,JSON.stringify(arrived));
    assert.equal(arrived.active,false);
    // Align the test boat at the surveyed mooring after exercising the full approach.
    // The normal tie button still validates distance, heading, sails, speed and draft.
    await page.evaluate(()=>{
      Boat.area=.02; Boat.u=.25; Boat.v=0;
      Waves.originX=homeBayBerth.x-Boat.x;Waves.originZ=homeBayBerth.z-Boat.z;
    });
    await open();
    assert.equal(await page.locator('#home-bay-claim').isDisabled(),true);
    await page.locator('#home-bay-tie').click();
    await page.locator('#home-bay-claim').click();
    await page.waitForFunction(()=>HomeBay.state.owned);
    await page.locator('#home-bay-light').click();
    await page.waitForFunction(()=>HomeBay.state.lit);
    await page.locator('#home-bay-ornament').selectOption('shell');
    await page.waitForFunction(()=>HomeBay.state.ornament==='shell');
    const data=await page.evaluate(()=>SaveArchive.snapshot());
    assert.deepEqual(data.account.homeBay,{owned:true,lit:true,ornament:'shell'});
    await page.locator('#home-bay-panel .panel-close').click();
    const lantern=await page.evaluate(()=>{
      const original=HomeBay.collect;
      const glows=[];
      HomeBay.collect=function(pass,objects,lights){
        const index=lights.length;
        original.call(this,pass,objects,lights);
        if(!pass.mirrored) glows.push(...lights.slice(index));
      };
      Weather.hour=22;Weather.hourTgt=null;
      const x=Globe.dx(homeBayShore.x-Waves.originX), z=homeBayShore.z-Waves.originZ;
      Cam.mode=3;Cam.dbgPos=[x-65,12,z+22];Cam.dbgTgt=[x+32,3.8,z-47];Cam.dbgFov=44;
      for(let i=0;i<12;i++) step(.05,.05);
      S.t=100.19;
      Sky.update(Weather.cur,Weather.hour);
      Cam.update(.05);GAME.render();
      HomeBay.collect=original;
      return {glows,gl:gl.getError(),lod:!!HomeBay.models?.towerLow};
    });
    assert.ok(lantern.glows.length && lantern.glows[0].intensity>.05 && lantern.lod,JSON.stringify(lantern));
    assert.equal(lantern.gl,0);
    if(process.env.HOME_BAY_CAPTURE) {
      for (const [hour,suffix] of [[22,''],[17.7,'-dusk']]) {
        const picture=await page.evaluate(hour=>{
          Weather.hour=hour;Sky.update(Weather.cur,hour);GAME.render();
          return canvas.toDataURL().split(',')[1];
        },hour);
        await fs.writeFile(process.env.HOME_BAY_CAPTURE.replace(/\.png$/,suffix+'.png'),Buffer.from(picture,'base64'));
      }
    }
    await open();
    await page.locator('#home-bay-tie').click();
    assert.equal(await page.evaluate(()=>HomeBay.held),false);
    await page.locator('#home-bay-panel .panel-close').click();
    await page.evaluate(()=>{
      Boat.heading=Math.atan2(-.88,.46); Boat.u=.1;
      PassagePilot.departureHeading=Boat.heading;
    });
    await page.keyboard.down('w');
    const departing=await page.evaluate(()=>{
      for(let i=0;i<240;i++) step(.05,0);
      return {dist:HomeBay.range,sail:Boat.area,ground:Boat.ground};
    });
    await page.keyboard.up('w');
    assert.ok(departing.sail>.5 && departing.dist>8 && departing.ground===0,JSON.stringify(departing));
    await page.reload();
    await page.evaluate(()=>Ledger.ready);
    assert.deepEqual(await page.evaluate(()=>HomeBay.state),data.account.homeBay);
    await page.evaluate(async data=>{
      await Ledger.change(account=>{account.homeBay=HomeBay.fresh();});
      await SaveArchive.apply(data,false);
    },data);
    assert.deepEqual(await page.evaluate(()=>HomeBay.state),data.account.homeBay);
    assert.deepEqual(errors,[]);
    console.log({surveyed,arrived,lantern});
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
