'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const {strategy,recorder,confirmBaitRestock}=require('./playtest-sailor.cjs');
const choice='#port-office[open] #market-selectedBait', buy='#port-office[open] #market-buy-selectedBait';
const bait={id:'squid',name:'鱿鱼条',method:'float',packPrice:11};

async function scenario(mode,run){
 const prev={window:global.window,document:global.document,sailQA:global.sailQA};
 const G={time:0,stock:6,wallet:120,revision:4,entry:null,phase:'off',harbour:null,pilot:null,office:false,tackle:false,
   selected:'shrimp',book:false,casts:0,opens:0,buyClicks:0,selects:0,stows:0,status:{},statusText:'',busy:false,
   hasPendingToast:false,witnessedLedgerBeforeToast:false,equipped:'squid'};
 const snap=()=>({simSeconds:G.time,place:G.harbour||'cloud-mirror',harbour:G.harbour,pilot:G.pilot,
   fish:G.phase,underway:true,sailedState:'aboard',grounding:false,anchor:false,journal:[],caughtEntries:[],
   fishSpecies:null,fishReceipt:null});
 const Fishing={baits:[bait],get baitId(){return G.equipped;},baitInStock:f=>f.id===bait.id&&G.stock>0,method:'float',throwRange:12,
   get phase(){return G.phase;},get outOfBait(){return G.phase==='ready'&&G.stock===0;}};
 const qa={Fishing,Chart:{places:[]},FishMarket:{packSize:6},PortOffice:{get busy(){return G.busy;}},harbourAt:()=>G.harbour?{id:G.harbour}:null,Ledger:{loaded:true,get state(){
   return {fishMarket:{bait:{squid:G.stock}},coins:G.wallet,revision:G.revision,finance:{turn:0,entries:G.entry?[G.entry]:[]}};
 }}};
 const view=visible=>({getClientRects:()=>visible?[{}]:[],closest:()=>null});
 const actualOption={value:'squid',textContent:'鱿鱼条',disabled:mode==='no-option'};
 const fakeBuy=()=>({...view(G.office&&G.tackle&&mode!=='hidden'),disabled:G.wallet<11});
 const statusNode=()=>({...view(G.office&&G.statusText!==''),textContent:G.statusText,dataset:G.status});
 const nodes={
  '#fish-action':()=>({...view(!G.office&&G.phase==='ready'),disabled:G.stock===0}),
  '#fish-message':()=>({...view(!G.office&&G.phase==='ready'),textContent:'鱿鱼条已用尽'}),
  '#fish-book[open] #fish-fitting:not([hidden]) #fish-bait':()=>({...view(G.book),options:[actualOption]}),
  '#port-office[open] #office-status':statusNode,
  '#port-office[open]':()=>G.office?({...view(G.office),querySelector:css=>{
    if(css==='[data-office="tackle"][aria-pressed="true"]')return G.tackle?view(true):null;
    if(css==='#market-buy-selectedBait')return fakeBuy();
    if(css==='#office-status')return statusNode();
    if(css==='#market-selectedBait')return {...view(G.tackle),value:G.selected,options:[{value:'shrimp'},actualOption],
       selectedOptions:[G.selected==='squid'?actualOption:{textContent:'南极虾'}]};
    return null;
  }}):null,
 };
 global.window={sailQA:qa};global.sailQA=qa;global.document={querySelector:css=>nodes[css]?.()??null};
 const visibility={
  '#fish-open':()=>!G.harbour&&!G.office, '#fish-action':()=>G.phase==='ready'&&G.stock>0,
  '#fish-kit':()=>G.phase==='ready', '#fish-book[open]':()=>G.book,'#fish-kit-done':()=>G.book,
  '#port-open':()=>Boolean(G.harbour)&&mode!=='no-office', '#port-office':()=>G.office,
  '#office-tabs [data-office="tackle"]':()=>G.office, [choice]:()=>G.office&&G.tackle, [buy]:()=>fakeBuy().getClientRects().length>0,
  '#port-office .panel-close':()=>G.office
 };
 const clicks={
  '#fish-open':()=>{if(G.phase==='off')G.phase='ready';else{G.phase='off';G.stows++;}},
  '#fish-action':()=>{assert(G.stock>0);G.stock--;G.casts++;G.revision++;G.phase='cast';},
  '#fish-kit':()=>{G.book=true;},'#fish-kit-done':()=>{G.book=false;},
  '#port-open':()=>{G.opens++;G.office=true;},'#office-tabs [data-office="tackle"]':()=>{G.tackle=true;
    G.statusText=mode==='stale-toast'?'鱿鱼条已补充。':'';},
  [buy]:()=>{
   G.buyClicks++;assert.equal(G.selected,'squid');assert(G.harbour);assert.equal(G.phase,'off');
   if(mode==='unconfirmed'){G.status.error='true';G.statusText='本次未补给';return;}
   G.busy=true;
   if(mode!=='toast-only'){
     if(mode!=='stale-revision')G.revision++;
     G.stock+=mode==='wrong-stock'?5:6;G.wallet-=mode==='wrong-wallet'?10:11;
     G.entry={turn:0,label:mode==='wrong-label'?'购入沙蚕':'购入鱿鱼条',amount:-11,balance:G.wallet};
   }
   G.hasPendingToast=mode!=='external-ledger-no-toast';
   if(!G.hasPendingToast)G.busy=false;
   if(mode==='wrong-berth')G.harbour='home';
   if(mode==='wrong-selection')G.selected='shrimp';
  },
  '#port-office .panel-close':()=>{G.office=false;G.tackle=false;}
 };
 const visible=css=>Boolean(visibility[css]?.());
 const enabled=css=>visible(css)&&(css!==buy||!fakeBuy().disabled);
 const page={keyboard:{press:async()=>{},down:async()=>{},up:async()=>{}},locator:css=>({
   first(){return this;},isVisible:async()=>visible(css),isEnabled:async()=>enabled(css),
   click:async()=>{assert(enabled(css),'must use enabled control '+css);clicks[css]?.();},
   selectOption:async id=>{assert.equal(css,choice);assert.equal(id,'squid');G.selected=id;G.selects++;}
  }),evaluate:async(fn,args)=>fn.name==='browserSnapshot'?snap():fn(args),waitForFunction:async(fn,args)=>{
   let rv=fn(args);
   if(G.hasPendingToast){
     if(rv===false&&G.revision>args.revision&&G.stock===6)G.witnessedLedgerBeforeToast=true;
     G.hasPendingToast=false;G.busy=false;G.statusText='鱿鱼条已补充。';
     rv=fn(args);
   }
   if(!rv){const e=new Error('fixture timeout');e.name='TimeoutError';throw e;}
   return {jsonValue:async()=>rv,dispose:async()=>{}};
 }};
 const skipper=strategy('fisher',8),record=recorder(snap());
 async function step(time,changes={}){
  Object.assign(G,changes,{time});
  if(G.phase==='cast')G.phase='ready';
  return skipper.act(page,snap(),record);
 }
 try{
  for(let i=0;i<6;i++)await step(21+i*4);
  assert.equal(G.casts,6);assert.equal(G.stock,0);
  await step(45); assert.equal(G.phase,'off'); assert.equal(G.stows,1);assert.equal(G.buyClicks,0);
  assert.equal(record.consume().filter(e=>e.kind==='fishing-supplies-needed').length,1);
  await run({G,step,events:()=>record.consume()});
 }finally{
  for(const [k,v] of Object.entries(prev))if(v===undefined)delete global[k];else global[k]=v;
 }
}

test('observed depletion can recover only via a late authorized dock receipt, then normal seventh cast',async()=>{
 await scenario('success',async({G,step,events})=>{
  await step(160); assert.equal(G.opens,0); assert.equal(G.casts,6);
  await step(800,{harbour:'cape',pilot:'cape'});assert.equal(G.opens,0);
  await step(801,{pilot:null});
  assert.equal(G.buyClicks,1);assert.equal(G.selects,1);assert.equal(G.wallet,109);assert.equal(G.stock,6);
  assert(G.witnessedLedgerBeforeToast,'must wait for this action rather than accept ledgerchange alone');
  const purchase=events().filter(e=>e.kind==='purchase');
  assert.equal(purchase.length,1);assert.deepEqual([purchase[0].baitId,purchase[0].amount,purchase[0].stock,purchase[0].harbour],['squid',11,6,'cape']);
  await step(900);assert.equal(G.buyClicks,1);assert.equal(G.casts,6);
  await step(960,{harbour:null});assert.equal(G.casts,7);assert.equal(G.stock,5);
  assert.equal(events().filter(e=>e.kind==='fish-cast').length,1);
 });
});

for(const mode of ['short-funds','hidden','no-option','no-office','unconfirmed','wrong-wallet','wrong-stock','wrong-label','wrong-berth',
 'wrong-selection','wrong-gear','external-ledger-no-toast','toast-only','stale-toast','stale-revision'])test(mode+' cannot authorize a counted purchase, cast or retry',async()=>{
 await scenario(mode,async({G,step,events})=>{
  if(mode==='short-funds')G.wallet=10;
  if(mode==='wrong-gear')G.equipped='shrimp';
  await step(801,{harbour:'cape'});
  const click=['unconfirmed','wrong-wallet','wrong-stock','wrong-label','wrong-berth','wrong-selection',
    'external-ledger-no-toast','toast-only','stale-revision'].includes(mode)?1:0;
  assert.equal(G.buyClicks,click);
  const e=events();assert(!e.some(x=>x.kind==='purchase'));assert.equal(e.filter(x=>x.kind==='bait-restock-unverified').length,1);
  const opens=G.opens;
  await step(950,{harbour:'cape'});
  await step(1110,{harbour:null});
  assert.equal(G.opens,opens);assert.equal(G.buyClicks,click);assert.equal(G.casts,6);
 });
});

test('old receipt, a label for a different item, and unchanged revision cannot stand in for a new purchase',()=>{
 const before={harbour:'cape',id:'squid',name:'鱿鱼条',pack:6,price:11,stock:0,coins:120,revision:4,
   turn:0,entry:null,selected:'squid',optionLabel:'鱿鱼条',canBuy:true,status:'',busy:false};
 const after={...before,revision:5,stock:6,coins:109,status:'鱿鱼条已补充。',error:false,ackVisible:true,entry:{turn:0,label:'购入鱿鱼条',amount:-11,balance:109}};
 assert.deepEqual(confirmBaitRestock(before,after),{id:'squid',name:'鱿鱼条',harbour:'cape',amount:11,stock:6});
 assert.equal(confirmBaitRestock(before,{...after,revision:4}),null);
 assert.equal(confirmBaitRestock(before,{...after,optionLabel:'沙蚕'}),null);
 assert.equal(confirmBaitRestock(before,{...after,entry:{...after.entry,balance:120}}),null);
});

test('configured ordinary bait prices and stock-pack receipt must match for all five selectable items',()=>{
 for(const [id,name,price] of [['shrimp','南极虾',5],['worm','沙蚕',6],['sardine','沙丁鱼片',8],['clam','蛤肉',9],['squid','鱿鱼条',11]]){
  const before={harbour:'home',id,name,pack:6,price,stock:0,coins:price,revision:8,turn:2,
    selected:id,optionLabel:name,canBuy:true,status:'',busy:false};
  const after={...before,stock:6,coins:0,revision:9,status:name+'已补充。',ackVisible:true,
    entry:{turn:2,label:'购入'+name,amount:-price,balance:0}};
  assert.equal(confirmBaitRestock(before,after)?.amount,price);
  assert.equal(confirmBaitRestock({...before,stock:1},after),null);
  assert.equal(confirmBaitRestock(before,{...after,stock:5}),null);
  assert.equal(confirmBaitRestock(before,{...after,coins:1}),null);
  assert.equal(confirmBaitRestock(before,{...after,ackVisible:false}),null);
  assert.equal(confirmBaitRestock(before,{...after,status:''}),null);
 }
});
