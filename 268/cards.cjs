const {readModule}=require('../tools/wgsl-sources.cjs'),{qaGameURL}=require('../tools/qa-build.cjs'),{launchBrowser}=require('../tools/browser.cjs'),{seedGame,applyFixedQuality}=require('../tools/performance-scenes.cjs'),fs=require('fs');
const folder='output/evidence/268',tag=process.argv[2],slot=require('../tools/gpu-lock.cjs').acquireGpuSlot('gray cards #268');
const sources={};
for(const [key,file] of Object.entries({isl:'island',boat:'boat',propColourUv:'three-4',propMapped:'three-5'})){
 let f=readModule('src/shaders/wgsl',file+'.frag.wgsl');
 const prop=key.startsWith('prop');
 const sun=prop?'uSceneSunDir':'uSunDir';
 const prefix=`var<private> cardN: vec3<f32>;
 @fragment fn card(@builtin(position) p:vec4<f32>) -> @location(0) vec4<f32> {
 let toward = normalize(vec3(unnamed.${sun}.x,0f,unnamed.${sun}.z));
 cardN = select(select(-toward,toward,p.x<16f),vec3(0f,1f,0f),p.x<8f);
 `;
 if(prop){
  f=f.replace(/geometryNormal_3 = _e\d+;/,`geometryNormal_3 = (unnamed.viewMatrix*vec4(cardN,0f)).xyz;
   material_4.diffuseColor=vec3(.18f);material_4.diffuseContribution=vec3(.18f);
   material_4.roughness=1f;material_4.metalness=0f;material_4.specularColor=vec3(.04f);material_4.specularF90_=1f;`)
    .replace(/geometryViewDir_3 = _e\d+;/,'geometryViewDir_3 = geometryNormal_3;')
    .replace(/ambientOcclusion = \(.*;/,'ambientOcclusion = 1f;')
    .replace(/pointLight_1.color = .*;/,'pointLight_1.color = vec3(0f);')
    .replace(/(totalDiffuse = \(.*;)[\s\S]*?\n\}/,'$1\n    pc_fragColor=vec4(totalDiffuse,1f);\n}');
  f+=prefix+'vSceneWorld_1=unnamed.cameraPosition+vec3(0f,0f,1f);vViewPosition_1=vec3(0f,0f,1f);main_1();return pc_fragColor;}';
 }else if(key==='boat'){
  f=f.replace('if richVessel {\n        if (unnamed.uReliefSurvey.x > 0f)', 'if false {\n        if (unnamed.uReliefSurvey.x > 0f)').replace('L = unnamed.uSunDir;\n    ndl_2','N_2=cardN; L = unnamed.uSunDir;\n    ndl_2').replace('direct = cloudsValue * solidLightAtSample;','direct = cloudsValue;').replace(/    col = alb_1 \* lit_1;[\s\S]*?\n\}/,'    o=vec4(.18f*lit_1,1f);\n}');
  f+=prefix+'vW_1=unnamed.uCamPos+vec3(0f,0f,1f);vN_1=cardN;vM_1=0f;shadeVessel();return o;}';
 }else{
  f=f.replace('if richLand {\n        if (unnamed.uReliefSurvey.x > 0f)', 'if false {\n        if (unnamed.uReliefSurvey.x > 0f)').replace('    ndl_1 = max(dot(N_2, unnamed.uSunDir), 0f);','    N_2=cardN; campShadow=0f; ndl_1=max(dot(N_2,unnamed.uSunDir),0f);')
    .replace('clouds = cloudLightAtSample * solidLightAtSample;','clouds=cloudLightAtSample;')
    .replace(/    if \(unnamed.uStrike.w > 0.001f\) \{\n        strikeSurfaceLightN = N_2;[\s\S]*?\n\}/,'    o_1=vec4(.18f*lit_6,clouds.x);\n}');
  f+=prefix+'vW_1=unnamed.uCamPos+vec3(0f,0f,1f);vN_1=cardN;vH_1=4f;shadeLand();return o_1;}';
 }
 for(const s of ['cardN',prop?'pc_fragColor=vec4(totalDiffuse':key==='boat'?'o=vec4(.18f*lit_1':'o_1=vec4(.18f*lit_6'])if(!f.includes(s))throw Error(key+' '+s);
 sources[key]=require('../tools/minify-wgsl.cjs').minify(f);
}
async function cards(sources){
 const q=sailQA,d=q.device;
 const inputs={};
 for(const k of ['sky','ocean','isl','boat','propColourUv','propMapped']){
  const p=q.PR[k],val=n=>{const w=p.u[n]?.at(-1);return w?[...w.block.f32.slice(w.at,w.at+3)]:null};
  inputs[k]=Object.fromEntries(['uSunDir','uSunCol','uMoonCol','uMoonDir','uAmbTop','uDiffuseTop','hemisphereLights[0].horizonBias','uAmbBot','uHorizonBias','hemisphereLights[0].skyColor','directionalLights[0].color'].map(n=>[n,val(n)]).filter(([,v])=>v));
 }
 const values={};
 for(const [key,code] of Object.entries(sources)){
  const P=q.PR[key],g=P.groups[1];
  const vert=d.createShaderModule({code:'@vertex fn main(@builtin(vertex_index) i:u32)->@builtin(position) vec4<f32>{return vec4(array(vec2(-1f,-1f),vec2(3f,-1f),vec2(-1f,3f))[i],0f,1f);}'});
  const frag=d.createShaderModule({code});
  const errors=(await frag.getCompilationInfo()).messages.filter(x=>x.type==='error').map(x=>x.message);if(errors.length)throw Error(key+': '+errors);
  const empty=d.createBindGroupLayout({entries:[]});
  const pipeline=await d.createRenderPipelineAsync({layout:d.createPipelineLayout({bindGroupLayouts:[empty,g.layout]}),vertex:{module:vert,entryPoint:'main'},fragment:{module:frag,entryPoint:'card',targets:[{format:'rgba32float'}]}});
  const data=g.block.bytes,b=d.createBuffer({size:data.length,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});d.queue.writeBuffer(b,0,data);
  const entries=g.resources.map((resource,binding)=>({binding,resource:resource.buffer?{buffer:b}:resource}));
  if(entries.filter(Boolean).length!==g.count)throw Error(key+' unbound '+entries.filter(Boolean).length+'/'+g.count);
  const group=d.createBindGroup({layout:g.layout,entries:entries.filter(Boolean)});
  const tex=d.createTexture({size:[24,8],format:'rgba32float',usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.COPY_SRC});
  const enc=d.createCommandEncoder(),pass=enc.beginRenderPass({colorAttachments:[{view:tex.createView(),loadOp:'clear',storeOp:'store'}]});
  pass.setPipeline(pipeline);pass.setBindGroup(0,d.createBindGroup({layout:empty,entries:[]}));pass.setBindGroup(1,group,[0]);pass.draw(3);pass.end();
  const dest=d.createBuffer({size:4096,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
  enc.copyTextureToBuffer({texture:tex},{buffer:dest,bytesPerRow:512},[24,8]);d.queue.submit([enc.finish()]);await dest.mapAsync(GPUMapMode.READ);
  const f=new Float32Array(dest.getMappedRange());values[key]=[4,12,20].map(x=>Array.from(f.slice(512+4*x,512+4*x+3)));
  if(key==='isl'){
   const {uAmbTop:fill,uSunCol:sun,uSunDir:L}=inputs.ocean;
   values.seaSkyHorizontal=fill.map((v,i)=>.18*(v+sun[i]*Math.max(0,L[1])*f[531]));
  }
  dest.destroy();tex.destroy();b.destroy();
 }
 return {inputs,values,sky:q.Sky.sunDir,expo:q.Sky.expo,cloud:q.Weather.cur.cloud,hour:q.Weather.hour};
}
(async()=>{const url=qaGameURL()+'?test&practice&scene=08&seed=6629',browser=await launchBrowser();
try{const page=await browser.newPage({viewport:{width:1280,height:720}});page.on('pageerror',console.error);
page.on('console',m=>{if(m.type()==='error')console.error(m.text().slice(0,300))});
await page.addInitScript(seedGame,6629);await page.goto(url);await page.waitForFunction(()=>window.sailQA?.rendererReady&&sailQA.sleeperReady!==false);
await page.evaluate(applyFixedQuality,{quality:2,renderScale:1});
await page.evaluate(()=>{
 const q=sailQA,w=q.PineCampSite.landingWater;
 q.returnToVoyage({...q.voyagePosition(),x:w.x,z:w.z-q.Anchorage.bow,heading:0,area:0,u:0,v:0,hour:12,hourTgt:null});q.resetInput();q.steadyDeparture();q.Anchorage.drop();
 if(!q.CampShore.land())throw Error('failed landing');q.warm(2);q.CampShore.crossing=null;q.Cam.update(0);q.render()
});
await page.waitForFunction(()=>{sailQA.render();return sailQA.harbourRenderer.camp.assetState==='ready'});
const data={};
for(const [name,hour,weather] of [['noon',12,'晴朗'],['dusk',17.8,'晴朗'],['overcast',12,'阴天']]){
 const jpg=await page.evaluate(({hour,weather})=>{
  const q=sailQA,A=q.Weather;A.hour=hour;A.paused=true;A.init(q.OVR.find(w=>w.name===weather));A.paused=true;
  for(let i=0;i<8;i++){q.step(1/30);A.hour=hour;q.Sky.update(A.cur,hour);q.CampLife.refresh(0);q.Cam.update(0);q.render()}
  return q.canvas.toDataURL('image/jpeg',.98).split(',')[1]
 },{hour,weather});
 fs.writeFileSync(folder+'/'+tag+'-'+name+'.jpg',Buffer.from(jpg,'base64'));
 data[name]=await page.evaluate(cards,sources);
 console.log(name,JSON.stringify(data[name].values),data[name].sky);
 fs.writeFileSync(folder+'/'+tag+'.json',JSON.stringify(data,null,2));
}
}finally{await browser.close()}})()
