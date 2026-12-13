'use strict';
const assert=require('node:assert/strict');

// Start from the just-completed escort in fog-voyage-smoke. The guide moves
// independently, and the player follows her using the normal sail and tiller.
module.exports=async function checkCrewReturn(page,route,action,snap,ready) {
  const scene=await page.evaluate(route=>{
    const run=sailQA.FogWater.fishingRuns[route], end=run.course.at(-1);
    return {name:run.name,bait:run.bait,stock:sailQA.Ledger.state.fishMarket.bait[run.bait],ground:sailQA.fishingGroundAt(end).id,
      log:JSON.stringify(sailQA.FogVoyage.book.last)};
  },route);
  // Both runs stay in Cloud Mirror, the home sea (#732): the inner one on the reef edge.
  const water=route==='inner'?'coast':'cloud-mirror';
  assert.equal(scene.ground,water);
  await page.locator('#chart .panel-close').click();
  await action('follow');
  await page.waitForFunction(()=>sailQA.FogVoyage.live?.stage==='lead' && !sailQA.FogVoyage.busy);
  await page.locator('#fog-glance').click();
  await snap('船主带路');
  await page.locator('#fog-glance').click();

  // Stop to fish rather than following: take in the sail, then put out a line.
  // She should wait even if the chart is closed.
  await page.keyboard.down('s');
  await page.evaluate(()=>{for (let i=0;i<200 && sailQA.Boat.area>0;i++) sailQA.step(.05,0);});
  await page.keyboard.up('s');
  await page.keyboard.press('f');
  const stopped=await page.evaluate(()=>{
    for (let i=0;i<3600 && !sailQA.FogVoyage.live.crew.hoveTo;i++) sailQA.step(.05,0);
    const crew=sailQA.FogVoyage.live.crew;
    for (let i=0;i<180;i++) sailQA.step(.05,0);
    const before={x:crew.x,z:crew.z};
    for (let i=0;i<140;i++) sailQA.step(.05,0);
    return {waiting:crew.hoveTo,moved:Math.hypot(crew.x-before.x,crew.z-before.z),gap:sailQA.FogVoyage.range(crew)};
  });
  // A furled boat still drifts; she lies to until it closes within 39 m.
  assert.ok(stopped.waiting && stopped.moved<.02 && stopped.gap>39,JSON.stringify(stopped));
  await page.keyboard.press('f'); await page.evaluate(()=>sailQA.FogVoyage.hud());
  await action('regroup');
  assert.equal(await page.evaluate(()=>sailQA.Chart.target?.id),'crew-regroup');
  await page.locator('#chart .panel-close').click();
  await page.keyboard.press('k'); await action('rest');
  await page.waitForFunction(()=>sailQA.FogVoyage.live?.rest && !sailQA.FogVoyage.busy);
  const saved=await page.evaluate(()=>({...sailQA.FogVoyage.live.crew}));
  await page.reload(); await ready();
  await page.keyboard.press('k'); await action('resume');
  await page.waitForFunction(()=>sailQA.FogVoyage.live?.stage==='lead' && !sailQA.FogVoyage.busy);
  assert.deepEqual(await page.evaluate(()=>sailQA.FogVoyage.live.crew),saved);
  await action('regroup');
  await page.evaluate(()=>{sailQA.step(.02); sailQA.UI.t=0; sailQA.UI.update(.12,sailQA.Weather.cur); sailQA.PassagePilot.sync();});
  const pilot=page.locator('#passage-start');
  if (await pilot.isEnabled()) {
    await pilot.click();
    await page.evaluate(()=>{for(let i=0;i<5200 && sailQA.PassagePilot.target;i++) sailQA.step(.05,0);});
  } else {
    // A berth can be deep enough for this sloop but too narrow for the pilot to turn.
    const shallowDeparture=await page.evaluate(()=>{
      const x=sailQA.Weather.absX(), z=sailQA.Weather.absZ();
      return sailQA.Chart.pilotage().mode==='blocked' && !sailQA.Globe.clearLeg(x,z,x,z);
    });
    assert.ok(shallowDeparture,'the pilot should start from navigable water');
    await page.locator('#chart .panel-close').click();
  }
  let outcome;
  for (let batch=0;batch<20;batch++) {
    outcome=await page.evaluate(()=>{
      let board=sailQA.angWrap(sailQA.Boat.heading-Math.atan2(-sailQA.Boat.tw[0],-sailQA.Boat.tw[1]))<0?-1:1;
      const t=sailQA.FogVoyage.live, crew=t.crew, end=sailQA.FogWater.fishingRuns[t.route].course.length;
      let ground=false;
      for(let i=0;i<500;i++) {
        const gap=sailQA.FogVoyage.range(crew);
        if(crew.leg===end && gap<24) break;
        // Head for her when she lies off the wind; when she is up to windward, beat:
        // close-hauled on one board until she is well over the other bow, then tack.
        const {Boat,angWrap}=sailQA, eye=Math.atan2(-Boat.tw[0],-Boat.tw[1]);
        let want=-sailQA.courseTo(crew).bearing*sailQA.radiansPerDegree;
        const off=angWrap(want-eye);
        if (Math.abs(off)<.99) {
          board=-board*off>.45 ? -board : board;
          want=eye+board*.99;
        }
        let e=angWrap(want-Boat.heading)-1.8*Boat.yawRate;
        if (Boat.u-Boat.waterFlow[5]<0) e=-e;
        for (const [key,pressed] of [['KeyA',e>.055],['KeyD',e<-.055],['KeyW',sailQA.Boat.area<.9 && gap>25],['KeyS',sailQA.Boat.area>.32 && gap<18]]) {
          if (!!sailQA.Keys[key]!==pressed) dispatchEvent(new KeyboardEvent(pressed?'keydown':'keyup',{code:key,key:key[3].toLowerCase()}));
        }
        sailQA.step(.05,0); ground ||= sailQA.Boat.ground>0;
      }
      sailQA.FogVoyage.hud(); sailQA.render();
      return {ground,gap:Math.round(sailQA.FogVoyage.range(crew)),leg:crew.leg,end,hove:crew.hoveTo};
    });
    assert.ok(!outcome.ground,'Ran aground '+JSON.stringify(outcome));
    if(outcome.leg===outcome.end && outcome.gap<=24) break;
  }
  assert.ok(outcome.leg===outcome.end && outcome.gap<=24,'Never met guide '+JSON.stringify(outcome));
  await page.evaluate(()=>{sailQA.resetInput(); sailQA.UI.t=0; sailQA.UI.update(.12,sailQA.Weather.cur);});
  if (route==='outer') assert.ok(await page.evaluate(()=>{
    const toast=sailQA.byId('toast').getBoundingClientRect(), card=sailQA.byId('fog-watch').getBoundingClientRect();
    return toast.top>=card.bottom || toast.bottom<=card.top;
  }),'mobile notices must clear the crew dialogue');
  await snap('认下钓位');
  await action(route==='inner'?'takebait':'fishhere');
  await page.waitForFunction(()=>!sailQA.FogVoyage.live && !sailQA.FogVoyage.busy);
  const received=await page.evaluate(bait=>({stock:sailQA.Ledger.state.fishMarket.bait[bait],phase:sailQA.Fishing.phase,bait:sailQA.Fishing.baitId,
    archived:JSON.stringify(sailQA.FogVoyage.book.last),ground:sailQA.Fishing.location().id}),scene.bait);
  assert.equal(received.stock,scene.stock+3);
  assert.equal(received.archived,scene.log);
  if(route==='outer') {
    assert.deepEqual([received.phase,received.bait,received.ground],['ready',scene.bait,water]);
    // The diagnostic build's test buoy lies on this water; read past its note as a player would.
    const story=page.locator('#story-dialogue:popover-open #story-skip');
    while (await page.waitForFunction(()=>sailQA.StoryRunner.idle || !!document.querySelector('#story-dialogue:popover-open'))
      && await story.isVisible()) await story.click();
    await page.locator('#fish-action').click();
    await page.waitForFunction(()=>sailQA.Fishing.phase==='cast' && !sailQA.Fishing.pendingCast);
    assert.equal(await page.evaluate(bait=>sailQA.Ledger.state.fishMarket.bait[bait],scene.bait),scene.stock+2);
  }
  await page.reload(); await ready();
  await page.keyboard.press('k'); await action('fishnote-'+route);
  assert.equal(await page.evaluate(()=>sailQA.Chart.target.name),scene.name);
  assert.ok(await page.evaluate(()=>sailQA.Chart.hits.some(hit=>hit.I===sailQA.Chart.target)),'the fishing ground is a selectable coastal chart mark');
  await page.locator('#chart .panel-close').click(); await page.locator('#port-office .panel-close').click();
  return {ground:scene.ground,waitingGap:Math.round(stopped.gap),arrivalGap:outcome.gap};
};
