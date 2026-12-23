import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { compileFunction } from 'node:vm';
import { transformSync } from 'esbuild';
import { TAU, clamp, inView } from '../src/core/math.js';
import { DEPARTURE, Globe, SeaRegions } from '../src/world/geography.js';
import { chartedPlaceName } from '../src/i18n/world-places.js';
import { northernTowers, towerState } from '../src/world/northern-lighthouse-sites.js';
import { comeAboard } from '../src/voyage/aboard.js';
import { northernLighthouseMarks } from '../src/navigation/northern-lighthouse-marks.js';
import { surveyBytes, surveyColumns, surveyRecord, surveyRows } from '../src/storage/account-records.js';
import { fogChartless, northernFog } from '../src/world/layout.js';
import { chartSymbol } from '../src/navigation/chart-paper.js';

import {Islands,islHeightJ,islandSightRange} from './chart-survey-host.mjs';

const exact=[
  ['charted-red-coast-0',-268598,47565,'S',6],
  ['charted-basalt-chain-0',-266832,59430,'SL',8],
  ['charted-basalt-chain-3',-263025,61822,'',11],
  ['charted-wind-chain-0',-289103,48295,'LS',8],
  ['charted-wind-chain-1',-287826,49789,'SSL',10],
  ['charted-verdant-grove-1',-294453,54281,'SSSS',11],
  ['charted-twin-ridge-glacier',-279182,70207,'',9],
];
const source=path=>readFileSync(new URL('../src/'+path,import.meta.url),'utf8');
function headless(path,host){
  const {code}=transformSync(source(path),{format:'cjs'});
  const module={exports:{}};
  compileFunction(code,['module','require','addEventListener'],{filename:path})(module,()=>host,()=>{});
  return module.exports;
}

const cape=Islands.landmarks.find(I=>I.id==='charted-lighthouse');
// Towers that can be mended start dark. Each light is one fact in the captain's account.
const mended=northernTowers.filter(tower=>tower.relight), all=Object.fromEntries(mended.map(tower=>[tower.relight,{at:1,from:['tower:'+tower.sea]}]));
const account=facts=>comeAboard({Ledger:{state:{story:{facts}}}});

function fixture(facts=all){
  account(facts);
  // Keep the actual generated coastline. The frame host only substitutes GPU object handles.
  const meshes=[],worldLand=Islands.worldLand.map(I=>({...I}));
  const S={simT:0,lanternOn:0},Sky={night:1},Waves={originX:DEPARTURE.x,originZ:DEPARTURE.z};
  const scene={worldLand,active:[]};
  const host={
    Globe,Sky,Waves,S,TAU,inView,islHeightJ,northernTowers,towerState,lighthouseLensY:19.4,Islands:scene,
    buildLighthouse(){return meshes[0]={closed:true};},
    buildLighthouseRuin(){return meshes[1]={ruin:true};},
    keepersTowers:mended.map(tower=>({tower,install(light,flash){light.power=()=>flash(S.simT);}}))
  };
  const beacons=headless('render/lighthouse-beacons.js',host);
  const {installNorthernLighthouses}=headless('world/ancient-lighthouses.js',host);
  installNorthernLighthouses();
  return {...beacons,meshes,Waves,S,Sky,scene};
}

test('seven northern towers attach to actual authored dry owners, two shared meshes, and no Cape replacement',()=>{
  const old=cape.light, f=fixture();
  const actual=f.scene.worldLand.filter(I=>I.light);
  assert.equal(actual.length,7);
  assert.equal(f.meshes.length,2);
  for(const [id,x,z] of exact){
    const I=actual.find(site=>site.id===id), bed={};
    assert.equal(I.x+I.light.lx,x);
    assert.equal(I.z+I.light.lz,z);
    assert.equal(Islands.chartDepth(x,z,bed),I.light.h+.35);
    assert.ok(I.light.h>0 && bed.site.id===id);
    assert.equal(I.light.mesh,id==='charted-basalt-chain-3'?f.meshes[1]:f.meshes[0]);
  }
  assert.equal(cape.light,old);
  assert.deepEqual([cape.x+old.lx,cape.z+old.lz],[-277880,55267]);
});

test('five regional lamps keep the original short and long groups, independent of the ship lantern',()=>{
  const f=fixture();
  for(const [id,x,z,signal,period] of exact){
    const I=f.scene.worldLand.find(site=>site.id===id);
    f.scene.active=[I];
    const eye=[x-f.Waves.originX,2.4,z-f.Waves.originZ+220], observed=[];
    let last=false;
    for(let j=0;j<period*200;j++){
      f.S.simT=j/200;
      const on=(f.nearestBeacon(eye)?.[3] || 0)>0;
      if(on!==last){observed.push(f.S.simT);last=on;}
    }
    assert.equal(observed.length,signal.length*2,id);
    for(let i=0;i<signal.length;i++){
      const duration=observed[2*i+1]-observed[2*i];
      assert.ok(Math.abs(duration-(signal[i]==='S'?.65:1.85))<.015,id);
    }
    f.S.simT=.2+period;
    assert.equal(Boolean(f.nearestBeacon(eye)),Boolean(signal),id);
    f.Sky.night=0;
    f.S.lanternOn=1;
    assert.equal(f.nearestBeacon(eye),null,id+' must not use the onboard lantern or appear by day');
    f.Sky.night=1;
    f.S.lanternOn=0;
  }
});

test('a tower that can be mended is dark until its own fact is learned; no other tower reads it',()=>{
  assert.deepEqual(northernTowers.map(tower=>[tower.state,!!tower.relight]),
    [['unlit',true],['unlit',true],['ruin',false],['unlit',true],['lit',false],['unlit',true],['unlit',false]]);
  const reading=facts=>{
    const f=fixture(facts);
    f.S.simT=.2;
    return exact.map(([id,x,z])=>{
      f.scene.active=[f.scene.worldLand.find(I=>I.id===id)];
      return Boolean(f.nearestBeacon([x-f.Waves.originX,2.4,z-f.Waves.originZ]));
    });
  };
  const dark=northernTowers.map(tower=>tower.state==='lit');
  assert.deepEqual(reading({}),dark);
  account({});
  const words=northernLighthouseMarks.map(mark=>mark.description);
  for(const tower of mended){
    const n=northernTowers.indexOf(tower), fact={[tower.relight]:all[tower.relight]};
    assert.deepEqual(reading(fact),dark.with(n,true),tower.sea);
    account(fact);
    assert.deepEqual(northernLighthouseMarks.map((mark,i)=>mark.description!==words[i]),dark.map((_,i)=>i===n));
  }
});

test('the original Cape beams and sea reach are unchanged; unlit and ruined sites cannot win',()=>{
  const f=fixture(), S=f.S, eye=[cape.x-f.Waves.originX+130,2.4,cape.z-f.Waves.originZ+170];
  f.scene.active=[cape];
  S.simT=21.3;
  assert.ok(Math.abs(f.beamHeading()-S.simT*TAU/12)<1e-10);
  S.simT+=12;
  assert.ok(Math.abs(f.beamHeading()-S.simT*TAU/12)<1e-10);
  f.Sky.night=0;
  for(const strength of [0,.18,1]){
    S.lanternOn=strength;
    const light=f.lighthouseBeacons(eye)[0];
    assert.equal(light.key,cape.light);
    assert.equal(light.d,Math.hypot(130,170));
    assert.equal(light.mesh,undefined);
    assert.deepEqual(f.nearestBeacon(eye),[light.p[0],light.lens,light.p[2],strength]);
    assert.equal(light.lens,light.p[1]+19.4);
  }
  f.Sky.night=1;
  for(const [id,x,z,signal] of exact.filter(t=>!t[3])){
    f.scene.active=[f.scene.worldLand.find(I=>I.id===id)];
    const eye=[x-f.Waves.originX,2.4,z-f.Waves.originZ];
    S.simT=.2;
    assert.equal(signal,'');
    assert.ok(f.lighthouseBeacons(eye)[0].mesh,'unlit structure is still submitted');
    assert.equal(f.nearestBeacon(eye),null);
  }
});

const chart=source('navigation/chart.js');
const fragment=(a,b)=>{const i=chart.indexOf(a),j=chart.indexOf(b,i+1);assert(i>=0&&j>i);return chart.slice(i,j);};

function surveyAt(voyageSlot, locations, readPlaceName=chartedPlaceName) {
  const records=[], Chart={places:locations,target:null,draw(){}}, fix={x:DEPARTURE.x,z:DEPARTURE.z};
  const exploration={places:{},cells:''}, Ledger={loaded:true,state:{exploration},change:async change=>{records.push(true);change(Ledger.state);}};
  const button=Object.assign(new EventTarget(),{setAttribute(){}});
  const host={Chart,Ledger,Globe,DEPARTURE,SeaRegions,Islands,islandSightRange,chartedPlaceName:readPlaceName,Weather:{absX:()=>fix.x,absZ:()=>fix.z},
    voyageSlot,underway:true,surveyBytes,surveyColumns,surveyRecord,surveyRows,fogChartless,northernFog,
    byId:()=>button,readLocal:()=>'1',toast:msg=>{throw Error(msg);}
  };
  const {ChartSurvey}=headless('navigation/chart-survey.js',host);
  ChartSurvey.init();
  return {ChartSurvey,records,exploration,fix,Chart};
}

function chartHits(places,survey,overview){
  // Actual coastal-marker painter and selectable-hit emission. Canvas sends
  // no pixels in this fixture; we inspect the real hit list only.
  const context={save(){},translate(){},scale(){},stroke(){},restore(){}};
  const draw=fragment('    for (const I of islands) {','    const log=FogVoyage.chartLog');
  const host={islands:places,overview,ChartSurvey:survey,c:context,
    X:x=>(x-DEPARTURE.x)*.08,Y:z=>(z-DEPARTURE.z)*.08,scale:.08,l:-4e3,r:4e3,t:-4e3,b:4e3,
    fogChartless,templeSite:null,chartSymbol,clamp
  };
  const state={rows:new Map(places.map(p=>[p.id,{}])),landmarkArt:{},paintings:{},symbols:new Map([['lighthouse',{}]]),hits:[]};
  compileFunction(draw,Object.keys(host)).apply(state,Object.values(host));
  return state.hits;
}

test('each actual tower water mark stays discoverable and clickable only on the regional chart',async()=>{
  assert.equal(northernLighthouseMarks.length,7);
  const hidden={...northernLighthouseMarks[0],id:'unmapped-in-fog',z:(northernFog.south+northernFog.north)/2};
  const assignment=/^    this\.places=(.+);$/m.exec(chart)[1];
  const registry={SeaRegions,markedWaters:[],polarMouths:[],Islands:{landmarks:[]},templeSite:hidden,
    HARBOURS:[],homeBayBerth:hidden,tideLine:hidden,northernLighthouseMarks,fogChartless};
  const places=compileFunction('return '+assignment,Object.keys(registry))(...Object.values(registry));
  assert.deepEqual(places.filter(p=>p.symbol==='lighthouse'),northernLighthouseMarks);
  assert.ok(!places.includes(hidden));
  const f=surveyAt('story',[...northernLighthouseMarks,hidden]);
  const select=fragment('  markAt(x,y) {','  waterAt(x,y) {');
  const markAt=Function('fogChartless','return ({'+select+'}).markAt;')(fogChartless);
  for(const [i,mark] of northernLighthouseMarks.entries()){
    const tower=northernTowers[i];
    assert.equal(SeaRegions.at(mark.x,mark.z)?.id,tower.sea);
    assert.ok(Math.hypot(Globe.dx(mark.x-tower.x),mark.z-tower.z)>100);
    assert.equal(chartSymbol(mark),'lighthouse');
    for(const [dx,dz] of [[0,0],[16,0],[-16,0],[0,16],[0,-16]]){
      const floor=Islands.chartDepth(mark.x+dx,mark.z+dz);
      assert.ok(floor<-4 && floor>-999);
    }
    assert.equal(f.ChartSurvey.knows(mark),false);
    Object.assign(f.fix,{x:mark.x+241,z:mark.z});
    f.ChartSurvey.watch(.5);await f.ChartSurvey.flush();
    assert.equal(f.ChartSurvey.knows(mark),false);
    f.fix.x=mark.x+239;
    f.ChartSurvey.watch(.5);await f.ChartSurvey.flush();
    assert.equal(f.exploration.places[mark.id],true);
    assert.equal(f.ChartSurvey.knows(mark),true);
    const regional=chartHits([mark],f.ChartSurvey,false);
    assert.equal(regional.length,1);
    assert.equal(markAt.call({hits:regional,labels:[]},regional[0].x,regional[0].y).I,mark);
    assert.deepEqual(chartHits([mark],f.ChartSurvey,true),[],'do not steal existing world chart sea clicks');
  }
  assert.equal(f.ChartSurvey.knows(hidden),false);
  f.ChartSurvey.places[hidden.id]=true;
  assert.equal(f.ChartSurvey.knows(hidden),false,'hard fog overrides a stored place');
  assert.deepEqual(chartHits([hidden],f.ChartSurvey,false),[]);
  const {z}=hidden;
  assert.equal(markAt.call({view:{cz:z,h:100,scale:1},hits:[{I:hidden,x:8,y:50,r:9}],labels:[]},8,50),null);
});

test('free sailing shows known regional marks without writing geographic discovery',async()=>{
  const f=surveyAt('free',northernLighthouseMarks);
  assert.equal(f.ChartSurvey.enabled,false);
  Object.assign(f.fix,northernLighthouseMarks[0]);
  f.ChartSurvey.watch(45);await f.ChartSurvey.flush();
  assert.equal(f.records.length,0);
  assert.ok(f.ChartSurvey.knows(northernLighthouseMarks[0]));
  assert.deepEqual(f.exploration.places,{});
  assert.equal(chartHits(northernLighthouseMarks,f.ChartSurvey,false).length,7);
});

test('chart language changes a name, not its target, plotted course or player alias',()=>{
  const sea=SeaRegions.places.find(place=>place.id==='star-tide');
  let language='en';
  const {Chart,ChartSurvey,records}=surveyAt('story',[sea],place=>chartedPlaceName(place,language));
  Chart.target=sea;
  const coordinates=ChartSurvey.coordinate(sea), writes=records.length;
  assert.equal(ChartSurvey.name(sea),'Startide Sea');
  assert.equal(ChartSurvey.knows(sea),true);
  language='zh';
  assert.equal(ChartSurvey.name(sea),'星潮海');
  assert.equal(Chart.target,sea);
  assert.equal(ChartSurvey.coordinate(sea),coordinates);
  assert.equal(records.length,writes);
  ChartSurvey.places[sea.id]='回帆湾';
  language='en';
  assert.equal(ChartSurvey.name(sea),'回帆湾');
  assert.equal(chartedPlaceName({...sea,name:'Unnamed inlet'},language),'Unnamed inlet');
});
