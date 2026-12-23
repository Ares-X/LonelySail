// Named marks and shared coordinates set only a chart target, including offline.
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const {waitForVoyageFrame} = require('./game-ready.cjs');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {runBrowserSmoke} = require('./browser.cjs');

runBrowserSmoke(async browser=>{
    const game=pathToFileURL(qaGamePath());
    const page=await browser.newPage({viewport:{width:800,height:600}});
    async function visit(suffix) {
      await page.goto(game.href+suffix,{waitUntil:'commit',timeout:90000});
      await waitForVoyageFrame(page);
    }
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:undefined}));
    await visit('?nostart&test');
    await page.keyboard.press('g');
    await page.locator('#places .place').filter({hasText:'云镜海'}).click();
    await page.locator('#chart-marginalia summary').click();
    await page.locator('#chart-share').click();
    const link=await page.locator('#chart-share-link').inputValue();
    assert.equal(link,'https://lonelysail.app/?mark=cloud-mirror');
    await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{
      value:{writeText:async value=>{window.copiedMark=value;}}
    }));
    await page.locator('#chart-share').click();
    assert.equal(await page.evaluate(()=>window.copiedMark),link);
    assert.equal(await page.locator('#chart-share-status').textContent(),'已复制航标链接');
    await page.locator('#clear-target').click();
    assert.equal(await page.locator('#chart-share-link').isVisible(),false);
    const query=new URL(link).search;
    await visit(query);
    assert.deepEqual(await page.evaluate(()=>[sailQA.Chart.target.id,sailQA.underway,sailQA.Weather.absX(),sailQA.Weather.absZ()]),
      ['cloud-mirror',false,-275712,54016]);
    // Keep the night passage's pagehide checkpoint out of the home-port share test.
    await visit(query+'&scene=13&practice');
    assert.deepEqual(await page.evaluate(()=>[sailQA.Chart.target.id,sailQA.voyage.id,sailQA.underway]),['cloud-mirror','13',true]);
    await visit('?mark=missing-mark&test');
    assert.equal(await page.evaluate(()=>sailQA.Chart.target),null);

    await page.context().setOffline(true);
    await page.keyboard.press('g');
    await page.locator('#chart-share-position').click();
    const positionLink=new URL(await page.locator('#chart-share-link').inputValue());
    assert.equal(positionLink.origin,'https://lonelysail.app');
    assert.equal(positionLink.search,'');
    assert.equal(positionLink.hash,'#waypoint=1,-275712,54016');
    assert.equal(await page.evaluate(()=>sailQA.Chart.target),null);
    await visit('?test'+positionLink.hash);
    assert.deepEqual(await page.evaluate(()=>[sailQA.Chart.target.id,sailQA.Chart.target.x,sailQA.Chart.target.z,sailQA.underway,
      sailQA.Weather.absX(),sailQA.Weather.absZ(),sailQA.PassagePilot.target]),
      ['shared-waypoint',-275712,54016,false,-275712,54016,null]);
    await page.keyboard.press('g');
    await page.locator('#chart[open]').waitFor();
    assert.equal(await page.locator('#chart-destination').textContent(),'共享航点');
    await page.waitForFunction(()=>document.querySelector('#chart').open &&
      sailQA.Chart.hits.some(hit=>hit.I===sailQA.Chart.target),null,{polling:100});

    const seam=await page.evaluate(()=>{
      const x=sailQA.DEPARTURE.x-sailQA.Globe.width/2;
      const z=Array.from({length:40},(_,i)=>sailQA.DEPARTURE.z+(i-20)*600)
        .find(z=>sailQA.Chart.canMarkSharedWaypoint(x,z));
      if (z===undefined) throw Error('No navigable test waypoint at the seam');
      sailQA.Waves.originX=x+sailQA.Globe.width; sailQA.Waves.originZ=z; sailQA.Boat.x=sailQA.Boat.z=0;
      return {x,z};
    });
    await page.locator('#chart-share-position').click();
    assert.equal(new URL(await page.locator('#chart-share-link').inputValue()).hash,`#waypoint=1,${seam.x},${seam.z}`);
    const linked=await page.evaluate(async ({x,z})=>{
      history.replaceState({testCheckpoint:'preserve'},'');
      const changed=new Promise(resolve=>addEventListener('hashchange',resolve,{once:true}));
      location.hash=`#waypoint=1,${x},${z}`;
      await changed;
      return [sailQA.Chart.target.x,sailQA.Chart.target.z,sailQA.underway,history.state,sailQA.Globe.dx(sailQA.Weather.absX()-x)];
    },seam);
    // The fragment creates a new history entry while the saved state on the previous entry stays intact.
    assert.deepEqual(linked,[seam.x,seam.z,false,null,0]);
    await page.goBack();
    await page.waitForFunction(()=>history.state?.testCheckpoint==='preserve');
    for (const hash of ['#waypoint=2,-275712,54016','#waypoint=1,-275712,90000',
      '#waypoint=1,-198912,54016','#waypoint=1,-275712,NaN','#waypoint=1,-275712,54016,extra']) {
      await visit('?test&mark=cloud-mirror'+hash);
      assert.equal(await page.evaluate(()=>sailQA.Chart.target.id),'cloud-mirror');
    }

    // The journal changes the marked sea, not just the text beside an old regional chart.
    await visit('?test&nostart&seed=1763');
    await page.keyboard.press('g');
    await page.locator('#places .place').filter({hasText:'南珊瑚海'}).click();
    await page.locator('#chart .panel-close').click();
    await page.locator('#port-open').click();
    await page.locator('[data-office=journal]').click();
    await page.evaluate(()=>{
      const {Boat,SeaRegions,Waves}=sailQA;
      const from=SeaRegions.places.find(sea=>sea.id==='south-coral');
      Object.assign(Boat,{x:from.x-Waves.originX,z:from.z-Waves.originZ,tw:[9,-.1152],heading:-154*Math.PI/180,u:2.31,v:0});
    });
    await page.locator('.nature-action').filter({hasText:'海图上标记观鲸水域'}).click();
    assert.equal(await page.locator('#chart-title').textContent(),'南回海盆');
    const handover=await page.evaluate(()=>{
      const {Boat,Chart,PassagePilot,Waves,Weather,UI,Globe,byId}=sailQA;
      const move=({x,z})=>{Boat.x=x-Waves.originX;Boat.z=z-Waves.originZ;};
      // Hold one fix throughout the handover. Follow the planner's actual waypoints first.
      const sea=Chart.target;
      PassagePilot.start();
      for (const point of Chart.passage.points.slice(0,-1)) {move(point);Chart.pilotage();}
      move({x:sea.x+3540,z:sea.z-440});
      UI.togglePanel('chart');
      const v=Chart.view, x=v.w/2-Globe.dx(Weather.absX()-v.cx)*v.scale, y=v.h/2-(Weather.absZ()-v.cz)*v.scale;
      const visible=x>=v.l && x<=v.r && y>=v.t && y<=v.b && Chart.region===sea;
      const read=()=>{
        const p=Chart.pilotage();
        Chart.updateRoute(p);
        const course=[{x:Weather.absX(),z:Weather.absZ()},...(p.turn?[p.turn]:[]),...p.points];
        const distance=course.slice(1).reduce((sum,point,i)=>sum+
          Math.hypot(Globe.dx(point.x-course[i].x),point.z-course[i].z),0);
        return {fix:[Chart.target.id,Weather.absX(),Weather.absZ(),p.directRange,p.nav.range],distance,text:byId('route').lastElementChild.textContent};
      };
      const before=read();
      PassagePilot.stop();
      return {before,after:read(),visible};
    });
    assert.ok(handover.visible);
    assert.deepEqual(handover.before.fix,handover.after.fix);
    assert.match(handover.before.text,/南回海盆.*直距 1\.1 海里/);
    // The planner's tacks can change. Independently measure the legs drawn on the chart.
    const {distance,fix,text}=handover.after;
    assert.ok(distance>fix[3] && Math.abs(distance-fix[4])<.01);
    assert.ok(text.includes('航线余程 '+(distance/1852).toFixed(1)+' 海里'),text);
    await page.locator('#chart-center').click();
    await page.locator('#chart-in').click();
    const start=await page.evaluate(()=>{
      const {Chart,Boat,Weather}=sailQA;
      Boat.x+=400;
      Chart.draw();
      const {w,h,cx}=Chart.view;
      if (cx!==Weather.absX()) throw Error('Centred zoom pinned the last fix');
      for (let y=h*.35;y<h*.7;y+=20) for (let x=w*.25;x<w*.6;x+=20) {
        if (!Chart.markAt(x,y) && !Chart.labels.some(l=>Chart.onLabel(l,x,y))) return {x,y};
      }
      throw Error('No clear water for a drag');
    });
    const box=await page.locator('#chart-plot').boundingBox();
    await page.mouse.move(box.x+start.x,box.y+start.y);
    await page.mouse.down();
    await page.mouse.move(box.x+start.x+40,box.y+start.y+30);
    await page.mouse.up();
    assert.ok(await page.evaluate(()=>{
      const {Chart,Boat,UI,Weather}=sailQA;
      Chart.draw();
      const {cx,cz}=Chart.view;
      if (cx===Weather.absX()) return false;
      UI.togglePanel('chart');
      Boat.x+=1100;
      UI.togglePanel('chart');
      return Chart.view.cx===cx && Chart.view.cz===cz;
    }));
    // Both directions used to cut through class IV water even though the
    // fishing ground and the port are outside it. Check the smoothed legs.
    await visit('?test&voyage=free&seed=13#waypoint=1,-278112,67416');
    const crossing=await page.evaluate(()=>{
      const {Chart,Globe,SeaRisk,DEPARTURE:home}=sailQA;
      const ground=Chart.target;
      const risk=(a,b)=>{
        const legs=Globe.passage(a.x,a.z,b.x,b.z);
        if (!legs?.length || legs.at(-1).x!==b.x || legs.at(-1).z!==b.z) throw Error('Missing passage');
        return SeaRisk.route(a.x,a.z,legs).level;
      };
      return [SeaRisk.route(home.x,home.z,[ground]).level,risk(home,ground),risk(ground,home)];
    });
    assert.equal(crossing[0],4);
    assert.ok(crossing[1]<4 && crossing[2]<4,JSON.stringify(crossing));
    await visit('?test&voyage=free&mark=star-tide-lighthouse');
    assert.ok(await page.evaluate(()=>sailQA.Chart.stopAtMark),'slow down at a fixed lighthouse approach');
    assert.deepEqual(errors,[]);
});
