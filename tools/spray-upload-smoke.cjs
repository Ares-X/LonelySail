// Exercise empty, wrapped and saturated spray through the offline game's renderer.
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require(process.env.PLAYWRIGHT_PATH || 'playwright-core');

async function main() {
  const entry=process.argv[2] || qaGamePath();
  const url=/^https?:\/\//.test(entry) ? new URL(entry) : pathToFileURL(path.resolve(entry));
  url.search='test&scene=fishing-ledge&seed=9848';
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL || 'chrome',
    args:process.platform==='darwin' ? ['--use-angle=metal'] : []});
  try {
    const context=await browser.newContext({offline:url.protocol==='file:',viewport:{width:640,height:360}});
    const page=await context.newPage();
    await page.goto(url.href);
    await page.waitForFunction(()=>!!window.sailQA?.rendererReady);
    const results=await page.evaluate(()=>{
      const rows=[],upload=sailQA.gl.bufferSubData,draw=sailQA.gl.drawArrays;
      const fields=[sailQA.Spray.p,sailQA.Spray.sz,sailQA.Spray.v],widths=[4,1,3];
      let bytes=0,spans=[];
      sailQA.gl.bufferSubData=function(target,offset,source,start=0,length=0){
        if(fields.includes(source)) bytes+=(length || source.length-start)*source.BYTES_PER_ELEMENT;
        return upload.apply(this,arguments);
      };
      sailQA.gl.drawArrays=function(mode,first,count){
        if(mode===sailQA.gl.POINTS && sailQA.gl.getParameter(sailQA.gl.VERTEX_ARRAY_BINDING)===sailQA.Spray.mesh.vao) spans.push([first,count]);
        return draw.apply(this,arguments);
      };
      function snapshot(name){
        bytes=0; spans=[]; sailQA.render();
        // Compare data at the submitted vertex IDs, including dead holes.
        for(const [first,count] of spans){
          for(const [field,data] of fields.entries()){
            const width=widths[field],offset=first*width,values=new Float32Array(count*width);
            sailQA.gl.bindBuffer(sailQA.gl.ARRAY_BUFFER,sailQA.Spray.mesh.bufs[field]);
            sailQA.gl.getBufferSubData(sailQA.gl.ARRAY_BUFFER,offset*4,values);
            if(!values.every((v,i)=>v===data[offset+i]))throw Error('Stale GPU buffer: '+name+' field '+field);
          }
        }
        for(let i=0;i<sailQA.SPRAY_N;i++){
          if(sailQA.Spray.p[i*4+3]>0 && !spans.some(([first,count])=>i>=first && i<first+count))throw Error('Missing live slot '+i+' at '+name);
        }
        rows.push({name,bytes,spans});
      }
      function emit(life){ sailQA.Spray.emit([sailQA.Boat.x,2,sailQA.Boat.z],[1,1,1],0,life); }
      // Move the cursor through the emitter and allow those particles to expire.
      while(sailQA.Spray.next!==sailQA.SPRAY_N-4) emit(.1);
      sailQA.Spray.update(5,[0,0]); snapshot('idle');
      sailQA.fishingSplash(sailQA.Waves.originX+sailQA.Boat.x,sailQA.Waves.originZ+sailQA.Boat.z,.5,'rail-slap');
      snapshot('fishing'); snapshot('repeat');
      sailQA.Spray.shift(256,-512); snapshot('rebased');
      sailQA.Spray.update(5,[0,0]); snapshot('expired');
      // A short-lived middle drop must not hide either live neighbour.
      emit(3); emit(.01); emit(3);
      sailQA.Spray.update(.1,[1,2]); snapshot('hole');
      for(let i=0;i<sailQA.SPRAY_N+1;i++) emit(2);
      snapshot('saturated');
      return {rows,capacity:sailQA.SPRAY_N,error:sailQA.gl.getError()};
    });
    const n=results.capacity,wrap=[[0,7],[n-4,4]];
    assert.deepEqual(results.rows,[
      {name:'idle',bytes:0,spans:[]},
      {name:'fishing',bytes:352,spans:wrap},
      {name:'repeat',bytes:0,spans:wrap},
      {name:'rebased',bytes:352,spans:wrap},
      {name:'expired',bytes:0,spans:[]},
      {name:'hole',bytes:96,spans:[[7,3]]},
      {name:'saturated',bytes:n*32,spans:[[0,n]]}
    ]);
    assert.equal(results.error,0);
    console.log('Spray upload bytes and vertex ranges:',JSON.stringify(results.rows));
  } finally { await browser.close(); }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
