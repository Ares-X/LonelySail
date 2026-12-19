'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const { wrap } = require('node:module');
const path = require('node:path');
const { Script } = require('node:vm');


function checkHTML(html, filename) {
  const scripts = Array.from(html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi));
  assert.ok(scripts.length, '游戏缺少启动脚本');
  for (const [, attributes, source] of scripts) {
    if (/\btype=["']application\/(ld\+)?json["']/i.test(attributes)) JSON.parse(source || 'null');
    else new Script(source, {filename});
  }
}

module.exports = async function checkSource(files) {
  for (const [name, content] of files) {
    if (name.endsWith('.html')) checkHTML(content, name);
    else if (name.endsWith('.js')) new Script(content, {filename: name});
  }

  const tools = fs.readdirSync(__dirname).filter(name => name.endsWith('.cjs'));
  for (const name of tools) {
    const source = fs.readFileSync(path.join(__dirname, name), 'utf8');
    new Script(wrap(source), { filename: name });
  }
  console.log(`游戏脚本和 ${tools.length} 个工具语法检查通过。`);
  // Serve the checked output, so the HTTP contract tests the actual build without generating it twice.
  const {url, server} = await require('./web-entry-smoke.cjs').startSite(files);
  try {
    const html = await (await fetch(url)).text();
    const asset = html.match(/data-glsl="(glsl\.[a-f0-9]+\.json)"/);
    assert.ok(asset, 'entry page must point to the hashed shader bundle');
    const file = asset[1];
    const response = await fetch(new URL(file,url), {signal:AbortSignal.timeout(10000)});
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('content-type'), 'application/json');
    const {modules, programs} = await response.json();
    assert.ok(Object.keys(modules).length && Object.keys(programs).length);
    assert.equal((await fetch(new URL('missing-fallback.json',url))).status, 404);
  } finally {
    await new Promise(resolve => { server.close(resolve); server.closeAllConnections(); });
  }
  console.log('Web entry serves the advertised WebGL2 shader bundle.');
};
