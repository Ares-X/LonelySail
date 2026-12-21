// Exercise the actual port panel and paused voyage renderer. The jump between
// berths is a fixture only. harbour-freight-smoke sails the connecting route.
'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {launchBrowser}=require('./browser.cjs');
const {qaGamePath}=require('./qa-build.cjs');
const {configureScene,gameURL}=require('./performance-scenes.cjs');
const {finishCoastWork}=require('./webgpu/run.cjs');

async function main() {
  const {shores}=await import('../src/world/port-shores.js');
  const {first,run,lane,treads}=await import('../src/world/port-steps.js');
  // Check the actual triangular heightfield at both edges of the bend,
  // not just the analytical ramp at each end of the street.
  const samples=[];
  for(const {flight} of shores.home.walks)if(flight) {
    const {origin,scale}=flight;
    for(const [i,y] of treads.entries())for(const f of [.05,.5,.95]) {
      const d=first+run*(i+f), {x,width}=lane(d);
      for(const s of [-.95,0,.95])samples.push([
        origin[0]+scale[0]*(x+s*width),origin[1]+scale[1]*y,origin[2]-scale[2]*d
      ]);
    }
  }
  const browser=await launchBrowser();
  try {
    const page=await browser.newPage({viewport:{width:1280,height:720},offline:true,locale:'zh-CN'});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const file=process.argv[2] || qaGamePath();
    await page.goto(pathToFileURL(path.resolve(file)).href+'?test&seed=9848&nostart');
    await page.waitForFunction(()=>window.sailQA?.rendererReady);
    await page.evaluate(()=>sailQA.Ledger.ready);
    const soundings=await page.evaluate(({plans,samples})=>{
      const {Islands,harbourContact}=sailQA;
      const result=[];
      for(const [id,{origin,lots,walks}] of Object.entries(plans)) {
        const height=(x,z)=>Islands.chartDepth(origin.x+x,origin.z+z);
        let shallow=-Infinity, error=0, worst='', stepError=0;
        for(let x=-40;x<=40;x++)for(let z=-40;z<=40;z++)
          if(x*x+z*z<=1600)shallow=Math.max(shallow,height(x,z));
        for(const {at:[x,y,z],yaw,width,depth,name} of lots) {
          for(const u of [-width/2,width/2])for(const v of [-depth,0]) {
            const h=height(x+u*Math.cos(yaw)+v*Math.sin(yaw),z+v*Math.cos(yaw)-u*Math.sin(yaw));
            if(Math.abs(h-y)>error){error=Math.abs(h-y);worst=name;}
          }
        }
        for(const walk of walks.slice(1)) for(const [x,y,z] of walk.points)
          stepError=Math.max(stepError,Math.abs(height(x,z)-y));
        result.push({id,shallow,error,worst,stepError});
      }
      const {x,z}=plans.home.origin;
      // The turning ship's keel used to cross a lip just outside the home quay.
      let lip=-Infinity;
      for(let u=-90;u<=-74;u++)for(let v=-60;v<=-51;v++)
        lip=Math.max(lip,Islands.chartDepth(x+u,z+v));
      // From the western shoulder to open water facing the Pine roadstead.
      let west=-Infinity;
      for(let u=125;u<=190;u++)for(let v=-225;v<=-180;v++)
        west=Math.max(west,Islands.chartDepth(x+u,z+v));
      const intrusion=Math.max(...samples.map(([u,h,v])=>Islands.chartDepth(x+u,z+v)-h));
      const {dory}=plans.home;
      return {result,lip,west,intrusion,
        hull:!!harbourContact(x+dory.x,z+dory.z,0,1,.08,.08),
        water:!!harbourContact(x+dory.x,z+dory.z+2.4,0,1,.08,.08),
        bridge:!!harbourContact(x+24,z-24,0,1,2,1),channel:!!harbourContact(x,z-24,0,1,2,1)};
    },{plans:shores,samples});
    console.log(soundings);
    assert.ok(soundings.intrusion<=0,'grass through a tread');
    assert.ok(soundings.lip<=-3,`return approach ${soundings.lip}`);
    assert.ok(soundings.west<=-3,`western bank ${soundings.west}`);
    assert.ok(soundings.bridge && !soundings.channel);
    assert.ok(soundings.hull && !soundings.water);
    const waitForLanding=async()=>{
      assert.equal(await page.locator('#shore-visit').getAttribute('aria-busy'),'true');
      await page.waitForFunction(()=>{
        sailQA.frame(performance.now());
        return !document.querySelector('#shore-visit').hasAttribute('aria-busy');
      });
      assert.ok(await page.evaluate(()=>{
        const {harbourRenderer,coastalSurvey}=sailQA;
        const shore=harbourRenderer.shore, survey=coastalSurvey(shore.island);
        return shore.caster.index.count>0 && survey.active.step===1 && survey.settled;
      }));
    };
    const state=()=>page.evaluate(()=>[sailQA.Weather.absX(),sailQA.Weather.absZ(),sailQA.S.simT,sailQA.Cam.pos,sailQA.Cam.shoreTime]);
    for(const [id,route] of [['home',['pier','office','inn','yard','lane','cemetery','lane','office','pier']],
      ['cape',['pier','cottage','tower','cottage','pier']]]) {
      await page.evaluate(id=>{
        const {Boat,Waves,Islands,HARBOURS,Weather,OVR}=sailQA;
        const port=HARBOURS.find(p=>p.id===id);
        Boat.x=port.x-Waves.originX;Boat.z=port.z-Waves.originZ;
        Boat.u=Boat.v=Boat.area=Islands.timer=0;
        Islands.update(0);
        Weather.init(OVR.find(p=>p.name==='大雨'));
        Weather.hour=18.54;Weather.hourTgt=null;Weather.paused=true;
        sailQA.warm(.15);
      },id);
      await page.locator('#port-open').click();
      const before=await state();
      await page.locator('#shore-open').click();
      await waitForLanding();
      assert.deepEqual(await state(),before,'preparing the shore must not advance the voyage');
      const plan=shores[id];
      if(id==='home') {
        // Run against the self-contained build. An asset path dropped by
        // the packer can otherwise leave a playable but empty market.
        await page.waitForFunction(()=>{
          sailQA.frame(performance.now());
          return sailQA.harbourRenderer.cargo.assetState!=='loading';
        });
        const stock=await page.evaluate(()=>{
          const {cargo,shore}=sailQA.harbourRenderer;
          const originals=new Map(), shared=new Set();
          cargo.models.traverse(o=>{if(o.isMesh)originals.set(o.geometry,o.material);});
          cargo.quay.traverse(o=>{
            if(o.isMesh && o.material.map && originals.get(o.geometry)===o.material)
              shared.add(o.material);
          });
          // Inspect the drawn batch, not just the downloaded GLB. Both
          // fitted gables, the tavern, the dyer and the lane house contribute indices.
          const {index,attributes:{surface}}=shore.caster;
          let hallTriangles=0;
          for(let i=0;i<index.count;i+=3)if(surface.getZ(index.getX(i))>=60)hallTriangles++;
          return [cargo.assetState,cargo.quay.visible,shared.size,shore.lights.length,
            hallTriangles,shore.gutters.length,
            shore.lights.some((z,i)=>i%4===2 && z< -75 && shore.lights[i+1]>0)];
        });
        assert.deepEqual(stock,['ready',true,5,48,103888,48,true]);
      }
      const firstStop=id==='home'?'inn':'cottage';
      if(id==='home')await page.keyboard.press('w');
      else await page.mouse.click(460,225);
      await page.locator('#shore-skip').waitFor();
      const moving=await page.evaluate(()=>{
        const {ShoreVisit,Cam}=sailQA, {walk}=ShoreVisit;
        const sample=t=>ShoreVisit.draw(Cam,16/9,()=>Cam.pos,walk.started+t*walk.duration);
        return {to:walk.to,duration:walk.duration,origin:sample(0),middle:sample(.5),arrival:sample(1)};
      });
      assert.equal(moving.to,firstStop);
      assert.ok(moving.duration>=2000 && moving.duration<=3000);
      assert.notDeepEqual(moving.middle,moving.origin);
      assert.notDeepEqual(moving.middle,moving.arrival);
      assert.equal(await page.locator('#shore-location').textContent(),plan.title+' · '+plan.sites[firstStop].name);
      assert.deepEqual(await state(),before);
      await page.locator('#shore-ways').getByText(plan.sites.pier.name,{exact:true}).click();
      await page.keyboard.press('Space');
      for(const [i,key] of route.entries()) {
        const site=plan.sites[key];
        if(i) {
          await page.locator('#shore-ways').getByText(site.name,{exact:true}).click();
          await page.locator('#shore-skip').click();
        }
        assert.equal(await page.locator('#shore-location').textContent(),plan.title+' · '+site.name);
        await page.evaluate(()=>{sailQA.advanceFrame(.5);sailQA.frame(performance.now());});
        if(key==='lane') {
          const street=await page.evaluate(()=>{
            const {lights,quayLights}=sailQA.harbourRenderer.shore;
            return [lights.slice(0,4).every((v,i)=>v===quayLights[i]),
              lights.filter((z,i)=>i%4===2 && z< -100 && lights[i+1]>0).length];
          });
          assert.ok(street[0] && street[1]>=8,'walking uphill moves the fill lights but keeps the cached shadow');
        }
        if(!i) {
          await page.evaluate(finishCoastWork);
          await page.evaluate(async()=>{
            for(let j=0;j<8;j++) {
              sailQA.frame(performance.now());
              await new Promise(resolve=>setTimeout(resolve,40));
            }
          });
          assert.deepEqual(await state(),before,'rain and shore animations must not advance the voyage');
          await page.evaluate(()=>{
            const {Weather,OVR,Sky}=sailQA;
            Weather.init(OVR.find(p=>p.name==='晴朗'));
            Weather.hour=14;Weather.hourTgt=null;Weather.paused=true;
            Sky.updateLighting();
          });
        }
        assert.deepEqual(await state(),before);
        assert.equal(await page.locator('#err').textContent(),'');
      }
      if(id==='home') {
        // Exercise the actual projected targets, including the press/release
        // animation. A direct DOM click would miss a displaced hit target.
        for(const [key,tab] of [['inn','market'],['office','freight'],['yard','shipyard']]) {
          if(key==='inn')await page.locator('.shore-door').click();
          else await page.locator('#shore-ways').getByText(plan.sites[key].name).click();
          await page.locator('#shore-skip').click();
          assert.equal(await page.locator('#shore-location').textContent(),plan.title+' · '+plan.sites[key].name);
          await page.evaluate(()=>sailQA.frame(performance.now()+100));
          await page.locator('.shore-door').click();
          assert.equal(await page.locator('[data-office='+tab+']').getAttribute('aria-pressed'),'true');
          await page.locator('#shore-open').click();
        }
        await page.locator('#shore-back').click();
      } else await page.keyboard.press('Escape');
      assert.equal(await page.locator('#shore-visit').isVisible(),false);
      assert.deepEqual(await state(),before);
    }
    for(const {id,shallow,error,stepError} of soundings.result) {
      if(id==='home')assert.ok(shallow<=-3);
      assert.ok(error<=.05,id+' foundation');
      assert.ok(stepError<=.25,id+' stairs');
    }
    // The prologue uses the existing arrival fixture and the live HUD cue.
    // Enter directly from the helm and leave the hull where it arrived.
    const scenario='prologue-arrival';
    await page.goto(gameURL({file},scenario,true));
    await page.waitForFunction(()=>window.sailQA?.rendererReady);
    await page.evaluate(()=>sailQA.Ledger.ready);
    const land=page.locator('#rain-land');
    assert.equal(await land.isVisible(),false);
    await configureScene(page,{file},scenario);
    const arrival=await state();
    await land.click();
    await waitForLanding();
    assert.equal(await page.locator('#shore-location').textContent(),'灯岬港 · 栈桥');
    for(const [i,key] of ['cottage','tower','lanternRoom'].entries()) {
      await page.evaluate(i=>sailQA.frame(performance.now()+i*100),i+1);
      await page.locator('.shore-door').click();
      await page.locator('#shore-skip').click();
      assert.equal(await page.locator('#shore-location').textContent(),'灯岬港 · '+shores.cape.sites[key].name);
    }
    for(const key of ['tower','cottage']) {
      await page.locator('#shore-ways').getByText(shores.cape.sites[key].name,{exact:true}).click();
      await page.locator('#shore-skip').click();
      assert.equal(await page.locator('#shore-location').textContent(),'灯岬港 · '+shores.cape.sites[key].name);
    }
    await page.locator('#shore-back').click();
    assert.deepEqual(await state(),arrival);
    assert.deepEqual(errors,[]);
  } finally {await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
