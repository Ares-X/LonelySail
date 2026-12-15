import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {anchors,deskY,duration,poseAt,project,rightSleeve} from './pose.mjs';
import {wetRubGain,wetRubTrack,createWetRub} from './wet-rub.mjs';
const dist=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
test('bending changes only the drop late in the gesture, retains the same shoulder and cuff',()=>{
 for(let i=0;i<=516;i++){
  const s=poseAt(i/100),r=rightSleeve(s);
  assert.deepEqual(r.wrist,s.right.map((v,i)=>v+[13,1,-.9][i]));
  if(s.t<=3.63){assert.equal(r.weight,0);assert.equal(r.joint,null);continue;}
  assert.ok(r.weight>0&&r.weight<=1);
  assert.ok(Math.abs(dist(r.shoulder,r.joint)-94)<1e-10&&Math.abs(dist(r.wrist,r.joint)-97)<1e-10);
  assert.ok(r.joint[1]+10<deskY&&r.joint[2]<s.center[2]-10);
 }
 const end=rightSleeve(poseAt(duration));
 assert.equal(end.weight,1);assert.ok(end.joint[1]>209);
 for(const yaw of [-20,0,20]){
  const a=project(end.shoulder,yaw),b=project(end.joint,yaw),c=project(end.wrist,yaw);
  const mid=a.map((p,i)=>.25*p+.50*project(end.oldBend,yaw)[i]+.25*c[i]);
  assert.ok(dist(b,mid)>=9.5);
 }
});
test('PCM has one short damp rub only during moving contact; no events for pool, set-down or release',()=>{
 for(const rate of [44100,48000]){
  const pcm=wetRubTrack(rate),first=pcm.findIndex(v=>v!==0),last=pcm.findLastIndex(v=>v!==0);
  assert.ok(first/rate>anchors.stroke&&last/rate<anchors.wiped);
  assert.ok((last-first)/rate>=.24&&(last-first)/rate<=.37);
  let energy=0,peak=0;
  for(let i=first;i<=last;i++){
   const s=poseAt(i/rate);assert.ok(s.rubContact&&s.u>.245&&s.u<.758);
   energy+=pcm[i]**2;peak=Math.max(peak,Math.abs(pcm[i]));
  }
  const rms=Math.sqrt(energy/(last-first+1));
  assert.ok(rms>.003&&rms<.02);assert.ok(peak>.015&&peak<.10);
  assert.deepEqual(pcm,wetRubTrack(rate));
 }
 for(const t of [0,.9,anchors.ragOn,anchors.stroke,anchors.wiped,anchors.ragOff,anchors.seated,anchors.released,duration])assert.equal(wetRubGain(t),0);
 assert.throws(()=>wetRubTrack(10),/sample rate/);
});
test('audio context requires explicit prepare; overlapping restarts and repeated pause release the old node',async()=>{
 let prepared=0,launched=[];
 const ctx={sampleRate:44100,state:'suspended',currentTime:3,destination:{},
  createBuffer(){return {copyToChannel(){}};},createBufferSource(){
   const f={start(...args){f.args=args;},stop(){assert.ok(!f.stopped);f.stopped=true;},connect(){},disconnect(){f.disconnected=true;}};launched.push(f);return f;
  },async resume(){ctx.state='running';},close(){ctx.state='closed';}};
 const sound=createWetRub(()=>{prepared++;return ctx;});
 assert.equal(prepared,0);assert.equal(sound.start(0),null);
 await sound.prepare();await sound.prepare();assert.equal(prepared,1);
 const a=sound.start(0);assert.equal(a(),0);
 const b=sound.start(2.09);assert.ok(launched[0].stopped&&launched[0].disconnected);
 near(b(),2.09);ctx.currentTime=3.114;near(b(),2.19);
 sound.stop();sound.stop();assert.ok(launched[1].stopped&&launched[1].disconnected);
 await sound.close();assert.equal(ctx.state,'closed');
});
function near(a,b){assert.ok(Math.abs(a-b)<1e-9,a+' != '+b);}
test('preview restores wet rub at the departure playhead and cleans up every leave',async()=>{
 const p=previewHost();
 p.author.seek(2.01);
 p.click('#rub');await settled();
 p.click('#toggle');await settled();
 assert.equal(p.author.playhead().master,'audio');
 // Leave between frames, without relying on visibilitychange to save the clock.
 p.contexts[0].currentTime=p.contexts[0].sources[0].when+.08;
 near(p.author.playhead().seconds,2.09);
 p.transition('pagehide');await settled();
 const departed=p.author.playhead().seconds;
 assert.equal(p.frames.size,0);
 assert.equal(p.contexts[0].closed,1);
 p.transition('pageshow');p.click('#toggle');await settled();
 assert.equal(p.author.playhead().master,'audio');
 assert.equal(p.contexts.length,2);
 near(departed,2.09);
 near(p.contexts[1].sources[0].offset,2.09);
 p.transition('pagehide');await settled();
 assert.equal(p.frames.size,0);
 assert.equal(p.author.playhead().running,false);
 assert.deepEqual(p.contexts.map(c=>[c.closed,c.sources.length,c.sources[0].stops,c.sources[0].disconnects]),[[1,1,1,1],[1,1,1,1]]);
});
test('a pending audio resume cannot reattach after the preview leaves',async()=>{
 let finishResume;
 const pending=new Promise(resolve=>{finishResume=resolve;});
 const p=previewHost(pending);
 p.author.seek(2.09);p.click('#rub');p.click('#toggle');
 assert.equal(p.contexts.length,1);
 assert.ok(p.contexts[0].resumed>0);
 assert.equal(p.contexts[0].sources.length,0);
 p.transition('pagehide');await settled();
 p.transition('pageshow');p.click('#toggle');await settled();
 finishResume();await settled();
 assert.equal(p.author.playhead().master,'audio');
 assert.deepEqual(p.contexts.map(c=>[c.closed,c.sources.length]),[[1,0],[0,1]]);
 near(p.contexts[1].sources[0].offset,2.09);
 p.transition('pagehide');await settled();
 assert.equal(p.frames.size,0);
 assert.deepEqual(p.contexts.map(c=>c.closed),[1,1]);
 assert.equal(p.contexts[1].sources[0].stops,1);
});
function settled(){return new Promise(resolve=>setImmediate(resolve));}
function previewHost(firstResume){
 // Run the actual preview's controls, replacing only browser surfaces and the painter.
 const html=readFileSync(new URL('./preview.html',import.meta.url),'utf8');
 const script=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].at(-1)[1];
 const lifecycle=new EventTarget(), document=new EventTarget(), nodes=new Map();
 const contexts=[],frames=new Set();let frame=0;
 document.querySelector=key=>{
  if(!nodes.has(key))nodes.set(key,{setAttribute(){}});
  return nodes.get(key);
 };
 const window={addEventListener:lifecycle.addEventListener.bind(lifecycle)};
 function context(){
  const gate=contexts.length===0?firstResume:undefined;
  const ctx={state:'suspended',sampleRate:44100,currentTime:3,destination:{},closed:0,resumed:0,sources:[],
   createBuffer(){return {copyToChannel(){}};},
   createBufferSource(){
    const n={stops:0,disconnects:0,connect(){},start(when,offset){Object.assign(n,{when,offset});},
     stop(){n.stops++;},disconnect(){n.disconnects++;}};
    ctx.sources.push(n);return n;
   },
   async resume(){ctx.resumed++;if(gate)await gate;if(ctx.state==='closed')throw Error('Audio context is closed');ctx.state='running';},
   async close(){ctx.closed++;ctx.state='closed';}};
  contexts.push(ctx);return ctx;
 }
 runInNewContext(script,{window,document,MaudAuthor:{duration,drawMaud:(_canvas,t)=>poseAt(t),createWetRub:()=>createWetRub(context)},
  performance:{now:()=>1000},requestAnimationFrame(){frames.add(++frame);return frame;},cancelAnimationFrame:id=>frames.delete(id)});
 return {author:window.maudAuthor,contexts,frames,click:key=>nodes.get(key).onclick(),
  transition:name=>lifecycle.dispatchEvent(Object.assign(new Event(name),{persisted:true}))};
}
