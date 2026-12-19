// Encode only PNGs actually sampled by playtest-sailor --witness, never telemetry.
// Usage: node tools/playtest-sailor-video.cjs CAPTURE_DIR MAX_GAP_GAME_SECONDS
// The gap limit is the reviewer's sampling requirement, not a gameplay gate.
// 30 game seconds = one video second; there is no interpolation or audio.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {spawnSync}=require('node:child_process');

function inspect(dir,maxGap) {
  assert(Number.isFinite(maxGap)&&maxGap>0,'Specify a positive maximum sampling gap in game seconds');
  const {scope,role,seed,startSeconds:start,endSeconds:end,captureError,frames}=JSON.parse(fs.readFileSync(path.join(dir,'witness.json'),'utf8'));
  assert(scope==='drawn-frames-only'&&captureError===null,'Expected a completed drawn-frames-only capture');
  assert(['fisher','trader','wanderer','explorer'].includes(role)&&Number.isSafeInteger(seed)&&seed>0,'Invalid role/seed');
  assert(Number.isInteger(start)&&Number.isInteger(end)&&start>=0&&end>start&&end-start<=240,'Invalid witness window');
  assert(Array.isArray(frames)&&frames.length>=2&&frames.length<=121,'Need two or more indexed frames from a single witness window');
  const gaps=[];
  let previous=start;
  for(const [i,f] of frames.entries()) {
    assert.equal(f.file,'frame-'+String(i+1).padStart(3,'0')+'.png','Missing or out-of-order frame index');
    assert(Number.isFinite(f.atSeconds)&&f.atSeconds>=start&&f.atSeconds<=end&&(!i||f.atSeconds>previous),'Frame times must increase within the window');
    assert(fs.lstatSync(path.join(dir,f.file)).isFile(),'Expected a regular capture PNG: '+f.file);
    gaps.push(f.atSeconds-previous);
    previous=f.atSeconds;
  }
  assert.equal(fs.readdirSync(dir).filter(f=>/^frame-\d+\.png$/.test(f)).length,frames.length,'Unindexed capture frames present');
  gaps.push(end-previous);
  const largestGap=Math.max(...gaps);
  assert(largestGap<=maxGap+1e-6,'Sampling gap '+largestGap.toFixed(3)+'s exceeds requested '+maxGap+'s (window edges included)');
  return {role,seed,start,end,frames,largestGap};
}
function run(cmd,args,cwd) {
  const r=spawnSync(cmd,args,{cwd,encoding:'utf8'});
  if(r.error)throw r.error;
  assert.equal(r.status,0,cmd+' failed: '+r.stderr.trim());
  return r.stdout;
}
function encode(dir,maxGap) {
  dir=path.resolve(dir);
  const {role,seed,start,end,frames,largestGap}=inspect(dir,maxGap);
  const target=path.join(dir,'witness.mp4');
  assert(!fs.existsSync(target),'witness.mp4 already exists');
  // The capture canvas has one size. Do not let the decoder resize or switch
  // input formats halfway through a sequence.
  let geometry;
  for(const {file} of frames) {
    const fd=fs.openSync(path.join(dir,file),'r'), header=Buffer.alloc(24);
    try { assert.equal(fs.readSync(fd,header,0,24,0),24,'Incomplete capture PNG: '+file); }
    finally { fs.closeSync(fd); }
    assert.equal(header.subarray(0,16).toString('hex'),'89504e470d0a1a0a0000000d49484452','Invalid capture PNG: '+file);
    const size=header.readUInt32BE(16)+'x'+header.readUInt32BE(20);
    if(geometry)assert.equal(size,geometry,'Capture canvas changed size');else geometry=size;
  }
  const tmp=fs.mkdtempSync(path.join(dir,'.encode-'));
  try {
    const pts=frames.map(f=>Math.round((f.atSeconds-frames[0].atSeconds)*1000/30));
    const lines=['ffconcat version 1.0'];
    for(const [i,f] of frames.entries()) {
      // All names were matched verbatim to the capture index, never shell input.
      lines.push("file '../"+f.file+"'","option framerate 1000");
      if(i+1<frames.length)lines.push('duration '+((pts[i+1]-pts[i])/1000).toFixed(3));
    }
    fs.writeFileSync(path.join(tmp,'frames.txt'),lines.join('\n')+'\n',{mode:0o600});
    run('ffmpeg',['-nostdin','-loglevel','error','-xerror','-protocol_whitelist','file','-f','concat','-safe','0','-i','frames.txt','-an','-vf','pad=ceil(iw/2)*2:ceil(ih/2)*2','-fps_mode','vfr','-c:v','libx264','-bf','0','-pix_fmt','yuv420p','-enc_time_base','1:1000','-video_track_timescale','1000','-movflags','+faststart','clip.mp4'],tmp);
    const probe=JSON.parse(run('ffprobe',['-v','error','-select_streams','v:0','-show_frames','-show_streams','-show_format','-show_entries','stream=codec_name,time_base:frame=pts:format=duration','-of','json','clip.mp4'],tmp));
    assert.equal(probe.streams?.[0]?.codec_name,'h264','Output is not H.264 video');
    assert.equal(probe.streams[0].time_base,'1/1000','Unexpected video time base');
    assert.deepEqual(probe.frames.map(f=>f.pts),pts,'Decoded frame count/order/timing differs from capture');
    const videoSeconds=Number(probe.format.duration), observedSeconds=(frames.at(-1).atSeconds-frames[0].atSeconds)/30;
    // 1 ms output ticks: nearest-tick PTS plus a final display tick, no held frames.
    assert(Math.abs(videoSeconds-observedSeconds)<=0.002,'Unexpected clip duration');
    const clip=path.join(tmp,'clip.mp4');
    fs.chmodSync(clip,0o600);
    fs.linkSync(clip,target); // atomic no-overwrite, including a second concurrent exporter
    return {file:'witness.mp4',role,seed,window:[start,end],observed:[frames[0].atSeconds,frames.at(-1).atSeconds],frames:frames.length,videoSeconds,largestGapGameSeconds:largestGap,gameSecondsPerVideoSecond:30};
  } finally { fs.rmSync(tmp,{recursive:true,force:true}); }
}
module.exports={inspect,encode};
if(require.main===module) {
  try {
    assert.equal(process.argv.length,4,'Usage: node tools/playtest-sailor-video.cjs CAPTURE_DIR MAX_GAP_GAME_SECONDS');
    console.log(JSON.stringify(encode(process.argv[2],Number(process.argv[3]))));
  } catch(e) { console.error(e.message);process.exitCode=1; }
}
