// Local deck water balance, real vessel vertices, and one dry-weather overtop.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright-core');
const game=pathToFileURL(path.resolve(process.argv[2] || path.join(__dirname,'..','lonelysail.html'))).href;

function verifyBalance(){
  const source=fs.readFileSync(path.join(__dirname,'../src/vessels/deck-wash.js'),'utf8');
  const setup=()=>vm.runInNewContext(source+'\nDeckWash');
  const mass=wash=>wash.water.reduce((total,value)=>total+value,0);
  const check=(wash,across,along,dt)=>{
    const before=mass(wash)+wash.influx.reduce((total,value)=>total+value,0);
    const shed=wash.advance(across,along,dt,9);
    assert.ok(Math.abs(before-mass(wash)-shed)<1e-10,'deck balance must conserve water');
    wash.influx.fill(0);
    return shed;
  };
  const level=setup();
  check(level,0,0,.02);
  assert.equal(mass(level),0);
  assert.equal(level.visible,false);
  const port=setup(), starboard=setup();
  port.influx[4]=1.4; starboard.influx[5]=1.4;
  assert.ok(check(port,.32,.24,.02)>.4,'excess water spills over a full cell');
  check(starboard,-.32,.24,.02);
  assert.ok(port.water[4]>port.water[5] && port.water[5]>0 && port.water[2]>0);
  assert.ok(port.water[2]>port.water[0],'bow water must reach the waist before the stern');
  for(let i=0;i<6;i++) assert.ok(Math.abs(port.water[i]-starboard.water[i^1])<1e-10);
  const whole=setup(), split=setup();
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
    await page.waitForFunction(()=>window.GAME);
    const probe=await page.evaluate(()=>{
      const junk=FLEET.find(ship=>ship.id==='junk');
      UI.board(junk);
      const W=Weather.cur;
      Object.assign(W,{rain:0,storm:0,fog:0,fogA:0,skyFog:0,cloud:.15});
      Sky.update(W,14);
      Boat.wet=0;
      Boat.waterborne=true;
      DeckWash.reset();
      DeckWash.prepare(junk);
      const water=Waves.height;
      function atRail(i){return M4.xform(Boat.model,DeckWash.rails[i]);}
      try{
        Waves.height=()=>-4;
        DeckWash.update(Boat,.02,9);
        const clear=DeckWash.water.every(v=>v===0);
        W.rain=1; DeckWash.update(Boat,.02,9);
        const rainOnly=DeckWash.water.every(v=>v===0);
        W.rain=0;
        const [bowX,bowY,bowZ]=atRail(4);
        Waves.height=(x,z)=>Math.hypot(x-bowX,z-bowZ)<.1?bowY+1.05:-4;
        for(let i=0;i<10;i++) DeckWash.update(Boat,.02,9);
        const bowHead=Array.from(DeckWash.head);
        const first=Array.from(DeckWash.water);
        const splash=Array.from(DeckWash.packed);
        Waves.height=()=>-4;
        const savedModel=Boat.model;
        Boat.model=M4.trs([Boat.x,Boat.y,Boat.z],Boat.heading,-.24,.38);
        for(let i=0;i<22;i++) DeckWash.update(Boat,.02,9);
        const after=Array.from(DeckWash.water);
        Boat.model=savedModel;
        DeckWash.packed.set(splash);
        return {clear,rainOnly,bowHead,first,after};
      }finally{Waves.height=water;}
    });
    assert.equal(probe.clear,true);
    assert.equal(probe.rainOnly,true);
    assert.ok(probe.bowHead[4]>1 && probe.bowHead.every((v,i)=>i===4 || !v));
    assert.ok(probe.first[4]>.2 && probe.first[0]===0 && probe.first[1]===0);
    assert.ok(probe.after[4]<probe.first[4] && probe.after[2]+probe.after[3]>0);

    const result=await page.evaluate(()=>{
      const colors=program(VS_BOAT,PREC+`in vec2 vWash; out vec4 o;
        void main(){o=vec4(vWash,0.,1.);}`,'deck wash vertices');
      const tex=makeTex(1,1,false), fbo=makeFBO(tex,'deck wash readout');
      const points=DeckWash.rails.map(([x,,z])=>[x,z]).concat([[0,0]]);
      const expected=[];
      const read=[];
      gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
      gl.bindFramebuffer(gl.FRAMEBUFFER,fbo); gl.viewport(0,0,1,1);
      gl.useProgram(colors.p);
      setU(colors,'uModel',M4.ident());
      setU(colors,'uDeckWash',DeckWash.packed);
      for(const [x,z] of points) {
        const mesh=makeVAO([
          {loc:0,size:3,data:new Float32Array([x-.035,0,z-.035,x+.035,0,z-.035,x,0,z+.035])},
          {loc:1,size:3,data:new Float32Array([0,1,0,0,1,0,0,1,0])},
          {loc:3,size:1,data:Float32Array.of(vesselMaterial.washDeck,vesselMaterial.washDeck,vesselMaterial.washDeck)}
        ]);
        const matrix=new Float32Array(16);
        matrix[0]=40; matrix[9]=40; matrix[12]=-40*x; matrix[13]=-40*z; matrix[15]=1;
        setU(colors,'uVP',matrix);
        gl.bindVertexArray(mesh.vao); gl.drawArrays(gl.TRIANGLES,0,3);
        const pixel=new Uint8Array(4);
        gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
        read.push(Array.from(pixel).slice(0,2));
        const fore=clamp(z/junkDeckWashSpan,-1,1), longitudinal=smooth(0,1,Math.abs(fore));
        const bank=smooth(-.7,.7,x), values=DeckWash.packed, i=fore<0?0:8;
        expected.push([0,1].map(c=>lerp(lerp(values[6+c],values[i+2+c],longitudinal),
          lerp(values[4+c],values[i+c],longitudinal),bank)));
        gl.deleteVertexArray(mesh.vao);
        for(const buffer of Object.values(mesh.bufs)) gl.deleteBuffer(buffer);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);
      gl.deleteFramebuffer(fbo); gl.deleteTexture(tex); gl.deleteProgram(colors.p);
      Cam.mode=3; Cam.dbgFov=44;
      Cam.dbgPos=M4.xform(Boat.model,[2.95,4.45,2.55]);
      Cam.dbgTgt=M4.xform(Boat.model,[.16,.81,2.1]); Cam.update(0);
      const snapshot=()=>{
        GAME.render();
        const data=new Uint8Array(RT.w*RT.h*4);
        gl.readPixels(0,0,RT.w,RT.h,gl.RGBA,gl.UNSIGNED_BYTE,data);
        return data;
      };
      const wet=snapshot();
      DeckWash.visible=false;
      const dry=snapshot();
      let affected=0;
      for(let i=0;i<dry.length;i+=4){
        if(Math.max(Math.abs(dry[i]-wet[i]),Math.abs(dry[i+1]-wet[i+1]),Math.abs(dry[i+2]-wet[i+2]))>=12) affected++;
      }
      DeckWash.visible=true;
      return {read,expected,affected,gl:gl.getError()};
    });
    assert.equal(result.gl,0);
    assert.ok(result.affected>70,JSON.stringify(result));
    for(let i=0;i<result.read.length;i++)for(let c=0;c<2;c++)
      assert.ok(Math.abs(result.read[i][c]/255-result.expected[i][c])<1/255+1e-4,JSON.stringify(result));
    if(process.env.DECK_WASH_CAPTURE_DIR){
      for(const wet of [false,true]){
        await page.evaluate(wet=>{DeckWash.visible=wet;GAME.render();},wet);
        await page.screenshot({path:path.join(process.env.DECK_WASH_CAPTURE_DIR,(wet?'wet':'dry')+'.png')});
      }
    }
    const reset=await page.evaluate(()=>{
      const original=Array.from(DeckWash.packed);
      Boat.x+=620; Boat.model[12]=Boat.x;
      rebaseVoyage(null);
      const same=DeckWash.packed.every((v,i)=>v===original[i]);
      const junk=Boat.ship;
      UI.board(FLEET.find(ship=>ship.id==='sloop'));
      UI.board(junk);
      return {same,dry:DeckWash.water.every(v=>v===0) && DeckWash.wood.every(v=>v===0),gl:gl.getError()};
    });
    assert.deepEqual(reset,{same:true,dry:true,gl:0});
    await page.goto(game+'?test&scene=squall-passage');
    await page.waitForFunction(()=>window.GAME);
    const natural=await page.evaluate(()=>{
      UI.board(FLEET.find(ship=>ship.id==='junk'));
      DeckWash.reset();
      Boat.wet=0;
      const weather=Weather.update;
      Weather.update=function(dt){weather.call(this,dt);this.cur.rain=0;};
      try{
        let first=null,maxFilm=0,impacts=0;
        for(let i=0;i<2200;i++){
          Keys.KeyD=i>=120 && i<165;
          GAME.step(.02,0);
          const head=Array.from(DeckWash.head), film=Array.from(DeckWash.water);
          if(!first && Math.max(...head)>.03) first={time:S.simT,head,film};
          maxFilm=Math.max(maxFilm,...film);
          if(S.slam>0) impacts++;
        }
        return {first,maxFilm,impacts,wave:Waves.Hs,rainWetness:Boat.wet};
      }finally{
        Keys.KeyD=false;
        Weather.update=weather;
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
