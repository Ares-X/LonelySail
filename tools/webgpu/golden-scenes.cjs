'use strict';
// Fixed native WebGPU visual witnesses for Issue #275. Never compares against WebGL2.
const assert = require('node:assert/strict'), crypto = require('node:crypto'), fs = require('node:fs');
const os = require('node:os'), path = require('node:path'), {execFileSync} = require('node:child_process');
const {open, installMigration, settle, finishCoastWork, digest, fetchGrab, compare, png} = require('./compare.cjs');
const {captureSeed, scenarios} = require('../performance-scenes.cjs');
const root = path.resolve(__dirname, '../..'), size = [1280, 720];
const quality = {high:1, low:.7};
// Frames whose weather is set by name with the game's own initializer: the route has no such preset of its own.
const namedWeather = new Set(['working-harbour', 'prologue-fog', 'prologue-dawn', 'storm-lightning', 'rain-lantern']);
// The names and predicates here describe the frame we compare, not just a route URL.
const matrix = [
  ['offshore-day',     '11',              14.3,  'high', '晴朗'],
  ['working-harbour',  'golden-harbour',   15,    'high', '微风', 'harbour'],
  ['arch-sunset',      '06',              17.96, 'high', '晴朗', 'island'],
  ['offshore-moon',    '13',               3.8,  'high', '晴朗'],
  ['rainstorm-night',  'storm-night',     23,    'high', '暴雨', 'rain', 'low sea mist'],
  ['lighthouse-fog',   '05',               6.52, 'high', '浓雾', 'low sea mist'],
  ['lagoon-shallows',  'glass-lagoon',    13.30, 'high', '微风', 'island'],
  ['pine-island',      '08',               6.41, 'high', '晨间薄雾', 'island'],
  ['pine-campfire',    'pine-camp',        6.41, 'high', '晨间薄雾', 'camp flame and smoke', 'camp fire composite'],
  ['still-reflection', 'calm',             6.52, 'high', '无风'],
  ['prologue-start',   'prologue',        21,    'high', '大雨', 'rain'],
  ['prologue-arrival', 'prologue-arrival',21,    'high', '小雨', 'harbour', 'rain'],
  // The prologue's fog and dawn (#742) on the same route; the route itself only offers its rain night.
  ['prologue-fog',     'prologue',        21,    'high', '雾中长涌', 'low sea mist'],
  ['prologue-dawn',    'prologue',         6,    'high', '晨间薄雾'],
  ['temple-silt',      '19',              12.6,  'high', '晴朗', 'water column', 'marine snow'],
  ['calm-low',         'calm',             6.52, 'low',  '无风'],
  ['rainstorm-low',    'storm-night',     23,    'low',  '暴雨', 'rain', 'low sea mist']
].map(([id, route, hour, tier, weather, ...witnesses]) => ({
  id, route, hour, tier, weather, witnesses:['comp', ...(id==='temple-silt' ? [] : ['sky','ocean']), ...witnesses],
  scene:new URLSearchParams(scenarios[route.replace(/-night$/,'')].query).get('scene'),
  width:size[0], height:size[1], frames:90, seed:captureSeed
}));

// Do not put unverified motion witnesses into the existing static default.
// Each sample enters the same seeded route and starts the normal game transition.
const dawnStart=5.8, dawnTarget=6.4;
const motionRows=[['dawn-transition-start',0],['dawn-transition-mid',150]].map(([id,steps])=>({
  ...matrix.find(row=>row.id==='offshore-moon'), id, hour:dawnStart, motion:{target:dawnTarget,steps}
}));

const clips=[
  ['storm-lightning','rainstorm-night',16,'雷暴'],
  ['rain-lantern','pine-island',21,'大雨'],
  ['breaking-crests','rainstorm-night',16,'风暴']
].map(([id,base,hour,weather])=>({
  ...matrix.find(row=>row.id===base),id,hour,weather,clipFrames:180,
  witnesses:['comp','sky','ocean','rain']
}));

function cli(args) {
  const values = {}, allowed = new Set(['base','candidate','scenes','size']);
  for (const arg of args) {
    if (['--plan','--self-test','--report-only'].includes(arg)) { values[arg.slice(2)] = true; continue; }
    const match = /^--([a-z-]+)=(.+)$/.exec(arg);
    if (!match || !allowed.has(match[1]) || values[match[1]] !== undefined) throw Error('Unknown or duplicate option: ' + arg);
    values[match[1]] = match[2];
  }
  const selected = values.scenes?.split(',') ?? matrix.map(row => row.id);
  if (new Set(selected).size !== selected.length) throw Error('Duplicate scene in --scenes');
  // --size=2560x1440 shoots the same frames larger, for paths that only change above some resolution (#630).
  const [width, height] = values.size ? values.size.split('x').map(Number) : size;
  if (!(width > 0 && height > 0)) throw Error('--size must be <width>x<height>');
  return {...values, rows:selected.map(id => {
    const row = [...matrix,...motionRows,...clips].find(item => item.id === id);
    if (!row) throw Error('Unknown Golden Scene: ' + id);
    return {...row, width, height};
  })};
}

function runGit(args, cwd = root) { return execFileSync('git', args, {cwd, encoding:'utf8'}).trim(); }
function resolveRef(ref) { return runGit(['rev-parse', '--verify', '--end-of-options', ref + '^{commit}']); }
function copyAssets(dir) {
  const file = 'assets.lock.json';
  if (!fs.existsSync(path.join(root, 'assets')) ||
      !fs.readFileSync(path.join(root, file)).equals(fs.readFileSync(path.join(dir, file)))) return;
  // The revision worktree shares this clone's asset cache, manifest included (tools/prepare-assets.cjs).
  fs.cpSync(path.join(root, 'assets'), path.join(dir, 'assets'), {recursive:true, mode:fs.constants.COPYFILE_FICLONE});
}
function buildRevision(parent, sha, checkouts) {
  const dir = path.join(parent, sha);
  runGit(['worktree','add','--detach',dir,sha]);
  const checkout={dir, dependenciesLink:null}; checkouts.push(checkout);
  const lock = 'package-lock.json';
  if (fs.existsSync(path.join(root,'node_modules')) &&
      fs.readFileSync(path.join(root,lock)).equals(fs.readFileSync(path.join(dir,lock)))) {
    const link=path.join(dir,'node_modules');
    fs.symlinkSync(fs.realpathSync(path.join(root,'node_modules')), link, 'junction');
    checkout.dependenciesLink=link;
  } else execFileSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['ci','--ignore-scripts','--no-audit','--no-fund'], {cwd:dir,stdio:'inherit'});
  copyAssets(dir);
  return require(path.join(dir, 'tools/qa-build.cjs')).qaGamePath();
}

async function freeze(page, row) {
  await page.evaluate(({hour,weather,named}) => {
    const {Weather, OVR} = sailQA;
    Weather.hour=hour; Weather.hourTgt=null; Weather.paused=true;
    if (named) {
      // This is the normal game weather initializer; the practice route has no rotating preview.
      const preset=OVR.find(item=>item.name===weather);
      if (!preset) throw Error('Weather preset '+weather+' is unavailable');
      Weather.init(preset);
    }
  }, {...row, named:namedWeather.has(row.id)});
  await page.evaluate(finishCoastWork);
  // Do not mistake repeated stale frames behind a paused menu for a settled scene.
  const before=await page.evaluate(()=>sailQA.S.simT);
  await page.evaluate(settle,row.frames);
  const elapsed=await page.evaluate(start=>sailQA.S.simT-start,before);
  if (Math.abs(elapsed-row.frames/30)>1e-8 || !Number.isFinite(elapsed)) throw Error('Simulation did not advance the fixed steps');
  await page.evaluate(finishCoastWork);
  if (!row.motion) return undefined;
  const anchor=await page.evaluate(digest);
  const start=await page.evaluate(target=>{
    const {S,Weather}=sailQA;
    Weather.jumpHour(target);
    return {clock:Weather.hour,simT:S.simT,rate:Weather.hourRate};
  },row.motion.target);
  const submitted=await page.evaluate(settle,row.motion.steps);
  if (submitted!==row.motion.steps) throw Error('Dawn fixed steps did not all submit a real frame');
  return {...start,submitted,anchor};
}
function screenState(moving) {
  const {canvas, RT, S, Boat, Cam, Weather, OVR, Sky, UI, TempleView, CampShore, harbourAt, renderProfiles, voyage, QS, MirrorView} = sailQA;
  return {absolute:[Weather.absX(), Weather.absZ()], ship:Boat.ship.id, fov:Cam.fov, heading:Boat.heading,
    sail:Boat.area, prologueArrived:!!UI.rainArrived, port:harbourAt()?.id??null, scene:voyage?.id??null,
    clock:Weather.hour, lightHour:Sky.lightSample.hour, clockHeld:Weather.paused && Weather.hourTgt===null, weather:OVR[Weather.ovr]?.name??null,
    tier:Object.keys(renderProfiles).find(name=>RT.profile===renderProfiles[name]), quality:RT.quality,
    size:[canvas.width,canvas.height,RT.w,RT.h], seed:Number(QS.get('seed')),
    camp:CampShore.active, undersea:TempleView.active, mirror:!!MirrorView.tex, shipLantern:S.lanternOn,
    ...(moving?{dawnTick:{paused:Weather.paused,target:Weather.hourTgt,simT:S.simT}}:{})};
}
const nearly=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=1e-8;
function verifyMotionFrame(row,state){
  const {steps,target}=row.motion, start=state.motionStart, end=state.dawnTick, elapsed=steps/30;
  const rate=Math.max((target-row.hour)/8,.05);
  if (!nearly(start?.clock,row.hour) || !nearly(start?.rate,rate) || start.submitted!==steps ||
      !nearly(start.anchor?.simT,start.simT) || !nearly(start.anchor.hour,row.hour) || start.anchor.coastWork!==0 ||
      !end?.paused || end.target!==target || !nearly(end.simT-start.simT,elapsed))
    throw Error('Dawn motion did not follow the fixed native clock and submission schedule');
  return row.hour+rate*elapsed;
}
function verifyMotionPair(rows){
  const [a,b]=motionRows.map(scene=>rows.find(row=>row.id===scene.id));
  if (!a?.check || !b?.check) return undefined;
  for (const side of ['before','after']){
    const first=a.state[side],last=b.state[side];
    assert.deepEqual(first.motionStart.anchor,last.motionStart.anchor,
      'Dawn endpoints did not start from the same warmed frame: '+side);
    if (!nearly(first.dawnTick.simT,last.motionStart.simT) ||
        !nearly(last.dawnTick.simT-first.dawnTick.simT,b.motion.steps/30) ||
        nearly(first.clock,last.clock))
      throw Error('Dawn motion did not advance the clock after the same seeded start');
  }
  return {start:a.id,end:b.id,frames:b.motion.steps,elapsedSeconds:b.motion.steps/30};
}
function verifyFrame(row,state,programs) {
  if (state.scene!==row.scene || state.seed!==row.seed) throw Error('Wrong scene or seed');
  const clock=row.motion?verifyMotionFrame(row,state):row.hour;
  if ((!row.motion&&!state.clockHeld) || !nearly(state.clock,clock))
    throw Error(row.motion?'Ship clock drifted during dawn motion':'Ship clock drifted from the fixed hour');
  if (!nearly(state.lightHour,clock))
    throw Error(row.motion?'Lighting drifted during dawn motion':'Lighting was not sampled at the fixed hour');
  if (state.weather!==row.weather || state.tier!==row.tier) throw Error('Wrong weather or active render tier');
  if (state.size.some((value,i)=>value!==(i%2===0?row.width:row.height))) throw Error('Unexpected canvas/internal size '+state.size.join('×'));
  if (row.id==='working-harbour' && (state.port!=='home' || !Object.entries(programs).some(([name,count])=>count>0&&/^cargo m/.test(name)))) throw Error('Home harbour or its cargo did not draw');
  if (row.id==='prologue-arrival' && (state.port!=='cape'||!state.prologueArrived)) throw Error('Prologue did not take the real arrival branch');
  if (row.id==='prologue-start') {
    if (state.prologueArrived) throw Error('Prologue unexpectedly started at the arrival cue');
    // Match the actual rain submission and the warm lantern branch in rain.vert.wgsl.
    if (!(state.weatherInputs.rain > .001) || !(state.shipLantern > .001)) throw Error('Prologue rain or ship lantern is not active');
  }
  if (row.id==='temple-silt' && !state.undersea) throw Error('Temple view is not active');
  if (row.id==='pine-campfire' && !state.camp) throw Error('Not ashore at the campfire');
  if (row.id==='still-reflection' && !state.mirror) throw Error('Reflection target missing');
  // A nonblank frame can still be the wrong effect. Check submissions made by this frame only.
  for (const name of row.witnesses) if (!programs[name]) throw Error('Captured frame did not submit '+name);
}
async function frame(clip) {
  if (clip?.advance) sailQA.step(1/30);
  const {canvas, device} = sailQA;
  const prototype=GPURenderPassEncoder.prototype, methods=['draw','drawIndexed'];
  const initial=Object.fromEntries(['setPipeline',...methods].map(k=>[k,prototype[k]]));
  let jpeg;
  const bound=new WeakMap(), programs=Object.create(null);
  prototype.setPipeline=function(pipeline) {
    bound.set(this,pipeline.label);return initial.setPipeline.apply(this,arguments);
  };
  for (const name of methods) prototype[name]=function(count,instances=1) {
    const label=bound.get(this);
    if (label && count>0 && instances>0) programs[label]=(programs[label]??0)+1;
    return initial[name].apply(this,arguments);
  };
  try {
    if (sailQA.rendererInfo.actual !== 'webgpu' || !sailQA.render()) throw Error('No native WebGPU game frame');
    window.__grabs = {canvas:{width:canvas.width,height:canvas.height,format:'rgba8unorm',data:window.__canvasPixels()}};
    if (clip?.save) jpeg=canvas.toDataURL('image/jpeg',.98).split(',')[1];
  } finally {
    for (const [name,method] of Object.entries(initial)) prototype[name]=method;
  }
  await device.queue.onSubmittedWorkDone();
  if (window.__faults.length) throw Error(window.__faults.join('\\n'));
  if (clip) {
    const {S,Storm,Weather,Cam,StormBreakers}=sailQA;
    const digest=await crypto.subtle.digest('SHA-256',window.__grabs.canvas.data);
    const sha=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
    return {jpeg,sha,simT:S.simT,clock:Weather.hour,eye:Cam.pos,dir:Cam.dir,
      flash:Storm.flash,bolt:programs['lightning channel'] || 0,seed:Storm.strike?.seed,
      rain:Weather.cur.rain,lamp:S.lanternOn,crests:StormBreakers.crests.length,lips:programs['shore breaker'] || 0,
      valid:programs.sky && programs.ocean && programs.comp && programs.rain};
  }
  return {adapter:{vendor:device.adapterInfo.vendor, architecture:device.adapterInfo.architecture}, programs};
}
function capturedState(setup,actual,programs) {
  // The preset label and mirror-presence flag must not hide the sampled inputs and dimensions.
  return {...setup, ...actual, weatherInputs:setup.weather, mirrorTarget:setup.mirror, programs};
}
function verifyClip(row,start,ticks) {
  if (ticks.length!==row.clipFrames || ticks.some((t,i)=>!t.valid || !nearly(t.clock,row.hour) ||
      !nearly(t.simT,start+(i+1)/30) || t.sha===ticks[i-1]?.sha))
    throw Error('Missing, stale or mistimed clip frame');
  if (row.id==='storm-lightning' && !ticks.some(t=>t.bolt && t.flash>0 && Number.isInteger(t.seed)))
    throw Error('No lightning channel during the clip');
  if (row.id==='rain-lantern' && !ticks.every(t=>t.rain>.001 && t.lamp>.001))
    throw Error('Rain or lantern went out');
  if (row.id==='breaking-crests' && !ticks.some(t=>t.crests && t.lips))
    throw Error('No breaking crests drawn');
}
async function recordClip(page,row,output) {
  const ticks=[], start=await page.evaluate(()=>sailQA.S.simT);
  const redraws=[];
  const dir=output && fs.mkdtempSync(path.join(os.tmpdir(),'golden-clip-'));
  try {
    for (let i=0;i<row.clipFrames;i++) {
      // Hold simulation time while the GPU settles. Never consult the other
      // take to choose a frame. Preserve transient reads for investigation.
      let previous=await page.evaluate(frame,{advance:true});
      for (let draw=2; ;draw++) {
        const {jpeg,...tick}=await page.evaluate(frame,{save:!!dir});
        if (tick.sha===previous.sha) {
          if (dir) fs.writeFileSync(path.join(dir,i+'.jpg'),Buffer.from(jpeg,'base64'));
          ticks.push(tick);
          break;
        }
        redraws.push({frame:i+1,draw,sha:previous.sha});
        if (draw>=5) throw Error('Unstable held frame '+(i+1));
        previous=tick;
      }
    }
    verifyClip(row,start,ticks);
    if (dir) execFileSync('ffmpeg',['-loglevel','error','-framerate','30','-i',path.join(dir,'%d.jpg'),
      '-c:v','libx264','-crf','14','-pix_fmt','yuv420p','-movflags','+faststart',output]);
    return {ticks,redraws};
  } finally {
    if (dir) fs.rmSync(dir,{recursive:true,force:true});
  }
}
async function capture(browser, file, row, output) {
  const {context, page, errors} = await open(browser,file,row.route,quality[row.tier],row.width,row.height,installMigration,undefined,{offline:true});
  try {
    const motionStart=await freeze(page,row);
    const {adapter,programs} = await page.evaluate(frame);
    const actual = await page.evaluate(screenState,!!row.motion), setup = await page.evaluate(digest);
    const state = capturedState(setup,actual,programs);
    if (motionStart) state.motionStart=motionStart;
    verifyFrame(row,state,programs);
    const grab = await fetchGrab(page,'canvas');
    if (state.coastWork !== 0) throw Error('Coast work was not settled before capture');
    const clip=row.clipFrames && await recordClip(page,row,output);
    if (clip) state.clip=clip.ticks;
    if (errors.length) throw Error(errors.join('\n'));
    if (grab.width !== row.width || grab.height !== row.height || grab.data.length !== row.width * row.height * 4) throw Error('Invalid canvas readback');
    const pixel = grab.data;
    if (!pixel.some((value,i) => i%4 !== 3 && value !== pixel[i%4])) throw Error('Blank or constant frame');
    return {grab, state, adapter, redraws:clip?.redraws};
  } finally { await context.close(); }
}
const hash = data => crypto.createHash('sha256').update(data).digest('hex');
function screens(a,b,imageFile) {
  assert.equal(a.width,b.width); assert.equal(a.height,b.height); assert.equal(a.format,b.format);
  const metrics=compare(a,b,imageFile,true), pixels=a.width*a.height;
  return {...metrics, differingRGBA:Math.round(metrics.differing*pixels), percent:100*metrics.differing,
    exact:Buffer.from(a.data.buffer,a.data.byteOffset,a.data.byteLength).equals(Buffer.from(b.data.buffer,b.data.byteOffset,b.data.byteLength))};
}
function writeMotionDiff(out,status,endpoints) {
  const motion=verifyMotionPair(status.rows);
  if (!motion) return;
  status.motion={...motion,transition:{}};
  const start=endpoints.get(motion.start), end=endpoints.get(motion.end);
  const same=status.base===status.candidate;
  for (const side of ['before','after']) {
    if (same && side==='after') {
      status.motion.transition.after=status.motion.transition.before;
      continue;
    }
    const file='dawn-transition-'+(same?'same-revision':side)+'-diff-canvas.png';
    const check=screens(start[side],end[side],path.join(out,file));
    status.motion.transition[side]={file,check,visibleRGB:check.maxLevels>0};
  }
  const unchanged=Object.entries(status.motion.transition).filter(([,item])=>!item.visibleRGB).map(([side])=>side);
  if (unchanged.length) throw Error('Dawn clock advanced, but rendered RGB did not change: '+unchanged.join(', '));
}
function show(out, name, {width,height,data}) {
  const rgb=Buffer.alloc(width*height*3);
  for (let i=0;i<width*height;i++) for (let c=0;c<3;c++) rgb[i*3+c]=data[i*4+c];
  fs.writeFileSync(path.join(out,name),png(width,height,rgb));
}
function repeated(a,b,onPixelMismatch) {
  try { assert.deepEqual(a.state,b.state); assert.deepEqual(a.adapter,b.adapter); }
  catch (error) { throw Error('Same-commit frame setup differs: ' + error.message.slice(0,640)); }
  const result = screens(a.grab,b.grab);
  if (!result.exact) {
    onPixelMismatch?.(a,b,result);
    throw Error('Same-commit pixels differ: ' + result.differingRGBA + ' pixels (' + result.percent.toFixed(6) + '%)');
  }
  return hash(a.grab.data);
}
function preserveRepeatFailure(out,row,side,sha,a,b,check) {
  // These two valid frames disagree within one revision, not across revisions.
  const prefix=row.id+'-'+side+'-repeat', files={
    first:prefix+'-first.png', second:prefix+'-second.png', diff:prefix+'-diff-canvas.png'
  };
  screens(a.grab,b.grab,path.join(out,files.diff));
  show(out,files.first,a.grab); show(out,files.second,b.grab);
  row.repeatFailure={side,sha,check,files,firstSHA:hash(a.grab.data),secondSHA:hash(b.grab.data),state:a.state,adapter:a.adapter};
}
function report(out,status) {
  fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(status,null,2)+'\n');
  const rows=status.rows.map(row=>{
    const {id, route, tier, check} = row;
    if (row.repeatFailure) {
      const {side,sha,check:repeat,files}=row.repeatFailure;
      const links=Object.entries(files).map(([tag,file])=>'['+tag+']('+file+')').join(' · ');
      return '| '+id+' | '+route+' / '+tier+' | 复拍失败（'+side+' `'+sha+'`）：'+repeat.percent.toFixed(6)+'% ('+repeat.differingRGBA+') | '+links+' |';
    }
    if (!check) return '| '+id+' | '+route+' / '+tier+' | '+(row.error ? '失败，见 results.json' : '未执行')+' | 不适用 |';
    const files=['before','after','diff'].map(tag=>'['+tag+']('+id+'-'+tag+(tag==='diff'?'-canvas':'')+'.png)').join(' · ');
    if (row.clipFrames) return '| '+id+' | '+route+' / '+tier+' | 起点差异 '+check.differingRGBA+
      ' 像素，录像差异 '+row.changedFrames+' 帧 | '+files+' · [前]('+id+'-before.mp4) · [后]('+id+'-after.mp4) |';
    return '| '+id+' | '+route+' / '+tier+' | '+(check.exact?'逐字节一致':check.percent.toFixed(6)+'% ('+check.differingRGBA+')')+' | '+files+' |';
  });
  fs.writeFileSync(path.join(out,'report.md'),[
    '# Golden Scenes 画面回归','','基准：\`'+status.base+'\`；候选：\`'+status.candidate+'\`。','',
    '同一提交先用独立上下文复拍；未证实重复一致的场景不会计入通过。黑色差异图表示一致，绿色表示仅 alpha 差异。','',
    '| 场景 | 入口 / 档位 | RGBA 差异 | 图片 |','| --- | --- | --- | --- |',...rows,'',
    ...(status.motion ? [
      '黎明两端相隔 '+status.motion.frames+' 个实际提交。下图比较同一版本的起点和结束点，不是跨版本差异。','',
      ...Object.entries(status.motion.transition).map(([side,{file,check,visibleRGB}])=>
        '- '+(side==='before'?'基准':'候选')+'时间差：'+check.differingRGBA+' 个 RGBA 像素，'+
        (visibleRGB?'存在 RGB 变化':'无 RGB 变化')+' · [差异图]('+file+')'),''
    ] : []),
    ...(status.error ? ['执行中断：见 results.json。',''] : []),
    '精确帧状态、GPU 识别、差异和失败原因见 results.json。未执行不等于通过。'
  ].join('\n')+'\n');
}
async function main(args) {
  const config=cli(args);
  if (config.plan) { console.log(JSON.stringify(config.rows,null,2)); return; }
  if (config['self-test']) { selfTest(); return; }
  const base=resolveRef(config.base??'origin/release/next'), candidate=resolveRef(config.candidate??'HEAD');
  const output=path.join(root,'output/webgpu/golden-scenes');
  fs.mkdirSync(output,{recursive:true});
  const out=fs.mkdtempSync(path.join(output,'run-')), temp=fs.mkdtempSync(path.join(os.tmpdir(),'lonelysail-golden-'));
  const status={base,candidate,rows:config.rows.map(row=>({...row}))}, checkouts=[];
  const endpoints=new Map(), recordsMotion=motionRows.every(({id})=>status.rows.some(row=>row.id===id));
  report(out,status);
  let lock,browser;
  try {
    const a=buildRevision(temp,base,checkouts), b=base===candidate?a:buildRevision(temp,candidate,checkouts);
    lock=require('../gpu-lock.cjs').acquireGpuSlot('golden-scenes');
    browser=await require('../browser.cjs').launchBrowser({args:require('./run.cjs').webgpuArgs()});
    for (const row of status.rows) {
      lock.touch();
      try {
        const clip=side=>path.join(out,row.id+'-'+side+'.mp4');
        const aa=await capture(browser,a,row,clip('before')), ab=await capture(browser,a,row,clip(base===candidate?'after':'base-repeat'));
        if (row.clipFrames) row.redraws=[aa.redraws,ab.redraws];
        const beforeSHA=repeated(aa,ab,(...args)=>preserveRepeatFailure(out,row,'base',base,...args));
        const ba=base===candidate?ab:await capture(browser,b,row,clip('after'));
        const bb=base===candidate?ba:await capture(browser,b,row);
        if (row.clipFrames && base!==candidate) row.redraws.push(ba.redraws,bb.redraws);
        const afterSHA=base===candidate?beforeSHA:repeated(ba,bb,
          (...args)=>preserveRepeatFailure(out,row,'candidate',candidate,...args));
        if (row.clipFrames) {
          row.changedFrames=aa.state.clip.filter((tick,i)=>tick.sha!==ba.state.clip[i].sha).length;
          console.log(row.id+': '+row.changedFrames+' different frames of '+row.clipFrames);
        }
        const check=screens(aa.grab,ba.grab,path.join(out,row.id+'-diff-canvas.png'));
        show(out,row.id+'-before.png',aa.grab); show(out,row.id+'-after.png',ba.grab);
        row.check=check; row.repeat={beforeSHA,afterSHA}; row.state={before:aa.state,after:ba.state}; row.adapter={before:aa.adapter,after:ba.adapter};
        if (recordsMotion && row.motion) endpoints.set(row.id,{before:aa.grab,after:base===candidate?aa.grab:ba.grab});
        console.log(row.id + ': ' + check.differingRGBA + ' different pixels (' + check.percent.toFixed(6) + '%)');
        if ((!check.exact || row.changedFrames) && !config['report-only']) process.exitCode=1;
      } catch (error) {
        row.error=error.message; process.exitCode=1;
        console.error(row.id+': '+error.message+'; remaining scenes not run');
        break;
      } finally { report(out,status); }
    }
    if (recordsMotion) {
      writeMotionDiff(out,status,endpoints);
      if (status.motion) report(out,status);
    }
  } catch (error) {
    status.error=error.message; report(out,status); throw error;
  } finally {
    try { await browser?.close(); } finally { lock?.release(); }
    // Only clean up detached checkouts that this command successfully registered.
    try {
      for (const {dir,dependenciesLink} of checkouts) {
        if (dependenciesLink) fs.unlinkSync(dependenciesLink);
        runGit(['worktree','remove',dir]);
      }
      fs.rmdirSync(temp);
    } finally { console.log('Golden Scenes: '+path.relative(root,path.join(out,'report.md'))); }
  }
}
function selfTest() {
  const clipRows=cli(['--scenes=storm-lightning,rain-lantern,breaking-crests']).rows;
  for (const row of clipRows) {
    const samples=Array.from({length:row.clipFrames},(_,i)=>({
      simT:5+(i+1)/30, clock:row.hour, sha:String(i),valid:true
    }));
    assert.throws(()=>verifyClip(row,5,samples),/lightning|lantern|crests/);
    for (const t of samples) Object.assign(t,{bolt:1,flash:.4,seed:0,crests:1,lips:1,rain:1,lamp:1});
    verifyClip(row,5,samples);
    assert.throws(()=>verifyClip(row,5,samples.slice(1)),/Missing/);
    samples[1].sha=samples[0].sha;
    assert.throws(()=>verifyClip(row,5,samples),/stale/);
  }
  assert(matrix.length>=12&&matrix.length<=18);
  assert.equal(new Set(matrix.map(row=>row.id)).size,matrix.length);
  assert(matrix.every(row=>scenarios[row.route.replace(/-night$/,'')]&&!row.id.includes('/')));
  assert.deepEqual(new Set(matrix.map(row=>row.tier)),new Set(Object.keys(quality)));
  assert.throws(()=>cli(['--scenes=invalid']),/Unknown Golden Scene/);
  assert.throws(()=>cli(['--scenes=calm-low,calm-low']),/Duplicate scene/);
  const a={width:2,height:1,format:'rgba8unorm',data:Uint8Array.from([5,4,3,255,0,0,0,255])};
  const b={...a,data:Uint8Array.from([5,4,3,0,2,0,0,255])};
  assert.equal(screens(a,a).differingRGBA,0);
  const image=screens(a,b);
  assert.equal(image.percent,100);assert.equal(image.exact,false);assert.equal(image.maxAlphaLevels,255);
  const state={t:10},adapter={architecture:'test'};
  assert.equal(repeated({grab:a,state,adapter},{grab:a,state,adapter}),hash(a.data));
  const failures=[], onMismatch=(...args)=>failures.push(args);
  assert.throws(()=>repeated({grab:a,state,adapter},{grab:b,state,adapter},onMismatch),/Same-commit pixels differ/);
  assert.throws(()=>repeated({grab:a,state,adapter},{grab:a,state:{t:11},adapter},onMismatch),/frame setup differs/);
  assert.equal(failures.length,1);
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'lonelysail-golden-self-test-'));
  try {
    const row={...matrix[0],error:'Same-commit pixels differ'};
    const sha='b'.repeat(40);
    preserveRepeatFailure(dir,row,'candidate',sha,...failures[0]);
    report(dir,{base:'a'.repeat(40),candidate:sha,rows:[row]});
    const {rows:[saved]}=JSON.parse(fs.readFileSync(path.join(dir,'results.json'),'utf8'));
    assert.equal(saved.check,undefined);
    assert.equal(saved.repeatFailure.sha,sha);
    assert.equal(saved.repeatFailure.check.differingRGBA,2);
    assert.equal(saved.repeatFailure.firstSHA,hash(a.data));
    assert.equal(saved.repeatFailure.secondSHA,hash(b.data));
    const reportText=fs.readFileSync(path.join(dir,'report.md'),'utf8');
    assert.match(reportText,/复拍失败.*100\.000000%/);
    for (const file of Object.values(saved.repeatFailure.files)) {
      assert.ok(reportText.includes('('+file+')'));
      assert.equal(fs.readFileSync(path.join(dir,file)).subarray(1,4).toString(),'PNG');
    }
  } finally { fs.rmSync(dir,{recursive:true,force:true}); }
  for (const row of matrix) {
    const captured={scene:row.scene, seed:row.seed, clock:row.hour, lightHour:row.hour, clockHeld:true, weather:row.weather, tier:row.tier,
      size:[row.width,row.height,row.width,row.height], port:row.id==='working-harbour'?'home':'cape',
      prologueArrived:row.id==='prologue-arrival', undersea:true, camp:true, mirror:true,
      weatherInputs:{rain:.2}, shipLantern:.8};
    const submitted=Object.fromEntries([...row.witnesses,'cargo mt'].map(label=>[label,1]));
    verifyFrame(row,captured,submitted);
    assert.throws(()=>verifyFrame(row,{...captured,clock:row.hour+.2},submitted),/Ship clock drifted/);
    assert.throws(()=>verifyFrame(row,{...captured,lightHour:row.hour+.2},submitted),/Lighting was not sampled/);
    assert.throws(()=>verifyFrame(row,{...captured,scene:'wrong'},submitted),/Wrong scene/);
    assert.throws(()=>verifyFrame(row,{...captured,tier:'wrong'},submitted),/Wrong weather or active render tier/);
    for (const label of row.witnesses) assert.throws(()=>verifyFrame(row,captured,{...submitted,[label]:0}),/did not submit/);
    if (row.id==='working-harbour') assert.throws(()=>verifyFrame(row,captured,{harbour:1,'cargo depth':1}),/cargo did not draw/);
    if (row.id==='prologue-start') {
      const setup={weather:{rain:.2},mirror:[1,640,360]};
      const snapshot=(digest=setup,witness=captured)=>({grab:a,state:capturedState(digest,witness,submitted),adapter});
      const first=snapshot();
      assert.equal(first.state.weather,row.weather);
      assert.equal(first.state.mirror,true);
      assert.equal(repeated(first,snapshot()),hash(a.data));
      assert.throws(()=>repeated(first,snapshot({...setup,weather:{rain:.3}})),/frame setup differs/);
      assert.throws(()=>repeated(first,snapshot({...setup,mirror:[1,320,360]})),/frame setup differs/);
      assert.throws(()=>repeated(first,snapshot(setup,{...captured,shipLantern:.5})),/frame setup differs/);
      for (const off of [0,.001,NaN]) {
        assert.throws(()=>verifyFrame(row,{...captured,weatherInputs:{rain:off}},submitted),/rain or ship lantern/);
        assert.throws(()=>verifyFrame(row,{...captured,shipLantern:off},submitted),/rain or ship lantern/);
      }
    }
  }
  assert.equal(cli([]).rows.length,matrix.length);
  assert.deepEqual(cli(['--scenes=dawn-transition-start,dawn-transition-mid']).rows.map(row=>row.motion.steps),[0,150]);
  const makeMotion=(row,hashValue)=>{
    const delta=row.motion.steps/30, rate=(row.motion.target-row.hour)/8;
    const frame={clock:row.hour+rate*delta,lightHour:row.hour+rate*delta,clockHeld:false,
      motionStart:{clock:row.hour,simT:11,rate,submitted:row.motion.steps,
        anchor:{simT:11,hour:row.hour,eye:[0,1,0],vp:[1],boat:[0,0],coastWork:0}},
      dawnTick:{paused:true,target:row.motion.target,simT:11+delta},scene:row.scene,
      seed:row.seed,weather:row.weather,tier:row.tier,size:[row.width,row.height,row.width,row.height]};
    verifyFrame(row,frame,Object.fromEntries(row.witnesses.map(name=>[name,1])));
    return {...row,check:{exact:true},state:{before:frame,after:structuredClone(frame)},repeat:{beforeSHA:hashValue,afterSHA:hashValue}};
  };
  const [early,late]=motionRows.map((row,i)=>makeMotion(row,String(i)));
  assert.equal(verifyMotionPair([early,late]).elapsedSeconds,5);
  const shifted=structuredClone(late);
  shifted.state.after.motionStart.anchor.eye[0]=.25;
  assert.throws(()=>verifyMotionPair([early,shifted]),/same warmed frame: after/);
  assert.throws(()=>verifyMotionFrame(late,{...late.state.before,
    motionStart:{...late.state.before.motionStart,anchor:{...late.state.before.motionStart.anchor,simT:12}}}),/submission schedule/);
  assert.equal(verifyMotionPair([early]),undefined);
  const makeEndpoints=(last,after=last)=>new Map([
    [early.id,{before:a,after:a}],[late.id,{before:last,after}]
  ]);
  const dst=fs.mkdtempSync(path.join(os.tmpdir(),'lonelysail-golden-motion-report-'));
  const same='c'.repeat(40), motionReport=(candidate=same)=>({base:same,candidate,rows:[early,late]});
  try {
    const success=motionReport();
    writeMotionDiff(dst,success,makeEndpoints(b));
    report(dst,success);
    const {motion}=JSON.parse(fs.readFileSync(path.join(dst,'results.json'),'utf8'));
    assert.equal(motion.transition.before.check.differingRGBA,2);
    assert.equal(motion.transition.before.check.maxLevels,2);
    assert.equal(motion.transition.before.check.maxAlphaLevels,255);
    assert.equal(motion.transition.before.visibleRGB,true);
    assert.equal(motion.transition.before.file,motion.transition.after.file);
    const image=fs.readFileSync(path.join(dst,motion.transition.before.file));
    assert.ok(image.equals(png(2,1,Buffer.from([0,255,0,255,231,0]))));
    const alphaOnly={...a,data:Uint8Array.from([5,4,3,0,0,0,0,255])};
    const failing=motionReport('d'.repeat(40));
    assert.throws(()=>writeMotionDiff(dst,failing,makeEndpoints(b,alphaOnly)),/rendered RGB did not change: after/);
    assert.equal(failing.motion.transition.after.check.differingRGBA,1);
    assert.equal(failing.motion.transition.after.visibleRGB,false);
    assert.throws(()=>writeMotionDiff(dst,motionReport(),makeEndpoints(a)),/rendered RGB did not change: before, after/);
  } finally { fs.rmSync(dst,{recursive:true,force:true}); }
  assert.throws(()=>verifyMotionFrame(late,{...late.state.before,motionStart:{...late.state.before.motionStart,submitted:149}}),/submission schedule/);
  assert.throws(()=>verifyMotionFrame(late,{...late.state.before,dawnTick:{...late.state.before.dawnTick,simT:15}}),/submission schedule/);
  console.log('Golden Scenes CPU self-test passed ('+matrix.length+' static scenes; opt-in clips, dawn and exact RGBA gates). No GPU frames claimed.');
}
main(process.argv.slice(2)).catch(error=>{console.error(error);process.exitCode=1;});
