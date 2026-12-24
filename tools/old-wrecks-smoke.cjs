/* A boat lost without insurance lies where she sank (#233). Another boat finds the wreck, takes the
   name board, a crate and the money chest off it once each, and her accounts stay in the yard. */
'use strict';
const assert=require('node:assert/strict');
const {qaGameURL}=require('./qa-build.cjs');
const {runBrowserSmoke}=require('./browser.cjs');
const {waitForGameControls}=require('./game-ready.cjs');

const cast=async page=>{
  await waitForGameControls(page);
  await page.evaluate(()=>sailQA.Ledger.ready.then(()=>true));
  await page.locator('#launch').click();
  await page.waitForFunction(()=>sailQA.underway);
  await page.evaluate(()=>{
    const {Boat,FLEET,Globe,M4,OldWrecks,SeaRisk,Waves,step,wreckPlan}=sailQA;
    SeaRisk.encounter=()=>null;
    // Lay the boat on the port side of a thing on the wreck, a given distance off, heading as she does.
    window.lieOff=(find,gap,speed=0)=>{
      const wreck=sailQA.Ledger.state.navigation.wrecks[0], ship=FLEET.find(item=>item.id===wreck.ship), pose=OldWrecks.pose(wreck);
      const [x,,z]=M4.xform(pose,wreckPlan(ship).loot[find]), yaw=Math.atan2(pose[8],pose[10]), off=gap+.5*Boat.ship.beam;
      Object.assign(Waves,{originX:Waves.originX,originZ:Waves.originZ});
      Object.assign(Boat,{x:Globe.dx(x)-off*Math.cos(yaw),z:z+off*Math.sin(yaw),heading:yaw,u:speed,v:0,area:0});
      OldWrecks.watch(true);
      const button=document.getElementById('old-wreck');
      return {hidden:button.hidden,disabled:button.disabled,words:button.textContent};
    };
    window.drift=seconds=>{for(let i=0;i<seconds*30;i++){Boat.area=0;step(1/30,0);}};
  });
};
const account=page=>page.evaluate(()=>{
  const {coins,navigation,provisions,shipyard}=sailQA.Ledger.state;
  return {coins,wrecks:structuredClone(navigation.wrecks),kits:provisions.repairKit,notes:(shipyard.sloop?.history?.notes || []).map(note=>note.kind)};
});

runBrowserSmoke(async browser=>{
  const page=await browser.newPage({viewport:{width:900,height:700}}), errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto(qaGameURL(process.argv[2])+'?test&seed=132');
  await cast(page);

  // The junk goes down uninsured, a named boat with a day's sailing behind her.
  await page.evaluate(async()=>{
    const {Ledger,Shipyard,ShipHistory,VoyageSurvival}=sailQA;
    await VoyageSurvival.relocate({ship:'junk'});
    drift(8);
    await Ledger.change(draft=>{
      draft.shipyard.junk={...Shipyard.fit('junk',draft.shipyard),name:'远雁'};
      Object.assign(ShipHistory.of(draft,'junk'),{metres:5556,deliveries:2});
      ShipHistory.note(draft,'junk','torn');
    });
    VoyageSurvival.lose('salvageCapsized'); await VoyageSurvival.settle();
    await VoyageSurvival.returnToPort();
  });
  const lost=(await account(page)).wrecks;
  assert.equal(lost.length,1);
  assert.deepEqual([lost[0].name,lost[0].salvaged,lost[0].day,lost[0].history.deliveries],['远雁',[],1,2],'沉船留在原处，旧账一并留下');

  // Back in the egret, to the water she sank in.
  await page.locator('#launch').click();
  await page.waitForFunction(()=>sailQA.underway);
  await page.evaluate(()=>{
    const {Boat,Ledger,Waves}=sailQA, [wreck]=Ledger.state.navigation.wrecks;
    Object.assign(Waves,{originX:wreck.x,originZ:wreck.z-90}); Object.assign(Boat,{x:0,z:0,u:0,v:0});
    drift(1);
  });
  const far=await page.evaluate(()=>{sailQA.OldWrecks.watch(true);const b=document.getElementById('old-wreck');return [b.hidden,b.disabled,b.textContent];});
  assert.deepEqual(far,[false,true,'前面是远雁的残骸']);
  assert.match((await page.evaluate(()=>lieOff('crate',12))).words,/靠过去/,'够不着时说明怎么靠');
  const quick=await page.evaluate(()=>lieOff('crate',2,3));
  assert.ok(quick.disabled && quick.words.includes('减速'),'太快时不能下钩');

  const before=await account(page);
  // Alongside a find, press once. The hook takes whichever lies nearest.
  const take=async find=>{
    const held=(await account(page)).wrecks[0].salvaged;
    await page.evaluate(find=>lieOff(find,2),find);
    await page.locator('#old-wreck').click();
    await page.waitForFunction(count=>sailQA.Ledger.state.navigation.wrecks[0].salvaged.length>count,held.length);
    const {salvaged}=(await account(page)).wrecks[0];
    // The same press again finds nothing to take.
    await page.evaluate(([id,find])=>sailQA.OldWrecks.salvage(id,find),[lost[0].id,salvaged.at(-1)]);
    assert.deepEqual((await account(page)).wrecks[0].salvaged,salvaged);
  };
  await take('crate'); await take('purse');
  const half=await account(page);
  assert.equal(half.kits,before.kits+1); assert.ok(half.coins>=before.coins+12 && half.coins<=before.coins+90,'钱箱只有一点钱');
  await page.reload(); await cast(page);
  assert.deepEqual((await account(page)).wrecks[0].salvaged.toSorted(),['crate','purse'],'刷新后不能再捞同一件');
  await page.evaluate(()=>{
    const {Boat,Ledger,Waves}=sailQA, [wreck]=Ledger.state.navigation.wrecks;
    Object.assign(Waves,{originX:wreck.x,originZ:wreck.z-30}); Object.assign(Boat,{x:0,z:0,u:0,v:0});
  });
  await take('board');
  const done=await account(page);
  assert.equal(done.coins,half.coins); assert.equal(done.kits,half.kits);
  assert.equal(done.notes.at(-1),'relic','捞东西的船也记一笔');
  assert.ok(await page.evaluate(()=>{sailQA.OldWrecks.watch(true);return document.getElementById('old-wreck').hidden;}),'捞空以后不再提示');

  // Two tabs reach for the same chest: one of them gets it.
  const race=await page.evaluate(async()=>{
    const {Ledger,OldWrecks}=sailQA;
    await Ledger.change(draft=>{draft.navigation.wrecks[0].salvaged=['board','crate'];});
    lieOff('purse',2);
    const coins=Ledger.state.coins, twin=Object.create(OldWrecks); twin.busy=false;
    await Promise.all([OldWrecks.salvage(Ledger.state.navigation.wrecks[0].id,'purse'),twin.salvage(Ledger.state.navigation.wrecks[0].id,'purse')]);
    return Ledger.state.coins-coins;
  });
  assert.equal(race,half.coins-before.coins,'同时伸手也只入账一次');

  // In a four-metre sea her keel stays under from end to end, on the crests and in the troughs.
  const bare=await page.evaluate(()=>{
    const {FLEET,Ledger,M4,OVR,OldWrecks,Waves,Weather}=sailQA, [wreck]=Ledger.state.navigation.wrecks, ship=FLEET.find(item=>item.id===wreck.ship);
    // Out over deep water, clear of the shelf she sank on.
    const at=sailQA.SeaRegions.places.find(place=>place.id==='squall-passage'), afloat={...wreck,x:at.x,z:at.z};
    Object.assign(Waves,{originX:at.x,originZ:at.z}); Object.assign(sailQA.Boat,{x:0,z:0,u:0,v:0});
    Weather.init(OVR.find(({labelKey})=>labelKey==='freeWeatherModerateRain')); Weather.paused=true; Waves.settled=false;
    let highest=-Infinity;
    for(let i=0;i<120;i++){
      drift(.25);
      const pose=OldWrecks.pose(afloat);
      for(const along of [-.4,0,.4]){
        const [x,y,z]=M4.xform(pose,[0,-.35*ship.depth,along*ship.length]);
        highest=Math.max(highest,y-Waves.height(x,z));
      }
    }
    return {highest,sea:Waves.Hs};
  });
  assert.ok(bare.sea>3,'浪要够大');
  assert.ok(bare.highest<0,`残骸在浪里悬空 ${bare.highest.toFixed(2)} 米`);

  await page.reload(); await waitForGameControls(page);
  await page.evaluate(()=>sailQA.Ledger.ready.then(()=>sailQA.UI.togglePanel('port-office')));
  await page.locator('button[data-office="shipyard"]').click();
  const book=page.locator('.yard-ledger').nth(1);
  await book.locator('summary').click();
  assert.match(await book.innerText(),/没回来的船[\s\S]*远雁[\s\S]*第1日沉在[\s\S]*一共走了 3\.0 海里[\s\S]*平安交过 2 趟货[\s\S]*名牌捞了回来/,'沉船的旧账留在工坊');
  assert.deepEqual(errors,[]);
  console.log('通过 5 项，失败 0 项：沉船留账、靠近减速才能捞、三件各一次入账、大浪里不悬空、工坊留念。');
});
