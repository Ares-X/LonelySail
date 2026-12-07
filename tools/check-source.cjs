'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const { wrap } = require('node:module');
const path = require('node:path');
const { Script } = require('node:vm');

const {renderBuild} = require('./build-game.cjs');

function checkHTML(html, filename) {
  const scripts = Array.from(html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi));
  assert.ok(scripts.length, '游戏缺少启动脚本');
  for (const [, attributes, source] of scripts) {
    if (/\btype=["']application\/ld\+json["']/i.test(attributes)) JSON.parse(source);
    else new Script(source, {filename});
  }
}

const gamePath = path.join(__dirname, '..', 'lonelysail.html');
checkHTML(fs.readFileSync(gamePath, 'utf8'), gamePath);
for (const [name, content] of renderBuild(true)) {
  if (name.endsWith('.html')) checkHTML(content, name);
  else if (name.endsWith('.js')) new Script(content, {filename: name});
}

const tools = fs.readdirSync(__dirname).filter(name => name.endsWith('.cjs'));
for (const name of tools) {
  const source = fs.readFileSync(path.join(__dirname, name), 'utf8');
  new Script(wrap(source), { filename: name });
}
console.log(`游戏脚本和 ${tools.length} 个工具语法检查通过。`);
