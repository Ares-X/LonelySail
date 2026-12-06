// Check streamed weather texels without a browser or GPU. The real noise field
// and map implementation are extracted from the standalone game.
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(process.argv[2] || path.join(__dirname,'..','lone_sail_v2.html'),'utf8');
function section(from,to) {
  const start=source.indexOf(from), end=source.indexOf(to,start);
  assert.ok(start>=0 && end>start,'source section: '+from);
  return source.slice(start,end);
}
const implementation = section('const TAU =','/* ---------------- GL helpers') +
  section('function ihash(','/* ---------------- Weather state') +
  section('const DEPARTURE =','function chartedSea(') +
  section('const WMap =','/* ---------------- Islands');

function harness(idle=true) {
  const callbacks=[],uploads=[],document={hidden:false};
  let clock=0,paused=false,api;
  const gl={
    createTexture:()=>({}),bindTexture(){},texImage2D(){},texParameteri(){},
    texSubImage2D(...args) {
      uploads.push({data:Uint8Array.from(args.at(-1)),before:[api.map.cx,api.map.cz]});
    }
  };
  const enqueue=callback=>{callbacks.push(callback);return callbacks.length;};
  const window=idle?{requestIdleCallback:enqueue}:{};
  const S={wt:0},position={x:-275712,z:54016};
  const Weather={absX:()=>position.x,absZ:()=>position.z};
  api=new Function('gl','window','document','performance','setTimeout','S','Weather','modalPaused',
    'let runtimeHalted=false;\n'+implementation+
    '\nreturn {map:WMap,field:Field,globe:Globe,halt:()=>{runtimeHalted=true;}};')(
      gl,window,document,{now:()=>clock+=.1},enqueue,S,Weather,()=>paused);
  const {map,field}=api;
  function reference() {
    const n=map.N,cell=map.size/n,drift=field.drift(S.wt);
    const cx=Math.round((position.x-drift[0])/cell)*cell,cz=Math.round((position.z-drift[1])/cell)*cell;
    const pixels=new Uint8Array(n*n*4);
    for(let y=0;y<n;y++)for(let x=0;x<n;x++) {
      const air=field.air(cx+(x+.5-n/2)*cell,cz+(y+.5-n/2)*cell),offset=4*(y*n+x);
      pixels[offset]=Math.round(255*air.cover);pixels[offset+1]=Math.round(255*air.storm);pixels[offset+3]=255;
    }
    return {cx,cz,pixels};
  }
  function tick(remaining=10) {
    assert.equal(callbacks.length,1,'at most one pending weather-map callback');
    callbacks.shift()({didTimeout:false,timeRemaining:()=>remaining});
  }
  function drain() {
    let turns=0;
    while(callbacks.length) {assert.ok(++turns<=map.N+1,'bounded work queue');tick();}
    return turns;
  }
  function check(expected) {
    assert.deepEqual([map.cx,map.cz],[expected.cx,expected.cz]);
    assert.deepEqual(map.data,expected.pixels,'same bytes as the original full-map sampler');
    assert.deepEqual(uploads.at(-1).data,expected.pixels,'the complete map reaches the GPU');
  }
  map.init();map.build();check(reference());
  return {...api,callbacks,uploads,document,S,position,reference,tick,drain,check,pause:value=>{paused=value;}};
}

for(const idle of [true,false]) {
  const h=harness(idle),m=h.map;
  const startData=m.data,startCenter=[m.cx,m.cz];
  h.position.x+=9000;
  const wanted=h.reference();
  for(let i=0;i<100;i++)m.update();
  assert.equal(h.callbacks.length,1,'repeated updates share one request');
  assert.equal(h.uploads.length,1,'starting a job must not upload partial data');
  const job=m.work;h.tick();
  assert.ok(job.row>0 && job.row<=8,'one slice handles at most eight rows');
  assert.equal(m.data,startData,'visible buffer stays intact while rows are filled');
  assert.deepEqual([m.cx,m.cz],startCenter,'visible origin stays with the old texture');
  h.drain();h.check(wanted);
  assert.deepEqual(h.uploads.at(-1).before,startCenter,'centre changes only after the texture upload');

  // Movement inside the captured map's margin must not restart a job each frame.
  h.position.z+=9000;m.update();const moving=m.work;h.tick();
  const movingExpected=h.reference();
  h.position.x+=1;
  for(let i=0;i<100;i++)m.update();
  assert.equal(m.work,moving);h.drain();h.check(movingExpected);

  // A teleport during generation supersedes its destination, using the same spare buffer.
  h.position.x+=9000;m.update();h.tick();const stale=m.work,oldVisible=m.data;
  const beforeTeleport=h.uploads.length;
  h.position.x-=68000;h.position.z-=43000;h.S.wt=1800;
  const relocated=h.reference();m.update();
  assert.notEqual(m.work,stale);assert.equal(m.work.data,stale.data);
  assert.equal(m.data,oldVisible);assert.equal(m.work.row,0);
  h.drain();h.check(relocated);assert.equal(h.uploads.length,beforeTeleport+1);

  // Returning to the currently displayed map cancels the unnecessary work.
  const home={...h.position};h.position.x+=9000;m.update();h.tick();
  const beforeCancel=h.uploads.length;
  Object.assign(h.position,home);m.update();
  assert.equal(m.work,null);h.drain();assert.equal(h.uploads.length,beforeCancel);

  // Paused and hidden pages do not chain timer/idle work; sailing resumes it.
  h.position.z+=9000;m.update();h.pause(true);h.tick();
  assert.equal(h.callbacks.length,0);assert.equal(m.work.row,0);
  h.pause(false);m.update();h.document.hidden=true;h.tick();
  assert.equal(h.callbacks.length,0);assert.equal(m.work.row,0);
  h.document.hidden=false;m.update();h.tick(0);
  assert.equal(m.work.row,1,'a zero-budget idle turn makes just one row of progress');
  h.drain();h.check(h.reference());

  // Weather is periodic east/west. Crossing its seam keeps the original sampler's bytes.
  const periodic=m.data.slice();h.position.x+=h.globe.width;
  m.update();h.drain();h.check(h.reference());
  // The cell lattice does not divide the circumference, so compare at equal
  // air coordinates rather than expecting a pixel-for-pixel shifted texture.
  assert.equal(periodic.length,m.data.length);
  const a=h.field.air(-275712+38399,54016),b=h.field.air(-275712+38399+h.globe.width,54016);
  assert.deepEqual(a,b);

  // Explicit rebuilds retain the startup contract and invalidate a pending job.
  h.position.z+=9000;m.update();h.tick();
  const explicit=h.reference(),beforeBuild=h.uploads.length;m.build();h.check(explicit);
  h.drain();assert.equal(h.uploads.length,beforeBuild+1);
  h.position.z+=9000;m.update();h.halt();h.tick();
  assert.equal(h.callbacks.length,0,'a halted renderer does not keep filling maps');
  console.log((idle?'requestIdleCallback':'setTimeout')+': byte identity, atomic swap, rebasing, cancellation, pause and bounded scheduling passed');
}
