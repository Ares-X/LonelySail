// #322. Steer the practice sloop with the keyboard orders. Keep the sail area
// and the weather identical so only the helm changes at the first warning.
'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {launchBrowser}=require('./browser.cjs');
const {qaGamePath}=require('./qa-build.cjs');
const {installReadback}=require('./qa-readback.cjs');

async function approach(beam) {
  const {Boat,Globe,HARBOURS,Keys,SeaRisk,VoyageSurvival:survival,Waves,Weather,S}=sailQA;
  const cape=HARBOURS.find(port=>port.id==='cape');
  // As in ocean-contact, read vH from the actual displaced water mesh at the
  // hull. Subtract the identical sea with only this front absent.
  const probe=sailQA.program({vert:sailQA.PR.ocean.wgsl.vert,frag:`
    @fragment fn main(@location(6) vH: f32) -> @location(0) vec4<f32> {
      return vec4<f32>(vH,0,0,1);
    }`},'rain crest');
  const {resources,blocks}=sailQA.PR.ocean.groups[0];
  sailQA.bindBlock(probe,'WindPatches',resources[blocks.WindPatches].buffer);
  const texture=sailQA.makeTexture({label:'rain crest',size:[1,1],format:'rgba32float',target:true});
  const target=sailQA.makeTarget({color:[texture]});
  async function sample() {
    const {x,z}=Boat;
    sailQA.setU(probe,'uVP',[.25,0,0,0, 0,0,0,0, 0,.25,0,0, -.25*x,-.25*z,0,1]);
    sailQA.setU(probe,'uCenter',[x,z]);
    Waves.bind(probe);
    sailQA.withCommands(()=>{
      sailQA.beginPass(target,{clear:[0,0,0,0],label:'rain crest'});
      sailQA.currentOceanMesh().draw(probe,sailQA.State.overlay,x,z);
      sailQA.endPass();
    });
    const pixel=await readTexture(texture,0,0,1,1);
    if(!pixel[3])throw Error('No water triangle at the hull');
    return {cpu:Waves.height(x,z),gpu:pixel[0]};
  }
  async function displacement() {
    const live=await sample(), strength=Waves.passageWater[2];
    Waves.passageWater[2]=0;
    try {
      const base=await sample();
      return {cpu:live.cpu-base.cpu,gpu:live.gpu-base.gpu};
    } finally { Waves.passageWater[2]=strength; }
  }
  const warnings=[], hits=[];
  let range;
  for(let i=0;i<30*210;i++) {
    const x=Globe.dx(cape.x-Weather.absX()), z=cape.z-Weather.absZ();
    range=Math.hypot(x,z);
    if(range<=100) break;
    const crest=SeaRisk.encounter();
    const aim=crest ? crest.bearing-(beam ? Math.PI/2 : 0) : Math.atan2(x,z);
    const turn=Math.atan2(Math.sin(aim-Boat.heading),Math.cos(aim-Boat.heading))-.95*Boat.yawRate;
    Keys.KeyA=turn>.035; Keys.KeyD=turn<-.035;
    sailQA.step(1/30,0);
    const wave=SeaRisk.encounter();
    if(!wave)continue;
    const list=wave.impact ? hits : warnings;
    if(list.at(-1)?.id===wave.id)continue;
    sailQA.render();
    list.push({...wave,time:S.simT,heading:Boat.heading,loss:survival.practiceLoss,...await displacement()});
    if(survival.phase!=='aboard')break;
  }
  texture.texture.destroy();
  return {range,phase:survival.phase,warnings,hits,seen:[...survival.seen],active:Waves.hasPassageCrests};
}

(async()=>{
  const url=pathToFileURL(path.resolve(process.argv[2] || qaGamePath())).href;
  const browser=await launchBrowser();
  try {
    const page=await browser.newPage({viewport:{width:1024,height:640}});
    await installReadback(page);
    const runs=[];
    for(const beam of [false,true]){
      await page.goto(url+'?practice=prologue&scene=rain-lighthouse&seed=9848&test');
      await page.waitForFunction(()=>window.sailQA?.rendererReady && sailQA.RT.w>0);
      const run=await page.evaluate(approach,beam);
      console.log(beam?'beam':'head',JSON.stringify(run));
      runs.push(run);
      const ids=beam?['rain-lighthouse:1']:['rain-lighthouse:1','rain-lighthouse:2','rain-lighthouse:3'];
      assert.deepEqual(run.seen,ids);
      assert.deepEqual(run.hits.map(h=>h.id),ids);
      assert.deepEqual(run.warnings.map(h=>h.id),ids);
      for(const w of run.warnings)assert.ok(w.seconds>5 && Math.abs(w.gpu)<.05);
      for(const h of run.hits)assert.ok(h.gpu>1.5 && Math.abs(h.gpu-h.cpu)<.05);
    }
    const [head,side]=runs;
    assert.ok(head.range<=100 && !head.active && head.phase==='aboard');
    assert.ok(head.hits.every(h=>Math.cos(h.heading-h.bearing)>.95));
    assert.ok(Math.abs(Math.cos(side.hits[0].heading-side.hits[0].bearing))<.5);
    assert.ok(side.hits[0].loss>head.hits[0].loss && side.phase!=='aboard');
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
