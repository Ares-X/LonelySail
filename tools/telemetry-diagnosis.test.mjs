// The diagnosis of a telemetry report (src/diagnostics/diagnosis.js) on reports shaped like real ones: the Windows Intel
// Xe-LPG report of 2026-12-10 (GPU-bound at the lowest automatic level), a CPU-bound frame, a short sample, and a diagnosis
// run whose fixed and per-pixel costs decide whether a lower resolution can reach 60 frames.
import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {compileFunction} from 'node:vm';
import {transformSync} from 'esbuild';
import { diagnose, scenePartName } from '../src/diagnostics/diagnosis.js';
import { englishSceneLabel } from '../src/i18n/scene-labels.js';

const timing = (p50, p95 = p50, extra = {}) => ({count:500, p50, p95, p99:p95, mean:p50, max:p95, onePercentLow:null, over40:0, over100:0, ...extra});
function report(overrides = {}) {
  const base = {
    system:{os:'Windows'},
    environment:{battery:null, integratedGpu:true, secondAdapter:null, lowPowerSameAdapter:true, window:{width:1440, height:900, fullscreen:false, fillsScreen:true}, visible:true},
    backend:{adapter:{vendor:'intel', architecture:'xe-lpg'}, capabilities:{fallbackAdapter:false}},
    graphics:{tier:'low', automatic:true, level:4, eco:false, safeMode:false, pixelLimit:null, configuration:'low · ×1 · 1310×703', pipelinesCompiling:0},
    frame:{paused:false, intervalMs:timing(33.3, 50.1, {over40:116}), presentMs:timing(33.3), rafFps:30.24, presentFps:30.24},
    cpu:{callbackMs:timing(3.1, 5.1), simulationMs:timing(0.9), submitMs:timing(2.1), longTasks:{count:0, totalMs:0, maxMs:0}},
    gpu:{supported:true, wholeFrameMs:timing(32.51, 42.34)},
    configurations:[{current:true, passes:[{label:'scene', p50:28.57}, {label:'sceneReflection', p50:1.05}, {label:'composite', p50:0.66}]}],
    geometry:{byRole:{main:{draws:112, triangles:1206460}}},
    breakdown:null, trend:[],
    streaming:{coast:{tiles:0, scenery:0, groves:0, shoreJobs:0}},
    stability:{safeModeCause:null}
  };
  for (const [key, value] of Object.entries(overrides)) base[key] = Array.isArray(value) || value === null || !base[key] ? value : {...base[key], ...value};
  return base;
}

test('the Windows iGPU report is GPU-bound at the lowest level, mostly in the scene pass', () => {
  const d = diagnose(report());
  assert.equal(d.bottleneck, 'gpu');
  assert.match(d.summary, /GPU 瓶颈：GPU 每帧中位数 32\.5 ms/);
  const text = d.findings.map(f => f.text).join('\n');
  assert.match(text, /主场景通道 28\.6 ms，约占整帧 88%/);
  assert.match(text, /自动画质已降到最低档/);
  assert.match(text, /集成显卡（intel xe-lpg）/);
  assert.match(d.missing.join('\n'), /完整诊断/);
});

test('safe mode names its cause and the way out', () => {
  const d = diagnose(report({graphics:{safeMode:true, pixelLimit:409920}, stability:{safeModeCause:'device lost'}}));
  assert.match(d.findings.map(f => f.text).join('\n'), /安全模式（本标签页发生过显卡设备丢失）.*按原画质重新启航/);
});

test('a diagnosis run splits fixed from per-pixel cost and projects the resolution for 60 frames', () => {
  const breakdown = {method:'gpu timestamps', full:{pixels:920930, frameMs:32.5}, half:{pixels:460465, frameMs:22.2},
    frame:{fixedMs:11.9, perMegapixelMs:22.37, pixelShare:.63},
    parts:[{id:'ocean', label:'海面', savedMs:14, share:.43, fixedMs:2, perMegapixelMs:13, pixelShare:.86},
      {id:'land', label:'陆地、船与港口', savedMs:6, share:.18, fixedMs:5.5, perMegapixelMs:.5, pixelShare:.08},
      {id:'rigging', label:'索具', savedMs:.2, share:.01, fixedMs:.2, perMegapixelMs:0, pixelShare:0}]};
  const d = diagnose(report({breakdown}));
  const text = d.findings.map(f => f.text).join('\n');
  assert.match(text, /固定开销约 11\.9 ms，每百万像素约 22\.4 ms/);
  assert.match(text, /要到 60 帧需降到约 0\.16 百万像素/);
  assert.match(text, /海面 14\.0 ms（43%，.*主要随像素数增长/);
  assert.match(text, /陆地、船与港口 6\.00 ms（18%，.*主要是固定开销/);
  assert.doesNotMatch(text, /索具/, 'a part inside the noise is not named');
  assert.equal(d.missing.length, 0);
});

test('a fixed cost over the budget says a lower resolution cannot help', () => {
  const breakdown = {method:'gpu timestamps', full:{pixels:920930, frameMs:30}, half:{pixels:460465, frameMs:29}, frame:{fixedMs:28, perMegapixelMs:2.2, pixelShare:.07}, parts:[]};
  assert.match(diagnose(report({breakdown})).findings.map(f => f.text).join('\n'), /降分辨率无法达到 60 帧/);
});

test('a slow frame callback is CPU-bound', () => {
  const d = diagnose(report({cpu:{callbackMs:timing(24, 30)}, gpu:{wholeFrameMs:timing(6)}, frame:{intervalMs:timing(33.3)}}));
  assert.equal(d.bottleneck, 'cpu');
  assert.match(d.summary, /CPU 瓶颈：帧回调中位数 24\.0 ms/);
});

test('too few frames asks for a longer sample instead of judging', () => {
  const d = diagnose(report({frame:{intervalMs:timing(16.7, 16.7, {count:20})}}));
  assert.equal(d.bottleneck, 'unknown');
  assert.match(d.summary, /样本不足（20 帧）/);
});

test('a battery, a second GPU and a rising GPU time are reported', () => {
  const trend = [0, 1, 2].map(i => ({t:i * 10000, gpuP50:20 + i * 5, configuration:'low · ×1 · 1310×703'}));
  const d = diagnose(report({environment:{battery:{charging:false, level:.4}, secondAdapter:{vendor:'nvidia', architecture:'ada'}}, trend}));
  const text = d.findings.map(f => f.text).join('\n');
  assert.match(text, /正在用电池（电量 40%）/);
  assert.match(text, /另一块显卡.*nvidia ada/);
  assert.match(text, /GPU 时间从 20\.0 ms 升到 30\.0 ms/);
});

test('the diagnostic shortcut is labelled and a one-frame stall reads naturally without changing the export', () => {
  const page=readFileSync('src/page.html','utf8');
  const corner=page.match(/<button\b(?=[^>]*\bid="telemetry-corner")[^>]*>[^<]*<\/button>/)?.[0];
  assert.match(corner, /lang="en"[^>]*aria-pressed="false"[^>]*aria-label="Performance diagnostics"[^>]*>Perf<\/button>/);
  const readings=report({frame:{intervalMs:timing(16.7,16.7,{over40:1,over100:1})}});
  assert.match(diagnose(readings,'en').findings.find(f=>f.topic==='Stalls').text,
    /^Frames in the last 30 s: 1 over 100 ms; 1 over 40 ms\./);
  assert.match(diagnose(readings).findings.find(f=>f.topic==='卡顿').text,
    /^最近 30 秒有 1 帧超过 100 ms、1 帧超过 40 ms/);
});

test('English diagnostics controls keep the original report and numeric readings on a Chinese game page',async()=>{
  const base=report(), cube={count:2,bytes:1048576};
  const readings={...base,windowSeconds:30,
    backend:base.backend,graphics:{...base.graphics,internal:{width:800,height:450},canvas:{width:1600,height:900},
      devicePixelRatio:2,switches:[]},
    geometry:{...base.geometry,passes:12,drawsSubmitted:125,trianglesSubmitted:1500000,
      byRole:{main:{draws:112,triangles:1206460},reflection:{draws:10},shadow:{draws:3}}},
    configurations:[{...base.configurations[0],id:'low · ×1 · 800×450',wholeFrameMs:{count:500}}],
    resources:{textures:cube,buffers:cube},streaming:{coast:{tiles:1,scenery:2,groves:3,shoreJobs:4,resident:8},modelsAwaitingUse:1},
    environment:{...base.environment,battery:{charging:false,level:.4},window:{width:800,height:450,fullscreen:false,fillsScreen:false}},
    stability:{deviceLostEvents:0,safeMode:false},events:[{kind:'quality',t:1000,text:'画质 low L4→high L6'}],previousSession:null,
    breakdown:{method:'gpu timestamps',full:{frameMs:20,width:800,height:450,pixels:360000},half:{pixels:180000},
      frame:{fixedMs:11,perMegapixelMs:12,pixelShare:.43},
      parts:[{id:'ocean',label:'海面',savedMs:9,share:.45,fixedMs:2,perMegapixelMs:13,pixelShare:.8}],configuration:'low · ×1'}};
  const rawDiagnosis=diagnose(readings);
  const collect=(_now,language)=>({...readings,diagnosis:diagnose(readings,language)});
  let resolveMeasure, reportSource, copied, downloaded, repaint;
  const state={enabled:false,starts:0,stops:0}, stored=new Map(), listeners=new Map();
  const node=tag=>({tag,style:{},children:[],parent:null,hidden:false,attrs:new Map(),classList:{add(){},toggle(){}},
    get firstChild(){return this.children[0];},append(...children){this.children.push(...children);for(const child of children)child.parent=this;},
    remove(){this.parent.children=this.parent.children.filter(child=>child!==this);},setAttribute(k,v){this.attrs.set(k,v);},
    addEventListener(k,fn){this[k]=fn;},dispatchEvent(event){this[event.type]?.(event);},click(){this.onclick?.();}});
  const document={documentElement:{lang:'zh-CN'},body:node('body'),createElement:node,
    addEventListener:(k,fn)=>listeners.set(k,fn),removeEventListener:k=>listeners.delete(k),
    dispatchEvent:event=>listeners.get(event.type)?.(event)};
  const reportText=()=>JSON.stringify({schema:'lonelysail-telemetry/5',diagnosis:collect(0).diagnosis,events:readings.events});
  const navigator={clipboard:{async writeText(value){copied=value;}}};
  const host={bootQuery:new URLSearchParams(),setReportSource:fn=>{reportSource=fn;},
    readLocal:key=>stored.get(key),writeLocal:(key,value)=>stored.set(key,value),
    measureBreakdown:progress=>{progress(1,6);return new Promise(resolve=>{resolveMeasure=resolve;});},
    baseline:()=>({schema:'lonelysail-telemetry/5'}),chip:()=>({rafFps:30,p95:50.1,gpuSupported:true,gpuMs:32.51}),
    collect,scenePartName,englishSceneLabel,previous:()=>null,reportText,Telemetry:{
      get enabled(){return state.enabled;},start(){state.enabled=true;state.starts++;},stop(){state.enabled=false;state.stops++;}
    }};
  const globals={document,navigator,matchMedia:()=>({matches:false}),performance,setInterval:fn=>{repaint=fn;return 1;},clearInterval(){},
    CustomEvent,Event,Blob,URL:{createObjectURL:blob=>{downloaded=blob;return 'blob:test';},revokeObjectURL(){}}};
  const module={exports:{}}, name='src/diagnostics/panel.js';
  const {code}=transformSync(readFileSync(name,'utf8'),{format:'cjs'});
  compileFunction(code,['module','require',...Object.keys(globals)],{filename:name})(module,()=>host,...Object.values(globals));
  const checkbox=node('input'), corner=node('button');
  module.exports.initTelemetrySwitch(checkbox,corner);
  assert.equal(reportSource().schema,'lonelysail-telemetry/5');
  assert.equal(document.body.children.length,0);
  assert.equal(state.starts,0);
  corner.click();
  const panel=document.body.firstChild;
  assert.equal(panel.lang,'en');
  assert.equal(panel.attrs.get('aria-label'),'Performance diagnostics');
  assert.equal(document.documentElement.lang,'zh-CN');
  const all=function* (root){yield root; for(const child of root.children) yield* all(child);};
  const choose=selector=>[...all(panel)].find(selector), hasText=text=>choose(n=>n.textContent===text);
  const toggle=hasText('Report');
  assert.equal(toggle.attrs.get('aria-expanded'),'false');
  toggle.click();
  assert.equal(toggle.textContent,'Collapse');
  assert.equal(toggle.attrs.get('aria-expanded'),'true');
  assert.ok(hasText('GPU passes · low · ×1 · 800×450 · n 500 samples (timestamps overlap; do not add them. Compare within this configuration.)'));
  assert.ok(hasText('12 passes · 125 draws'));
  assert.ok(hasText('Frame 20.0 ms · Fixed 11.0 ms · 12.0 ms/MP'));
  assert.ok(hasText('Ocean 9.0 ms · low · ×1 800×450'));
  assert.ok(choose(n=>n.textContent?.startsWith('GPU bottleneck: median GPU time 32.5 ms (p95 42.3 ms)')));
  const findings=choose(n=>n.textContent?.startsWith('· Main scene:')).textContent;
  assert.match(findings,/Measured at 0\.36 and 0\.18 MP/);
  assert.match(findings,/Ocean: 9\.00 ms \(45%/);
  assert.match(findings,/Running on battery \(40%\)/);
  assert.match(findings,/800×450 window/);
  assert.ok(choose(n=>n.textContent?.endsWith('1s Quality changed')));
  // Raw event text remains in the download; its recorded kind labels the on-screen event.
  const opaque=[{kind:'error',t:2000,text:'华丽未知报错'}];
  readings.events=opaque;
  repaint();
  assert.ok(choose(n=>n.textContent?.endsWith('2s Page error reported')));
  assert.equal([...all(panel)].some(n=>/\p{Script=Han}/u.test(n.textContent??'')),false);
  const gpu=readings.gpu;
  readings.gpu={supported:false,wholeFrameMs:null};
  repaint();
  assert.ok(choose(n=>n.textContent?.startsWith('Likely GPU bottleneck: no GPU timing is available.')));
  readings.gpu=gpu;
  repaint();
  assert.deepEqual(reportSource().diagnosis,rawDiagnosis);

  await hasText('Copy report').onclick();
  hasText('Download JSON').onclick();
  assert.equal(copied,reportText());
  assert.equal(await downloaded.text(),copied);
  assert.deepEqual(JSON.parse(copied).diagnosis,rawDiagnosis);
  assert.deepEqual(JSON.parse(copied).events,opaque);
  const measure=hasText('Full diagnosis');
  measure.click();
  assert.equal(measure.textContent,'Measuring 1/6');
  assert.equal(measure.disabled,true);
  resolveMeasure();
  await Promise.resolve();
  assert.equal(measure.textContent,'Run again');
  assert.equal(measure.disabled,false);
  hasText('Turn off diagnostics').click();
  assert.deepEqual(state,{enabled:false,starts:1,stops:1});
  assert.equal(stored.get('lone-sail.telemetry'),'0');
  assert.equal(panel.hidden,true);
});
