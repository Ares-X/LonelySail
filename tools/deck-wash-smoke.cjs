// Real vessel vertices and one dry-weather overtop in the browser; the water balance is in deck-water.test.cjs.
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {launchBrowser} = require('./browser.cjs');
const {webgpuArgs} = require('./webgpu/run.cjs');
const {installReadback} = require('./qa-readback.cjs');
const game=pathToFileURL(path.resolve(process.argv[2] || qaGamePath())).href;

async function verifyGame(browser){
  const page=await browser.newPage({viewport:{width:820,height:540},reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  try{
    await installReadback(page);
    await page.addInitScript(()=>{
      let seed=0x51a17;
      Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    });
    await page.goto(game+'?test&scene=18');
    await page.waitForFunction(()=>window.sailQA?.rendererReady);
    // WebGPU reports validation faults as events, where WebGL had getError().
    await page.evaluate(()=>{window.gpuFaults=[];sailQA.device.onuncapturederror=event=>window.gpuFaults.push(event.error.message.slice(0,400));});
    const probe=await page.evaluate(()=>{
      const junk=sailQA.FLEET.find(ship=>ship.id==='junk');
      sailQA.UI.board(junk);
      const W=sailQA.Weather.cur;
      Object.assign(W,{rain:0,storm:0,fog:0,fogA:0,skyFog:0,cloud:.15});
      sailQA.Sky.update(W,14);
      sailQA.Boat.wet=0;
      sailQA.Boat.waterborne=true;
      sailQA.DeckWash.reset();
      sailQA.DeckWash.prepare(junk);
      const water=sailQA.Waves.height;
      // The first probe assumes a level deck. The scene may start with
      // enough pitch to drain the bow into the stern over ten updates.
      const savedModel=sailQA.Boat.model;
      function atRail(i){return sailQA.M4.xform(sailQA.Boat.model,sailQA.DeckWash.rails[i]);}
      try{
        sailQA.Boat.model=sailQA.M4.trs([sailQA.Boat.x,sailQA.Boat.y,sailQA.Boat.z],sailQA.Boat.heading,0,0);
        sailQA.Waves.height=()=>-4;
        sailQA.DeckWash.update(sailQA.Boat,.02,9);
        const clear=sailQA.DeckWash.water.every(v=>v===0);
        W.rain=1; sailQA.DeckWash.update(sailQA.Boat,.02,9);
        const rainOnly=sailQA.DeckWash.water.every(v=>v===0);
        W.rain=0;
        const [bowX,bowY,bowZ]=atRail(4);
        sailQA.Waves.height=(x,z)=>Math.hypot(x-bowX,z-bowZ)<.1?bowY+1.05:-4;
        for(let i=0;i<10;i++) sailQA.DeckWash.update(sailQA.Boat,.02,9);
        const bowHead=Array.from(sailQA.DeckWash.head);
        const first=Array.from(sailQA.DeckWash.water);
        const splash=Array.from(sailQA.DeckWash.packed);
        sailQA.Waves.height=()=>-4;
        sailQA.Boat.model=sailQA.M4.trs([sailQA.Boat.x,sailQA.Boat.y,sailQA.Boat.z],sailQA.Boat.heading,-.24,.38);
        for(let i=0;i<22;i++) sailQA.DeckWash.update(sailQA.Boat,.02,9);
        const after=Array.from(sailQA.DeckWash.water);
        sailQA.DeckWash.packed.set(splash);
        return {clear,rainOnly,bowHead,first,after};
      }finally{sailQA.Waves.height=water;sailQA.Boat.model=savedModel;}
    });
    assert.equal(probe.clear,true);
    assert.equal(probe.rainOnly,true);
    assert.ok(probe.bowHead[4]>1 && probe.bowHead.every((v,i)=>i===4 || !v));
    assert.ok(probe.first[4]>.2 && probe.first[0]===0 && probe.first[1]===0);
    assert.ok(probe.after[4]<probe.first[4] && probe.after[2]+probe.after[3]>0);

    const result=await page.evaluate(async()=>{
      // The game's own vessel vertex stage with a fragment stage that writes the interpolated wash out as colour.
      const colors=sailQA.program({vert:sailQA.PR.boat.wgsl.vert,frag:`@fragment fn main(@location(4) vWash: vec2<f32>) -> @location(0) vec4<f32> { return vec4<f32>(vWash, 0.0, 1.0); }`},'deck wash vertices');
      const tex=sailQA.makeTexture({label:'deck wash readout',size:[1,1],format:'rgba8unorm',target:true});
      const target=sailQA.makeTarget({color:[tex]});
      const points=sailQA.DeckWash.rails.map(([x,,z])=>[x,z]).concat([[0,0]]);
      const expected=[];
      const read=[];
      for(const [x,z] of points) {
        const mesh=sailQA.makeMesh([
          {loc:0,size:3,data:new Float32Array([x-.035,0,z-.035,x+.035,0,z-.035,x,0,z+.035])},
          {loc:1,size:3,data:new Float32Array([0,1,0,0,1,0,0,1,0])},
          {loc:3,size:1,data:Float32Array.of(sailQA.vesselMaterial.washDeck,sailQA.vesselMaterial.washDeck,sailQA.vesselMaterial.washDeck)},
          {loc:2,size:3,constant:[0,0,0]},{loc:4,size:2,constant:[0,0]},{loc:5,size:2,constant:[0,0]}
        ],new Uint32Array([0,1,2]));
        const matrix=new Float32Array(16);
        matrix[0]=40; matrix[9]=40; matrix[12]=-40*x; matrix[13]=-40*z; matrix[15]=1;
        sailQA.setU(colors,'uModel',sailQA.M4.ident());
        sailQA.setU(colors,'uDeckWash',sailQA.DeckWash.packed);
        sailQA.setU(colors,'uVP',matrix);
        sailQA.withCommands(()=>{
          sailQA.beginPass(target,{clear:[0,0,0,0],label:'deck wash readout'});
          sailQA.draw(colors,mesh,sailQA.State.overlay);
          sailQA.endPass();
        });
        read.push(Array.from(await readTexture(tex,0,0,1,1)).slice(0,2).map(v=>v*255));
        const fore=sailQA.clamp(z/sailQA.junkDeckWashSpan,-1,1), longitudinal=sailQA.smooth(0,1,Math.abs(fore));
        const bank=sailQA.smooth(-.7,.7,x), values=sailQA.DeckWash.packed, i=fore<0?0:8;
        expected.push([0,1].map(c=>sailQA.lerp(sailQA.lerp(values[6+c],values[i+2+c],longitudinal),
          sailQA.lerp(values[4+c],values[i+c],longitudinal),bank)));
      }
      sailQA.Cam.mode=3; sailQA.Cam.dbgFov=44;
      sailQA.Cam.dbgPos=sailQA.M4.xform(sailQA.Boat.model,[2.95,4.45,2.55]);
      sailQA.Cam.dbgTgt=sailQA.M4.xform(sailQA.Boat.model,[.16,.81,2.1]); sailQA.Cam.update(0);
      const snapshot=()=>{
        sailQA.render();
        const {canvas}=sailQA, plate=new OffscreenCanvas(canvas.width,canvas.height).getContext('2d',{willReadFrequently:true});
        plate.drawImage(canvas,0,0);
        return plate.getImageData(0,0,canvas.width,canvas.height).data;
      };
      const wet=snapshot();
      sailQA.DeckWash.visible=false;
      const dry=snapshot();
      let affected=0;
      for(let i=0;i<dry.length;i+=4){
        if(Math.max(Math.abs(dry[i]-wet[i]),Math.abs(dry[i+1]-wet[i+1]),Math.abs(dry[i+2]-wet[i+2]))>=12) affected++;
      }
      sailQA.DeckWash.visible=true;
      await sailQA.device.queue.onSubmittedWorkDone();
      return {read,expected,affected,faults:window.gpuFaults};
    });
    assert.deepEqual(result.faults,[]);
    assert.ok(result.affected>70,JSON.stringify(result));
    for(let i=0;i<result.read.length;i++)for(let c=0;c<2;c++)
      assert.ok(Math.abs(result.read[i][c]/255-result.expected[i][c])<1/255+1e-4,JSON.stringify(result));
    if(process.env.DECK_WASH_CAPTURE_DIR){
      for(const wet of [false,true]){
        await page.evaluate(wet=>{sailQA.DeckWash.visible=wet;sailQA.render();},wet);
        await page.screenshot({path:path.join(process.env.DECK_WASH_CAPTURE_DIR,(wet?'wet':'dry')+'.png')});
      }
    }
    const reset=await page.evaluate(async()=>{
      const original=Array.from(sailQA.DeckWash.packed);
      sailQA.Boat.x+=620; sailQA.Boat.model[12]=sailQA.Boat.x;
      sailQA.rebaseVoyage(null);
      const same=sailQA.DeckWash.packed.every((v,i)=>v===original[i]);
      const junk=sailQA.Boat.ship;
      sailQA.UI.board(sailQA.FLEET.find(ship=>ship.id==='sloop'));
      sailQA.UI.board(junk);
      return {same,dry:sailQA.DeckWash.water.every(v=>v===0) && sailQA.DeckWash.wood.every(v=>v===0),faults:await sailQA.device.queue.onSubmittedWorkDone().then(()=>window.gpuFaults)};
    });
    assert.deepEqual(reset,{same:true,dry:true,faults:[]});
    await page.goto(game+'?test&scene=squall-passage');
    await page.waitForFunction(()=>window.sailQA?.rendererReady);
    const natural=await page.evaluate(()=>{
      sailQA.UI.board(sailQA.FLEET.find(ship=>ship.id==='junk'));
      sailQA.DeckWash.reset();
      sailQA.Boat.wet=0;
      const weather=sailQA.Weather.update;
      sailQA.Weather.update=function(dt){weather.call(this,dt);this.cur.rain=0;};
      try{
        let first=null,maxFilm=0,impacts=0;
        for(let i=0;i<2200;i++){
          sailQA.Keys.KeyD=i>=120 && i<165;
          sailQA.step(.02,0);
          const head=Array.from(sailQA.DeckWash.head), film=Array.from(sailQA.DeckWash.water);
          if(!first && Math.max(...head)>.03) first={time:sailQA.S.simT,head,film};
          maxFilm=Math.max(maxFilm,...film);
          if(sailQA.S.slam>0) impacts++;
        }
        return {first,maxFilm,impacts,wave:sailQA.Waves.Hs,rainWetness:sailQA.Boat.wet};
      }finally{
        sailQA.Keys.KeyD=false;
        sailQA.Weather.update=weather;
      }
    });
    assert.ok(natural.first && natural.maxFilm>.06 && natural.impacts>0,JSON.stringify(natural));
    assert.equal(natural.rainWetness,0);
    const source=natural.first.head.indexOf(Math.max(...natural.first.head));
    assert.ok(natural.first.film[source]>0,'the first significant wave wets its own cell');
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({probe,result,reset,natural}));
  } finally {await page.close();}
}
(async()=>{
  const browser=await launchBrowser({args:webgpuArgs()});
  try {await verifyGame(browser);} finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
