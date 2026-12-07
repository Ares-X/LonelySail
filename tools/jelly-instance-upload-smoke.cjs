/* Exercise the offline voyage renderer while changing the visible jellyfish list. */
'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require(process.env.PLAYWRIGHT_PATH || 'playwright-core');

(async()=>{
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',
    args:process.platform==='darwin'?['--use-angle=metal']:[]});
  try {
    const page=await browser.newPage({viewport:{width:480,height:270},offline:true});
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    const game=path.resolve(process.argv[2]||path.join(__dirname,'..','lonelysail.html'));
    await page.goto(pathToFileURL(game).href+'?test&scene=lantern-gyre&seed=41');
    await page.waitForFunction(()=>Boolean(window.GAME));
    const result=await page.evaluate(()=>{
      const jelly=LanternJellies, area=SeaRegions.places[4];
      const ox=Globe.dx(area.x-Waves.originX), oz=area.z-Waves.originZ;
      const x=Math.floor((Boat.x-ox)/jelly.spacing)*jelly.spacing+7;
      const z=Math.floor((Boat.z-oz)/jelly.spacing)*jelly.spacing+7;
      const pose=(dx,dz,stamp)=>[x+dx,z+dz,.75,.24,stamp,2.3,0,1];
      const a=pose(0,0,1), b=pose(0,49.8,2), c=pose(0,10,3), d=pose(49.8,0,4);
      jelly.cells=[a,b,c,d];
      jelly.cx=Math.floor(x/jelly.spacing);
      jelly.cz=Math.floor(z/jelly.spacing);

      const writes=[], draws=[], frames=[];
      const originalUpload=gl.bufferSubData, originalDraw=gl.drawElementsInstanced, originalBind=gl.bindVertexArray;
      let bound=null;
      gl.bindVertexArray=function(vao){bound=vao;return originalBind.call(this,vao);};
      gl.bufferSubData=function(...args){
        if(args[2]===jelly.poses)writes.push([args[1],args[3],args[4]]);
        return originalUpload.apply(this,args);
      };
      gl.drawElementsInstanced=function(...args){
        if(bound===jelly.mesh?.vao)draws.push(args[4]);
        return originalDraw.apply(this,args);
      };
      function render(dx,dz,expected){
        Boat.x=ox+x+dx; Boat.z=oz+z+dz;
        S.simT+=1/60;
        writes.length=draws.length=0;
        GAME.render();
        const time=gl.getUniform(jelly.shader.p,jelly.shader.u.uTime);
        const buffer=new Float32Array(expected.length*8);
        gl.bindBuffer(gl.ARRAY_BUFFER,jelly.buffer);
        gl.getBufferSubData(gl.ARRAY_BUFFER,0,buffer);
        const target=new Float32Array(expected.flat());
        const identical=target.every((v,i)=>buffer[i]===v);
        frames.push({identical,time,writes:writes.slice(),draws:draws.slice(),error:gl.getError()});
      }
      try {
        render(0,0,[a,b,c,d]);          // Initial buffer.
        render(.15,0,[a,b,c,d]);        // Motion without a membership change.
        render(-.35,0,[a,b,c]);         // Drop the tail via instance count.
        render(0,0,[a,b,c,d]);          // Restore the tail at a nonzero offset.
        render(0,-.35,[a,c,d]);         // Remove a middle pose and move the following slots.
        return {renderer:LonelySailRenderer.actual,frames};
      } finally {
        gl.bufferSubData=originalUpload; gl.drawElementsInstanced=originalDraw; gl.bindVertexArray=originalBind;
      }
    });
    assert.equal(result.renderer,'three-webgl2');
    assert.deepEqual(result.frames.map(frame=>frame.draws),[[4],[4],[3],[4],[3]]);
    assert.deepEqual(result.frames.map(frame=>frame.writes),[
      [[0,0,32]],[],[],[[96,24,8]],[[32,8,16]]
    ]);
    assert.ok(result.frames.every(frame=>frame.identical && frame.error===0));
    assert.ok(result.frames.every((frame,i)=>i===0 || frame.time>result.frames[i-1].time));
    if(process.env.JELLY_CAPTURE){
      await page.waitForFunction(()=>getComputedStyle(byId('cover-art')).opacity==='0');
      await page.screenshot({path:process.env.JELLY_CAPTURE});
    }
    assert.deepEqual(errors,[]);
    console.log('Jellyfish animation advances on the Three.js voyage renderer while unchanged instance data stays on the GPU.');
  } finally {
    await browser.close();
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
