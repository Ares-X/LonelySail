// Drive the game's actual thunder synth, measuring its two output channels instead of speaker volume.
'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {launchBrowser} = require('./browser.cjs');
const {qaGamePath} = require('./qa-build.cjs');
const {ensureUnderway} = require('./fleet-fixture.cjs');

async function hear({turnAt, kind}) {
  const {Cam,Snd,Storm}=sailQA, rate=24000, delay=2;
  const offline=new OfflineAudioContext(2,rate*5,rate), original=window.AudioContext;
  try {
    window.AudioContext=function(){return offline;};
    Snd.init();
    // Weather is available even before unrelated ship recordings finish decoding.
  } finally { window.AudioContext=original; }
  Snd.setVol(0,.8);
  const eye=Storm.listener(), strike={x:eye.x+686,z:eye.z,delay,level:.9,kind,strokes:[[0,1]]};
  Cam.view[0]=1; Cam.view[8]=0;
  if (kind==='story') Snd.thunder(delay,.9,()=>0);
  else if (kind) Storm.playThunder(strike,delay);
  // Pause the offline renderer at a known sample. The camera update is the same one Snd.update() consumes.
  const paused=offline.suspend(Math.abs(turnAt)), done=offline.startRendering();
  await paused;
  Cam.view[0]=Math.sign(turnAt);
  Snd.trackThunderHeads();
  await offline.resume();
  const buffer=await done, channels=[buffer.getChannelData(0),buffer.getChannelData(1)];
  const ratio=(begin,end)=>{
    const energy=channels.map(channel=>{
      let sum=0;
      for(let i=Math.round(begin*rate);i<Math.round(end*rate);i++) sum+=channel[i]**2;
      return sum;
    });
    return 10*Math.log10(energy[1]/energy[0]);
  };
  const onset=channels[0].findIndex((left,i)=>Math.abs(left)+Math.abs(channels[1][i])>.0001);
  return {onset:onset/rate,headDb:ratio(delay,delay+.12),tailDb:ratio(delay+.24,delay+.46),
    lateDb:ratio(delay+1.6,delay+2.3), draws:[sailQA.voyageRandom(),sailQA.voyageRandom()]};
}

async function go() {
  const url=pathToFileURL(path.resolve(process.argv[2] || qaGamePath()));
  url.search='?test&seed=1&graphics=safe';
  let browser;
  try {
    browser=await launchBrowser();
    async function scene(viewport) {
      const page=await browser.newPage({viewport});
      await page.goto(url.href,{waitUntil:'domcontentloaded'});
      await page.waitForFunction(()=>window.sailQA?.Snd && window.sailQA?.Storm);
      return page;
    }
    async function sample(kind,turnAt){
      const page=await scene({width:320,height:180});
      const sample=await page.evaluate(hear,{kind,turnAt});
      console.log(kind,turnAt,JSON.stringify(sample));
      await page.close();
      return sample;
    }
    const control=await sample(null,1);
    const measurements=[];
    for(const at of [1,-1,-2.16]) measurements.push(await sample('crack',at));
    const [still,early,late]=measurements;
    assert.ok(still.headDb>4 && early.headDb< -4,'a turn before arrival must reverse the dominant ear');
    assert.ok(still.onset>=2 && still.onset<2.01 && measurements.every(m=>Math.abs(m.onset-still.onset)<=1/24000),'sound onset moved');
    assert.ok(Math.abs(late.headDb-still.headDb)<.2 && Math.abs(late.tailDb-still.tailDb)<.2,'a late turn changed the already-arrived report');
    const roll=await sample('roll',-3);
    assert.ok(roll.headDb>4 && roll.lateDb< -4,
      'after turning during a sustained roll, the same lightning channel must sound on the other side');
    const story=await sample('story',1);
    for (const event of [...measurements,roll,story]) {
      assert.deepEqual(event.draws,control.draws,'playing or steering thunder advanced the shared voyage sequence');
    }
    // The PCM probes need no visible controls; the interactive departure uses a real desktop viewport.
    const page=await scene({width:960,height:540});
    // ?test has no animation loop. Present its first real frame before attempting a voyage gesture.
    await ensureUnderway(page);
    await page.waitForFunction(()=>sailQA.Snd.ctx?.state==='running');
    const resume=await page.evaluate(async()=>{
      const {Snd,Storm,Cam}=sailQA, ctx=Snd.ctx, original=Snd.thunder, calls=[];
      Snd.thunder=function(delay,level,pan,wait,...rest){
        calls.push({delay,pan:pan(),wait}); return original.call(this,delay,level,pan,wait,...rest);
      };
      try {
        await ctx.suspend();
        const eye=Storm.listener(), strike={x:eye.x+686,z:eye.z,delay:2,level:.9,kind:'crack',strokes:[[0,1]]};
        Storm.pending={...strike,due:performance.now()+1800}; Storm.resumeThunder();
        const held=!!Storm.pending;
        await ctx.resume();
        Cam.view[0]=-1; Cam.view[8]=0;
        Storm.resumeThunder(); Storm.resumeThunder();
        Storm.pending={...strike,due:performance.now()-100}; Storm.resumeThunder();
        return {held,cleared:!Storm.pending,calls};
      } finally { Snd.thunder=original; }
    });
    const aims=await page.evaluate(()=>{
      let count=0;
      sailQA.Snd.thunder(2,.9,()=>{count++;return 0;},2,'crack',[[0,1]]);
      sailQA.step(.02);
      return count;
    });
    assert.equal(aims,2,'a voyage frame must re-aim a report that is still in flight');
    console.log('suspended, resumed before due, repeated, then overdue:',JSON.stringify(resume));
    assert.ok(resume.held && resume.cleared && resume.calls.length===1);
    assert.ok(resume.calls[0].pan<-.99 && resume.calls[0].delay===2 && resume.calls[0].wait>0 && resume.calls[0].wait<=1.8);
  } finally { if(browser) await browser.close(); }
}
go().catch(error=>{console.error(error);process.exitCode=1;});
