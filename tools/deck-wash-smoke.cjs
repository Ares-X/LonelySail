// Local deck water balance, real vessel vertices, and one dry-weather overtop.
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const assert=require('node:assert/strict');
const path=require('node:path');
const {createDeckWater}=require('../src/vessels/deck-water.js');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright-core');
const game=pathToFileURL(path.resolve(process.argv[2] || qaGamePath())).href;

function verifyBalance(){
  const mass=wash=>wash.water.reduce((total,value)=>total+value,0);
  const check=(wash,across,along,dt)=>{
    const before=mass(wash)+wash.influx.reduce((total,value)=>total+value,0);
    const shed=wash.advance(across,along,dt,9);
    assert.ok(Math.abs(before-mass(wash)-shed)<1e-10,'deck balance must conserve water');
    wash.influx.fill(0);
    return shed;
  };
  const level=createDeckWater();
  check(level,0,0,.02);
  assert.equal(mass(level),0);
  assert.equal(level.visible,false);
  const port=createDeckWater(), starboard=createDeckWater();
  port.influx[4]=1.4; starboard.influx[5]=1.4;
  assert.ok(check(port,.32,.24,.02)>.4,'excess water spills over a full cell');
  check(starboard,-.32,.24,.02);
  assert.ok(port.water[4]>port.water[5] && port.water[5]>0 && port.water[2]>0);
  assert.ok(port.water[2]>port.water[0],'bow water must reach the waist before the stern');
  for(let i=0;i<6;i++) assert.ok(Math.abs(port.water[i]-starboard.water[i^1])<1e-10);
  const whole=createDeckWater(), split=createDeckWater();
  whole.water[3]=split.water[3]=.5;
  check(whole,.25,.18,.04);
  for(let i=0;i<2;i++) check(split,.25,.18,.02);
  for(let i=0;i<6;i++) assert.ok(Math.abs(whole.water[i]-split.water[i])<.001);
  for(let i=0;i<700;i++) check(port,0,0,.02);
  assert.ok(mass(port)<.001 && port.wood.some(damp=>damp>.08),'water drains before soaked boards dry');
}

async function verifyGame(browser){
  const page=await browser.newPage({viewport:{width:820,height:540},reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  try{
    await page.addInitScript(()=>{
      let seed=0x51a17;
      Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    });
    await page.goto(game+'?test&scene=18');
    await page.waitForFunction(()=>window.sailQA?.rendererReady);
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
      function atRail(i){return sailQA.M4.xform(sailQA.Boat.model,sailQA.DeckWash.rails[i]);}
      try{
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
        const savedModel=sailQA.Boat.model;
        sailQA.Boat.model=sailQA.M4.trs([sailQA.Boat.x,sailQA.Boat.y,sailQA.Boat.z],sailQA.Boat.heading,-.24,.38);
        for(let i=0;i<22;i++) sailQA.DeckWash.update(sailQA.Boat,.02,9);
        const after=Array.from(sailQA.DeckWash.water);
        sailQA.Boat.model=savedModel;
        sailQA.DeckWash.packed.set(splash);
        return {clear,rainOnly,bowHead,first,after};
      }finally{sailQA.Waves.height=water;}
    });
    assert.equal(probe.clear,true);
    assert.equal(probe.rainOnly,true);
    assert.ok(probe.bowHead[4]>1 && probe.bowHead.every((v,i)=>i===4 || !v));
    assert.ok(probe.first[4]>.2 && probe.first[0]===0 && probe.first[1]===0);
    assert.ok(probe.after[4]<probe.first[4] && probe.after[2]+probe.after[3]>0);

    const result=await page.evaluate(()=>{
      const colors=sailQA.program(sailQA.VS_BOAT,sailQA.PREC+`in vec2 vWash; out vec4 o;
        void main(){o=vec4(vWash,0.,1.);}`,'deck wash vertices');
      const tex=sailQA.makeTex(1,1,false), fbo=sailQA.makeFBO(tex,'deck wash readout');
      const points=sailQA.DeckWash.rails.map(([x,,z])=>[x,z]).concat([[0,0]]);
      const expected=[];
      const read=[];
      sailQA.gl.disable(sailQA.gl.DEPTH_TEST); sailQA.gl.disable(sailQA.gl.BLEND);
      sailQA.gl.bindFramebuffer(sailQA.gl.FRAMEBUFFER,fbo); sailQA.gl.viewport(0,0,1,1);
      sailQA.gl.useProgram(colors.p);
      sailQA.setU(colors,'uModel',sailQA.M4.ident());
      sailQA.setU(colors,'uDeckWash',sailQA.DeckWash.packed);
      for(const [x,z] of points) {
        const mesh=sailQA.makeVAO([
          {loc:0,size:3,data:new Float32Array([x-.035,0,z-.035,x+.035,0,z-.035,x,0,z+.035])},
          {loc:1,size:3,data:new Float32Array([0,1,0,0,1,0,0,1,0])},
          {loc:3,size:1,data:Float32Array.of(sailQA.vesselMaterial.washDeck,sailQA.vesselMaterial.washDeck,sailQA.vesselMaterial.washDeck)}
        ]);
        const matrix=new Float32Array(16);
        matrix[0]=40; matrix[9]=40; matrix[12]=-40*x; matrix[13]=-40*z; matrix[15]=1;
        sailQA.setU(colors,'uVP',matrix);
        sailQA.gl.bindVertexArray(mesh.vao); sailQA.gl.drawArrays(sailQA.gl.TRIANGLES,0,3);
        const pixel=new Uint8Array(4);
        sailQA.gl.readPixels(0,0,1,1,sailQA.gl.RGBA,sailQA.gl.UNSIGNED_BYTE,pixel);
        read.push(Array.from(pixel).slice(0,2));
        const fore=sailQA.clamp(z/sailQA.junkDeckWashSpan,-1,1), longitudinal=sailQA.smooth(0,1,Math.abs(fore));
        const bank=sailQA.smooth(-.7,.7,x), values=sailQA.DeckWash.packed, i=fore<0?0:8;
        expected.push([0,1].map(c=>sailQA.lerp(sailQA.lerp(values[6+c],values[i+2+c],longitudinal),
          sailQA.lerp(values[4+c],values[i+c],longitudinal),bank)));
        sailQA.gl.deleteVertexArray(mesh.vao);
        for(const buffer of Object.values(mesh.bufs)) sailQA.gl.deleteBuffer(buffer);
      }
      sailQA.gl.bindFramebuffer(sailQA.gl.FRAMEBUFFER,null);
      sailQA.gl.deleteFramebuffer(fbo); sailQA.gl.deleteTexture(tex); sailQA.gl.deleteProgram(colors.p);
      sailQA.Cam.mode=3; sailQA.Cam.dbgFov=44;
      sailQA.Cam.dbgPos=sailQA.M4.xform(sailQA.Boat.model,[2.95,4.45,2.55]);
      sailQA.Cam.dbgTgt=sailQA.M4.xform(sailQA.Boat.model,[.16,.81,2.1]); sailQA.Cam.update(0);
      const snapshot=()=>{
        sailQA.render();
        const data=new Uint8Array(sailQA.RT.w*sailQA.RT.h*4);
        sailQA.gl.readPixels(0,0,sailQA.RT.w,sailQA.RT.h,sailQA.gl.RGBA,sailQA.gl.UNSIGNED_BYTE,data);
        return data;
      };
      const wet=snapshot();
      sailQA.DeckWash.visible=false;
      const dry=snapshot();
      let affected=0;
      for(let i=0;i<dry.length;i+=4){
        if(Math.max(Math.abs(dry[i]-wet[i]),Math.abs(dry[i+1]-wet[i+1]),Math.abs(dry[i+2]-wet[i+2]))>=12) affected++;
      }
      sailQA.DeckWash.visible=true;
      return {read,expected,affected,gl:sailQA.gl.getError()};
    });
    assert.equal(result.gl,0);
    assert.ok(result.affected>70,JSON.stringify(result));
    for(let i=0;i<result.read.length;i++)for(let c=0;c<2;c++)
      assert.ok(Math.abs(result.read[i][c]/255-result.expected[i][c])<1/255+1e-4,JSON.stringify(result));
    if(process.env.DECK_WASH_CAPTURE_DIR){
      for(const wet of [false,true]){
        await page.evaluate(wet=>{sailQA.DeckWash.visible=wet;sailQA.render();},wet);
        await page.screenshot({path:path.join(process.env.DECK_WASH_CAPTURE_DIR,(wet?'wet':'dry')+'.png')});
      }
    }
    const reset=await page.evaluate(()=>{
      const original=Array.from(sailQA.DeckWash.packed);
      sailQA.Boat.x+=620; sailQA.Boat.model[12]=sailQA.Boat.x;
      sailQA.rebaseVoyage(null);
      const same=sailQA.DeckWash.packed.every((v,i)=>v===original[i]);
      const junk=sailQA.Boat.ship;
      sailQA.UI.board(sailQA.FLEET.find(ship=>ship.id==='sloop'));
      sailQA.UI.board(junk);
      return {same,dry:sailQA.DeckWash.water.every(v=>v===0) && sailQA.DeckWash.wood.every(v=>v===0),gl:sailQA.gl.getError()};
    });
    assert.deepEqual(reset,{same:true,dry:true,gl:0});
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
  verifyBalance();
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL || 'chrome',
    args:process.platform==='darwin'?['--use-angle=metal']:[]});
  try {await verifyGame(browser);} finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
