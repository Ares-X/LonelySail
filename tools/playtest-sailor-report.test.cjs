'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {analyzeRun,analyzeRound,renderReport}=require('./playtest-sailor-report.cjs');

const people=['fisher','trader','wanderer','explorer'];
const sample=(minute,change={})=>({minute,place:'home',activity:'sailing',speedMps:2,
  targetId:'cape',targetDistanceM:800-meter(minute),money:70,heapBytes:100,wanted:[],eligibleChoices:[],
  events:[],pageErrors:[],frameStalled:false,...change});
const meter=m=>m*35;
const make=(point={}, {targetMinutes=180,personality='fisher',seed=1,completed=true}={})=>({
  personality,seed,targetMinutes,completed,samples:Array.from({length:targetMinutes+1},(_,m)=>sample(m,point[m])),
});
const flags=(r,k)=>analyzeRun(r).flags.filter(f=>f.kind===k);
const em=(kind,id,x={})=>({kind,id,...x});
const points=changes=>Object.fromEntries(Object.entries(changes).map(([m,e])=>[m,{events:e}]));
const dist=(values,meta={})=>Object.fromEntries(values.map((x,m)=>[m,{targetDistanceM:x,...meta[m]}]));
const n=(kind,atSeconds)=>em('novelty',kind,{atSeconds});
const payload=(p,seed)=>{
  const changes={};
  for(let m=1;m<=180;m+=4)changes[m]={events:[n('native-'+m,m*60)],targetId:null,targetDistanceM:null};
  for(let m=0;m<=180;m++){
    changes[m]??={};
    changes[m].targetId=changes[m].targetDistanceM=null;
  }
  for(let h=0;h<3;h++){
    if(p==='fisher')for(let i=1;i<=6;i++){
      const m=h*60+i;
      (changes[m].events??=[]).push(em('fish-caught','fish'+m));
    }
    if(p==='trader')for(let i=1;i<=2;i++){
      const m=h*60+i;
      (changes[m].events??=[]).push(em('delivery-completed','delivery'+m));
    }
  }
  changes[60].heapBytes=100;changes[120].heapBytes=110;changes[180].heapBytes=120;
  const run=make(changes,{personality:p,seed});
  const last=run.samples.at(-1);
  last.simSeconds=180*60;
  run.terminal={kind:'completed',atSeconds:last.simSeconds,place:last.place,events:[],pageErrors:[]};
  return run;
};
const full=()=>people.flatMap(p=>[1,2,3].map(s=>payload(p,s)));

test('3 minute/25m, not a two minute observation, exactly 25m passes',()=>{
  assert.equal(flags(make(dist([400,399,398]),{targetMinutes:2}),'stuck').length,0);
  const f=flags(make(dist([400,397,395,390]),{targetMinutes:3}),'stuck')[0];
  assert.deepEqual([f.startMinute,f.endMinute,f.duration,f.unresolved],[0,3,3,true]);
  assert.equal(flags(make(dist([400,400,378,375]),{targetMinutes:3}),'stuck').length,0);
});
test('25m minimum distance reached even before retreat; changed targets or gaps are not continuous',()=>{
  assert.equal(flags(make(dist([400,371,390,493]),{targetMinutes:3}),'stuck').length,0);
  assert.equal(flags(make(dist([400,398,395,390],{1:{targetId:'harbour'}}),{targetMinutes:3}),'stuck').length,0);
  const r=make(dist([400,398,395,390]),{targetMinutes:3});
  r.samples.splice(2,1);
  assert.equal(flags(r,'stuck').length,0);
});
test('working near waypoint or intentionally fishing, overnight or waiting freight never counts as stuck',()=>{
  assert.equal(flags(make(dist([24,24,24,24]),{targetMinutes:3}),'stuck').length,0);
  for (const activity of ['fishing','overnight','waiting-cargo'])
    assert.equal(flags(make(dist([400,398,395,390],{2:{activity}}),{targetMinutes:3}),'stuck').length,0);
  assert.equal(flags(make({0:{targetId:null,targetDistanceM:null}},{targetMinutes:3}),'stuck').length,0);
});
test('ongoing low progress is suspicious, not declared permanent; recovery closes a single episode',()=>{
  const r=make(dist([400,400,400,400,400,360,310]),{targetMinutes:6});
  const report=analyzeRun(r);
  assert.equal(report.permanentStuck,false);assert.equal(report.possibleStuck,false);
  assert.deepEqual(flags(r,'stuck').map(f=>[f.startMinute,f.endMinute,f.unresolved]),[[0,4,false]]);
  r.terminal={kind:'stuck'};
  assert.equal(analyzeRun(r).permanentStuck,true);
});
test('new stuff at minute 5 avoids boredom; five minutes with none count, repeated variants do not',()=>{
  const short=make({}, {targetMinutes:4});
  assert.equal(flags(short,'bored').length,0);
  const r=make(points({5:[n('wind effect')],6:[n('wind effect')]}),{targetMinutes:10});
  assert.deepEqual(flags(r,'bored').map(x=>[x.startMinute,x.endMinute,x.duration]),[[5,10,5]]);
  assert.deepEqual(analyzeRun(r).hours[0].novelKinds,['wind effect']);
});
test('new selectable content resets boredom; repeat menu toggles do not manufacture novelty',()=>{
  const r=make({5:{eligibleChoices:['upgrade']},7:{eligibleChoices:['upgrade']}},{targetMinutes:11});
  assert.deepEqual(flags(r,'bored').map(x=>[x.startMinute,x.endMinute]),[[5,11]]);
  assert.deepEqual(analyzeRun(r).hours[0].newChoices,['upgrade']);
  assert.deepEqual(analyzeRun(r).hours[0].novelKinds,[]);
});
test('missing events/option observation breaks a boredom interval rather than treating null as silence',()=>{
  for (const change of [{events:null},{eligibleChoices:null}]){
    assert.equal(flags(make({3:change},{targetMinutes:7}),'bored').length,0);
    const z=full();z[0].samples[3]=sample(3,change);
    assert.equal(analyzeRound(z).gates.boredom,'unverified');
  }
});
test('three distinct failed attempts alert; retries printed twice, mixed actions and recovery are handled',()=>{
  const fail=(a,x)=>em('attempt-failed',null,{action:a,attemptId:x,reason:'not stopped'});
  const success=(a,x)=>em('attempt-succeeded',null,{action:a,attemptId:x});
  const r=make(points({1:[fail('anchor','a'),fail('anchor','a')],2:[fail('deliver','d')],
    3:[fail('anchor','b')],4:[fail('anchor','c')],5:[success('anchor','ok')],6:[fail('anchor','e')]}),{targetMinutes:8});
  assert.deepEqual(flags(r,'repeated-failure').map(f=>[f.action,f.count,f.startMinute,f.endMinute,f.unresolved]),
    [['anchor',3,1,4,false]]);
});
test('three committed casts without a catch are not three failed cast actions or measured boredom',()=>{
  const names=['cast-a','cast-b','cast-c'];
  const cast=(id,index)=>[
    em('fish-cast',id,{atSeconds:120+index*21,rangeM:10,method:'float',bait:'shrimp'}),
    em('attempt-succeeded',null,{action:'cast',attemptId:id,atSeconds:120+index*21})
  ];
  // The native witness saw three wait→lost samples, but did not establish a
  // cause. No loss is an action failure in the collector's original events.
  const r=make(Object.fromEntries(Array.from({length:7},(_,minute)=>[
    minute,{activity:'fishing',eligibleChoices:null,targetId:null,targetDistanceM:null}
  ])),{targetMinutes:6});
  r.samples[2].events=cast(names[0],0);
  r.samples[3].events=names.slice(1).flatMap((id,i)=>cast(id,i+1));
  const round=analyzeRound([r]);
  assert.equal(round.runs[0].hours[0].fish,0);
  assert.equal(round.runs[0].flags.some(f=>f.kind==='repeated-failure'||f.kind==='bored'),false);
  assert.equal(round.metrics.boredPerHour,null);
  assert.equal(round.gates.boredom,'unverified');

  const fail=id=>em('attempt-failed',null,{action:'cast',attemptId:id,reason:'cast-not-dispatched'});
  r.samples[2].events=[fail(names[0]),fail(names[0])];
  r.samples[3].events=[fail(names[1])];
  assert.equal(flags(r,'repeated-failure').length,0);
  r.samples[3].events.push(fail(names[2]));
  assert.deepEqual(flags(r,'repeated-failure').map(({action,count})=>[action,count]),[['cast',3]]);
});
test('failed-attempt chain cannot cross an unobserved minute',()=>{
  const fail=(a)=>em('attempt-failed',null,{action:'anchor',attemptId:a});
  const r=make({1:{events:[fail('a')]},2:{events:null},3:{events:[fail('b')]},4:{events:[fail('c')]}},{targetMinutes:4});
  assert.equal(flags(r,'repeated-failure').length,0);
});
test('surface explicit casualty facts, only link earlier visible warnings with a reason',()=>{
  const warning=em('warning','warn',{visible:true,reason:'舷侧进水，立即转向',atSeconds:251});
  const r=make(points({5:[warning,em('shipwreck','wreck',{warningId:'warn',reason:'flooding',atSeconds:278})],
    6:[em('overboard','fall',{reason:'rail',atSeconds:322})],7:[em('grounded','bank',{atSeconds:370})]}),{targetMinutes:8});
  const x=analyzeRun(r).incidents;
  assert.deepEqual(x.map(e=>[e.kind,e.reason,e.minute]),[['shipwreck','flooding',5],['overboard','rail',6],['grounded',null,7]]);
  assert.equal(x[0].warning.text,warning.reason);
  warning.visible=false;assert.equal(analyzeRun(r).incidents[0].warning,null);
  warning.visible=true;warning.atSeconds=300;assert.equal(analyzeRun(r).incidents[0].warning,null);
});
test('keep purchase, reasons, first-ever kinds, wallet and wishlist in the actual hour bin',()=>{
  const r=payload('wanderer',1);
  r.samples[60].events=[n('unique-1'),em('purchase','p1',{item:'glass',amount:16})];
  r.samples[61].events=[n('unique-1'),n('unique-2'),em('purchase','p2',{item:'sail'})];
  r.samples[60].money=38;r.samples[60].wanted=['boat'];r.samples[120].wanted=null;
  const {hours} = analyzeRun(r);
  assert.deepEqual(hours[0].bought,[{minute:60,item:'glass',amount:16}]);
  assert.deepEqual(hours[1].bought,[{minute:61,item:'sail',amount:null}]);
  assert.deepEqual([hours[0].money,hours[0].wanted,hours[1].wanted],[38,['boat'],null]);
  assert.equal(hours[0].novelKinds.includes('unique-1'),true);
  assert.equal(hours[1].novelKinds.includes('unique-1'),false);
  assert.equal(hours[1].novelKinds.includes('unique-2'),true);
});
test('page errors, frozen frames and hourly heap trend are reported; 20% exactly passes',()=>{
  const r=full();
  let result=analyzeRound(r);
  assert.equal(result.gates.memory,'pass');
  assert.deepEqual(result.runs[0].memory,{hourEndBytes:[100,110,120],growth:.2,climbedAtAllThreeHours:true});
  r[0].samples[180].heapBytes=121;
  r[0].samples[3].pageErrors=['bad pipe'];
  r[0].samples[4].frameStalled=true;
  result=analyzeRound(r);
  assert.deepEqual([result.gates.memory,result.gates.pageErrors,result.gates.stalledFrames],['fail','fail','fail']);
  assert.equal(result.metrics.stalledFrames,1);
  assert.match(renderReport(result),/第 3 分钟页面报错：bad pipe/);
});
test('an over-limit heap run is reported even when the middle point dips from a peak or is missing',()=>{
  const r=full();
  const over = r.filter(run=>run.personality==='trader').slice(0,2);
  for (const [i,run] of over.entries()) {
    run.samples[60].heapBytes=1000000;
    run.samples[120].heapBytes=i===0?1600000:null;
    run.samples[180].heapBytes=1496200;
  }
  const truncated=r.find(run=>run.personality==='explorer'&&run.seed===3);
  truncated.completed=false;
  truncated.samples.length=144;
  const result=analyzeRound(r), report=renderReport(result);
  assert.equal(result.gates.memory,'fail');
  assert.match(report,/trader\/1 JS 已用堆超限：第 1／2／3 小时末 1000000 \/ 1600000 \/ 1496200 B；首尾 \+49\.62%/);
  assert.match(report,/trader\/2 JS 已用堆超限：第 1／2／3 小时末 1000000 \/ 未测 \/ 1496200 B；首尾 \+49\.62%/);
  assert.doesNotMatch(report,/trader\/3 JS 已用堆超限|explorer\/3 JS 已用堆超限/);
});

test('round needs four personalities × three different seeds × completed three hours; missing heap does not pass',()=>{
  const r=full();
  assert.equal(analyzeRound(r).full,true);
  assert.equal(analyzeRound(r).totalObservedHours,36);
  assert.equal(analyzeRound(r).gates.videoCredibility,'unverified');
  assert.throws(()=>analyzeRound([...r,r[0]]),/Duplicate/);
  r[0].samples[60].heapBytes=null;
  assert.equal(analyzeRound(r).gates.memory,'unverified');
  r[1].completed=false;
  assert.equal(analyzeRound(r).full,false);
  assert.equal(analyzeRound(r).gates.fisherCatchRate,'unverified');
});
test('separate each-hour fish/delivery and hours 2 & 3 novelty, do not average away one bad hour',()=>{
  const r=full();
  assert.equal(analyzeRound(r).gates.fisherCatchRate,'pass');
  assert.equal(analyzeRound(r).gates.traderDeliveryRate,'pass');
  assert.equal(analyzeRound(r).gates.secondAndThirdHourNovelty,'pass');
  r[0].samples[61].events=r[0].samples[61].events.filter(e=>e.kind!=='fish-caught');
  r[3].samples[122].events=r[3].samples[122].events.filter(e=>e.kind!=='delivery-completed');
  for(let m=121;m<=180;m++)r[10].samples[m].events=[];
  const g=analyzeRound(r).gates;
  assert.deepEqual([g.fisherCatchRate,g.traderDeliveryRate,g.secondAndThirdHourNovelty,g.boredom],['fail','fail','fail','fail']);
});
test('a shared-seed matrix can prove a fully observed trader shortfall before all runs finish',()=>{
  const r=full(), completeTrader=r[3], secondHour=completeTrader.samples[62];
  for (const run of [r[4],r[5],r[9],r[10]]) {
    run.completed=false;
    run.samples.length=145;
  }
  const gate=(logs=r)=>analyzeRound(logs).gates.traderDeliveryRate;
  assert.equal(gate(),'unverified');
  secondHour.events=secondHour.events.filter(e=>e.kind!=='delivery-completed');
  assert.equal(gate(),'fail');
  assert.equal(gate([completeTrader]),'unverified');
  r[8].seed=4;
  assert.equal(gate(),'unverified');
  r[8].seed=3;
  const short=r[10];
  r[10]=make({}, {personality:short.personality,seed:short.seed,targetMinutes:60,completed:false});
  assert.equal(gate(),'unverified');
  r[10]=short;
  assert.throws(()=>gate([...r,completeTrader]),/Duplicate sailor personality\/seed/);
  const observed=secondHour.events;
  secondHour.events=null;
  assert.equal(gate(),'unverified');
  secondHour.events=observed;
  completeTrader.completed=false;
  assert.equal(gate(),'unverified');
});
test('an unresolved delivery prevents proving a shortage in that hour, not in other observed hours',()=>{
  const r=full(), trader=r[3], secondHour=trader.samples[62];
  const unresolved=(atSeconds,action='deliver')=>({kind:'attempt-unverified',action,attemptId:'ambiguous',atSeconds});
  const gate=()=>analyzeRound(r).gates.traderDeliveryRate;
  secondHour.events.push(unresolved(3690));
  assert.equal(gate(),'pass');
  secondHour.events=secondHour.events.filter(e=>e.kind!=='delivery-completed');
  assert.equal(gate(),'unverified');
  r[9].completed=false;
  assert.equal(gate(),'unverified');
  secondHour.events.pop();
  secondHour.events.push(unresolved(3690,'accept-freight'));
  assert.equal(gate(),'fail');
  trader.samples[120].events.push(unresolved(7201));
  assert.equal(gate(),'unverified');
  trader.samples[120].events.pop();
  trader.samples[110].events.push(unresolved(6500));
  trader.samples[130].events.push(unresolved(7790));
  assert.equal(gate(),'unverified');
  trader.samples[110].events.pop();
  assert.equal(gate(),'fail');
  trader.terminal.events=[unresolved(undefined)];
  assert.equal(gate(),'unverified');
  trader.terminal.atSeconds=trader.samples.at(-1).simSeconds=10800.5;
  trader.terminal.events=[unresolved(10800.25)];
  assert.equal(gate(),'fail');
});
test('a trader shortfall requires a matching terminal drain and no in-horizon terminal payment',()=>{
  const r=full(), trader=r[3], terminal=trader.terminal;
  const gate=()=>analyzeRound(r).gates.traderDeliveryRate;
  delete trader.terminal;
  assert.equal(gate(),'pass');
  const thirdHour=trader.samples[122];
  thirdHour.events=thirdHour.events.filter(e=>e.kind!=='delivery-completed');
  assert.equal(gate(),'unverified');
  for (const incomplete of [
    {...terminal,events:null}, {...terminal,events:undefined},
    {...terminal,kind:'runner-error'}, {...terminal,atSeconds:10799.9},
    {...terminal,place:'cape'}
  ]) {
    trader.terminal=incomplete;
    assert.equal(gate(),'unverified');
  }
  trader.terminal={...terminal,events:[em('delivery-completed','independent-last-delivery',{atSeconds:10799.9})]};
  assert.equal(gate(),'unverified');
  assert.equal(analyzeRound(r).runs[3].hours[2].deliveries,1);
  const last=trader.samples.at(-1);
  for (const place of [undefined,null,'']) {
    last.place=place;
    trader.terminal={...terminal,place};
    assert.equal(gate(),'unverified');
  }
  last.place=terminal.place;
  trader.terminal=terminal;
  assert.equal(gate(),'fail');
});
test('shipwrecks need causal warnings and the limit is one per three aggregate hours',()=>{
  const r=full();
  r[0].samples[1].events.push(em('shipwreck','at-sea'));
  let g=analyzeRound(r).gates;
  assert.deepEqual([g.shipwreckRate,g.shipwreckWarnings],['pass','fail']);
  for(let i=0;i<12;i++)r[i].samples[2].events=[em('shipwreck','a'+i)];
  g=analyzeRound(r).gates;
  assert.equal(g.shipwreckRate,'fail');
});
test('select five actual flags with unique video evidence; three mistakes makes report fail credibility',()=>{
  const r=full();
  for(let i=0;i<6;i++)for(let m=1;m<13;m++)r[i].samples[m].events=[];
  const first=analyzeRound(r);
  assert.equal(first.reviewCandidates.length,5);
  const marks=first.reviewCandidates.map((f,i)=>({key:f.key,evidence:'capture '+i,confirmed:i>2}));
  assert.equal(analyzeRound(r,marks).gates.videoCredibility,'fail');
  marks[2].confirmed=true;
  assert.equal(analyzeRound(r,marks).gates.videoCredibility,'pass');
  assert.throws(()=>analyzeRound(r,[...marks,marks[0]]),/uniquely/);
  assert.throws(()=>analyzeRound(r,[{...marks[0],evidence:''}]),/cite video/);
});
test('render a single readable report and decline corrupt timeline inputs',()=>{
  const r=full();
  const s=renderReport(analyzeRound(r));
  assert.match(s,/# 自动水手报告/);assert.match(s,/\| trader\/3 \| 3 \|/);
  assert.match(s,/视频复核 0\/5/);
  r[0].samples[2].minute=0;
  assert.throws(()=>analyzeRound(r),/increasing/);
});


test('terminal accident and page errors survive the unfinished minute without inventing coverage',()=>{
  const r=make({}, {targetMinutes:180,completed:false});
  r.samples.length=61;
  r.samples[60].events=[em('warning','listen',{visible:true,reason:'flooding',atSeconds:3594})];
  r.terminal={kind:'shipwreck',atSeconds:3605,events:[
    em('shipwreck','first',{warningId:'listen',reason:'waterline',atSeconds:3604}),
    em('shipwreck','first',{warningId:'listen',reason:'waterline',atSeconds:3604}),
    em('overboard','second',{reason:'hit rail',atSeconds:3604.2}),
    em('grounded','third',{atSeconds:3604.4}),
  ],pageErrors:['stopped rendering']};
  const r1=analyzeRun(r), round=analyzeRound([r]);
  assert.deepEqual([r1.observed.samples,r1.observed.activeMinutes,r1.observed.full,r1.observed.events,r1.observed.pageErrors],
    [61,60,false,61,61]);
  assert.deepEqual(r1.incidents.map(x=>[x.minute,x.kind,x.partial,x.atSeconds]),[
    [61,'shipwreck',true,3604],[61,'overboard',true,3604.2],[61,'grounded',true,3604.4]]);
  assert.equal(r1.incidents[0].warning.text,'flooding');
  assert.deepEqual(r1.faults,[{minute:61,partial:true,atSeconds:3605,place:null,error:'stopped rendering'}]);
  assert.equal(round.gates.pageErrors,'fail');
  assert.equal(round.gates.shipwreckRate,'unverified');
  assert.match(renderReport(round),/第 61 分钟未满 shipwreck/);
  assert.match(renderReport(round),/第 61 分钟未满页面报错/);
});
test('terminal successes are deduped and assigned to the next partial hourly bucket without completing it',()=>{
  const r=make({}, {targetMinutes:180,completed:false});
  r.samples.length=61;
  const failed=x=>em('attempt-failed',null,{action:'anchor',attemptId:x});
  r.samples[58].events=[failed('a')];r.samples[59].events=[failed('b')];
  r.samples[60].events=[failed('c'),em('delivery-completed','old')];
  r.terminal={kind:'aborted',atSeconds:3614,events:[
    em('attempt-succeeded',null,{action:'anchor',attemptId:'success',atSeconds:3602}),
    em('delivery-completed','old'),em('delivery-completed','new'),
    em('purchase','pants',{item:'oil',amount:18}),em('fish-caught','new fish'),n('new species',3613)
  ],pageErrors:[]};
  const rr=analyzeRun(r);
  assert.deepEqual(rr.hours.slice(0,2).map(h=>[h.deliveries,h.fish,h.novelKinds]),[[1,0,[]],[1,1,['new species']]]);
  assert.deepEqual(rr.hours[1].bought,[{minute:61,item:'oil',amount:18,partial:true}]);
  assert.equal(rr.hours[1].money,null);
  assert.equal(rr.hours[1].wanted,null);
  assert.deepEqual(rr.flags.filter(f=>f.kind==='repeated-failure').map(f=>f.unresolved),[false]);
  assert.deepEqual([rr.observed.samples,rr.observed.activeMinutes,rr.observed.full],[61,60,false]);
  const afterBudget=payload('trader',9);
  afterBudget.terminal={kind:'complete',atSeconds:10804,events:[
    em('delivery-completed','strictly-after-180',{atSeconds:10803}),
    em('grounded','strictly-after-180',{atSeconds:10804})
  ],pageErrors:[]};
  assert.equal(analyzeRun(afterBudget).hours[2].deliveries,2);
  assert.deepEqual(analyzeRun(afterBudget).incidents.map(e=>[e.minute,e.partial]),[[181,true]]);
});

test('third-hour novelty is not zero for a full hour when a run ends at minute 138',()=>{
  // Synthetic minimal shape matching the retained explorer/154 receipt size and stop clock.
  const r=make({}, {personality:'explorer',seed:154,completed:false});
  r.samples.length=139;
  r.samples.forEach(s=>{s.eligibleChoices=null;s.wanted=null;});
  r.terminal={kind:'shipwreck',atSeconds:8326.63,events:[],pageErrors:[]};
  const round=analyzeRound([r]);
  assert.match(renderReport(round),/\| explorer\/154 \| 3 \| 未测 \| 无 \| 未测 \| 未完整（18\/60 分钟，已记 0） \| 未完整 \| 未完整 \| 未完整 \| 未完整 \| 0 \| 0 \|/);
  assert.equal(round.gates.secondAndThirdHourNovelty,'unverified');
  assert.equal(round.runs[0].observed.activeMinutes,138);
});

test('report distinguishes a fully observed zero from missing event minutes or sample gaps',()=>{
  const r=make({73:{events:null}}, {personality:'wanderer',seed:317});
  // Minute 74 loses its end point; minute 75 no longer proves a whole minute.
  r.samples.splice(74,1);
  const report=renderReport(analyzeRound([r]));
  assert.match(report,/\| wanderer\/317 \| 1 \| 70 \| 无 \| 无 \| 0 \| 0 \| 0 \| 0 \| 0 \| 0 \| 0 \|/);
  assert.match(report,/\| wanderer\/317 \| 2 \| 70 \| 无 \| 无 \| 未完整（57\/60 分钟，已记 0） \| 未完整 \| 未完整 \| 未完整 \| 未完整 \| 0 \| 0 \|/);
});

test('a minute with an unreadable sighting does not make its hour an observed zero',()=>{
  const logs=full(), index=logs.findIndex(r=>r.personality==='explorer'&&r.seed===1);
  const undecodable=n(null,8700), run=make(points({
    15:[n('place:coast',900)], 61:[n('place:coast',3660),n('observed:terns',3660)],
    121:[n('observed:terns',7260)], 145:[undecodable]
  }),{personality:'explorer',seed:1});
  logs[index]=run;
  const cells=round=>renderReport(round).split('\n').find(l=>l.startsWith('| explorer/1 | 3 |')).split(' | ').slice(5,10);
  const first=analyzeRound(logs);
  assert.equal(first.full,true);
  assert.equal(first.gates.secondAndThirdHourNovelty,'unverified');
  assert.deepEqual(first.runs[index].hours.map(h=>h.novelKinds),[['place:coast'],['observed:terns'],[]]);
  assert.deepEqual(cells(first),['未完整（59/60 分钟，已记 0）','未完整','未完整','未完整','未完整']);
  run.samples[145].events.push(n('observed:whale',8700));
  const withOne=analyzeRound(logs);
  assert.equal(withOne.gates.secondAndThirdHourNovelty,'unverified');
  assert.deepEqual(withOne.runs[index].hours[2].novelKinds,['observed:whale']);
  assert.deepEqual(cells(withOne),['未完整（59/60 分钟，已记 1）','未完整','未完整','已记 1','未完整']);
  run.samples[145].events=[n('observed:whale',8700)];
  assert.deepEqual(cells(analyzeRound(logs)),['1','0','0','1','0']);
});

test('a damaged event at the two-hour boundary is not attributed to the following hour',()=>{
  const run=make(points({
    120:[n(null,7200),n('observed:tide',7200)],121:[n('observed:tide',7201)]
  }),{personality:'wanderer',seed:317});
  const round=analyzeRound([run]), rows=renderReport(round).split('\n');
  assert.deepEqual(round.runs[0].hours.map(h=>[h.observedEventMinutes,h.novelKinds]),[
    [60,[]],[59,['observed:tide']],[60,[]]
  ]);
  assert.match(rows.find(l=>l.startsWith('| wanderer/317 | 2 |')),/未完整（59\/60 分钟，已记 1）/);
  assert.match(rows.find(l=>l.startsWith('| wanderer/317 | 3 |')),/\| 0 \| 0 \| 0 \| 0 \| 0 \| 0 \| 0 \|$/);
});

test('a new sight from the terminal tail counts as known, not as a complete minute',()=>{
  const r=make({}, {personality:'explorer',seed:9,completed:false});
  r.samples.length=121;
  r.terminal={kind:'aborted',atSeconds:7213,events:[n('late-sight',7213)],pageErrors:[]};
  const round=analyzeRound([r]), report=renderReport(round);
  assert.deepEqual(round.runs[0].hours[2].novelKinds,['late-sight']);
  assert.match(report,/\| explorer\/9 \| 3 \| 未测 \| 无 \| 未测 \| 未完整（0\/60 分钟，已记 1） \| 未完整 \| 未完整 \| 未完整 \| 未完整 \| 0 \| 0 \|/);
});

test('hourly shipyard quotes are not rendered as desires or purchases',()=>{
  // Retained seed317 trader receipt: separate hour-end balances and a recent 24-coin fitting quote.
  const quote='航速 · 帆装 L1 · 24 银币';
  const r=make({60:{money:238,wanted:[quote]},120:{money:286,wanted:[quote]},180:{money:334,wanted:[quote]}},
    {personality:'trader',seed:317});
  const round=analyzeRound([r]);
  const report=renderReport(round);
  assert.match(report,/\| 时末余额 \| 购买记录 \| 船匠报价 \|/);
  assert.match(report,/不代表玩家想买、现在买得起或已经成交/);
  assert.doesNotMatch(report,/\| 想买 \|/);
  assert.deepEqual(round.runs[0].hours.map(h=>[h.money,h.wanted,h.bought]),[
    [238,[quote],[]],[286,[quote],[]],[334,[quote],[]]]);
  assert.match(report,/\| trader\/317 \| 2 \| 286 \| 无 \| 航速 · 帆装 L1 · 24 银币 \|/);
});

// Exercise the real collector's output shape, not a claim that these fixture voyages were run.
function collectorRound() {
  const {minuteSample,recorder,reachedHorizon}=require('./playtest-sailor.cjs');
  return people.flatMap(personality=>[1763,154,317].map(seed=>{
    const initial={simSeconds:17,place:'home',journal:[],choices:['#fish-open','#port-open'],
      speedMps:1.5,money:120,x:0,z:0,sailedState:'aboard'};
    const record=recorder(initial);
    const samples=Array.from({length:181},(_,minute)=>minuteSample(
      {...initial,simSeconds:initial.simSeconds+60*minute},'sailing',record,minute,
      {frameStalled:minute===0 ? null : false}));
    const run={personality,seed,targetMinutes:180,started:true,completed:true,samples};
    assert.equal(reachedHorizon(run),true);
    return run;
  }));
}

test('the collector-shaped complete 12-run matrix observes 180 frame intervals per run, not the launch snapshot',()=>{
  const logs=collectorRound();
  assert.equal(logs.every(r=>r.samples[0].frameStalled===null),true);
  const round=analyzeRound(logs);
  assert.equal(round.full,true);
  assert.equal(round.totalObservedHours,36);
  assert.equal(round.runs.every(r=>r.observed.frame===180),true);
  assert.equal(round.gates.stalledFrames,'pass');
});

test('a missing render interval or a gap is unverified; a real frame stall still fails at launch or later',()=>{
  for (const remove of [false,true]) {
    const logs=collectorRound();
    if (remove) logs[0].samples.splice(60,1);
    else logs[0].samples[60].frameStalled=null;
    assert.equal(analyzeRound(logs).gates.stalledFrames,'unverified');
    for (const minute of [0,180]) {
      logs[0].samples.find(s=>s.minute===minute).frameStalled=true;
      const round=analyzeRound(logs);
      assert.equal(round.gates.stalledFrames,'fail');
      assert.equal(round.runs[0].flags.some(f=>f.kind==='stalled-frame'&&f.startMinute===minute),true);
      logs[0].samples.find(s=>s.minute===minute).frameStalled=null;
    }
  }
});

test('visible actions cannot fill missing choice observations or report no boredom',()=>{
  const logs=collectorRound();
  assert.equal(logs.every(r=>r.samples.every(s=>s.eligibleChoices===null && s.visibleActionIds.length>0)),true);
  const round=analyzeRound(logs), report=renderReport(round);
  assert.equal(round.gates.boredom,'unverified');
  assert.deepEqual([round.metrics.boredPerHour,round.metrics.worstBoredMinutes],[null,null]);
  assert.match(report,/发闷频率未测，最长时段未测/);
  assert.doesNotMatch(report,/发闷 0\.00 次\/小时|最长 0 分钟/);
});

test('a measured zero stays zero, and a measured long bout can fail even in partial coverage',()=>{
  const observed=analyzeRound(full());
  assert.equal(observed.gates.boredom,'pass');
  assert.deepEqual([observed.metrics.boredPerHour,observed.metrics.worstBoredMinutes],[0,0]);
  const cut=make({}, {completed:false});
  cut.samples.length=9;
  const round=analyzeRound([cut]);
  assert.equal(round.gates.boredom,'fail');
  assert.deepEqual([round.metrics.boredPerHour,round.metrics.worstBoredMinutes],[null,8]);
  assert.match(renderReport(round),/发闷频率未测，已记录最长 8 分钟/);
});

test('separate first places, caught species, journal discoveries and album saves without rescoring',()=>{
  const logs=full();
  for(const run of logs) {
    for(const s of run.samples) s.events=s.events.filter(e=>e.kind!=='novelty');
    run.samples[61].events.push(n('place:coast',3660));
    run.samples[121].events.push(n('place:offshore',7260));
  }
  const row=(report,player,hour)=>report.split('\n').find(l=>l.startsWith('| '+player+' | '+hour+' |')).split(' | ').slice(5,10);
  const original=analyzeRound(logs);
  assert.equal(original.gates.secondAndThirdHourNovelty,'pass'); // The existing broad gate has not changed.
  const beforeReport=renderReport(original);
  assert.match(beforeReport,/\| 评分新增 \| 新到地点 \| 新上鱼种 \| 手记新发现 \| 新存照片 \|/);
  assert.deepEqual(row(beforeReport,'fisher/1',3),['1','1','0','0','0']);

  const events=logs[0].samples[121].events, photo=(id,source='in-game-shutter')=>em('photo',id,{source});
  events.push(n('species:herring',7260),n('observed:terns',7260),n('legacy-unclassified',7260),
    photo('save-1'),photo('save-1'),photo('unverified','unknown-source'),photo(null));
  logs[0].samples[122].events.push(photo('save-1'));
  const classified=analyzeRound(logs), report=renderReport(classified);
  assert.deepEqual(row(report,'fisher/1',3),['4','1','1','1','1']);
  assert.deepEqual(classified.gates,original.gates);

  // Album-only activity must not convert a missing H3 sighting into a pass.
  logs[0].samples[121].events=events.filter(e=>e.kind==='photo');
  const albumOnly=analyzeRound(logs);
  assert.equal(albumOnly.gates.secondAndThirdHourNovelty,'fail');
  assert.deepEqual(row(renderReport(albumOnly),'fisher/1',3),['0','0','0','0','1']);
});

test('partial-hour report shows only evidenced photo and discovery counts, not five observed zeros',()=>{
  const run=make({}, {personality:'explorer',seed:317,completed:false});
  run.samples.length=121;
  run.terminal={kind:'aborted',atSeconds:7205,events:[
    n('observed:terns',7202),em('photo','native-shutter-1',{atSeconds:7204,source:'in-game-shutter'}),
  ],pageErrors:[]};
  const round=analyzeRound([run]);
  assert.match(renderReport(round),/\| explorer\/317 \| 3 \| 未测 \| 无 \| 未测 \| 未完整（0\/60 分钟，已记 1） \| 未完整 \| 未完整 \| 已记 1 \| 已记 1 \| 0 \| 0 \|/);
  assert.equal(round.gates.secondAndThirdHourNovelty,'unverified');
});
