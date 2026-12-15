'use strict';
// Agent side of the LAN test lab. Talks to the hub this Mac runs (npm run lab:serve).
//   npm run lab -- devices
//   npm run lab -- run [--device razer,iphone|all] [--scenario calm,storm] [--backend webgpu,webgl2] [--seconds 20] [--quality high] [--resolution 3840x2160] [--query graphics=safe] [--repeat 2] [--no-wait]
//   npm run lab -- compare --device razer --base <sha> --candidate worktree --scenario storm [--backend webgpu] [--seconds 20]
//   npm run lab -- status <runId>
//   npm run lab -- stop <runId>
//   npm run lab -- restart <machine>   (restarts a Windows worker's lab browsers, e.g. after Chrome turned its GPU off)
const https = require('node:https');
const fs = require('node:fs');
const path = require('node:path');
const {compareRuns} = require('./runs.cjs');

const hub = new URL(process.env.LAB_HUB || 'https://127.0.0.1:' + (process.env.LAB_PORT || 38810));
const certs = path.join(__dirname, '../../output/test-lab/cert');
const ca = fs.existsSync(certs) ? fs.readdirSync(certs).filter(f => f.startsWith('cert-')).map(f => fs.readFileSync(path.join(certs, f))) : undefined;

function call(method, pathname, data) {
  return new Promise((resolve, reject) => {
    const request = https.request(new URL(pathname, hub), {method, ca}, response => {
      let text = '';
      response.on('data', chunk => { text += chunk; });
      response.on('end', () => {
        try {
          const value = JSON.parse(text);
          if (response.statusCode !== 200) reject(Error(value.error)); else resolve(value);
        } catch {
          reject(Error(`hub ${pathname} returned HTTP ${response.statusCode}; confirm the hub supports this command`));
        }
      });
    });
    request.on('error', error => reject(Error(`hub ${hub.origin} unreachable (${error.message}); start it with npm run lab:serve`)));
    request.end(data && JSON.stringify(data));
  });
}

const fmt = v => v == null ? '—' : v.toFixed(1);
function table(run) {
  for (const p of run.passes) {
    const r = p.result ?? {}, s = r.summary, gpu = r.environment?.webglRenderer ?? '';
    console.log([p.device, p.scenario, p.backend + (p.query ? '?' + p.query : ''), p.status.padEnd(9), s ? `p50 ${fmt(s.frameIntervalMs?.p50)} p95 ${fmt(s.frameIntervalMs?.p95)} p99 ${fmt(s.frameIntervalMs?.p99)} ms, ${fmt(s.averageFps)} fps` : '',
      p.render ? `requested ${p.render.profile}${p.render.size ? ' ' + p.render.size.join('×') : ''}` : '',
      r.render ? r.render.canvas.join('×') + ' ' + r.render.quality : '', gpu.slice(0, 60), (r.warnings ?? []).concat(r.error ?? [], r.errorText ?? []).join('; ').slice(0, 160)].filter(Boolean).join('  '));
  }
}

function printComparison(run) {
  const intervals = compareRuns(run);
  const [base, candidate] = run.passes;
  console.log(`base ${base.build.head} · candidate ${candidate.build.head}${candidate.build.dirty ? ' (dirty worktree)' : ''}`);
  console.log('Submitted-frame interval (ms), delta = candidate − base');
  for (const v of intervals) console.log(`${v.percentile}  ${fmt(v.base)} → ${fmt(v.candidate)}  Δ ${v.delta >= 0 ? '+' : ''}${fmt(v.delta)}`);
}

async function waitForRun(created, compare = false) {
  for (let run; ; await new Promise(r => setTimeout(r, 3000))) {
    run = await call('GET', '/lab/runs/' + created.id);
    if (!run.complete) continue;
    table(run);
    console.log(created.result);
    if (compare) printComparison(run);
    process.exitCode = run.passes.every(p => p.status === 'pass') ? 0 : 1;
    return;
  }
}

async function main() {
  const [command, ...rest] = process.argv.slice(2);
  const flag = (name, fallback) => { const i = rest.indexOf('--' + name); return i < 0 ? fallback : rest[i + 1]; };
  if (command === 'devices') return console.table(await call('GET', '/lab/devices'));
  if (command === 'status') {
    const run = await call('GET', '/lab/runs/' + rest[0]);
    table(run);
    if (run.complete && run.passes[0]?.variant) printComparison(run);
    return;
  }
  if (command === 'stop') return console.log(await call('POST', `/lab/runs/${rest[0]}/stop`));
  if (command === 'compare') {
    const device = flag('device'), base = flag('base'), candidate = flag('candidate'), scenario = flag('scenario');
    if (!device || !base || candidate !== 'worktree' || !scenario)
      throw Error('usage: npm run lab -- compare --device <device> --base <sha> --candidate worktree --scenario <scene> [--backend webgpu] [--seconds 20]');
    const created = await call('POST', '/lab/compare', {device, base, candidate, scenario, backend:flag('backend', 'webgpu'),
      seconds:+flag('seconds', 20), query:flag('query', '')});
    console.log(`compare ${created.id}: ${created.passes} passes on ${device} → ${created.result}`);
    return waitForRun(created, true);
  }
  if (command === 'restart') return console.log(await call('POST', '/lab/restart', {machine:rest[0]}));
  if (command !== 'run') throw Error('usage: npm run lab -- devices | run [--device a,b] [--scenario calm,storm] [--backend webgpu,webgl2] [--seconds 20] [--quality low|medium|high] [--resolution WIDTHxHEIGHT] [--no-wait] | compare --device <device> --base <sha> --candidate worktree --scenario <scene> | status <runId> | stop <runId> | restart <machine>');
  for (const name of ['quality', 'resolution']) {
    if (rest.includes('--' + name) && (!flag(name) || flag(name).startsWith('--'))) throw Error('--' + name + ' requires a value');
  }
  const device = flag('device', 'all');
  const created = await call('POST', '/lab/runs', {devices:device === 'all' ? 'all' : device.split(','), scenarios:flag('scenario', 'calm,storm').split(','),
    backends:flag('backend', 'webgpu,webgl2').split(','), seconds:+flag('seconds', 20), query:flag('query', ''), repeat:+flag('repeat', 1),
    quality:flag('quality'), resolution:flag('resolution')});
  console.log(`run ${created.id}: ${created.passes} passes on ${created.devices.join(', ')} → ${created.result}`);
  if (rest.includes('--no-wait')) return;
  return waitForRun(created);
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
