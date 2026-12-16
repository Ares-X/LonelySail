import assert from 'node:assert/strict';
import {test} from 'node:test';
import {ancientLighthouses,fogChartless,genericFishingGrounds,lighthouseMark,northernFog,placePoint,places,towerFlash,weatherRiskOverlays,worldDatum} from '../src/world/layout.js';
import {fishingSpecies} from '../src/fishing/species.js';
import {
  DEPARTURE,Globe,HARBOURS,SeaRegions,chartLeg,chartedLandmarks,homeBayBerth,homeBayShore,
  nearSeaBounds,distantSeaBounds,nearSeaWeights,distantSeaWeights,pineLandingWater,sleeperBank,templeSite
} from '../src/world/geography.js';

test('authored place ids are unique and all offsets resolve without a cycle',()=>{
  const byId=new Map(places.map(place=>[place.id,place]));
  assert.equal(byId.size,places.length);
  for (const place of places) {
    assert.match(place.id,/^[a-z][a-z0-9-]*$/);
    assert.equal(place.offsetM.length,2,place.id);
    assert.ok(place.offsetM.every(Number.isFinite),place.id);
    const seen=new Set([place.id]);
    for (let next=place.anchorId;next;next=byId.get(next).anchorId) {
      assert.ok(byId.has(next),`${place.id}: missing ${next}`);
      assert.ok(!seen.has(next),`${place.id}: cycle at ${next}`);
      seen.add(next);
    }
    const {x,z}=placePoint(place.id);
    assert.ok(Number.isFinite(x) && Number.isFinite(z),place.id);
  }
});

test('published port, landmark and chart-mark coordinates do not move',()=>{
  const home={x:-275712,z:54016}, cape={x:-277804,z:55202};
  assert.deepEqual(worldDatum,{...home,width:76800,pole:19200,north:36000});
  assert.deepEqual(DEPARTURE,home);
  assert.deepEqual(HARBOURS.map(({id,x,z})=>[id,{x,z}]),[['home',home],['cape',cape]]);
  const byId=new Map(chartedLandmarks.map(landmark=>[landmark.id,landmark]));
  const point=({x,z})=>({x,z});
  assert.deepEqual(point(byId.get('charted-lighthouse')),{x:-277892,z:55276});
  assert.deepEqual(point(byId.get('charted-arch')),{x:-277364,z:55648});
  assert.deepEqual(point(templeSite),{x:-277642,z:57756});
  assert.deepEqual(homeBayShore,{x:-277424,z:60336});
  assert.deepEqual(point(homeBayBerth),{x:-277448,z:60330});
  assert.deepEqual(pineLandingWater,{x:-275107.4,z:53682.6});
  assert.equal(Globe.dx(38400),-38400);
  assert.equal(Globe.dx(-38400),-38400);
  assert.equal(Globe.latitude(54016+9600),.5);
});


test('the old beacon and seven tower approaches are chartable by distinct lamp groups',()=>{
  assert.deepEqual(ancientLighthouses.map(tower=>tower.sea).sort(),SeaRegions.places.map(sea=>sea.id).sort());
  const [cape,...towers]=ancientLighthouses;
  assert.deepEqual([cape.owner,cape.period,cape.state],['charted-lighthouse',12,'legacy']);
  assert.deepEqual(towers.filter(tower=>tower.state!=='lit').map(tower=>[tower.sea,tower.state]),
    [['squall-passage','ruin'],['polar-drift','unlit']]);
  assert.equal(new Set(towers.map(tower=>tower.signal)).size,towers.length);
  const cadences=new Set();
  for(const tower of towers){
    const chart=lighthouseMark(tower), sea=SeaRegions.at(chart.x,chart.z);
    assert.equal(sea.id,tower.sea,tower.sea);
    assert.equal(fogChartless(chart.z),false,tower.sea);
    assert.match(chart.description,new RegExp(tower.period+' 秒'));
    assert.equal(chart.kind,'sounding');
    assert.ok(chartLeg(tower.x,tower.z,chart.x,chart.z).range>100);
    assert.equal(towerFlash(tower,.3),tower.state==='lit' ? 1 : 0,tower.sea);
    assert.equal(towerFlash(tower,tower.period-.3),0,tower.sea);
    const pulses=Array.from({length:tower.period*20},(_,i)=>towerFlash(tower,(i+.5)/20)>.5 ? '1' : '0').join('');
    assert.equal((pulses.match(/1+/g) || []).length,tower.state==='lit' ? tower.signal.length : 0,tower.sea);
    if(tower.state==='lit') cadences.add(pulses);
  }
  assert.equal(cadences.size,towers.filter(tower=>tower.state==='lit').length);
});

test('the southern datum stays fixed while the story routes open west, east and north',()=>{
  assert.deepEqual([Globe.zMin,Globe.zMax,Globe.zSpan],[34816,90016,55200]);
  assert.equal(Globe.matchesWorldPlate(2560,1280),false,'the previous relief must be drawn from source');
  assert.equal(Globe.matchesWorldPlate(0,0),false,'the image is not loaded');
  assert.equal(Globe.matchesWorldPlate(2560,1840),true);
  assert.equal(Globe.inCommunityV1(73216),true,'the original online boundary is unchanged');
  assert.equal(Globe.inCommunityV1(73217),false,'new local chart waters are not public v1');
  assert.equal(Globe.inCommunityV1(73200,16),true);
  assert.equal(Globe.inCommunityV1(73201,16),false,'older clients require a clear corridor around a meeting');
  for (const [id,min,max,side] of [
    ['charted-devil-reef',15_000,20_000,'west'],
    ['verdant-atoll',15_000,20_000,'east'],
    ['polar-drift',28_000,32_000,'north'],
  ]) {
    const p=placePoint(id), {range,bearing}=chartLeg(DEPARTURE.x,DEPARTURE.z,p.x,p.z);
    assert.ok(p.z>Globe.zMin && p.z<Globe.zMax,id);
    assert.ok(range>=min && range<=max,id);
    assert.ok(side==='west'?bearing>270:side==='east'?bearing<90:bearing<=20 || bearing>=340,id);
  }
});

test('the uncharted fog covers the relocated reef and encounter, not the two ports or northern approach',()=>{
  const {south,north,fade}=northernFog;
  assert.equal((south+north)/2-DEPARTURE.z,22_000);
  assert.ok(south-fade>Math.max(...HARBOURS.map(port=>port.z))+18_000);
  assert.ok(north+fade<placePoint('polar-drift').z);
  assert.deepEqual([south-1,south,north,north+1].map(fogChartless),[false,true,true,false]);
  const reef=placePoint('charted-rlyeh');
  assert.deepEqual(reef,{x:-276902,z:76016});
  assert.deepEqual([Globe.dx(sleeperBank.x-reef.x),sleeperBank.z-reef.z],[-155,-190]);
  assert.ok(fogChartless(reef.z) && fogChartless(sleeperBank.z));
  assert.ok(HARBOURS.every(port=>!fogChartless(port.z)));
});

test('moving a chart anchor moves only its dependants, not the world datum',()=>{
  const lighthouse=places.find(place=>place.id==='charted-lighthouse');
  const home=places.find(place=>place.id==='home');
  const before=new Map(places.map(({id})=>[id,placePoint(id)]));
  const lighthouseOffset=lighthouse.offsetM, homeOffset=home.offsetM;
  try {
    lighthouse.offsetM=[lighthouseOffset[0]+13,lighthouseOffset[1]-7];
    home.offsetM=[homeOffset[0]-9,homeOffset[1]+5];
    const capeFamily=new Set(['charted-lighthouse','cape','charted-arch','sunken-temple']);
    for (const {id} of places) {
      const p=before.get(id);
      const [dx,dz]=capeFamily.has(id)?[13,-7]:id==='home'||id==='charted-setsail'?[-9,5]:[0,0];
      assert.deepEqual(placePoint(id),{x:p.x+dx,z:p.z+dz},id);
    }
    assert.deepEqual(worldDatum,{x:-275712,z:54016,width:76800,pole:19200,north:36000});
    assert.equal(Globe.latitude(54016),0);
  } finally {
    lighthouse.offsetM=lighthouseOffset;
    home.offsetM=homeOffset;
  }
});

test('the eight sea ids still feed the original near and distant uniform slots',()=>{
  assert.deepEqual(SeaRegions.places.map(({id})=>id),
    ['cloud-mirror','rose-swell','star-tide','flying-fish','lantern-gyre','squall-passage','verdant-atoll','polar-drift']);
  const {x,z}=placePoint('cloud-mirror');
  assert.equal(SeaRegions.at(x,z).id,'cloud-mirror');
  assert.deepEqual(SeaRegions.sample(x,z),new Float32Array([1,0,0,0,0,0,0,0]));
  assert.deepEqual(SeaRegions.sample(x+Globe.width,z),new Float32Array([1,0,0,0,0,0,0,0]));
  assert.equal(nearSeaWeights.length,4);
  assert.equal(distantSeaWeights.length,4);
  assert.equal(nearSeaWeights.buffer,SeaRegions.weights.buffer);
  assert.equal(distantSeaWeights.buffer,SeaRegions.weights.buffer);
  assert.equal(distantSeaWeights.byteOffset,16);
  assert.equal(nearSeaBounds.length,16);
  assert.equal(distantSeaBounds.length,16);
  assert.equal(distantSeaBounds.byteOffset,64);
});

test('weather risk masks and sea fronts keep their authored seed order',()=>{
  const seas=places.filter(place=>place.kind==='sea');
  assert.deepEqual(weatherRiskOverlays.map(({id,level,stormSeed})=>[id,level,stormSeed]),[
    ['inner-harbour',1,1],['mirror-lee',1,2],['glass-lee',1,3],['abyss',4,4],['ink-channel',3,5]
  ]);
  assert.deepEqual(seas.map(({climate:{risk}})=>[risk.level,risk.stormSeed]),
    [[2,6],[2,7],[2,8],[2,9],[2,10],[3,11],[2,12],[3,13]]);
});

test('every named sea owns its fishing catalogue without changing the reef or presentation order',()=>{
  const seas=places.filter(place=>place.kind==='sea');
  const byGround=[...Object.entries(genericFishingGrounds),...seas.map(({id,ecology})=>[id,ecology])];
  assert.deepEqual(Object.keys(genericFishingGrounds),['coast','offshore']);
  assert.equal(seas.length,8);
  const fishIds=new Set(fishingSpecies.map(fish=>fish.id));
  for (const [id,ecology] of byGround) {
    assert.ok(ecology?.hint?.length,id);
    for (const group of [ecology.forage,ecology.hunters]) {
      assert.ok(group.length && group.every(fish=>fishIds.has(fish)),id);
    }
  }
  const reefs=byGround.filter(([,e])=>e.reefEdge).map(([id,{reefEdge}])=>
    [id,reefEdge.groundId,reefEdge.maxShoreDistanceMExclusive]);
  assert.deepEqual(reefs,[['offshore','coast',170],['cloud-mirror','coast',170]]);
  assert.deepEqual(seas.filter(sea=>sea.ecology.guideLast).map(sea=>sea.id),['flying-fish']);
  assert.equal(genericFishingGrounds.coast.berth,'cape');
  assert.equal(genericFishingGrounds.offshore.berth,'tide-line');
});


test('the glacier approach follows the ice tongue, not the departure quay',async()=>{
  const {chartedWorldLand}=await import('../src/world/geography.js');
  const outlet=chartedWorldLand.find(i=>i.id==='charted-twin-ridge-glacier');
  const {sceneCatalog,sceneOrigin}=await import('../src/world/vantage-scenes.js');
  const approach=sceneCatalog.find(s=>s.id==='glacier-approach');
  const origin=sceneOrigin(approach);
  assert.deepEqual(origin,{x:-280539,z:83606});
  const {x,z}=outlet, home={...DEPARTURE};
  try {
    DEPARTURE.x+=13; DEPARTURE.z-=7;
    assert.deepEqual(sceneOrigin(approach),origin);
    Object.assign(DEPARTURE,home);
    outlet.x-=19; outlet.z+=31;
    assert.deepEqual(sceneOrigin(approach),{x:origin.x-19,z:origin.z+31});
  } finally {
    Object.assign(DEPARTURE,home);
    Object.assign(outlet,{x,z});
  }
});

test('coastal voyage points follow their real anchors without moving other sites',async()=>{
  const homeBay=places.find(place=>place.id==='home-bay-shore');
  const habitat=places.find(place=>place.id==='turtle-habitat');
  const originalOffsets=[homeBay.offsetM,habitat.offsetM];
  const original=await import('../src/world/vantage-scenes.js');
  const scene=(catalog,id)=>catalog.sceneOrigin(catalog.sceneCatalog.find(p=>p.id===id));
  const lagoon=scene(original,'glass-lagoon'), turtle=scene(original,'turtle-reef'), camp=scene(original,'pine-camp');
  assert.deepEqual(lagoon,{x:-277418,z:60319});
  assert.deepEqual(turtle,{x:-291937,z:61811});
  try {
    homeBay.offsetM=homeBay.offsetM.map((m,i)=>m+[17,-8][i]);
    habitat.offsetM=habitat.offsetM.map((m,i)=>m+[-12,21][i]);
    const moved=await import('../src/world/vantage-scenes.js?shifted-coastal-anchors');
    assert.deepEqual(scene(moved,'glass-lagoon'),{x:lagoon.x+17,z:lagoon.z-8});
    assert.deepEqual(scene(moved,'turtle-reef'),{x:turtle.x-12,z:turtle.z+21});
    assert.deepEqual(scene(moved,'pine-camp'),camp);
    assert.deepEqual(DEPARTURE,{x:-275712,z:54016});
  } finally { [homeBay.offsetM,habitat.offsetM]=originalOffsets; }
});

test('lost mailboats search near their own sea without moving another route',async()=>{
  const routes=[
    ['mirror','cloud-mirror',-276532,54476],
    ['squall','squall-passage',-266112,65416]
  ];
  const {MailboatWater}=await import('../src/vessels/mailboat.js');
  const sites=routes.map(([route,,x,z])=>{
    const site=MailboatWater.site(route);
    assert.deepEqual([site.id,site.x,site.z,site.R,site.radius],['mail-search-'+route,x,z,8,22]);
    return site;
  });
  const hulls=routes.map(([route])=>MailboatWater.spawn(route,42));
  assert.equal(MailboatWater.site('absent'),undefined);
  assert.throws(()=>MailboatWater.spawn('absent',42),TypeError);
  for (const [changed,[route,anchor]] of routes.entries()) {
    const sea=places.find(place=>place.id===anchor);
    const original=sea.offsetM, delta=changed===0?[19,-8]:[-27,11];
    try {
      sea.offsetM=original.map((n,i)=>n+delta[i]);
      const {MailboatWater:moved}=await import('../src/vessels/mailboat.js?shifted-'+route);
      for (const [i,[id]] of routes.entries()) {
        const [dx,dz]=i===changed?delta:[0,0];
        const {x,z,...mark}=sites[i], h=hulls[i];
        assert.deepEqual(moved.site(id),{...mark,x:x+dx,z:z+dz});
        assert.deepEqual(moved.spawn(id,42),{...h,x:h.x+dx,z:h.z+dz,anchorX:h.anchorX+dx,anchorZ:h.anchorZ+dz});
      }
      assert.deepEqual(placePoint('home'),DEPARTURE);
    } finally { sea.offsetM=original; }
  }
});
