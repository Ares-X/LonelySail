/* A bird may clear the direct viewport while still appearing in the sea. */
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require(process.env.PLAYWRIGHT_PATH || 'playwright-core');

(async()=>{
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',
    args:process.platform==='darwin'?['--use-angle=metal']:[]});
  try{
    const page=await browser.newPage({viewport:{width:960,height:540}});
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    const game=path.resolve(process.argv[2]||qaGamePath());
    await page.goto(pathToFileURL(game).href+'?test&scene=16');
    await page.waitForFunction(()=>Boolean(window.sailQA?.rendererReady));
    const results=await page.evaluate(()=>{
      const eye=[0,3,0], up=[0,1,0], aspect=16/9, fov=.9, depth=24;
      const perspective=sailQA.M4.persp(fov,aspect,.1,12000);
      const flip=sailQA.M4.ident(); flip[5]=-1;
      const wide=sailQA.M4.ident(); wide[0]=wide[5]=.84;
      const right=depth*Math.tan(fov*.5)*aspect;
      const vp=sailQA.M4.mul(perspective,sailQA.M4.lookAt(eye,[0,3,1],up));
      const mirrorVP=sailQA.M4.mul(wide,sailQA.M4.mul(vp,flip));
      const bird=(x,y,z)=>({kind:'gull',p:[x,y,z],v:[0,0,8],span:1.25,
        ph:0,bank:0,t:0,flapK:0,cBody:[.85,.83,.74],cWing:[.66,.66,.66]});
      const direct=bird(0,3,depth), edge=bird(right+.23,3,depth);
      const reflection=bird(right*1.14,1.5,depth), outside=bird(80,3,depth), back=bird(0,3,-20);
      const radius=.75*reflection.span;
      const reflectionInDirect=sailQA.inView(vp,reflection.p[0],depth,radius,radius,1.5);
      const reflectionInMirror=sailQA.inView(mirrorVP,reflection.p[0],depth,radius,radius,1.5);
      sailQA.Cam.pos=eye;
      sailQA.Birds.list=[direct,edge,reflection,outside,back];
      let uploads=0;
      const bufferSubData=sailQA.gl.bufferSubData;
      sailQA.gl.bufferSubData=function(...args){uploads++;return bufferSubData.apply(this,args);};
      try{
        const sameFrame=sailQA.S.simT;
        const counts=[];
        const build=(view,mirror)=>{sailQA.Birds.build(view,mirror);counts.push(sailQA.Birds.soup.count);};
        build(vp,mirrorVP);
        const visiblePositions=Array.from(sailQA.Birds.soup.P.slice(0,sailQA.Birds.soup.count*3));
        build(vp,sailQA.M4.mul(wide,sailQA.M4.mul(vp,flip)));
        const repeatUploads=uploads;
        const reverse=sailQA.M4.mul(perspective,sailQA.M4.lookAt(eye,[0,3,-1],up));
        build(reverse,sailQA.M4.mul(wide,sailQA.M4.mul(reverse,flip)));
        const turnedZ=sailQA.Birds.soup.P[2];
        const turnUploads=uploads;
        sailQA.Birds.list=[outside];
        build(reverse,sailQA.M4.mul(wide,sailQA.M4.mul(reverse,flip)));
        return {reflectionInDirect,reflectionInMirror,counts,visiblePositions,turnedZ,
          expectedX:[direct.p[0],edge.p[0],reflection.p[0]],repeatUploads,turnUploads,uploads,
          sameSimulationTime:sailQA.S.simT===sameFrame,error:sailQA.gl.getError()};
      }finally{sailQA.gl.bufferSubData=bufferSubData;}
    });
    assert.equal(results.reflectionInDirect,false,'fixture must require the wider mirror view');
    assert.equal(results.reflectionInMirror,true);
    const verticesPerBird=results.counts[2];
    assert.ok(verticesPerBird>0);
    assert.deepEqual(results.counts,[verticesPerBird*3,verticesPerBird*3,verticesPerBird,0]);
    for (let i=0;i<results.expectedX.length;i++) {
      const first=3*i*verticesPerBird;
      const mesh=results.visiblePositions.slice(first,first+3*verticesPerBird);
      assert.ok(mesh.every((value,axis)=>axis%3!==0 || Math.abs(value-results.expectedX[i])<1));
    }
    assert.ok(results.turnedZ<0,'the bird behind the old camera reappears');
    assert.equal(results.repeatUploads,3,'one upload per attribute across repeated renders');
    assert.equal(results.turnUploads,6,'turning the camera rebuilds the visible subset');
    assert.equal(results.uploads,6,'no attribute uploads for an empty visible subset');
    assert.equal(results.sameSimulationTime,true);
    assert.equal(results.error,0);
    assert.deepEqual(errors,[]);
    console.log('Bird mesh culling retained a viewport-edge bird and a reflected bird, refreshed on a same-tick turn, and skipped empty uploads.');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
