'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {strategy}=require('./playtest-sailor.cjs');

// CPU control-order fixture. No game playback, forced voyage, or real payment.
function makeDesk({returnAvailable=true,legitimateFirstReceipt=true,paidReceipt=true,staleDeliveryButtonId=false,
  leaveAfterReceipt=false,chartCanStart=true,officeEnabledAfterDelivery=true}={}){
 const clicks=[],events=[];
 const returning={id:'fresh-return',kind:'glass',origin:'cape',destination:'home'};
 let state={now:100,harbour:'cape',pilot:null,mark:null,fish:'off',sailedState:'aboard',halted:false,underway:true};
 let office=false,chart=false,signal='old signal',turn=2,completed=1,revision=4,entries=[],error=false,paid=false;
 let cargo={id:'arriving-first',kind:'glass',origin:'home',destination:'cape'};
 const officeKey=key=>'[data-office-key="'+key+'"]';
 const desk=()=>({harbour:state.harbour,cargo,canAccept:!cargo&&returnAvailable,
   deliverReady:cargo?.destination===state.harbour,cargoRoute:Boolean(cargo),signal,error,turn,completed,revision,
   currentEntries:entries});
 function locator(sel){
   const api={
     first:()=>api,locator:locator,filter:({has})=>locator('visible-chart-destination:'+has),count:async()=>1,
     isVisible:async()=>sel==='#port-open'||sel==='#chart'&&chart||sel==='#port-office'&&office||
       sel==='#port-office .panel-close'&&office||sel==='#office-tabs [data-office="freight"]'&&office||
       sel===officeKey('accept-glass')&&office&&returnAvailable&&!cargo||sel===officeKey('deliver')&&office&&Boolean(cargo)||
       sel===officeKey('pilot')&&office&&cargo?.origin===state.harbour||
       chart&&(sel==='#chart-coasts'||sel==='#chart .panel-close'||sel==='#passage-rate'||
        sel==='#passage-start'||sel.startsWith('visible-chart-destination:')),
     isEnabled:async()=>sel!=='#port-open'||!paid||officeEnabledAfterDelivery,selectOption:async()=>{},
     click:async()=>{
       clicks.push(sel);
       if(sel==='#port-open')office=true;
       if(sel==='#port-office .panel-close')office=false;
       if(sel==='#chart .panel-close')chart=false;
       if(sel.startsWith('visible-chart-destination:'))state.mark=sel.split(':')[1];
       if(sel==='#passage-start'&&chartCanStart)state.pilot=state.mark;
       if(sel===officeKey('deliver')){
         if(staleDeliveryButtonId){
           // Simulate the real portal transaction rejecting a stale bound cargo.id.
           error=true;signal='把货送到收货港再交。';
         }else if(legitimateFirstReceipt){
           cargo=null;revision++;completed++;turn++;signal='visible settled';paid=true;
           entries=paidReceipt?[{label:'港口运费',amount:48}]:[];
         }else signal='no proof, counter unchanged';
       }
       if(sel===officeKey('accept-glass')){cargo=returning;revision++;signal='visible accepted';}
       if(sel===officeKey('pilot'))state.pilot=cargo.destination;
     }
   };return api;
 }
 const page={locator,getByText:text=>text,keyboard:{press:async key=>{
   clicks.push('key:'+key);if(key==='g')chart=true;if(key==='k')office=true;
 },up:async()=>{}},
   waitForFunction:async()=>({dispose:async()=>{}}),
   evaluate:async(fn,arg)=>{
     if(fn.name==='readFreightDesk')return desk();
     if(fn.name==='browserSnapshot'){
       const seen={...state,cargo};
       if(paid&&leaveAfterReceipt)seen.harbour=null;
       return seen;
     }
     if(fn.toString().includes('Chart.places.find'))return {id:arg,name:arg,kind:'harbour'};
     if(fn.toString().includes('Chart.target?.id'))return state.mark!==arg;
     if(fn.toString().includes('PassagePilot.target?.id'))return state.pilot===arg;
     throw Error('unexpected observer: '+fn.name);
   }
 };
 const record={time:s=>s.now,add:(_s,kind,e)=>events.push({kind,...e})};
 return {page,record,state,clicks,events,desk};
}

test('after one strictly acknowledged delivery, check the reverse load at the next legal harbour turn before generic sailing',async()=>{
 const t=makeDesk(), captain=strategy('trader',8);
 assert.equal(await captain.act(t.page,{...t.state},t.record),'cargo');
 assert.equal(t.events.filter(e=>e.kind==='delivery-completed').length,1);
 t.state.now=105;
 const next=await captain.act(t.page,{...t.state},t.record);
 assert(!t.clicks.includes('key:g'),'generic route left the legal harbour turn before checking the reverse load');
 assert.equal(next,'cargo');
 assert(t.clicks.includes('[data-office-key="accept-glass"]'));
 assert(t.clicks.includes('[data-office-key="pilot"]'));
 assert(!t.clicks.includes('key:g'));
 assert.equal(t.desk().cargo?.id,'fresh-return');
 assert.equal(t.state.pilot,'home');
 assert.equal(t.events.filter(e=>e.kind==='delivery-completed').length,1,'no fabricated reverse delivery');
});
test('if no return load is offered, continue ordinary chart sailing rather than invent cargo or wait forever',async()=>{
 const t=makeDesk({returnAvailable:false}),captain=strategy('trader',8);
 await captain.act(t.page,{...t.state},t.record);t.state.now=105;
 await captain.act(t.page,{...t.state},t.record);
 assert(!t.clicks.includes('[data-office-key="accept-glass"]'));
 assert(t.clicks.includes('key:g'));
 assert.equal(t.desk().cargo,null);
 assert.equal(t.events.filter(e=>e.kind==='delivery-completed').length,1);
});
test('an unconfirmed delivery neither reopens the desk early nor creates a payment or reverse load',async()=>{
 const t=makeDesk({legitimateFirstReceipt:false}),captain=strategy('trader',8);
 await captain.act(t.page,{...t.state},t.record);
 t.state.now=105;await captain.act(t.page,{...t.state},t.record);
 assert.equal(t.clicks.filter(x=>x==='#port-open').length,1);
 assert.equal(t.events.filter(e=>e.kind==='delivery-completed').length,0);
 assert(!t.clicks.includes('[data-office-key="accept-glass"]'));
 assert(t.events.some(e=>e.kind==='attempt-unverified'&&e.action==='deliver'));
});
test('a changed success-looking status and counters without the positive same-turn freight receipt do not rearm',async()=>{
  const t=makeDesk({paidReceipt:false,chartCanStart:false}), captain=strategy('trader',8);
  await captain.act(t.page,{...t.state},t.record);
  t.state.now=105;await captain.act(t.page,{...t.state},t.record);
  assert.equal(t.clicks.filter(x=>x==='#port-open').length,1);
  assert.equal(t.events.filter(e=>e.kind==='delivery-completed').length,0);
  assert(!t.clicks.includes('[data-office-key="accept-glass"]'));
});
test('stale delivery button ID is rejected in the private fixture; no fake delivery or rearm',async()=>{
  const t=makeDesk({staleDeliveryButtonId:true,chartCanStart:false}),captain=strategy('trader',8);
  await captain.act(t.page,{...t.state},t.record);
  t.state.now=105;await captain.act(t.page,{...t.state},t.record);
  assert.equal(t.clicks.filter(x=>x==='#port-open').length,1);
  assert.equal(t.events.filter(e=>e.kind==='delivery-completed').length,0);
  assert.equal(t.desk().cargo.id,'arriving-first');
  assert(t.events.some(e=>e.kind==='attempt-failed'&&e.action==='deliver'));
});
test('once-only: a legal harbour with no visible return row, or a blocked desk, does not accelerate a second retry',async()=>{
  for(const opt of [{returnAvailable:false},{officeEnabledAfterDelivery:false}]){
    const t=makeDesk({...opt,chartCanStart:false}),captain=strategy('trader',8);
    await captain.act(t.page,{...t.state},t.record);
    for(const k of [105,110,120,144]){t.state.now=k;await captain.act(t.page,{...t.state},t.record);}
    assert.equal(t.clicks.filter(x=>x==='#port-open').length,opt.officeEnabledAfterDelivery===false?1:2);
    assert.equal(t.events.filter(e=>e.kind==='delivery-completed').length,1);
    assert(!t.clicks.includes('[data-office-key="accept-glass"]'));
    assert(!t.clicks.includes('[data-office-key="pilot"]'));
  }
});
test('left the receiving harbour by observation time: do not carry the one-shot rearm into another port',async()=>{
  const t=makeDesk({leaveAfterReceipt:true,chartCanStart:false}),captain=strategy('trader',8);
  await captain.act(t.page,{...t.state},t.record);
  t.state.now=105;t.state.harbour=null;await captain.act(t.page,{...t.state},t.record);
  t.state.now=110;t.state.harbour='home';await captain.act(t.page,{...t.state},t.record);
  assert.equal(t.clicks.filter(x=>x==='#port-open').length,1);
  assert(!t.clicks.includes('[data-office-key="accept-glass"]'));
  assert.equal(t.events.filter(e=>e.kind==='delivery-completed').length,1);
});
test('a successful same-berth rearm cannot be carried across a changed berth before the ordinary cooldown',async()=>{
  const t=makeDesk({chartCanStart:false}),captain=strategy('trader',8);
  await captain.act(t.page,{...t.state},t.record);
  t.state.now=105;t.state.harbour='home';await captain.act(t.page,{...t.state},t.record);
  t.state.now=110;t.state.harbour='cape';await captain.act(t.page,{...t.state},t.record);
  assert.equal(t.clicks.filter(x=>x==='#port-open').length,1);
  assert(!t.clicks.includes('[data-office-key="accept-glass"]'));
  assert.equal(t.events.filter(e=>e.kind==='delivery-completed').length,1);
});
