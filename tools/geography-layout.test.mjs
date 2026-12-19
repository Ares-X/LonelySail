import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFile} from 'node:fs/promises';
import {compileFunction} from 'node:vm';
import {transform} from 'esbuild';
import {fishingGroundHints,fogChartless,genericFishingGrounds,homeIslandSurvey,northernFog,placePoint,places,weatherRiskOverlays,worldDatum,worldLandGroups} from '../src/world/layout.js';
import {fishingSpecies} from '../src/fishing/species.js';
import {southernFishingGrounds} from '../src/fishing/southern-grounds.js';
import {seaClimateAt,seasonPhaseAt} from '../src/world/climate.js';
import {communityV1} from '../src/community/world-v1.js';
import {
  DEPARTURE,Globe,HARBOURS,SeaRegions,chartLeg,chartedLandmarks,chartedWorldLand,homeBayBerth,homeBayShore,
  nearSeaBounds,distantSeaBounds,nearSeaWeights,distantSeaWeights,pineLandingWater,sleeperBank,templeSite
} from '../src/world/geography.js';
import { t, setLanguage } from '../src/i18n/language.js';
import {worldWords,chartedPlaceName,chartedPlaceNote} from '../src/i18n/world-places.js';
import {journalChoice} from '../src/i18n/fishing-journal.js';

test('built-in chart land and open water have English labels without replacing aliases or moving points',()=>{
  const english={
    'west-fells':'Copperfell Mainland','north-reach':'Whiteridge Mainland','red-coast':'Redbay Mainland',
    'east-cape':'Thousand Capes','south-land':'Southreach Mainland','basalt-chain':'Crescent Isles',
    'wind-chain':'Windward Isles','verdant-grove':'Jadefloat Islands','north-ice':'Northcrown Ice Sheet',
    'south-ice':'Southcrown Ice Sheet','twin-ridge-glacier':'Twin Ridge Glacier'
  };
  const chinese={
    'west-fells':'沉铜大陆','north-reach':'白脊大陆','red-coast':'赤湾大陆','east-cape':'千岬大陆',
    'south-land':'南境大陆','basalt-chain':'弦月列岛','wind-chain':'听风群岛','verdant-grove':'浮翠林岛',
    'north-ice':'北冕冰原','south-ice':'南冠极陆','twin-ridge-glacier':'双脊冰川'
  };
  const labelled=chartedWorldLand.filter(p=>p.labelLand);
  assert.deepEqual(new Set(labelled.map(p=>p.landGroup)),new Set(Object.keys(english)));
  for (const land of labelled) {
    const fix=[land.id,land.x,land.z,land.name,land.description];
    assert.equal(chartedPlaceName(land,'en'),english[land.landGroup]);
    assert.equal(chartedPlaceName(land,'zh'),chinese[land.landGroup]);
    const note=chartedPlaceNote(land,'en');
    assert.ok(note,land.id);
    assert.doesNotMatch(note,/\p{Script=Han}/u);
    assert.equal(chartedPlaceName({...land,name:'自己的山'},'en'),'自己的山');
    assert.deepEqual([land.id,land.x,land.z,land.name,land.description],fix);
  }
  assert.equal(chartedPlaceName({id:'open-water',name:'公海'},'en'),'Open sea');
  for (const [id,en,zh] of [
    ['inner-harbour','Inner Bay','两港内湾'],['mirror-lee','Cloudmirror Lee','云镜海背风区'],
    ['glass-lee','Glass Lagoon','白沙浅湾'],['abyss',"Fog off R'lyeh",'拉莱耶雾海']
  ]) {
    const area=weatherRiskOverlays.find(p=>p.id===id);
    assert.equal(chartedPlaceName(area,'en'),en);
    assert.equal(chartedPlaceName(area,'zh'),zh);
  }
});

test('the southern chart, scene and fish-book names omit editorial status without changing the stored originals',async()=>{
  const {sceneCatalog}=await import('../src/world/vantage-scenes.js');
  for (const [id,zh,en] of [
    ['south-coral','南珊瑚海','South Coral Sea'],
    ['copper-current','铜岸寒流','Copper Coast Current'],
    ['roaring-westerlies','咆哮西风带','Roaring Westerlies'],
    ['south-polar-drift','南冠浮冰海','Southcrown Ice Sea']
  ]) {
    const sea=SeaRegions.places.find(place=>place.id===id);
    assert.equal(sea.name,zh+'（暂名）');
    assert.equal(chartedPlaceName(sea,'zh'),zh);
    assert.equal(chartedPlaceName(sea,'en'),en);
    assert.equal(sceneCatalog.find(scene=>scene.id===id).title,zh);
    assert.equal(journalChoice('ground',id,sea.name,'zh'),zh);
    assert.equal(journalChoice('ground',id,sea.name,'en'),en);
  }
});

test('published chart places and marked waters have English name and pilot notes for their original point',async()=>{
  const {sceneCatalog}=await import('../src/world/vantage-scenes.js');
  const marks=sceneCatalog.filter(scene=>scene.waterMark)
    .map(scene=>({...scene.waterMark,id:scene.id,voyageId:scene.id,kind:'sounding'}));
  const places=[...HARBOURS,...SeaRegions.places,...chartedLandmarks,homeBayBerth,templeSite,...marks];
  for (const chartPlace of places) {
    const xy=[chartPlace.x,chartPlace.z];
    const name=chartedPlaceName(chartPlace,'en'), note=chartedPlaceNote(chartPlace,'en');
    assert.ok(name && note,chartPlace.id);
    assert.doesNotMatch(name+' '+note,/\p{Script=Han}|working name/iu,chartPlace.id);
    assert.deepEqual([chartPlace.x,chartPlace.z],xy,chartPlace.id);
  }
});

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

test('Cape weather surveys and stored observations stay with the named strait',async()=>{
  const {weatherSurveyBook:before}=await import('../src/harbour/contract-books.js');
  const anchor=placePoint('squall-passage');
  const [channel,south]=before.sites;
  assert.deepEqual([channel.id,channel.x,channel.z,channel.radius],['channel-station',-257512,61866,240]);
  assert.deepEqual([south.id,south.x,south.z,south.radius],['south-station',-257112,58316,240]);
  assert.deepEqual([channel.x-anchor.x,channel.z-anchor.z,south.x-anchor.x,south.z-anchor.z],[2700,-850,3100,-4400]);
  assert.deepEqual([before.portId,before.pay],['cape',260]);

  const order=SeaRegions.places;
  SeaRegions.places=[...order.slice(1),order[0]];
  try {
    const {weatherSurveyBook:reordered}=await import('../src/harbour/contract-books.js?reordered-survey');
    assert.deepEqual(reordered.sites,before.sites);
    for (const site of reordered.sites) {
      const id=before.id+'/'+ '1'.repeat(32);
      const reading={id:id+'/reading',site:site.id,x:site.x+240,z:site.z,
        hour:10,time:60,wind:7,from:90,waves:1,rain:0,fog:.1};
      for (const gross of [150,260]) {
        const receipt={id,port:'cape',gross,net:gross,reading};
        const book={...reordered.fresh(),receipt};
        assert.doesNotThrow(()=>reordered.validate(book));
        assert.throws(()=>reordered.validate({...book,receipt:{...receipt,reading:{...reading,x:reading.x+1}}}),/外海测候簿记录无效/);
      }
    }
  } finally {
    SeaRegions.places=order;
  }
});

test('published port, landmark and chart-mark coordinates do not move',()=>{
  const home={x:-275712,z:54016}, cape={x:-277804,z:55202};
  assert.deepEqual(worldDatum,{...home,width:67200,south:39600,north:21600,equatorOffset:-14400});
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
  assert.equal(Globe.dx(33600),-33600);
  assert.equal(Globe.dx(-33600),-33600);
  assert.equal(Globe.latitude(54016),.4);
  const survey=homeIslandSurvey;
  assert.deepEqual([survey.firstColumn,survey.lastColumn,survey.firstRow,survey.lastRow],[-89,-85,15,18]);
  assert.deepEqual(Object.keys(survey.warm),['-89,15','-87,16','-87,18','-86,15','-86,17','-85,17']);
  const windChain=worldLandGroups.find(group=>group.id==='wind-chain');
  assert.deepEqual(windChain.parts.at(-1),[-7180,1770,225,58,3,3922]);
});


test('the chart has a 36°N home, unequal hemispheres and an unshifted public v1 grid',()=>{
  assert.deepEqual([Globe.zMin,Globe.zMax,Globe.zSpan],[14416,75616,61200]);
  assert.equal(Globe.width%3200,0,'generated coast wraps on whole cells');
  assert.equal(Globe.width%300,0,'chart survey wraps on whole cells');
  assert.equal(Globe.zSpan%300,0);
  assert.deepEqual([-1,-66/90,0,.4,66/90,1].map(lat=>Globe.zAtLatitude(lat)),[14416,21136,39616,54016,66016,75616]);
  for (const latitude of [-1,-.5,0,.4,.75,1])
    assert.ok(Math.abs(Globe.latitude(Globe.zAtLatitude(latitude))-latitude)<1e-12);
  assert.equal(communityV1.contains(73216),true);
  assert.equal(communityV1.contains(73217),false);
  assert.equal(communityV1.contains(34815),false);
  assert.equal(communityV1.contains(73200,16),true);
  assert.equal(communityV1.contains(73201,16),false);
  assert.deepEqual(communityV1.cell(DEPARTURE.x,DEPARTURE.z),{col:16,row:8});
  assert.deepEqual(communityV1.cell(DEPARTURE.x,73216),{col:16,row:15});
  assert.equal(communityV1.dx(67205),-9595,'old wire must not wrap across the local seam');
  assert.equal(Globe.dx(67205),5);
});

test('the updated story routes have a west leg, a due-east atoll and the nearer northern sea',()=>{
  for (const [id,min,max,side] of [
    ['charted-devil-reef',15_000,20_000,'west'],
    ['verdant-atoll',15_000,20_000,'east'],
    ['polar-drift',15_000,17_000,'north'],
  ]) {
    const p=placePoint(id), {range,bearing}=chartLeg(DEPARTURE.x,DEPARTURE.z,p.x,p.z);
    assert.ok(p.z>Globe.zMin && p.z<Globe.zMax,id);
    assert.ok(range>=min && range<=max,id);
    assert.ok(side==='west'?bearing>270:side==='east'?bearing>80 && bearing<100:bearing<=20 || bearing>=340,id);
  }
});

test('the uncharted fog covers the relocated reef and encounter, not the two ports or northern approach',()=>{
  const {south,north,fade}=northernFog;
  assert.equal((south+north)/2-DEPARTURE.z,12_000);
  assert.deepEqual([south,north].map(z=>Globe.latitude(z)*90),[64,68]);
  assert.ok(south-fade>Math.max(...HARBOURS.map(port=>port.z))+9_000);
  assert.ok(north+fade<placePoint('polar-drift').z);
  assert.deepEqual([south-1,south,north,north+1].map(fogChartless),[false,true,true,false]);
  const reef=placePoint('charted-rlyeh');
  assert.deepEqual(reef,{x:-276902,z:66016});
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
    assert.deepEqual(worldDatum,{x:-275712,z:54016,width:67200,south:39600,north:21600,equatorOffset:-14400});
    assert.equal(Globe.latitude(54016),.4);
  } finally {
    lighthouse.offsetM=lighthouseOffset;
    home.offsetM=homeOffset;
  }
});

test('the kiln wreck clue and model follow the Needles without moving other archaeology marks',async()=>{
  const source=await readFile(new URL('../src/journal/archaeology.js',import.meta.url),'utf-8');
  const {code}=await transform(source,{format:'cjs'});
  // Run the live journal module against an in-memory player at the third clue.
  // The test changes only one layout input; it never exercises the DOM, storage or GPU.
  const load=compileFunction(code,['require','module']);
  const point=({x,z})=>({x,z});
  let ship=DEPARTURE;
  const modules={
    '../world/geography.js':{DEPARTURE,Globe,HARBOURS,templeSite},
    '../world/layout.js':{placePoint},
    '../i18n/world-places.js':{worldWords},'../i18n/language.js':{t},
    '../world/weather.js':{Weather:{absX:()=>ship.x,absZ:()=>ship.z}},
    '../voyage/activity.js':{Activity:{fishing:'off'}},
    '../voyage/state.js':{underway:true}
  };
  const journal=()=>{const module={exports:{}};load(id=>modules[id]??{},module);return module.exports.Archaeology;};
  const investigate=(book,position)=>{ship=position;return book.condition(2)?.action;};
  const book=journal(),mark=point(book.mark(2)),hull=point(book.props.wreck);
  assert.deepEqual(mark,{x:-276226,z:54206});
  assert.deepEqual(hull,{x:-276254,z:54128});
  assert.equal(book.mark(2).radius,27);
  assert.equal(book.props.wreck.yaw,2.02);
  assert.equal(investigate(book,mark),'wreck');
  setLanguage('en');
  assert.equal(book.condition(2).hint,'A patch of white glaze shows through the broken ribs.');
  setLanguage('zh');
  assert.equal(book.condition(2).hint,'断骨间露出一片釉白。');

  const reef=places.find(place=>place.id==='charted-needles'),offset=reef.offsetM;
  const moved=({x,z})=>({x:x+96,z:z-64});
  try{
    reef.offsetM=[offset[0]+96,offset[1]-64];
    const relocated=journal();
    assert.deepEqual(point(relocated.mark(2)),moved(mark),'the investigation moves off the old port-relative point');
    assert.deepEqual(point(relocated.props.wreck),moved(hull));
    assert.deepEqual(relocated.sites.slice(0,2),book.sites.slice(0,2));
    assert.deepEqual(relocated.approaches,book.approaches);
    assert.deepEqual(relocated.props.light,book.props.light);
    assert.equal(relocated.mark(3),book.mark(3));
    assert.equal(investigate(relocated,moved(mark)),'wreck');
    assert.equal(investigate(relocated,mark),undefined);
  }finally{reef.offsetM=offset;}
});

test('the offshore freight stop follows Cloud Mirror without moving the ports',async()=>{
  const source=await readFile(new URL('../src/harbour/freight.js',import.meta.url),'utf-8');
  const {code}=await transform(source,{format:'cjs'});
  const load=compileFunction(code,['require','module']);
  const cargo={kind:'offshore',destination:'cape'}, cape=HARBOURS.find(port=>port.id==='cape');
  let ship=DEPARTURE;
  const modules={
    '../world/geography.js':{DEPARTURE,HARBOURS,sleeperBank},
    '../world/layout.js':{placePoint},
    '../i18n/world-places.js':{worldWords},'../i18n/language.js':{t},
    '../world/weather.js':{Weather:{absX:()=>ship.x,absZ:()=>ship.z}},
    '../navigation/chart.js':{courseTo:mark=>chartLeg(ship.x,ship.z,mark.x,mark.z)},
    '../core/voyage-random.js':{randomId:()=> 'freight-test'},
    '../i18n/harbour-contracts.js':{originalContractWord:key=>key}
  };
  const office=()=>{const module={exports:{}};load(id=>modules[id]??{},module);return module.exports.Freight;};
  const at=(freight,p)=>{ship=p;return freight.atMark(cargo);};
  const point=({x,z})=>({x,z});
  const freight=office(),mark=freight.nextMark(cargo),original=point(mark);
  assert.deepEqual(original,{x:-276512,z:55116});
  assert.equal(mark.radius,95);
  assert.equal(at(freight,{x:mark.x+95,z:mark.z}),true);
  assert.equal(at(freight,{x:mark.x+96,z:mark.z}),false);
  assert.equal(freight.nextMark({kind:'mail',destination:'cape'}),cape);

  const mirror=places.find(place=>place.id==='cloud-mirror'),offset=mirror.offsetM;
  try{
    mirror.offsetM=[offset[0]+128,offset[1]-96];
    const relocated=office(), moved=point(relocated.nextMark(cargo));
    assert.deepEqual(moved,{x:mark.x+128,z:mark.z-96});
    assert.equal(at(relocated,moved),true);
    assert.equal(at(relocated,original),false);
    assert.equal(relocated.nextMark({...cargo,station:{...moved,depth:null}}),cape);
    assert.equal(relocated.nextMark({kind:'mail',destination:'cape'}),cape);
    assert.deepEqual(point(relocated.nextMark({kind:'survey'})),point(freight.nextMark({kind:'survey'})));
  }finally{mirror.offsetM=offset;}
});

test('the eight sea ids still feed the original near and distant uniform slots',()=>{
  const north=['cloud-mirror','rose-swell','star-tide','flying-fish','lantern-gyre','squall-passage','verdant-atoll','polar-drift'];
  assert.deepEqual(SeaRegions.places.slice(0,8).map(({id})=>id),north);
  assert.deepEqual(SeaRegions.terrainSeas.map(({id})=>id),north);
  assert.equal(SeaRegions.places.length,12);
  const {x,z}=placePoint('cloud-mirror');
  assert.equal(SeaRegions.at(x,z).id,'cloud-mirror');
  assert.deepEqual(SeaRegions.sample(x,z),new Float32Array([1,0,0,0,0,0,0,0,0,0,0,0]));
  assert.deepEqual(SeaRegions.sample(x+Globe.width,z),new Float32Array([1,0,0,0,0,0,0,0,0,0,0,0]));
  assert.equal(nearSeaWeights.length,4);
  assert.equal(distantSeaWeights.length,4);
  assert.notEqual(nearSeaWeights.buffer,SeaRegions.weights.buffer);
  assert.equal(nearSeaWeights.buffer,SeaRegions.render.weights.buffer);
  assert.equal(distantSeaWeights.buffer,SeaRegions.render.weights.buffer);
  assert.equal(SeaRegions.prepareRender(x,z).weights[0],1);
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
    [[2,6],[2,7],[2,8],[2,9],[2,10],[3,11],[2,12],[3,13],[2,14],[2,15],[3,16],[3,17]]);
});

test('every named sea owns its fishing catalogue without changing the reef or presentation order',()=>{
  const seas=places.filter(place=>place.kind==='sea');
  const byGround=[...Object.entries(genericFishingGrounds),...seas.map(({id,ecology})=>[id,ecology??southernFishingGrounds[id]])];
  assert.deepEqual(Object.keys(genericFishingGrounds),['coast','offshore']);
  assert.equal(seas.length,12);
  const fishIds=new Set(fishingSpecies.map(fish=>fish.id));
  for (const [id,ecology] of byGround) {
    assert.ok((fishingGroundHints[id]??ecology?.hint)?.length,id);
    assert.ok(ecology.forage.length,id);
    if(id!=='roaring-westerlies' && id!=='south-polar-drift')assert.ok(ecology.hunters.length,id);
    for (const group of [ecology.forage,ecology.hunters]) assert.ok(group.every(fish=>fishIds.has(fish)),id);
  }
  const reefs=byGround.filter(([,e])=>e.reefEdge).map(([id,{reefEdge}])=>
    [id,reefEdge.groundId,reefEdge.maxShoreDistanceMExclusive]);
  assert.deepEqual(reefs,[['offshore','coast',170],['cloud-mirror','coast',170]]);
  assert.deepEqual(seas.filter(sea=>(sea.ecology??southernFishingGrounds[sea.id]).guideLast).map(sea=>sea.id),['flying-fish']);
  assert.equal(genericFishingGrounds.coast.berth,'cape');
  assert.equal(genericFishingGrounds.offshore.berth,'tide-line');
});


test('the glacier approach follows the ice tongue, not the departure quay',async()=>{
  const {chartedWorldLand}=await import('../src/world/geography.js');
  const outlet=chartedWorldLand.find(i=>i.id==='charted-twin-ridge-glacier');
  const {sceneCatalog,sceneOrigin}=await import('../src/world/vantage-scenes.js');
  const approach=sceneCatalog.find(s=>s.id==='glacier-approach');
  const origin=sceneOrigin(approach);
  assert.deepEqual(origin,{x:-281739,z:69206});
  const south=sceneOrigin(sceneCatalog.find(s=>s.id==='south-ice-approach'));
  assert.deepEqual(south,{x:DEPARTURE.x+849,z:Globe.zMin+3643});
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
  assert.deepEqual(turtle,{x:-294037,z:53911});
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
    ['squall','squall-passage',-260212,60116]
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

test('ocean climate mirrors the seasons and prevailing wind without a seam',()=>{
  const day=24*60, summer=12*day, winter=36*day;
  assert.equal(seasonPhaseAt(summer),1);
  assert.equal(seasonPhaseAt(winter),-1);
  const at=(latitude,t=0)=>seaClimateAt(DEPARTURE.x,Globe.zAtLatitude(latitude/90),t);
  for(const lat of [22,53,72]){
    assert.equal(at(lat,summer).localSeason,at(-lat,winter).localSeason);
    assert.ok(at(lat,summer).waterC>at(lat,winter).waterC,lat);
    assert.ok(at(-lat,summer).waterC<at(-lat,winter).waterC,lat);
    const north=at(lat).windAngle,south=at(-lat).windAngle;
    assert.ok(Math.abs(Math.sin(north)-Math.sin(south))<1e-12,lat);
    assert.ok(Math.abs(Math.cos(north)+Math.cos(south))<1e-12,lat);
  }
  for(const hemi of [-1,1]){
    assert.ok(Math.sin(at(hemi*22).windAngle)>0,'low-latitude wind flows west');
    assert.ok(Math.sin(at(hemi*53).windAngle)<0,'mid-latitude wind flows east');
  }
  assert.ok(at(0).calm<at(22).calm);
  assert.ok(Math.abs(at(.01).windAngle-at(-.01).windAngle)<.001,'continuous meridional component at equator');
  const z=Globe.zAtLatitude(.57);
  assert.deepEqual(seaClimateAt(DEPARTURE.x+Globe.width,z,summer),seaClimateAt(DEPARTURE.x,z,summer));
});

test('the southern copper and coral grounds have different maritime climates',()=>{
  // The same two stations as the original climate survey, now on the chart.
  const sample=(dx,lat,t)=>seaClimateAt(DEPARTURE.x+dx,Globe.zAtLatitude(lat/90),t);
  for(const time of [0,17280,34560,51840]){
    const coral=sample(10600,-22,time), copper=sample(-12600,-23,time);
    assert.ok(coral.waterC-copper.waterC>5,[time,coral.waterC,copper.waterC]);
    assert.ok(coral.moisture-copper.moisture>.2,[time,coral.moisture,copper.moisture]);
    assert.ok(copper.current<0 && coral.current>=0,[copper.current,coral.current]);
    assert.equal(SeaRegions.at(DEPARTURE.x-12600,Globe.zAtLatitude(-23/90)).id,'copper-current');
  }
  assert.equal(SeaRegions.render.places.length,8);
});


test('southern chart IDs reuse original symbols and render slots, not logical weights',()=>{
  const fixtures=[
    ['south-coral','verdant-atoll',6], ['copper-current','cloud-mirror',0],
    ['roaring-westerlies','squall-passage',5], ['south-polar-drift','polar-drift',7]
  ];
  assert.deepEqual(SeaRegions.places.slice(8).map(({id,symbol})=>[id,symbol]),fixtures.map(([id,symbol])=>[id,symbol]));
  for(const [id,_symbol,slot] of fixtures){
    const {x,z}=placePoint(id);
    assert.equal(SeaRegions.at(x+Globe.width,z).id,id);
    const weights=SeaRegions.sample(x,z),render=SeaRegions.prepareRender(x,z);
    assert.equal(render.places[slot].id,id);
    assert.equal(render.weights[slot],1);
    assert.equal(weights[slot],0,'the unrelated northern region is inactive');
    const before=[...render.weights];
    SeaRegions.sample(DEPARTURE.x,DEPARTURE.z,new Float32Array(12));
    assert.deepEqual([...SeaRegions.prepareRender(x,z).weights],before,'forecast scratch weights do not replace scene slots');
    SeaRegions.relativeBounds(x+320,z-640);
    assert.deepEqual([...SeaRegions.bounds.subarray(slot*4,slot*4+2)],[-320,640]);
  }
});
