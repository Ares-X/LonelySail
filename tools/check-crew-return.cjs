'use strict';
const assert=require('node:assert/strict');

// Start from the just-completed escort in fog-voyage-smoke. The guide moves
// independently, and the player follows her using the normal sail and tiller.
module.exports=async function checkCrewReturn(page,route,action,snap) {
  const scene=await page.evaluate(route=>{
    const run=FogWater.fishingRuns[route], end=run.course.at(-1);
    return {name:run.name,bait:run.bait,stock:Ledger.state.fishMarket.bait[run.bait],ground:fishingGroundAt(end).id,
      log:JSON.stringify(FogVoyage.book.last)};
  },route);
  assert.equal(scene.ground,route==='inner'?'coast':'offshore');
  await page.locator('#chart .panel-close').click();
  await action('follow');
  await page.waitForFunction(()=>FogVoyage.live?.stage==='lead' && !FogVoyage.busy);
  await page.locator('#fog-glance').click();
  await snap('船主带路');
  await page.locator('#fog-glance').click();

  // Stop to fish rather than following. She should wait even if the chart is closed.
  await page.keyboard.press('f');
  const stopped=await page.evaluate(()=>{
    for (let i=0;i<3600 && !FogVoyage.live.crew.hoveTo;i++) GAME.step(.05,0);
    const crew=FogVoyage.live.crew;
    for (let i=0;i<180;i++) GAME.step(.05,0);
    const before={x:crew.x,z:crew.z};
    for (let i=0;i<140;i++) GAME.step(.05,0);
    return {waiting:crew.hoveTo,moved:Math.hypot(crew.x-before.x,crew.z-before.z),gap:FogVoyage.range(crew)};
  });
  assert.ok(stopped.waiting && stopped.moved<.02 && stopped.gap>60,JSON.stringify(stopped));
  await page.keyboard.press('f'); await page.evaluate(()=>FogVoyage.hud());
  await action('regroup');
  assert.equal(await page.evaluate(()=>Chart.target?.id),'crew-regroup');
  await page.locator('#chart .panel-close').click();
  await page.keyboard.press('k'); await action('rest');
  await page.waitForFunction(()=>FogVoyage.live?.rest && !FogVoyage.busy);
  const saved=await page.evaluate(()=>({...FogVoyage.live.crew}));
  await page.reload(); await page.evaluate(()=>Ledger.ready.then(()=>true));
  await page.keyboard.press('k'); await action('resume');
  await page.waitForFunction(()=>FogVoyage.live?.stage==='lead' && !FogVoyage.busy);
  assert.deepEqual(await page.evaluate(()=>FogVoyage.live.crew),saved);
  await action('regroup');
  await page.evaluate(()=>{GAME.step(.02); UI.t=0; UI.update(.12,Weather.cur); PassagePilot.sync();});
  await page.locator('#passage-start').click();
  await page.evaluate(()=>{for(let i=0;i<5200 && PassagePilot.target;i++) GAME.step(.05,0);});
  let outcome;
  for (let batch=0;batch<20;batch++) {
    outcome=await page.evaluate(()=>{
      const t=FogVoyage.live, crew=t.crew, end=FogWater.fishingRuns[t.route].course.length;
      let ground=false;
      for(let i=0;i<500;i++) {
        const gap=FogVoyage.range(crew);
        if(crew.leg===end && gap<24) break;
        const aim=courseTo(crew).bearing;
        const e=angWrap(-aim*radiansPerDegree-Boat.heading)-1.8*Boat.yawRate;
        for (const [key,pressed] of [['KeyA',e>.055],['KeyD',e<-.055],['KeyW',Boat.area<.9 && gap>25],['KeyS',Boat.area>.32 && gap<18]]) {
          if (!!Keys[key]!==pressed) dispatchEvent(new KeyboardEvent(pressed?'keydown':'keyup',{code:key,key:key[3].toLowerCase()}));
        }
        GAME.step(.05,0); ground ||= Boat.ground>0;
      }
      FogVoyage.hud(); GAME.render();
      return {ground,gap:Math.round(FogVoyage.range(crew)),leg:crew.leg,end,hove:crew.hoveTo};
    });
    assert.ok(!outcome.ground,'Ran aground '+JSON.stringify(outcome));
    if(outcome.leg===outcome.end && outcome.gap<=24) break;
  }
  assert.ok(outcome.leg===outcome.end && outcome.gap<=24,'Never met guide '+JSON.stringify(outcome));
  await page.evaluate(()=>{resetInput(); UI.t=0; UI.update(.12,Weather.cur);});
  if (route==='outer') assert.ok(await page.evaluate(()=>{
    const toast=byId('toast').getBoundingClientRect(), card=byId('fog-watch').getBoundingClientRect();
    return toast.top>=card.bottom || toast.bottom<=card.top;
  }),'mobile notices must clear the crew dialogue');
  await snap('认下钓位');
  await action(route==='inner'?'takebait':'fishhere');
  await page.waitForFunction(()=>!FogVoyage.live && !FogVoyage.busy);
  const received=await page.evaluate(bait=>({stock:Ledger.state.fishMarket.bait[bait],phase:Fishing.phase,bait:Fishing.baitId,
    archived:JSON.stringify(FogVoyage.book.last),ground:Fishing.location().id}),scene.bait);
  assert.equal(received.stock,scene.stock+3);
  assert.equal(received.archived,scene.log);
  if(route==='outer') {
    assert.deepEqual([received.phase,received.bait,received.ground],['ready',scene.bait,'offshore']);
    await page.locator('#fish-action').click();
    await page.waitForFunction(()=>Fishing.phase==='cast' && !Fishing.pendingCast);
    assert.equal(await page.evaluate(bait=>Ledger.state.fishMarket.bait[bait],scene.bait),scene.stock+2);
  }
  await page.reload(); await page.evaluate(()=>Ledger.ready.then(()=>true));
  await page.keyboard.press('k'); await action('fishnote-'+route);
  assert.equal(await page.evaluate(()=>Chart.target.name),scene.name);
  assert.ok(await page.evaluate(()=>Chart.hits.some(hit=>hit.I===Chart.target)),'the fishing ground is a selectable coastal chart mark');
  await page.locator('#chart .panel-close').click(); await page.locator('#port-office .panel-close').click();
  return {ground:scene.ground,waitingGap:Math.round(stopped.gap),arrivalGap:outcome.gap};
};
