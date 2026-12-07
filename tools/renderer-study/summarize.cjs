'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const labels = new Map([
  ['raw', '原生 WebGL2'],
  ['three-gl', 'Three WebGLRenderer'],
  ['three-gpu', 'Three WebGPU / TSL'],
  ['three-fallback', 'Three WebGL2 / TSL'],
]);
const variants = {analytic:'解析波纹', filtered:'预过滤坡度', anisotropic:'预过滤坡度 + 8× 各向异性'};

function number(value, places=3) {
  if(!Number.isFinite(value))return '—';
  const rounded=value.toFixed(places);
  return Number(rounded)===0 ? (0).toFixed(places) : rounded;
}
function sorted(values) { return values.slice().sort((a,b)=>a-b); }
function median(values) {
  if (!values.length) return null;
  const xs=sorted(values), middle=Math.floor(xs.length / 2);
  return xs.length % 2 ? xs[middle] : (xs[middle-1] + xs[middle]) / 2;
}
function p95(values) {
  return values.length ? sorted(values)[Math.ceil(values.length * .95) - 1] : null;
}
function range(values, places=3) {
  const xs=sorted(values.filter(Number.isFinite));
  if (!xs.length) return '—';
  return number(median(xs), places)+' ['+number(xs[0], places)+', '+number(xs.at(-1), places)+']';
}
function table(columns, rows) {
  return ['| '+columns.join(' | ')+' |', '| '+columns.map(()=>'---').join(' | ')+' |',
    ...rows.map(row=>'| '+row.join(' | ')+' |'), ''].join('\n');
}
function sum(values) { return values.reduce((total,value)=>total+value,0); }

function read(dir, file) {
  const name=path.join(dir,file);
  if (!fs.existsSync(name)) return null;
  return JSON.parse(fs.readFileSync(name,'utf8'));
}
function runsFor(report, backend, variant) {
  const runs=(report?.runs || []).filter(r=>r.backend===backend && r.variant===variant).sort((a,b)=>a.round-b.round);
  assert.equal(new Set(runs.map(r=>r.round)).size,runs.length,'Duplicate round in '+backend+' '+variant);
  for(const r of runs){
    assert.equal(r.diagnostics.backend,backend,'Unexpected actual renderer');
    assert.equal(r.diagnostics.variant,variant,'Unexpected shading variant');
    assert.equal(r.diagnostics.width,report.width);
    assert.equal(r.diagnostics.height,report.height);
  }
  return runs;
}
function requested(report,backend,variant) {
  return report && (!report.backendNames || report.backendNames.includes(backend)) &&
    (!report.variants || report.variants.includes(variant));
}
function roundTiming({round,batch,cadence}) {
  const {groups}=batch;
  const frames=sum(groups.map(g=>g.frames));
  assert.ok(frames>0 && frames===batch.frames && cadence.frames===cadence.intervalsMs.length,'Incomplete timing round');
  for(const g of groups) {
    assert.ok(g.frames>0 && Number.isFinite(g.cpuSubmitMs) && g.completionWallMs>=g.cpuSubmitMs && Number.isFinite(g.completionWallMs));
  }
  assert.ok(cadence.intervalsMs.every(x=>Number.isFinite(x) && x>=0));
  return {round,frames,groups:groups.length,cadenceFrames:cadence.frames,
    cpu:sum(groups.map(g=>g.cpuSubmitMs))/frames, wall:sum(groups.map(g=>g.completionWallMs))/frames,
    raf:p95(cadence.intervalsMs)};
}
function roundGPU(run, target) {
  const g=run.gpu;
  assert.ok(g.samplesMs.every(x=>Number.isFinite(x) && x>=0),'Invalid GPU duration');
  assert.ok(g.samplesMs.length<=g.attempted && g.samplesMs.length<=target && g.disjoint>=0);
  return {...g,round:run.round,complete:g.samplesMs.length===target && !g.reason,
    p50:median(g.samplesMs),p95:p95(g.samplesMs)};
}
function paired(analytic, filtered, metric) {
  const base=new Map(analytic.map(v=>[v.round,v[metric]]));
  return filtered.filter(v=>Number.isFinite(v[metric]) && Number.isFinite(base.get(v.round)))
    .map(v=>v[metric]-base.get(v.round));
}

function summarize(dir) {
  const timing=read(dir,'timing.json'), gpu=read(dir,'gpu.json'), quality=read(dir,'quality/quality.json');
  const study=timing || gpu;
  if (!study?.runs?.length) throw Error('No renderer study samples in '+dir);
  const testedVariants=new Set([...(timing?.variants || []),...(gpu?.variants || [])]);
  if(!testedVariants.size)for(const run of study.runs)testedVariants.add(run.variant);
  const sections=['# 等复杂度海面与灯塔渲染实验','',
    `${study.host.cpu}，Chrome ${study.browser}，${study.width} × ${study.height}。各后端绘制同一镜头轨迹与场景。海面变体包括${[...testedVariants].map(v=>variants[v]).join('、')}。`,''];
  const {inputs,capabilities}=study.runs[0].diagnostics;
  if(inputs && capabilities){
    for(const r of [...(timing?.runs || []),...(gpu?.runs || [])]){
      assert.deepEqual(r.diagnostics.inputs,inputs,'Different scene inputs in comparison');
      assert.equal(r.diagnostics.capabilities.drawCalls,capabilities.drawCalls);
      assert.equal(r.diagnostics.capabilities.triangles,capabilities.triangles);
    }
    sections.push(`每帧 ${capabilities.drawCalls} 次绘制，${capabilities.triangles} 个三角形，含 1 个全屏三角形。海面使用 ${inputs.waves} 组方向波。${inputs.mipLevels} 级坡度纹理包含 ${inputs.slopePyramidBytes} 字节数据。`,'');
  }
  if(timing)sections.push('## 正常绘制','',
    '数值为逐轮结果的中位数 [最小值, 最大值]，单位为毫秒。批量 CPU 提交均值包含镜头更新与 draw 调用。整组完成均值从首帧提交前计到完成接口返回，包含驱动排队、同步通知和浏览器唤醒。两项均以整轮实测帧数加权，组内连续绘制无逐帧展示。rAF p95 单独采自正常回调。暖机帧不参与统计。','');
  if(timing){
    const completionMethods=new Set(timing.runs.map(r=>r.diagnostics.capabilities?.completionMethod).filter(Boolean));
    for(const method of completionMethods)sections.push('- '+method);
    if(completionMethods.size)sections.push('');
  }
  const overview=[], details=[], gpuRows=[], pairs=[], qualityRows=[], failed=[], methods=new Set();
  const measurements=new Map();
  for(const [backend,label] of labels){
    const times={}, profiles={};
    for(const [variant,variantLabel] of Object.entries(variants)){
      const name=[label,variantLabel];
      const t=times[variant]=runsFor(timing,backend,variant).map(roundTiming);
      if(requested(timing,backend,variant))overview.push([...name,t.length+'/'+timing.rounds,range(t.map(x=>x.cpu),4),range(t.map(x=>x.wall),4),range(t.map(x=>x.raf))]);
      for(const x of t)details.push([...name,x.round,x.groups,x.frames,x.cadenceFrames,number(x.cpu,4),number(x.wall,4),number(x.raf)]);
      const allGPU=runsFor(gpu,backend,variant).map(r=>roundGPU(r,gpu.frames));
      const valid=profiles[variant]=allGPU.filter(x=>x.complete);
      if(requested(gpu,backend,variant)){
        for(const trial of allGPU){
          methods.add(label+' — '+trial.method);
          if(trial.reason)failed.push(label+' '+variantLabel+' 第 '+trial.round+' 轮 '+trial.reason);
        }
        const samples=allGPU.flatMap(x=>x.samplesMs);
        const codes=[...new Set(samples.map(ms=>Math.round(ms*1e6)))].sort((a,b)=>a-b);
        const gaps=codes.slice(1).map((ns,i)=>ns-codes[i]);
        const step=gaps.length?gaps.reduce((min,v)=>Math.min(min,v),Infinity):null;
        gpuRows.push([...name,valid.length+'/'+gpu.rounds,samples.length+'/'+(gpu.rounds*gpu.frames),
          range(valid.map(x=>x.p50),4),range(valid.map(x=>x.p95),4),samples.filter(v=>v===0).length,number(step,0),
          sum(allGPU.map(x=>x.dropped))+' / '+sum(allGPU.map(x=>x.disjoint))]);
      }
      if(quality?.pooled[backend+'-'+variant]){
        const key=backend+'-'+variant, summary=quality.pooled[key], moving=quality.temporal_pooled[key]?.full;
        qualityRows.push([...name,summary?.full.poses??0,number(summary?.full.rgb_mae),number(summary?.full.luma_ssim,4),
          number(summary?.ocean.rgb_mae),number(summary?.horizon.rgb_mae),number(moving?.rgb_delta_mae),moving?.pairs??0]);
      }
    }
    for(const [base,next] of [['analytic','filtered'],['analytic','anisotropic'],['filtered','anisotropic']]){
      const cpu=paired(times[base],times[next],'cpu');
      const gpuMedian=paired(profiles[base],profiles[next],'p50');
      if(!cpu.length && !gpuMedian.length)continue;
      pairs.push([label,variants[next]+' − '+variants[base],cpu.length,range(cpu,4),range(paired(times[base],times[next],'wall')),
        range(paired(times[base],times[next],'raf')),gpuMedian.filter(ms=>ms<0).length+'/'+gpuMedian.length,range(gpuMedian,4)]);
    }
    measurements.set(backend,{times,profiles});
  }
  const engines=[];
  for(const [base,next] of [['raw','three-gl'],['three-fallback','three-gpu']]){
    const first=measurements.get(base), second=measurements.get(next);
    for(const [variant,name] of Object.entries(variants)){
      const a=first.times[variant],b=second.times[variant],cpu=paired(a,b,'cpu');
      // Native WebGL and WebGLRenderer use the same timer query around the
      // same GLSL commands. WebGPU and WebGL timestamps have different boundaries.
      const gpuDelta=base==='raw'?range(paired(first.profiles[variant],second.profiles[variant],'p50'),4):'跨 API';
      engines.push([labels.get(next)+' − '+labels.get(base),name,cpu.length,range(cpu,4),range(paired(a,b,'wall')),
        range(paired(a,b,'raf')),gpuDelta]);
    }
  }
  if(timing)sections.push(table(['渲染路径','海面','轮数 / 计划','批量 CPU 提交均值','整组完成均值 / 帧','rAF p95'],overview),
    '## 相同海面算法下的后端差值','',
    '按同一轮、同一变体配对，负值表示表中左侧实现用时较少。原生 WebGL2 与 WebGLRenderer 共用 GLSL 与计时扩展。两条 TSL 路径共用材质逻辑，GPU 查询边界随图形 API 改变。','',
    table(['差值方向','海面','性能配对数','Δ CPU 提交','Δ 整组完成 / 帧','Δ rAF p95','Δ GPU 中位数'],engines));
  sections.push('## 同一后端内的逐轮差值','',
    '每行取相同轮次的两种海面实现相减，单位为毫秒。负值表示该项耗时下降。GPU 差值配对各完整诊断轮的样本中位数。','',
    timing?table(['渲染路径','差值方向','性能配对数','Δ CPU 提交','Δ 整组完成 / 帧','Δ rAF p95','GPU 更快 / 配对','Δ GPU 中位数'],pairs):
      table(['渲染路径','差值方向','GPU 更快 / 配对','Δ GPU 中位数，ms'],pairs.map(r=>[r[0],r[1],...r.slice(-2)])),
    '## 异步 GPU 查询','');
  if(gpu){
    sections.push('每条查询覆盖两次绘制。p50 与 p95 按完整轮分别计算后汇总。有效样本数含部分轮，计划数为轮数 × 每轮目标样本数。最小非零间距取自该配置所有样本中不同纳秒读数间的相邻差值，仅描述观测到的计时粒度。零读数也进入分位数。','',
      table(['渲染路径','海面','完整轮 / 计划','有效样本 / 计划','GPU p50，ms','GPU p95，ms','零样本','最小间距，ns','丢弃 / disjoint'],gpuRows),
      ...[...methods].map(s=>'- '+s),'', 'ANGLE Metal 的 WebGL 查询可能测到命令缓冲区范围，跨 API 的绝对耗时受各自查询边界影响。','');
    if(failed.length) sections.push(...failed.map(s=>'- '+s),'');
    if(timing && gpu.bundleSha256!==timing.bundleSha256)sections.push('GPU 与常规计时使用了不同 JS 构建，原始文件记录各自哈希。','');
  }else sections.push('尚无 gpu.json，GPU 数据缺测。','');
  if(quality){
    sections.push('## 参考图像与时序误差','',
      '参考图取自同机位高分辨率解析波纹渲染，经显示线性 RGB 平均后缩小。RGB MAE 单位为 8 位色阶，越低越接近参考。亮度 SSIM 越高越接近参考。相邻帧变化误差衡量各像素随镜头移动时的 RGB 变化与参考的差距。','',
      table(['渲染路径','海面','机位数','全图 RGB MAE','全图亮度 SSIM','海面 RGB MAE','地平线 RGB MAE','相邻帧变化 MAE','相邻帧对数'],qualityRows),
      '缺少候选图像 '+quality.missing.length+' 张。[完整画质报告](quality/quality.json)','');
  }else sections.push('## 参考图像与时序误差','','尚无 quality/quality.json，画质数据缺测。','');
  if(timing)sections.push('<details><summary>逐轮用时与帧数</summary>','',
    table(['渲染路径','海面','轮','批数组数','批量帧','rAF 间隔数','CPU 提交 / 帧，ms','整组完成 / 帧，ms','rAF p95，ms'],details),
    '</details>','',
    '常规采样'+(timing.finished?'已结束':'仍在进行')+'。记录的页面错误 '+(timing.errors?.length??0)+' 条。','');
  if(gpu)sections.push('GPU 采样'+(gpu.finished?'已结束':'仍在进行')+'，页面错误 '+(gpu.errors?.length??0)+' 条。','');
  sections.push([timing?'[常规逐组与逐帧数据](timing.json)':null,gpu?'[独立 GPU 原始样本](gpu.json)':null].filter(Boolean).join(' · ')+'\n');
  fs.writeFileSync(path.join(dir,'results.md'),sections.join('\n'));
}
if(require.main===module){
  const dir=path.resolve(process.argv[2] || path.join(__dirname,'../../output/issue152/minimal'));
  summarize(dir);
  console.log(path.join(dir,'results.md'));
}
