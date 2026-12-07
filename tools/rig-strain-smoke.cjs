'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright-core');
const {grantFixtureHull,waitForFixtureHull}=require('./fleet-fixture.cjs');

async function measure(page,id) {
  await grantFixtureHull(page,id);
  await page.keyboard.press('b');
  await page.locator('#fleet-list [data-ship="'+id+'"]').click();
  await waitForFixtureHull(page,id);
  const result=await page.evaluate(async()=>{
    const sails=sailQA.vessel.sails, plan=sailQA.vessel.flexMasts, dt=.02;
    const state=()=>({...sailQA.Boat, model:sailQA.M4.ident(), area:1, spill:0, boom:-.62, yard:.39, jib:.31,
      pv:0,rv:0,yawRate:0,pitch:0,roll:0,u:0,v:0,vy:0,airRig:null,sailLoadRevision:0,
      get sailLoads() {return this.airRig?.loads;}});
    const on=state(), off=state(), tones=[], elapsed=[];
    let forceError=0, capError=0, probe;
    const oldAir=sailQA.Boat.airRig, oldArea=sailQA.Boat.area, play=sailQA.Snd.soundRigStrain, position=sailQA.Snd.fxPan;
    sailQA.Snd.soundRigStrain=function(strain,event) {
      tones.push(event.id); elapsed.push(event.time);
      sailQA.Snd.fxPan=function(...args) {
        const out=position.apply(this,args);
        out.connect(probe);
        return out;
      };
      try { play.call(this,strain,event); }
      finally { sailQA.Snd.fxPan=position; }
    };
    const segment=(x,z,area,ticks,presentation)=>{
      on.area=off.area=sailQA.Boat.area=area;
      for(let i=0;i<ticks;i++) {
        sailQA.RigStrain.enabled=true;
        const a=sailQA.sailForces(on,sails,x,z,dt,plan);
        sailQA.RigStrain.enabled=false;
        const b=sailQA.sailForces(off,sails,x,z,dt,plan);
        for(const key of Object.keys(a)) forceError=Math.max(forceError,Math.abs(a[key]-b[key]));
        sailQA.RigStrain.enabled=true;
        for(const mast of on.airRig.strain.masts)
          capError=Math.max(capError,Math.hypot(mast.bendX,mast.bendZ)-mast.maxBend);
        if (i%presentation===0) {
          sailQA.Boat.airRig=on.airRig;
          sailQA.Snd.updateRigStrain(); sailQA.Snd.updateRigStrain();
        }
      }
      const strain=on.airRig.strain;
      return {event:strain.event.id,load:Math.max(...strain.masts.map(mast=>mast.load)),
        displacement:strain.masts.map(mast=>Math.hypot(mast.bendX,mast.bendZ)),medial:strain.masts[0].bendX};
    };
    // This is the same vertex routine used by colour, depth and rope strokes
    // with values bound through the same path as the normal vessel draw.
    function measureVertexDisplacement(strain) {
      const p=sailQA.gl.createProgram(), frag=sailQA.compile(sailQA.gl.FRAGMENT_SHADER,sailQA.PREC+'void main(){}');
      const vert=sailQA.compile(sailQA.gl.VERTEX_SHADER,sailQA.PREC+sailQA.GLSL_RIG_FLEX+`
        layout(location=0) in vec3 point; out vec3 result;
        void main(){result=flexRigPoint(point);gl_Position=vec4(0.,0.,0.,1.);}`);
      sailQA.gl.attachShader(p,vert); sailQA.gl.attachShader(p,frag);
      sailQA.gl.transformFeedbackVaryings(p,['result'],sailQA.gl.INTERLEAVED_ATTRIBS); sailQA.gl.linkProgram(p);
      if(!sailQA.gl.getProgramParameter(p,sailQA.gl.LINK_STATUS)) throw Error(sailQA.gl.getProgramInfoLog(p));
      sailQA.gl.useProgram(p);
      const program={p,u:sailQA.loadUniformLocations(p)};
      const points=new Float32Array(strain.masts.flatMap(m=>[.15,m.top,m.z, -.25,m.base,m.z, .4,(m.base+m.top)*.5,m.z+.18]));
      const input=sailQA.makeVAO([{loc:0,size:3,data:points}]), output=sailQA.gl.createBuffer();
      const data=new Float32Array(points.length), fb=sailQA.gl.createTransformFeedback();
      let worst=0;
      try {
        const count=sailQA.bindRigFlex(program,on,sailQA.vessel);
        for(const angle of [0,.41,-.76]) {
          const offset=angle ? -.84 : 0, model=sailQA.M4.trs([0,0,offset],angle,0,0);
          sailQA.setU(program,'uRigFlexTransform',[model[0],model[8],offset,count]);
          sailQA.gl.bindVertexArray(input.vao); sailQA.gl.bindTransformFeedback(sailQA.gl.TRANSFORM_FEEDBACK,fb);
          sailQA.gl.bindBuffer(sailQA.gl.TRANSFORM_FEEDBACK_BUFFER,output);
          sailQA.gl.bufferData(sailQA.gl.TRANSFORM_FEEDBACK_BUFFER,data.byteLength,sailQA.gl.STREAM_READ);
          sailQA.gl.bindBufferBase(sailQA.gl.TRANSFORM_FEEDBACK_BUFFER,0,output);
          sailQA.gl.enable(sailQA.gl.RASTERIZER_DISCARD); sailQA.gl.beginTransformFeedback(sailQA.gl.POINTS);
          sailQA.gl.drawArrays(sailQA.gl.POINTS,0,data.length/3); sailQA.gl.endTransformFeedback(); sailQA.gl.disable(sailQA.gl.RASTERIZER_DISCARD);
          sailQA.gl.bindBufferBase(sailQA.gl.TRANSFORM_FEEDBACK_BUFFER,0,null); sailQA.gl.bindTransformFeedback(sailQA.gl.TRANSFORM_FEEDBACK,null);
          sailQA.gl.bindBuffer(sailQA.gl.TRANSFORM_FEEDBACK_BUFFER,output); sailQA.gl.getBufferSubData(sailQA.gl.TRANSFORM_FEEDBACK_BUFFER,0,data);
          for(let i=0;i<data.length;i+=3) {
            const a=sailQA.M4.xform(model,points.subarray(i,i+3)), b=sailQA.M4.xform(model,data.subarray(i,i+3));
            const d=sailQA.RigStrain.offset(strain,a[1],a[2]);
            worst=Math.max(worst,Math.hypot(b[0]-a[0]-d[0],b[1]-a[1],b[2]-a[2]-d[1]));
          }
        }
      } finally {
        sailQA.gl.bindVertexArray(null); sailQA.gl.bindBuffer(sailQA.gl.TRANSFORM_FEEDBACK_BUFFER,null);
        sailQA.gl.deleteBuffer(output); sailQA.gl.deleteBuffer(input.bufs[0]); sailQA.gl.deleteVertexArray(input.vao);
        sailQA.gl.deleteTransformFeedback(fb); sailQA.gl.deleteProgram(p); sailQA.gl.deleteShader(vert); sailQA.gl.deleteShader(frag);
      }
      return worst;
    }
    function ropeSegments() {
      const rig=sailQA.vessel.runningRig || sailQA.createRunningRig(sailQA.vessel,sailQA.Boat.ship);
      const capture=motion=>{
        sailQA.updateRunningRig(rig,on,0,-1,0,motion);
        return rig.spans.slice();
      };
      const still=capture(0);
      for(const mast of on.airRig.strain.masts) mast.rate=2;
      const moving=capture(1), low=capture(.25);
      let ends=0,motion=0,lowMotion=0;
      for(let i=0;i<still.length;i+=12) {
        for(const offset of [0,1,2,4,5,6]) {
          const a=Math.abs(still[i+offset]-moving[i+offset]);
          const b=Math.abs(still[i+offset]-low[i+offset]);
          motion=Math.max(motion,a); lowMotion=Math.max(lowMotion,b);
          const span=i/12%sailQA.RIG_SPANS;
          if ((span===0 && offset<3) || (span===sailQA.RIG_SPANS-1 && offset>=4)) ends=Math.max(ends,a);
        }
      }
      return {ends,motion,lowMotion,bytes:rig.spans.byteLength+rig.positions.byteLength+rig.normals.byteLength};
    }
    try {
      probe=sailQA.Snd.ctx.createAnalyser();
      const calm=segment(0,0,1,20,1);
      const gust=segment(15,10,1,24,6);
      const audio=new Float32Array(2048);
      let amplitude=0;
      for(let i=0;i<7;i++){
        await new Promise(resolve=>setTimeout(resolve,13));
        probe.getFloatTimeDomainData(audio);
        for(const sample of audio) amplitude=Math.max(amplitude,Math.abs(sample));
      }
      const held=segment(15,10,1,65,15);
      const endpointError=measureVertexDisplacement(on.airRig.strain), rope=ropeSegments();
      const furled=segment(15,10,0,65,15), backed=segment(-15,-10,1,91,15);
      segment(0,0,0,100,10);
      const quiet=segment(0,0,1,180,8);
      return {calm,gust,held,furled,backed,quiet,capError,forceError,tones,elapsed,amplitude,endpointError,rope,gl:sailQA.gl.getError()};
    } finally {
      sailQA.Snd.soundRigStrain=play; sailQA.Snd.fxPan=position; sailQA.Boat.airRig=oldAir; sailQA.Boat.area=oldArea;
    }
  });
  assert.equal(result.gl,0,JSON.stringify(result));
  assert.equal(result.forceError,0);
  assert.ok(result.capError<1e-8);
  assert.equal(result.calm.load,0);
  assert.equal(result.gust.event,1);
  assert.equal(result.held.event,1);
  assert.ok(result.held.displacement.every(metres=>metres>=.05 && metres<=.28));
  assert.ok(result.furled.load<.06);
  assert.ok(result.backed.medial*result.held.medial<0);
  assert.equal(result.backed.event,2);
  assert.equal(result.quiet.event,2);
  assert.ok(result.quiet.load<.01,JSON.stringify(result.quiet));
  assert.deepEqual(result.tones,[1,2]);
  assert.ok(result.amplitude>.001);
  assert.ok(result.endpointError<.0001);
  assert.equal(result.rope.ends,0);
  assert.ok(result.rope.motion>0 && result.rope.motion<.0091 && result.rope.lowMotion<result.rope.motion*.27,JSON.stringify(result.rope));
  console.log(id,JSON.stringify(result));
}

(async()=>{
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL || 'chrome',
    args:process.env.RIG_SOFTWARE?['--use-angle=swiftshader','--enable-unsafe-swiftshader']:
      process.platform==='darwin'?['--use-angle=metal']:[]});
  try {
    const page=await browser.newPage({viewport:{width:580,height:380}}), errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    const html=process.argv[2] || qaGamePath();
    await page.goto(pathToFileURL(path.resolve(html)).href+'?test&seed=20261204');
    await page.waitForFunction(()=>window.sailQA?.rendererReady && sailQA.Ledger.loaded,undefined,{timeout:90000});
    await page.locator('#launch').click();
    await page.waitForFunction(()=>sailQA.Snd.ready && sailQA.Snd.ctx.state==='running');
    // Preview transfer is exercised separately. Avoid a second render workload
    // while checking the native vertex and audio paths during ship switches.
    await page.evaluate(()=>{sailQA.showDockModels=()=>{};});
    await measure(page,'sloop');
    await measure(page,'black-pearl');
    assert.deepEqual(errors,[]);
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
