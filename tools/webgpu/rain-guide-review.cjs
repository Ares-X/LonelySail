'use strict';
// node tools/webgpu/rain-guide-review.cjs [output-dir]
// Hold the camera and rain field for one flash group, then use the game's
// arrival fixture and turn the camera back toward the unlit tower.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {launchBrowser} = require('../browser.cjs');
const {acquireGpuLock} = require('../gpu-lock.cjs');
const {configureScene} = require('../performance-scenes.cjs');
const {installMigration} = require('./compare.cjs');
const {finishCoastWork, openVoyage, webgpuArgs} = require('./run.cjs');

function watchLights(){
  const {Islands,drawHarbourPass,canvas}=sailQA;
  const cape=Islands.landmarks.find(i=>i.kind==='lighthouse');
  const copy=document.createElement('canvas');
  copy.width=canvas.width; copy.height=canvas.height;
  const ctx=copy.getContext('2d',{willReadFrequently:true});
  const lights={};
  sailQA.drawHarbourPass=(objects,pass)=>{
    const tower=objects.find(o=>o.key===cape.light);
    const pier=objects.find(o=>o.port?.id==='cape');
    lights[pass.mirrored?'mirror':'view']={
      tower:tower?.light.intensity,wick:pier?.light.intensity,second:pier?.light.secondLamp[3],
      position:pier?.light.lamp.slice()
    };
    drawHarbourPass(objects,pass);
  };
  window.readLights=async (time,save)=>{
    const {S,PR,Cam,Waves,render}=sailQA;
    S.simT=time;
    delete lights.view; delete lights.mirror;
    if(!render())throw Error('No rendered frame');
    ctx.drawImage(canvas,0,0);
    // Sample a small patch around the guide’s line of sight on the final image.
    const v=Cam.vp,x=cape.x-Waves.originX-175,z=cape.z-Waves.originZ+160;
    const clip=i=>v[i]*x+v[i+4]*42+v[i+8]*z+v[i+12];
    const px=Math.round((1+clip(0)/clip(3))*.5*copy.width),py=Math.round((1-clip(1)/clip(3))*.5*copy.height);
    if(clip(3)<=0 || px<4 || py<4 || px>=copy.width-4 || py>=copy.height-4)throw Error("Guide outside sampled view");
    const rgb=ctx.getImageData(px-4,py-4,9,9).data;
    let peak=0;
    for(let i=0;i<rgb.length;i+=4)peak=Math.max(peak,rgb[i+1]);
    const beam=p=>{const {block,at}=p.u.uBeacon[0];return block.f32[at+3];};
    await window.__sync();
    if(window.__faults.length)throw Error(window.__faults.join('\n'));
    return {time,px,py,peak,...lights,sea:beam(PR.ocean),rain:beam(PR.rain),image:save?copy.toDataURL():null};
  };
}

async function main(){
  const out=path.resolve(process.argv[2] || 'output/rain-guide');
  fs.mkdirSync(out,{recursive:true});
  const lock=acquireGpuLock('rain-lighthouse guidance #322');
  let browser;
  try{
    browser=await launchBrowser({args:webgpuArgs()});
    const rows=[];
    for(const scene of ['prologue','09']){
      const {context,page,errors,o}=await openVoyage(browser,{scene,quality:'high',width:1280,height:720});
      await configureScene(page,o,scene);
      await page.evaluate(installMigration);
      await page.evaluate(finishCoastWork);
      await page.evaluate(watchLights);
      const capture=async (time,name)=>{
        const {image,...row}=await page.evaluate(([t,save])=>window.readLights(t,save),[time,!!name]);
        if(image)fs.writeFileSync(path.join(out,name+'.png'),Buffer.from(image.split(',')[1],'base64'));
        rows.push({scene,name,...row});
        return row;
      };
      if(scene==='09'){
        const normal=await capture(2.4,'ordinary');
        assert.ok(normal.view.tower>0 && normal.sea>0);
      }else{
        const cycle=[];
        for(let i=0;i<54;i++)cycle.push(await capture(2+i/10,({4:'flash',10:'gap',13:'second',22:'third',35:'pause'})[i]));
        await configureScene(page,o,'prologue-arrival');
        await page.evaluate(finishCoastWork);
        const near=await capture(2.4,'pier');
        const sway=await capture(3.3,'sway');
        await page.evaluate(()=>{
          const {Boat,Cam,returnToVoyage,voyagePosition,step}=sailQA;
          returnToVoyage({...voyagePosition(),heading:Boat.heading+Math.PI});
          step(1/30);
          Cam.yawOff=Math.PI; Cam.idle=0; Cam.first=true; Cam.update(0);
        });
        const back=await capture(4.2,'look-back');
        // Aim the distant orbit back at the pier from offshore. It can see
        // over the ridge even when a sailor standing on deck cannot.
        await page.evaluate(()=>{
          const {Cam}=sailQA;
          Cam.selectView(1); Cam.yawOff=-1.9; Cam.first=true; Cam.update(0);
        });
        await page.evaluate(finishCoastWork);
        const vista=await capture(3.3,'vista');
        assert.equal(cycle.filter((r,i)=>r.peak>170 && (!i || cycle[i-1].peak<=170)).length,3);
        assert.ok(cycle.slice(30).every(r=>r.peak<100));
        for(const frame of [...cycle,near,sway,back,vista]){
          assert.equal(frame.view.tower,0);
          assert.equal(frame.sea,0); assert.equal(frame.rain,0);
          if(frame.mirror?.tower!==undefined)assert.equal(frame.mirror.tower,0);
        }
        for(const frame of [near,sway,back,vista]){
          assert.ok(frame.peak<100 && frame.view.wick>0 && frame.view.second===0);
          if(frame.mirror?.position)assert.deepEqual(frame.mirror.position,frame.view.position);
        }
        assert.deepEqual(near.mirror.position,near.view.position);
        assert.notDeepEqual(near.view.position,sway.view.position);
      }
      assert.deepEqual(errors,[]);
      await context.close();
    }
    fs.writeFileSync(path.join(out,'lights.json'),JSON.stringify(rows,null,2));
    console.log('Three flashes, hidden approach light, dark tower, moving wick and ordinary night passage passed.');
  }finally{try{await browser?.close();}finally{lock.release();}}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
