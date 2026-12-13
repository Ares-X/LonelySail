'use strict';
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { readFileSync, copyFileSync, mkdtempSync, writeFileSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join, resolve } = require('node:path');
const { gzipSync } = require('node:zlib');
const { bundle } = require('./three/pack.cjs');

const from = (...parts) => join(__dirname, ...parts);
const file = (...parts) => readFileSync(from(...parts), 'utf8');
const three = resolve(process.env.THREE_DIR || from('../../../node_modules/three'));
const gz = (data) => gzipSync(data, {level: 9}).length;
const bytes = (data) => Buffer.byteLength(data);

async function main() {
  const args = process.argv.slice(2);
  assert(args.length === 0 || (args.length === 1 && args[0] === '--check'), 'Usage: node review.cjs [--check]');
  assert.equal(require('esbuild').version, '0.28.2');
  assert.equal(JSON.parse(readFileSync(join(three, 'package.json'), 'utf8')).version, '0.187.0');
  const index = file('index.html');
  const canvas = file('canvas-2d.html');
  const source = {
    world: file('three', 'harbor-world.mjs'),
    app: file('three', 'harbor-app.mjs'),
    html: file('three', 'template.html'),
    license: readFileSync(join(three, 'LICENSE'), 'utf8')
  };
  const packed = await bundle(source, join(three, 'build/three.module.js'));
  if (args.length) {
    for (const html of [index, canvas, packed.html]) {
      assert(!/<(?:script|img|link|iframe|audio|video)\b[^>]*(?:src|href)\s*=\s*["']https?:/i.test(html), 'No remote resources in the offline prototype');
    }
    const two = JSON.parse(execFileSync(process.execPath, [from('canvas-probe.cjs'), from('canvas-2d.html')], {
      encoding: 'utf8', maxBuffer: 8 * 1024 * 1024
    }));
    const { checks: threeChecks } = await require('./three/probe.cjs').validate(packed.code);
    const ownSource = source.world + source.app + source.html + file('three', 'pack.cjs');
    console.log(JSON.stringify({
      check: 'Actual demo scripts executed with Node DOM/renderer probes, not browser or GPU',
      canvas: {checks: two.checks.length, sourceBytes: bytes(canvas), sourceGzip9: gz(canvas), artifactBytes: bytes(canvas), artifactGzip9: gz(canvas), sha256: two.sha},
      three: {checks: threeChecks.length, sourceBytes: bytes(ownSource), sourceGzip9: gz(ownSource), artifactBytes: bytes(packed.html), artifactGzip9: gz(packed.html), sha256: packed.sha256}
    }, null, 2));
    return;
  }
  const out = mkdtempSync(join(tmpdir(), 'lonelysail-port-preview-'));
  try {
    copyFileSync(from('index.html'), join(out, 'index.html'));
    copyFileSync(from('canvas-2d.html'), join(out, 'canvas-2d.html'));
    writeFileSync(join(out, 'harbor-3d.html'), packed.html);
  } catch (error) {
    rmSync(out, {recursive: true});
    throw error;
  }
  console.log(join(out, 'index.html'));
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
