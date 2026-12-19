'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {Compiler, CompilerOptions} = require('inkjs/full');
const {trace, tags} = require('./engine.js');
const root = path.resolve(__dirname, '../..');
const read = file => fs.readFileSync(file, 'utf8');
const json = file => JSON.parse(read(file));
const valid = id => typeof id === "string" && /^[a-z][a-z0-9_]{0,47}$/.test(id) && id !== 'constructor';
function check(ok, message) {
  if (!ok) throw Error(message);
}

// Read the existing author tables. Intentionally leave the older prose dialogue out.
function design(text, cast) {
  const plan = [], timeline = [], people = {};
  let section = '', headers = [];
  text.split('\n').forEach((line, i) => {
    if (line.startsWith('### ')) section = line.slice(4).split('（')[0];
    if (!line.startsWith('|')) return;
    const cells = line.split('|').slice(1).map(s => s.trim());
    if (['英文名','拍','支线','约几年前'].includes(cells[0])) { headers = cells; return; }
    if (/^[-:]+$/.test(cells[0])) return;
    const where = 'docs/story-design.md:' + (i + 1);
    if (section === '语言与人名' && headers[0] === '英文名') {
      const [name, zh, role] = cells;
      const id = Object.keys(cast.people).find(k => cast.people[k] === name);
      if (id) people[id] = {name, zh, role, where};
    }
    if (section === '三十年编年史' && headers[0] === '约几年前') timeline.push({cells, where});
    if ((/^(序章|第.篇)：/.test(section) && headers[0] === '拍') ||
        (section.startsWith('已定：前十小时') && headers[0] === '支线')) {
      plan.push({section:headers[0] === '支线' ? '支线' : section, where,
        title:cells[0].replace(/^[EW]?\d+′?\s+/, ''), cells, headers});
    }
  });
  for (const id of Object.keys(cast.people)) check(people[id], 'cast.json 人物无法对应设定表 ' + id);
  for (const [from,label,to] of cast.relations)
    check(people[from] && people[to] && label, '人物关系引用无效 ' + from + ' → ' + to);
  check(timeline.length && plan.length, '请核对设定表标题与列名');
  return {plan, timeline, people, roles:cast.roles, relations:cast.relations};
}

function validate(book, reference) {
  const known = id => Object.hasOwn(book.facts, id) || Object.hasOwn(book.claims, id);
  const scene = id => Object.hasOwn(book.scenes, id);
  const at = msg => 'writing/' + book.slug + '.json · ' + msg;
  const index = new Map();
  for (const [id, name] of [...Object.entries(book.facts), ...Object.entries(book.claims)]) {
    check(valid(id) && name && !(Object.hasOwn(book.facts,id) && Object.hasOwn(book.claims,id)), at('事实与证词须分开登记 ' + id));
  }
  for (const task of book.tasks) {
    check(valid(task.id) && task.title && scene(task.scene) && !index.has(task.id), at('任务标识重复或缺少有效场景 ' + task.id));
    check(task.goals.length && new Set(task.goals).size === task.goals.length, at('任务目标空缺或重复 ' + task.id));
    for (const goal of task.goals) check(known(goal), at('任务目标未登记 ' + goal));
    index.set(task.id, task);
  }
  const done = new Set(), pending = new Set();
  function visit(id) {
    if (done.has(id)) return;
    check(index.has(id), at('前置任务不存在 ' + id));
    check(!pending.has(id), at('任务循环 ' + [...pending, id].join(' → ')));
    pending.add(id);
    for (const dep of index.get(id).after || []) visit(dep);
    pending.delete(id);
    done.add(id);
  }
  for (const id of index.keys()) visit(id);
  const ids = new Set(book.lines.map(l => l.id));
  for (const [key, scene] of Object.entries(book.scenes)) for (const edge of scene.edges)
    check(Object.hasOwn(book.scenes,edge.target), at(key+' 指向未登记的场景 '+edge.target));
  for (const key of Object.keys(book.zh)) check(ids.has(key) && typeof book.zh[key] === 'string', at('孤立或无效译文 ' + key));
  for (const clue of book.clues) {
    check(ids.has(clue.setup), at('伏笔起点不存在 ' + clue.setup));
    if (clue.payoff) check(reference.plan.some(p => p.title === clue.payoff), at('找不到回收节拍 ' + clue.payoff));
  }
  for (const asset of book.assets) {
    check(scene(asset.at) && asset.name && asset.type && ['占位','制作中','定稿'].includes(asset.status), at('检查演出登记 ' + asset.name));
    if (asset.status === '定稿') check(asset.ref, at('定稿需素材引用 ' + asset.name));
  }
  for (const item of book.effects) {
    const table = ['learn','knows'].includes(item.fn) ? book.facts : book.claims;
    check(Object.hasOwn(table,item.key), item.where + ' ' + item.fn + ' 未登记 ' + item.key);
  }
  for (const line of book.lines) {
    if (line.speaker) check(Object.hasOwn(reference.people,line.speaker) || Object.hasOwn(reference.roles,line.speaker), line.where + ' 未登记人物 ' + line.speaker);
  }
  return book;
}

function loadBook(dir, slug, reference) {
  const file = slug + '.ink';
  const meta = json(path.join(dir, slug + '.json'));
  const translation = path.join(dir, slug + '.zh.json');
  const zh = fs.existsSync(translation) ? json(translation) : {};
  const source = read(path.join(dir, file));
  const errors = [];
  const options = new CompilerOptions(file, [], false, e => errors.push(e), {
    ResolveInkFilename: name => name,
    LoadInkFileContents: name => {
      check(name === '../content/story/vocabulary.ink', '独立创作稿只引入游戏词表');
      return read(path.resolve(dir, name));
    }
  });
  let ink;
  try { ink = new Compiler(source, options).Compile().ToJson(); }
  catch (e) { if (!errors.length) throw e; }
  check(!errors.length, file + '\n' + errors.join('\n'));
  const scenes = {}, lines = [], effects = [], ids = new Set();
  let current;
  source.split('\n').forEach((raw, i) => {
    const line = raw.replace(/\/\/.*$/, '').trim();
    const where = 'writing/' + file + ':' + (i + 1);
    const header = line.match(/^={2,}\s*(function\s+)?(\w+)/);
    if (header) {
      current = header[1] ? null : header[2];
      if (current) check(valid(current), where+' 请用小写字母、数字、下划线命名段落');
      if (current) scenes[current] = {title:meta.scenes?.[current] || current, where, source:raw, edges:[], waits:[], cues:[]};
      return;
    }
    if (current) scenes[current].source += '\n' + raw;
    for (const [,fn,key] of line.matchAll(/\b(learn|hear|knows|heard)\s*\(\s*"([^"]+)"\s*\)/g))
      effects.push({scene:current, fn, key, where});
    if (!current || !line || line.startsWith('~')) return;
    const scene = scenes[current];
    const target = line.match(/->\s*(\w+)\s*$/)?.[1];
    const choice = line.match(/^[*+]+\s*(?:\{.*?\}\s*)?\[(.*?)\]/);
    const content = choice ? choice[1] : line.replace(/\s*->\s*\w+\s*$/, '');
    const [body, ...labels] = content.split('#').map(t => t.trim());
    const {id, speaker, wait, ms} = tags(labels);
    if (target && target !== 'END' && target !== 'DONE') scene.edges.push({target, choice:choice ? id : null});
    if (wait) scene.waits.push(wait);
    if (ms) check(/^[1-9]\d*$/.test(ms), where + ' 停留毫秒数无效 ' + ms);
    if (body.startsWith('@')) {
      scene.cues.push({key:body, ms, wait, where});
      return;
    }
    if (!body || /^[{}-]$/.test(body)) return;
    check(valid(id) && id && !ids.has(id), where + ' 缺少或重复 # id: ' + (id || ''));
    ids.add(id);
    lines.push({scene:current, id, speaker:choice ? 'player' : speaker, en:body, zh:zh[id] || '', choice:!!choice, where});
  });
  check(Object.hasOwn(scenes, meta.entry), file + ' 入口不存在 ' + meta.entry);
  for (const name of Object.keys(meta.scenes || {})) check(Object.hasOwn(scenes,name), file + ' 场景不存在 ' + name);
  const book = validate({tasks:[], clues:[], assets:[], routes:[], facts:{}, claims:{}, ...meta,
    slug, scenes, lines, effects, zh, ink}, reference);
  const hits = Object.create(null);
  // A new choice can outdate a recorded path before the author has finished writing it.
  book.routeErrors = [];
  for (const [index,route] of book.routes.entries()) {
    try {
      if (route.start) check(Object.hasOwn(scenes,route.start),'排演起点不存在 '+route.start);
      for (const type of ['facts','claims']) for (const id of route[type] || [])
        check(Object.hasOwn(book[type],id),'排演状态未登记 '+id);
      const {visited} = trace(book, route);
      for (const id of visited) hits[id] = (hits[id] || 0) + 1;
    } catch (error) {
      book.routeErrors.push('writing/' + slug + '.json · 路径 ' + (index + 1) + ' · ' + error.message);
    }
  }
  for (const line of lines) line.hits = hits[line.id] || 0;
  return book;
}

// Compare against the real compiler output, not an extra list of engine capabilities.
// A half-written game script must not prevent rehearsal in the author directory.
function integration() {
  const content = require('../story-content.cjs');
  return [false,true].map(test => {
    const file = test?'test.ink':'main.ink';
    try {
      const {triggers,facts,claims,people} = content({test});
      return {file,triggers,facts,claims,people:Object.keys(people)};
    } catch(error) {
      return {file,error:error.message};
    }
  });
}

function catalog(dir = path.join(root, 'writing'), only) {
  const reference = design(read(path.join(root,'docs/story-design.md')), json(path.join(dir,'cast.json')));
  const books = fs.readdirSync(dir).filter(f => f.endsWith('.ink') && (!only || f === only+'.ink')).sort().map(file => {
    const slug = file.slice(0,-4);
    check(valid(slug), '请用小写英文和下划线命名 ' + file);
    return loadBook(dir, slug, reference);
  });
  check(books.length, '没有可用的创作稿');
  return {...reference, books, targets:integration()};
}
module.exports = {catalog, validate, loadBook};
