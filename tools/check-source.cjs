'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const { wrap } = require('node:module');
const path = require('node:path');
const { Script } = require('node:vm');
const {transformSync} = require('esbuild');

const {renderBuild} = require('./build-game.cjs');

function checkHTML(html, filename) {
  const scripts = Array.from(html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi));
  assert.ok(scripts.length, '游戏缺少启动脚本');
  const modules = new Set();
  for (const [, attributes, source] of scripts) {
    if (attributes.includes('data-renderer-module')) {
      transformSync(source, {format:'esm', sourcefile:filename});
      modules.add(source);
    } else new Script(source, {filename});
  }
  return modules;
}

const gamePath = path.join(__dirname, '..', 'lone_sail_v2.html');
const embedded = checkHTML(fs.readFileSync(gamePath, 'utf8'), gamePath);
for (const [name, content] of renderBuild(true)) {
  if (name.endsWith('.html')) checkHTML(content, name);
  if (name.startsWith('assets/render/') && name.endsWith('.js'))
    assert.ok(embedded.delete(content), '离线版缺少与网页完全一致的渲染模块 ' + name);
  else if (name.endsWith('.js')) new Script(content, {filename: name});
}
assert.equal(embedded.size, 0, '离线版包含没有对应网页资源的渲染模块');

const tools = fs.readdirSync(__dirname).filter(name => name.endsWith('.cjs'));
for (const name of tools) {
  const source = fs.readFileSync(path.join(__dirname, name), 'utf8');
  new Script(wrap(source), { filename: name });
}
console.log(`游戏脚本和 ${tools.length} 个工具语法检查通过。`);
