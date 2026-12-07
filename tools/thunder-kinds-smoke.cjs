// Run with the game HTML and, optionally, an .m4a destination for the four-strike listening test.
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const assert = require('node:assert/strict');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const {pathToFileURL} = require('node:url');
const {chromium} = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const kinds = ['crack', 'double', 'roll', 'peel'];
const seeds = [213, 509, 781, 1201];
const rate = 48000;
const delay = 1.2;
const binSeconds = .01;
const decibels = power => 10 * Math.log10(Math.max(1e-20, power));

// Runs inside the game page. Keep the noise buffers and impulse response identical in
// every render, then vary only the random stream used to synthesize the strike itself.
async function render({kinds, seed, rate, delay, volume, strength = .9, audio}) {
  const ctx = new OfflineAudioContext(2, Math.ceil((delay + 10) * rate), rate);
  const nativeContext = window.AudioContext, nativeRandom = Math.random;
  const recordings=[];
  try {
    window.AudioContext = function () { return ctx; };
    Math.random = sailQA.mulberry32(718);
    const synth = {...sailQA.Snd, ready: false};
    synth.init();
    if (!(await synth.foleyReady)) throw Error('Unable to decode the offline thunder recording');
    if (!(await synth.detailFoleyReady) || !['thunderCrackA','thunderCrackB','thunderCrackC','thunderLow'].every(name=>synth.foley[name]))
      throw Error('Unable to decode the offline thunder variations');
    const cues=new Map(Object.entries(synth.foley).map(([name,buffer])=>[buffer,name]));
    const createSource=ctx.createBufferSource.bind(ctx);
    ctx.createBufferSource=()=>{
      const source=createSource(), start=source.start.bind(source);
      source.start=(...args)=>{
        const cue=cues.get(source.buffer);
        if (cue) recordings.push(cue);
        return start(...args);
      };
      return source;
    };
    // Leave the music return open so a misplaced reverb send fails the mute check.
    synth.setVol(1, volume);
    Math.random = sailQA.mulberry32(seed);
    for (const kind of kinds) synth.thunder(delay, strength, 0, delay, kind);
  } finally {
    window.AudioContext = nativeContext;
    Math.random = nativeRandom;
  }
  const buffer = await ctx.startRendering();
  // Second-order Butterworth filters measure the weight below 220 and above 1,500 Hz.
  function filter(hz, highpass) {
    const w = 2*Math.PI*hz/rate, cos = Math.cos(w), a = Math.sin(w)/Math.SQRT2;
    const b0 = (highpass ? 1 + cos : 1 - cos)/(2*(1+a)), b1 = (highpass ? -2 : 2)*b0;
    const a1 = -2*cos/(1+a), a2 = (1-a)/(1+a);
    let z1 = 0, z2 = 0;
    return x => {
      const y = b0*x + z1;
      z1 = b1*x - a1*y + z2; z2 = b0*x - a2*y;
      return y;
    };
  }
  const start = Math.round(rate * delay), hop = Math.round(rate*.01);
  const bins = Math.ceil((buffer.length-start)/hop);
  const envelope = new Float64Array(bins), bright = new Float64Array(bins);
  const pcm = audio ? new Int16Array(2*buffer.length) : null;
  let peak = 0, before = 0, low = 0;
  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch), bass = filter(220, false), treble = filter(1500, true);
    for (let i = 0; i < data.length; i++) {
      const x = data[i];
      if (!Number.isFinite(x)) throw new Error('Non-finite thunder sample');
      peak = Math.max(peak, Math.abs(x));
      if (pcm) pcm[2*i+ch] = Math.round(x*32767);
      if (i < start) { before = Math.max(before, Math.abs(x)); continue; }
      const bin = Math.floor((i-start)/hop);
      envelope[bin] += x*x/(2*hop);
      bright[bin] += treble(x)**2/(2*hop);
      low += bass(x)**2/(2*hop);
    }
  }
  let bytes = '';
  if (pcm) {
    const data = new Uint8Array(pcm.buffer);
    for (let i=0; i<data.length; i+=8192) bytes += String.fromCharCode(...data.subarray(i,i+8192));
  }
  return {peak, before, low, recordings, envelope: Array.from(envelope), bright: Array.from(bright), pcm: audio ? btoa(bytes) : null};
}

function describe({envelope, bright, low, peak}) {
  const total = envelope.reduce((a,b)=>a+b,0);
  function quantile(q) {
    let sum = 0;
    return envelope.findIndex(e => (sum += e) >= total*q)*binSeconds;
  }
  const onset = quantile(.005), end = quantile(.995);
  const smooth = a => a.map((_,i)=>a.slice(Math.max(0,i-2),i+3).reduce((s,x)=>s+x,0)/5);
  const level = smooth(envelope), treble = smooth(bright);
  const peakTime = level.indexOf(Math.max(...level))*binSeconds;
  // Resolve short splinters inside the broader attack groups. A second head must
  // rise above both neighbours after at least a 4 dB dip from the smaller peak.
  const detail = bright.map((_,i)=>(bright[i-1] || 0)+bright[i]+(bright[i+1] || 0));
  const heads = [], floor = Math.max(...detail)*.035;
  for (let i=1;i<detail.length-1;i++) {
    if (detail[i]<floor || detail[i]<detail[i-1] || detail[i]<=detail[i+1]) continue;
    const last = heads.at(-1);
    if (last !== undefined && (i-last<5 ||
        Math.min(...detail.slice(last,i+1)) > .4*Math.min(detail[last],detail[i]))) {
      if (detail[i]>detail[last]) heads[heads.length-1] = i;
    } else heads.push(i);
  }
  // Count broadband attacks separated by an actual dip in the upper band.
  const gates = [], threshold = Math.max(...treble)*.04;
  let last = -100;
  for (let i = 0; i < treble.length; i++) {
    if (treble[i] < threshold) continue;
    if (i-last >= 8) gates.push({start:i*binSeconds,end:i*binSeconds});
    gates.at(-1).end = i*binSeconds;
    last = i;
  }
  const early = envelope.slice(0,25).reduce((sum,x)=>sum+x,0)/total;
  const high = bright.reduce((sum,x)=>sum+x,0);
  return {peakDb:decibels(peak*peak), crest:decibels(peak*peak*(end-onset)/(binSeconds*total*.99)),
    peakTime, end, early, bassDb:decibels(low/total), brightDb:decibels(high/total),
    heads:heads.map(i=>i*binSeconds), attacks:gates.map(x=>x.start), gaps:gates.slice(1).map((x,i)=>x.start-gates[i].end)};
}

function writeListeningFile(file, sounds) {
  const pieces = [], seconds = {crack:2, double:2.5, roll:5, peel:3.5};
  for (const seed of [seeds[0], seeds[2]]) {
    for (const kind of kinds) {
      const src = Buffer.from(sounds[kind][seed], 'base64');
      const first = Math.round((delay-.25)*rate);
      const end = (first+seconds[kind]*rate)*4;
      let tailPeak = 0;
      for (let pos=end; pos<src.length; pos+=2) tailPeak = Math.max(tailPeak, Math.abs(src.readInt16LE(pos))/32768);
      assert.ok(tailPeak<.001,kind+' preview would cut an audible tail: '+decibels(tailPeak**2).toFixed(1)+' dBFS');
      pieces.push(src.subarray(first*4, end));
    }
  }
  const result = spawnSync('ffmpeg', ['-v','error','-y','-f','s16le','-ar',String(rate),'-ac','2','-i','pipe:0',
    '-c:a','aac','-b:a','256k','-movflags','+faststart',file], {input:Buffer.concat(pieces)});
  if (result.error) throw result.error;
  assert.equal(result.status,0,result.stderr.toString());
}

async function checkStormSelection(page) {
  const observations = await page.evaluate(() => {
    const seen = [], nativeRandom = Math.random;
    try {
      Math.random = sailQA.mulberry32(853);
      for (let i=0; i<48; i++) {
        sailQA.Storm.timer = 0;
        sailQA.Storm.update(.02, {lightning:1});
        seen.push(sailQA.Storm.kind);
        if (sailQA.Storm.pending?.kind!==sailQA.Storm.kind || sailQA.Storm.pending?.strokes!==sailQA.Storm.strike.strokes)
          throw new Error('The pending sound lost its flash pattern');
        if (seen.length>=24 && sailQA.Storm.pending.delay>2.5) break;
      }
    } finally { Math.random = nativeRandom; }
    const play = sailQA.Snd.thunder;
    window.thunderCalls = [];
    sailQA.Snd.thunder = function(delay, level, pan, wait, kind, strokes) {
      window.thunderCalls.push({delay,wait,kind,strokes});
      return play.call(this,delay,level,pan,wait,kind,strokes);
    };
    return {seen, pending:sailQA.Storm.pending};
  });
  for (let i=0;i+4<=observations.seen.length;i+=4)
    assert.deepEqual(observations.seen.slice(i,i+4).sort(),[...kinds].sort());
  assert.ok(observations.seen.every((k,i,all)=>i===0 || all[i-1]!==k),'Consecutive lightning repeated');
  await page.locator('#launch').click();
  await page.waitForFunction(()=>sailQA.Snd.ctx?.state==='running' && !sailQA.Storm.pending && window.thunderCalls.length);
  const resumed = await page.evaluate(()=>window.thunderCalls[0]);
  assert.equal(resumed.kind,observations.pending.kind);
  assert.deepEqual(resumed.strokes,observations.pending.strokes);
  assert.ok(resumed.wait>0 && resumed.wait<=resumed.delay);
  const immediate = await page.evaluate(()=>{
    sailQA.Storm.timer=0;
    sailQA.Storm.update(.02,{lightning:1});
    return {kind:sailQA.Storm.kind,strokes:sailQA.Storm.strike.strokes,sound:window.thunderCalls.at(-1)};
  });
  assert.equal(immediate.kind,immediate.sound.kind);
  assert.deepEqual(immediate.strokes,immediate.sound.strokes);
}

async function main() {
  const file = path.resolve(process.argv[2] || qaGamePath());
  const sample = process.argv[3];
  const args = process.platform === 'darwin' ? ['--use-angle=metal'] : [];
  const browser = await chromium.launch({channel:process.env.CHROME_CHANNEL || 'chrome',args});
  try {
    const page = await browser.newPage();
    await page.goto(pathToFileURL(file).href+'?test');
    await page.waitForFunction(()=>typeof sailQA.Snd==='object');
    const byKind = {}, clips = {};
    for (const kind of kinds) {
      byKind[kind] = []; clips[kind] = {};
      for (const seed of seeds) {
        const result = await page.evaluate(render,{kinds:[kind],seed,rate,delay,volume:.85,audio:!!sample && (seed===seeds[0] || seed===seeds[2])});
        assert.equal(result.before,0,'Sound before the lightning travel time');
        assert.ok(result.peak>.03 && result.peak<1,kind+' peak '+result.peak);
        if (kind!=='roll')
          assert.ok(new Set(result.recordings.filter(name=>name.startsWith('thunderCrack'))).size>=2,kind+' uses more than one recorded attack');
        if (result.pcm) clips[kind][seed] = result.pcm;
        const summary = describe(result);
        byKind[kind].push(summary);
        console.log(kind,seed,JSON.stringify(summary,(_,v)=>typeof v==='number'?+v.toFixed(3):v));
      }
    }
    const near = await page.evaluate(render,{kinds:['roll'],seed:seeds[0],rate,delay:.45,volume:.85});
    const far = await page.evaluate(render,{kinds:['roll'],seed:seeds[0],rate,delay:3.8,volume:.85});
    assert.ok(near.recordings.includes('thunderRoll') && far.recordings.includes('thunderLow'));
    const nearRoll = describe(near), farRoll = describe(far);
    console.log('Rolling thunder treble share, near/far',nearRoll.brightDb.toFixed(2),farRoll.brightDb.toFixed(2),'dB');
    assert.ok(farRoll.brightDb < nearRoll.brightDb - 1,'Distant rolling thunder kept all its treble');
    const silent = await page.evaluate(render,{kinds,seed:seeds[0],rate,delay,volume:0});
    const stack = await page.evaluate(render,{kinds,seed:seeds[0],rate,delay,volume:1,strength:1});
    assert.equal(silent.peak,0,'Muted environment leaked thunder');
    assert.ok(stack.peak>.03 && stack.peak<1,'Four overlapping strikes clipped');
    console.log('Four simultaneous strikes',decibels(stack.peak**2).toFixed(2),'dBFS');
    // Every pair must differ in its time contour or spectral balance at equal distance and seed.
    for (let i=0;i<kinds.length;i++) for (let j=0;j<i;j++) {
      const a=byKind[kinds[i]], b=byKind[kinds[j]];
      const distinct=a.filter((x,k)=>Math.abs(x.early-b[k].early)>.12 ||
        Math.abs(x.peakTime-b[k].peakTime)>.20 || Math.abs(x.brightDb-b[k].brightDb)>3 ||
        Math.abs(x.end-b[k].end)>.6 || x.attacks.length!==b[k].attacks.length);
      assert.ok(distinct.length>=3,kinds[i]+' and '+kinds[j]+' sound alike');
    }
    for (const kind of kinds) {
      const strikes = byKind[kind];
      const variation = key => Math.max(...strikes.map(s=>s[key]))-Math.min(...strikes.map(s=>s[key]));
      assert.ok(variation('end')>.035 || variation('peakTime')>.035,kind+' has a fixed rhythm');
      assert.ok(variation('brightDb')>.3 || variation('bassDb')>.3,kind+' has a fixed spectral balance');
    }
    assert.ok(byKind.crack.every(s=>s.early>.65 && s.peakTime<.18),'Sharp onset');
    assert.ok(byKind.double.every(s=>s.attacks.length===2 && s.gaps.some(g=>g>.18)),'Two separated reports');
    assert.ok(byKind.roll.every(s=>s.early<.16 && s.peakTime>.55 && s.end>2.2),'Delayed rolling crest');
    assert.ok(new Set(byKind.roll.map(s=>s.heads.length)).size>=2,'Every roll has the same number of swells');
    assert.ok(byKind.peel.every(s=>s.heads.length>=4 && s.end>1),'Staggered tearing impulses');
    await checkStormSelection(page);
    if (sample) writeListeningFile(sample,clips);
  } finally { await browser.close(); }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
