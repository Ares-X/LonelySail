'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm'),path=require('node:path');
const {execFileSync}=require('node:child_process'),{createRequire}=require('node:module'),{isDeepStrictEqual}=require('node:util');
const [repo]=process.argv.slice(2);
const normalRequire=createRequire(path.join(repo,'tools/webgpu/golden-scenes.cjs'));
const real=normalRequire('./compare.cjs');
const scenes=normalRequire('../performance-scenes.cjs');
const renderBytes=(w,h,onePixel)=>{
 const rgba=Buffer.alloc(w*h*4,255);
 rgba[0]=10;rgba[1]=20;rgba[2]=30;
 if (onePixel) rgba[4]=254;
 return rgba;
};
function load(arm){
 let stage;
 const context=vm.createContext({console,Buffer,URLSearchParams,require:patchedRequire,__dirname:path.join(__dirname,arm,'tools/webgpu')});
 function patchedRequire(id){
  if(id==='./compare.cjs') return {...real,
   installMigration(){}, finishCoastWork:function(){},
   settle:function(n){sailQA.S.simT+=n/30;},
   async open(){
    let {qa,probes,w,h,changed}=stage;
    function Encoder(){}
    Encoder.prototype.setPipeline=function(){};
    Encoder.prototype.draw=function(){};
    Encoder.prototype.drawIndexed=function(){};
    qa.render=()=>{
     const encoder=new Encoder();
     for(const label of qa.drawLabels){encoder.setPipeline({label});encoder.draw(6,1);}
     return true;
    };
    context.sailQA=qa;context.GPURenderPassEncoder=Encoder;
    context.window={__coastPending:()=>0,__faults:[],__canvasPixels:()=>renderBytes(w,h,changed)};
    return {context:{async close(){probes.closed++;}}, page:{
      async evaluate(fn,...args){
       context.evalArgs=args;return vm.runInContext('('+fn.toString()+')(...evalArgs)',context);
      }
    },errors:[]};
   },
   async fetchGrab(_page,key){return context.window.__grabs[key];}
  };
  if(id==='../performance-scenes.cjs') return scenes;
  return normalRequire(id);
 }
 const suffix="main(process.argv.slice(2)).catch(error=>{console.error(error);process.exitCode=1;});";
 const text=fs.readFileSync(path.join(__dirname,arm,'tools/webgpu/golden-scenes.cjs'),'utf8');
 assert.ok(text.endsWith(suffix+'\n'));
 vm.runInContext(text.slice(0,-(suffix.length+1))+
  '\nthis.api={matrix,capture,repeated,selfTest,report,cli, screens'+(text.includes('function preserveRepeatFailure(')?',preserveRepeatFailure':'')+'};',context);
 const {api}=context;
 return {...api, setStage(option={}){
  const row=api.matrix.find(r=>r.id===(option.scene??'prologue-start')), [w,h]=[row.width,row.height];
  assert.equal(row.scene,option.scene==='still-reflection'?'02':'rain-lighthouse');
  const profiles={high:{},low:{}};
  const qa={
   S:{t:19,simT:3,lanternOn:option.lamp??.80},Boat:{ship:{id:'dinghy'},heading:.62,x:11,z:12,area:.04},
   Cam:{pos:[9,2,12],vp:[1,0,0,1],fov:1.01},
   Weather:{hour:row.hour,paused:true,hourTgt:null,ovr:0,cur:{rain:option.rain??.2,storm:.76,dark:.59,fogA:.28},absX:()=>11,absZ:()=>12},
   OVR:[{name:row.weather}],Sky:{sunDir:[0,-.13,1],lightSample:{hour:row.hour}},Storm:{flash:0},
   UI:{rainArrived:false},RT:{w,h,quality:1,profile:profiles[row.tier],ms:null},
   TempleView:{active:false},CampShore:{active:false},harbourAt:()=>null,renderProfiles:profiles,voyage:{id:row.scene},
   QS:new URLSearchParams({seed:row.seed}),MirrorView:{tex:{},level:option.level??1,w:option.mirrorWidth??640,h:option.mirrorHeight??360},
   Waves:{originX:0,originZ:0,Hs:1.1},ShorePropagation:{uniforms:[0,1]},
   canvas:{width:w,height:h},device:{adapterInfo:{vendor:'CPU harness only',architecture:'stub'},queue:{async onSubmittedWorkDone(){}}},
   rendererInfo:{actual:'webgpu'}, drawLabels:option.drawLabels??row.witnesses
  };
  const probes={closed:0};stage={qa,probes,w,h,changed:option.changed};
  return [row,probes];
 }};
}
function result(err){return String(err.message??err);}
async function run(arm){
 const api=load(arm),fixed=['candidate','headplus'].includes(arm),evidence=['head','headplus'].includes(arm);
 api.selfTest();
 assert.equal(api.cli(['--plan']).rows.length,15);
 const shot=async opts=>{const [row,probes]=api.setStage(opts);try{return await api.capture(null,null,row)}finally{assert.equal(probes.closed,1)}};
 const a=await shot(),ar=await shot(), b=await shot({changed:true});
 const reflection=await shot({scene:'still-reflection'});
 const slug=a.state;
 assert.equal(slug.weather,'大雨');assert.equal(slug.mirror,true);assert.equal(slug.scene,'rain-lighthouse');
 assert.equal(api.repeated(a,ar),require('node:crypto').createHash('sha256').update(a.grab.data).digest('hex'));
 const hit=[];
 function rejectGate(lhs,rhs,expected){
  let disposition='accepted',called=0;
  try{api.repeated(lhs,rhs,()=>{called++;});} catch(error){disposition=result(error);}
  assert.equal(called,evidence&&expected==='pixel'?1:0);
  assert.match(disposition,expected==='state'?/Same-commit frame setup differs/:expected==='pixel'?/Same-commit pixels differ: 1 pixels/:/^accepted$/);
  hit.push([expected,disposition.split(':')[0]]);
 }
 rejectGate(a,b,'pixel');
 for(const opts of [{rain:.30},{lamp:.45}]){
  rejectGate(a,await shot(opts),fixed?'state':'allow');rejectGate(a,await shot({...opts,changed:true}),fixed?'state':'pixel');
 }
 for(const subcase of [{mirrorWidth:320},{mirrorHeight:180},{level:2}]){
  rejectGate(reflection,await shot({scene:'still-reflection',...subcase}),fixed?'state':'allow');
 }
 if(fixed){
  assert.equal(slug.weatherInputs.rain,.2);assert.equal(slug.shipLantern,.8);
  assert.deepEqual(Array.from(slug.mirrorTarget),[1,640,360]);
  for(const off of [0,.001,NaN]){
   await assert.rejects(shot({rain:off}),/Prologue rain or ship lantern/);
   await assert.rejects(shot({lamp:off}),/Prologue rain or ship lantern/);
  }
  await shot({rain:.00100001,lamp:.00100001});
 }else{
  assert.equal(slug.weatherInputs,undefined);assert.equal(slug.mirrorTarget,undefined);
  await shot({lamp:0,rain:0}); // Baseline accepts stale rain-label and positive draw count.
 }
 await assert.rejects(shot({drawLabels:['comp','sky','ocean']}),/Captured frame did not submit rain/);
 const reportDir=path.join(__dirname,arm+'-report');fs.mkdirSync(reportDir,{recursive:true});
 const reportRow={id:'prologue-start',route:'prologue',tier:'high',error:'repeat failed'};
 if(evidence){
  assert.throws(()=>api.repeated(a,b,(first,repeat,check)=>api.preserveRepeatFailure(reportDir,reportRow,'base','exact-baseline',first,repeat,check)),/Same-commit pixels differ/);
 }
 api.report(reportDir,{base:'A',candidate:'B',rows:[reportRow]});
 const json=JSON.parse(fs.readFileSync(path.join(reportDir,'results.json'),'utf8'));
 const names=fs.readdirSync(reportDir);
 assert.equal(names.filter(file=>file.endsWith('.png')).length,evidence?3:0);
 if(evidence){assert.equal(json.rows[0].repeatFailure.check.differingRGBA,1);assert.equal(json.rows[0].repeatFailure.state.weather,'大雨');}
 return {arm,fixed,evidence,hit,files:names,retainedState:fixed?[slug.weatherInputs.rain,Array.from(slug.mirrorTarget),slug.shipLantern]:null};
}
(async()=>{
 const results=[];
 for(const arm of ['stock','candidate','head','headplus'])results.push(await run(arm));
 fs.writeFileSync(path.join(__dirname,'results.json'),JSON.stringify(results,null,2)+'\n');
 console.log(JSON.stringify(results));
})().catch(e=>{console.error(e);process.exitCode=1});
