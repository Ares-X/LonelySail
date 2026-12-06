'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const { wrap } = require('node:module');
const path = require('node:path');
const { Script } = require('node:vm');

const gamePath = path.join(__dirname, '..', 'lone_sail_v2.html');
const game = fs.readFileSync(gamePath, 'utf8');
const scripts = Array.from(game.matchAll(/<script>([\s\S]*?)<\/script>/gi));
assert.ok(scripts.length, '游戏缺少内嵌脚本');
for (const [, source] of scripts) new Script(source, { filename: gamePath });

const tools = fs.readdirSync(__dirname).filter(name => name.endsWith('.cjs'));
for (const name of tools) {
  const source = fs.readFileSync(path.join(__dirname, name), 'utf8');
  new Script(wrap(source), { filename: name });
}
console.log(`游戏脚本和 ${tools.length} 个工具语法检查通过。`);
