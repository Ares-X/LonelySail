'use strict';
// Agent side of the LAN test lab. Talks to the hub this Mac runs (npm run lab:serve).
//   npm run lab -- devices
//   npm run lab -- departure [--wait]   (local iPhone QA queue)
//   npm run lab -- run [--device razer,iphone|all] [--scenario calm,storm] [--backend webgpu,webgl2] [--seconds 20] [--query graphics=safe] [--repeat 2] [--no-wait]
//   npm run lab -- status <runId>
//   npm run lab -- stop <runId>
const https = require('node:https');
const fs = require('node:fs');
const path = require('node:path');

const hub = new URL(process.env.LAB_HUB || 'https://127.0.0.1:' + (process.env.LAB_PORT || 38810));
const certs = path.join(__dirname, '../../output/test-lab/cert');
const ca = fs.existsSync(certs) ? fs.readdirSync(certs).filter(f => f.startsWith('cert-')).map(f => fs.readFileSync(path.join(certs, f))) : undefined;

function call(method, pathname, data) {
  return new Promise((resolve, reject) => {
    const request = https.request(new URL(pathname, hub), {method, ca}, response => {
      let text = '';
      response.on('data', chunk => { text += chunk; });
      response.on('end', () => {
        const value = JSON.parse(text);
        if (response.statusCode !== 200) reject(Error(value.error)); else resolve(value);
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
      r.render ? r.render.canvas.join('×') : '', gpu.slice(0, 60), (r.warnings ?? []).concat(r.error ?? [], r.errorText ?? []).join('; ').slice(0, 160)].filter(Boolean).join('  '));
  }
}

// The top-level Safari run temporarily replaces /lab, so it has no parent heartbeat.
async function departure(wait) {
  const root = path.dirname(certs), dir = path.join(root,'departure-status');
  const flag = path.join(root,'departure-once');
  let current, last;
  for (;;) {
    const devices = await call('GET','/lab/devices');
    const phone = devices.find(d=>d.device==='iphone');
    const fresh = phone && phone.lastSeenSecondsAgo<=6;
    if (!current && !fs.existsSync(flag) && fs.existsSync(dir)) {
      const files=fs.readdirSync(dir).filter(name=>/^[a-f0-9]{32}\.json$/.test(name));
      current=files.map(name=>JSON.parse(fs.readFileSync(path.join(dir,name),'utf8')))
        .sort((a,b)=>b.stages.offered-a.stages.offered)[0]?.id;
    }
    let line;
    if (!current) {
      if (!fs.existsSync(flag)) throw Error('No local departure job');
      line='queued '+fs.readFileSync(flag,'utf8').trim()+' · '+(fresh?'polling':'no fresh iPhone poll');
    } else {
      const job=await call('GET','/lab/departure/'+current+'/status');
      const phase=Object.keys(job.stages).at(-1);
      line=[current, job.mode, job.status, phase].join(' ');
      if (job.status!=='running') {
        console.log(line);
        if (job.status!=='completed') { process.exitCode=1; return; }
        const wake=['a','b'].includes(job.mode);
        const {bundle,data}=JSON.parse(fs.readFileSync(path.join(root,(wake?'wake-':'departure-')+current+'.json'),'utf8'));
        const count=wake?data.samples.length:data.colour?.frames.length;
        console.log(bundle, data.backend, count, 'frames',wake?data.summary.decision:'');
        if (!wake && count) {
          const frames=data.colour.frames;
          const sizes=new Set(frames.filter(f=>f.mirror).map(f=>f.mirror.width+'×'+f.mirror.height));
          const bad=frames.filter(f=>f.mirror?.nan.some(n=>n>0)).length;
          const green=frames.filter(f=>f.display?.green>0).length;
          console.log('mirror', [...sizes].join(','), 'shift', data.colour.shiftPixels ?? 0, 'NaN frames', bad, 'frames with green samples', green, data.url.includes('graphics=safe')?'safe':'');
        }
        if (!count || data.failure || data.colour?.errors.length || wake && data.stop!=='complete') process.exitCode=1;
        return;
      }
      if (Date.now()>job.deadline+4000) throw Error(line+' overdue without a terminal status');
    }
    if (line!==last) console.log(line);
    if (!wait) return;
    last=line;
    await new Promise(resolve=>setTimeout(resolve,1500));
  }
}

async function main() {
  const [command, ...rest] = process.argv.slice(2);
  const flag = (name, fallback) => { const i = rest.indexOf('--' + name); return i < 0 ? fallback : rest[i + 1]; };
  if (command === 'departure') return departure(rest.includes('--wait'));
  if (command === 'devices') return console.table(await call('GET', '/lab/devices'));
  if (command === 'status') return table(await call('GET', '/lab/runs/' + rest[0]));
  if (command === 'stop') return console.log(await call('POST', `/lab/runs/${rest[0]}/stop`));
  if (command !== 'run') throw Error('usage: npm run lab -- devices | departure [--wait] | run [--device a,b] [--scenario calm,storm] [--backend webgpu,webgl2] [--seconds 20] [--no-wait] | status <runId> | stop <runId>');
  const device = flag('device', 'all');
  const created = await call('POST', '/lab/runs', {devices:device === 'all' ? 'all' : device.split(','), scenarios:flag('scenario', 'calm,storm').split(','),
    backends:flag('backend', 'webgpu,webgl2').split(','), seconds:+flag('seconds', 20), query:flag('query', ''), repeat:+flag('repeat', 1)});
  console.log(`run ${created.id}: ${created.passes} passes on ${created.devices.join(', ')} → ${created.result}`);
  if (rest.includes('--no-wait')) return;
  for (let run; ; await new Promise(r => setTimeout(r, 3000))) {
    run = await call('GET', '/lab/runs/' + created.id);
    if (run.complete) { table(run); console.log(created.result); process.exitCode = run.passes.every(p => p.status === 'pass') ? 0 : 1; return; }
  }
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
