'use strict';

const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {launchBrowser}=require('./browser.cjs');
const {webgpuArgs}=require('./webgpu/run.cjs');

// Run the actual sampling functions from all four consumer shaders, not a JS
// rewrite. 0/1 on the two layers makes the resulting red equal to the history
// weight, including the half-pixel overlap at each strip and the longitude seam.
const shaders=['ocean','sky','sky-reflection','island'].map(name=>{
  const source=readFileSync(join(__dirname,'../src/shaders/wgsl',name+'.frag.wgsl'),'utf8');
  const fn=name=>source.slice(source.indexOf('fn '+name+'(')).split('\n}')[0]+'\n}';
  return {name,source:fn('blendShowerLayers')+'\n'+fn('sampleShowerAtlas'),byRef:name!=='ocean'};
});

async function exercise(shaders){
  const adapter=await navigator.gpu.requestAdapter();
  const device=await adapter.requestDevice();
  const sampler=device.createSampler({addressModeU:'repeat',magFilter:'linear',minFilter:'linear'});
  const history=device.createBuffer({size:16*16,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});
  const weights=Float32Array.from({length:64},(_,i)=>i%4!==0 ? 0 : (i%12===0 ? .125 : i%12===4 ? .5 : .875));
  device.queue.writeBuffer(history,0,weights);
  const n=16*3, size=n*4, result=[];
  const output=device.createBuffer({size,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC});
  const read=device.createBuffer({size,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
  for(const {name,source,byRef} of shaders){
    const shader=device.createShaderModule({label:name,code:`
      struct Padded_f32 { @size(16) value:vec4<f32> }
      struct Uniforms { uShowerBlend:array<Padded_f32,16> }
      @group(0) @binding(0) var atlas:texture_2d_array<f32>;
      @group(0) @binding(1) var atlasFilter:sampler;
      @group(0) @binding(2) var<uniform> unnamed:Uniforms;
      @group(0) @binding(3) var<storage,read_write> red:array<f32,48>;
      ${source}
      @compute @workgroup_size(48)
      fn probe(@builtin(local_invocation_id) id:vec3<u32>){
        let w=f32(textureDimensions(atlas,0).x);
        var uv=vec2<f32>(f32(id.x/3u)/16f + (f32(id.x%3u)-1f)*0.5f/w,.5f);
        red[id.x]=sampleShowerAtlas(atlas,atlasFilter,${byRef?'&uv':'uv'}).r;
      }`});
    const faults=(await shader.getCompilationInfo()).messages.filter(message=>message.type==='error');
    if(faults.length)throw Error(name+' WGSL: '+faults.map(message=>message.lineNum+': '+message.message).join('; '));
    const pipeline=await device.createComputePipelineAsync({layout:'auto',compute:{module:shader,entryPoint:'probe'}});
    for(const width of [1536,768]){
      const atlas=device.createTexture({size:[width,1,2],format:'rgba8unorm',usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST});
      for(const layer of [0,1]){
        device.queue.writeTexture({texture:atlas,origin:[0,0,layer]},new Uint8Array(width*4).fill(255*layer),{bytesPerRow:width*4},[width,1,1]);
      }
      const bind=device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[
        {binding:0,resource:atlas.createView({dimension:'2d-array'})},{binding:1,resource:sampler},
        {binding:2,resource:{buffer:history}},{binding:3,resource:{buffer:output}}]});
      const encoder=device.createCommandEncoder(), pass=encoder.beginComputePass();
      pass.setPipeline(pipeline);pass.setBindGroup(0,bind);pass.dispatchWorkgroups(1);pass.end();
      encoder.copyBufferToBuffer(output,0,read,0,size);device.queue.submit([encoder.finish()]);
      await read.mapAsync(GPUMapMode.READ);
      result.push({name,width,samples:Array.from(new Float32Array(read.getMappedRange()))});
      read.unmap();atlas.destroy();
    }
  }
  for(const buffer of [history,output,read])buffer.destroy();
  return result;
}

(async()=>{
  const browser=await launchBrowser({args:webgpuArgs()});
  try{
    const page=await browser.newPage();
    await page.route('https://shader.test/',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><title>Shower atlas sampler</title>'}));
    await page.goto('https://shader.test/');
    const r=await page.evaluate(exercise,shaders);
    for(const {name,width,samples} of r){
      let max=0;
      const weight=i=>[.125,.5,.875][i%3];
      for(let i=0;i<16;i++){
        const a=weight((i+15)%16),b=weight(i);
        const errors=samples.slice(i*3,i*3+3).map((v,j)=>Math.abs(v-[a,(a+b)/2,b][j]));
        max=Math.max(max,...errors);
      }
      assert.ok(max<=1/255,`${name} ${width}: ${max}`);
      console.log(`${name} ${width}: 48 strip/seam values, max error ${max}`);
    }
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
