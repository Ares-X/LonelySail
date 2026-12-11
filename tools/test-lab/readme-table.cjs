'use strict';
// Publishes test-lab results to the three READMEs: node tools/test-lab/readme-table.cjs <runId>...
// Replaces the block between the lab-benchmarks markers with one row per device × scenario × backend (the latest pass).
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');
const hardware = require('./devices.json');
const labels = {
  'README.md': {title:'Real-device benchmark', intro:'Measured with the LAN test lab (`npm run lab`): practice scenes, seed 9848, automatic render quality, 20 s after a 3 s warm-up. Frame time is the interval between presented frames. Build', cols:['Device', 'Hardware', 'Browser', 'Scene', 'Backend', 'Render size', 'Frame time p50 / p95 / p99', 'FPS', 'Result'], date:'measured'},
  'README.zh-CN.md': {title:'真机性能基准', intro:'用局域网测试台（`npm run lab`）实测：练习场景，种子 9848，自动画质，预热 3 秒后采样 20 秒。帧时间是相邻两次出帧的间隔。构建', cols:['设备', '硬件', '浏览器', '场景', '后端', '渲染尺寸', '帧时间 p50 / p95 / p99', '帧率', '结果'], date:'实测于'},
  'README.ja.md': {title:'実機ベンチマーク', intro:'LAN テストラボ（`npm run lab`）で計測：練習シーン、シード 9848、自動画質、3 秒のウォームアップ後に 20 秒。フレーム時間は表示フレームの間隔です。ビルド', cols:['端末', 'ハードウェア', 'ブラウザ', 'シーン', 'バックエンド', '描画サイズ', 'フレーム時間 p50 / p95 / p99', 'FPS', '結果'], date:'計測日'}
};
const browser = ua => /iPhone OS ([\d_]+)/.test(ua) ? 'Safari iOS ' + RegExp.$1.replaceAll('_', '.')
  : /Chrome\/(\d+)/.test(ua) ? (/Edg\//.test(ua) ? 'Edge ' : /Headless/.test(ua) ? 'Chrome headless ' : 'Chrome ') + RegExp.$1 : ua.slice(0, 30);
const gpuName = r => (r.environment?.webglRenderer ?? '').match(/ANGLE \([^,]+, ([^(]+?)(?: \(0x| Direct3D|,)/)?.[1]?.trim();

const results = process.argv.slice(2).map(id => JSON.parse(fs.readFileSync(path.join(root, 'output/test-lab', id, 'result.json'), 'utf8')));
const rows = new Map();
for (const run of results) for (const p of run.passes) if (p.result?.environment) rows.set([p.device, p.scenario, p.backend].join(), {p, run});
const builds = [...new Set(results.map(r => r.build.head.slice(0, 8) + (r.build.dirty ? '+' : '')))].join(', ');
const day = results.map(r => r.createdAt.slice(0, 10)).sort().at(-1);
for (const [file, l] of Object.entries(labels)) {
  const lines = [`## ${l.title}`, '', `${l.intro} \`${builds}\`, ${l.date} ${day}.`, '', '| ' + l.cols.join(' | ') + ' |', '|' + l.cols.map(() => ' --- ').join('|') + '|'];
  for (const {p} of rows.values()) {
    const r = p.result, h = r.hardware ?? hardware[p.device] ?? {}, s = r.summary?.frameIntervalMs, f = v => v == null ? '—' : v.toFixed(1);
    const hw = [h.model, h.chip ?? (h.gpu?.startsWith('integrated') ? gpuName(r) + ' (integrated)' : h.gpu ?? gpuName(r)), h.memory].filter(Boolean).join(', ');
    const actual = r.graphics?.actual ?? '—';
    lines.push('| ' + [p.device, hw, browser(r.environment.userAgent), p.scenario, actual === p.backend ? actual : `${p.backend} → ${actual}`,
      r.render ? r.render.canvas.join('×') + ` @${r.environment.devicePixelRatio}x` : '—',
      s ? `${f(s.p50)} / ${f(s.p95)} / ${f(s.p99)} ms` : '—', r.summary ? f(r.summary.averageFps) : '—', p.status].join(' | ') + ' |');
  }
  const block = `<!-- lab-benchmarks:start -->\n${lines.join('\n')}\n<!-- lab-benchmarks:end -->`;
  const target = path.join(root, file), text = fs.readFileSync(target, 'utf8');
  const marked = /<!-- lab-benchmarks:start -->[\s\S]*<!-- lab-benchmarks:end -->/;
  // First publication goes before the project section near the end.
  fs.writeFileSync(target, marked.test(text) ? text.replace(marked, block) : text.replace(/\n## (About the project|关于项目|このプロジェクトについて)/, `\n${block}\n\n## $1`));
}
