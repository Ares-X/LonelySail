'use strict';
// Story content, compiled and checked at build time from content/story/ and handed to the game
// as one constant (STORY_CONTENT): the compiled Ink, the trigger table read from knot tags, and
// the places, people, facts and claims registered in world.json. The game build compiles main.ink; a
// diagnostic build compiles test.ink, which includes main.ink and exercises every event and
// command from the real entry points, and adds test-world.json.
//
// Every mistake is reported as `content/story/<file>:<line>: <what>` and stops the build, which
// `npm run check` runs: Ink that does not compile, a trigger on an event, subject or condition the
// game does not have, a command or argument outside the table, a fact or claim not registered,
// and a passage nothing can ever reach.
const fs = require('node:fs');
const path = require('node:path');
const {Compiler, CompilerOptions} = require('inkjs/full');
const {storyCommands, storyFoley, storyWords, triggerTags} = require('../src/story/commands.js');
const {storyEvents} = require('../src/story/events.js');
const {HARBOURS} = require('../src/world/geography.js');
const {fishingSpecies} = require('../src/fishing/species.js');
const {OVR} = require('../src/world/weather-presets.js');
const pngSignature = Buffer.from('\x89PNG\r\n\x1a\n', 'latin1');

const contentDir = path.join(__dirname, '..', 'content', 'story');
const identifier = /^[a-z][a-z0-9_]{0,47}$/;

function reader(dir) {
  const read = (file, encoding = 'utf8') => fs.readFileSync(path.join(dir, file), encoding);
  // Every file the root reaches through INCLUDE, in order, with its lines.
  const sources = (root, seen = new Map()) => {
    if (seen.has(root)) return seen;
    const lines = read(root).split('\n');
    seen.set(root, lines);
    for (const line of lines) {
      const include = /^\s*INCLUDE\s+(\S+)\s*$/.exec(line);
      if (include) sources(include[1], seen);
    }
    return seen;
  };
  return {read, sources};
}

// Knots, stitches and functions with where they are, and every knot-level tag.
function outline(files) {
  const knots = [], functions = new Set(), targets = new Set();
  for (const [file, lines] of files) {
    let knot = null, top = false;
    lines.forEach((text, i) => {
      const line = text.replace(/\/\/.*$/, '');
      for (const [, target] of line.matchAll(/(?:->|<-)\s*([A-Za-z_][\w.]*)/g)) targets.add(target.split('.')[0]);
      const header = /^\s*={2,}\s*(function\s+)?([A-Za-z_]\w*)/.exec(line);
      if (header) {
        if (header[1]) { functions.add(header[2]); knot = null; return; }
        knot = {name: header[2], file, line: i + 1, tags: []}; knots.push(knot); top = true; return;
      }
      if (!knot || !top) return;
      const tag = /^\s*#\s*([a-z_]+)\s*:\s*(.*?)\s*$/.exec(line);
      if (tag && triggerTags.includes(tag[1])) knot.tags.push({key: tag[1], value: tag[2], line: i + 1});
      else if (line.trim()) top = false;
    });
  }
  return {knots, functions, targets};
}

function check(files, world, {knots, functions, targets}, read) {
  const errors = [], at = (file, line) => `content/story/${file}:${line}: `;
  let foley = null, hut = null;
  const subjects = {
    place: world.places.map(place => place.id),
    harbour: HARBOURS.map(port => port.id),
    person: Object.keys(world.people),
    species: fishingSpecies.map(fish => fish.id)
  };
  for (const id of subjects.person) if (world.people[id].at?.length && !knots.some(knot => knot.tags.some(tag => tag.key === 'on' && tag.value === 'talk ' + id)))
    errors.push(`content/story/world.json: ${world.people[id].name}（${id}）没有段落回应交谈：写一段 # on: talk ${id}`);
  for (const knot of knots) {
    const tags = Object.fromEntries(knot.tags.map(tag => [tag.key, tag]));
    const where = tag => at(knot.file, tag.line);
    if (tags.on) {
      const [event, subject, extra] = tags.on.value.split(/\s+/);
      if (!Object.hasOwn(storyEvents, event)) errors.push(where(tags.on) + `没有这个事件：${event}（见 src/story/events.js）`);
      else if (subject !== undefined && storyEvents[event] === null) errors.push(where(tags.on) + `${event} 不分对象，去掉“${subject}”`);
      else if (subject !== undefined && !subjects[storyEvents[event]].includes(subject))
        errors.push(where(tags.on) + `${event} 的对象“${subject}”未登记（应为${storyEvents[event] === 'place' ? ' world.json 的地点' : '：' + subjects[storyEvents[event]].join('、')}）`);
      if (extra !== undefined) errors.push(where(tags.on) + '事件后只能跟一个对象');
    } else if (!targets.has(knot.name)) errors.push(at(knot.file, knot.line) + `段落 ${knot.name} 永远到达不了：没有 # on: 事件，也没有 -> 指向它`);
    for (const key of ['when', 'priority']) if (tags[key] && !tags.on) errors.push(where(tags[key]) + `# ${key} 只能和 # on 一起用`);
    if (tags.when && !functions.has(tags.when.value)) errors.push(where(tags.when) + `没有函数 ${tags.when.value}（用 === function 名字 === 定义）`);
    if (tags.priority && !/^-?\d+$/.test(tags.priority.value)) errors.push(where(tags.priority) + 'priority 要写整数');
  }
  const waitSubject = (event, subject) => subject === '-' || !Object.hasOwn(storyEvents, event) ||
    (storyEvents[event] !== null && subjects[storyEvents[event]].includes(subject)) || `${event} 的对象“${subject}”未登记（任意写 -）`;
  const triggerLines = new Set(knots.flatMap(knot => knot.tags.map(tag => knot.file + ':' + tag.line)));
  const registered = {fact: world.facts, claim: world.claims};
  const argument = {
    coins: value => value === 'coins' || 'reward 的第一个参数是 coins',
    amount: value => /^[1-9]\d{0,5}$/.test(value) || `数额要写正整数：${value}`,
    fact: value => Object.hasOwn(world.facts, value) || `事实“${value}”未在 world.json 的 facts 登记`,
    person: value => value === '-' || Object.hasOwn(world.people, value) || `人物“${value}”未在 world.json 的 people 登记（旁白写 -）`,
    expression: (value, id) => !world.people[id]?.actor ? `“${id}”没有表演模型` :
      storyWords.expression.includes(value) || `神态要写 ${storyWords.expression.join('、')}：${value}`,
    view: value => storyWords.view.includes(value) || `镜头要写 ${storyWords.view.join('、')}：${value}`,
    hour: value => (/^\d{1,2}(\.\d+)?$/.test(value) && Number(value) < 24) || `时钟要写 0–23.99 的小时：${value}`,
    preset: value => OVR.some(preset => preset.name === value) || `没有天气“${value}”（可选：${OVR.map(preset => preset.name).join('、')}）`,
    helm: value => storyWords.helm.includes(value) || `helm 要写 take 或 return：${value}`,
    action: value => storyWords.action.includes(value) || '没有动作 '+value,
    sound: value => storyWords.sound.includes(value) || `没有声音“${value}”（可选：${storyWords.sound.join('、')}）`,
    picture: value => value === '-' || pngFile(read, value) || `画面 ${value} 要是 content/story 下 256 KB 以内的 PNG`,
    event: value => Object.hasOwn(storyEvents, value) || `没有这个事件：${value}`
  };
  for (const [file, lines] of files) lines.forEach((text, i) => {
    const line = text.replace(/\/\/.*$/, ''), here = at(file, i + 1);
    for (const [, name, args] of line.matchAll(/#\s*([a-z_]+)\s*:([^#]*)/g)) {
      if (triggerTags.includes(name)) {
        if (!triggerLines.has(file + ':' + (i + 1))) errors.push(here + `# ${name} 只能写在段落开头`);
        continue;
      }
      const schema = storyCommands[name];
      if (!schema) { errors.push(here + `没有这条命令：${name}（见 src/story/commands.js）`); continue; }
      const values = args.trim() ? args.trim().split(/\s+/) : [];
      const min = schema.length - Number(schema.at(-1).endsWith('?'));
      if (values.length < min || values.length > schema.length) {
        errors.push(here + `${name} 要 ${min === schema.length ? min : min + '–' + schema.length} 个参数：${schema.join(' ')}`);
        continue;
      }
      if (name === 'action') hut = 'assets/story/hut-ambience.mp3';
      if (name === 'action' || (name === 'sound' && Object.hasOwn(storyFoley, values[0]))) foley = 'assets/story/amos-match.mp3';
      values.forEach((value, k) => {
        const kind = schema[k].replace(/\?$/, '');
        const verdict = kind === 'subject' ? waitSubject(values[0], value) : argument[kind](value, values[0]);
        if (verdict !== true) errors.push(here + verdict);
      });
    }
    if (/^\s*(EXTERNAL\b|={2,})/.test(line)) return; // declarations, not calls
    for (const [, fn, literal, word] of line.matchAll(/\b(knows|learn|heard|hear)\s*\(\s*("?)([^")]*)"?\s*\)/g)) {
      const kind = fn === 'knows' || fn === 'learn' ? 'fact' : 'claim';
      if (!literal) errors.push(here + `${fn} 的参数要直接写成 "标识"`);
      else if (!Object.hasOwn(registered[kind], word))
        errors.push(here + `${kind === 'fact' ? '事实' : '说法'}“${word}”未在 world.json 的 ${kind === 'fact' ? 'facts' : 'claims'} 登记`);
    }
  });
  return {errors, foley, hut};
}

function pngFile(read, file) {
  if (!/^pictures\/[\w-]+\.png$/.test(file)) return false;
  let bytes;
  try { bytes = read(file, null); } catch { return false; }
  return bytes.length <= 262144 && bytes.subarray(0, 8).equals(pngSignature);
}

function checkWorld(world, file, read, places) {
  const errors = [], ids = new Set();
  for (const [id, person] of Object.entries(world.people)) {
    const {name, at, portrait} = person, where = `content/story/${file}: 人物 ${id}`;
    // The diagnostic script can rehearse characters without adding talk buttons in a harbour.
    if (!identifier.test(id) || typeof name !== 'string' || !name || !Array.isArray(at) || (!at.length && file === 'world.json'))
      errors.push(where + ' 要有 id（小写字母、数字、下划线）、name 和至少一处 at');
    else for (const place of at) if (!places.includes(place)) errors.push(where + ` 的所在地“${place}”既不是剧情地点也不是港口`);
    if (person.actor !== undefined && (person.actor !== 'amos' || portrait !== undefined))
      errors.push(where + ' 要指定有效角色，且不可同时使用立绘');
    if (portrait !== undefined) {
      let bytes = null;
      try { bytes = read(portrait, null); } catch (error) { errors.push(where + ` 的立绘 ${portrait} 无法读取：${error.message}`); continue; }
      if (bytes.length > 65536 || bytes.length < 24 || !bytes.subarray(0, 8).equals(pngSignature))
        errors.push(where + ` 的立绘 ${portrait} 要是 64 KB 以内的 PNG 像素图`);
      // Only registered portraits travel inside this edition, including offline.
      person.portrait = 'data:image/png;base64,' + bytes.toString('base64');
    }
  }
  for (const place of world.places) {
    const {id, name, x, z, radius} = place;
    if (!identifier.test(id) || ids.has(id) || typeof name !== 'string' || !name ||
        ![x, z, radius].every(Number.isFinite) || radius <= 0)
      errors.push(`content/story/${file}: 地点 ${JSON.stringify(place)} 要有唯一的 id（小写字母、数字、下划线）、name、x、z 和正的 radius`);
    ids.add(id);
  }
  for (const key of ['facts', 'claims']) for (const [id, note] of Object.entries(world[key]))
    if (!identifier.test(id) || typeof note !== 'string' || !note)
      errors.push(`content/story/${file}: ${key} 的“${id}”要用小写字母、数字、下划线，并写一句说明`);
  return errors;
}

function compile(read, root) {
  const errors = [];
  const options = new CompilerOptions(null, [], false, message => errors.push(message),
    {ResolveInkFilename: name => name, LoadInkFileContents: name => read(name)});
  let story = null;
  // The compiler reports each error through the handler above, then throws once at the end.
  try { story = new Compiler(read(root), options).Compile(); } catch (error) { if (!errors.length) throw error; }
  const located = errors.map(message => {
    // Errors in the root file carry no file name.
    const where = /^(?:ERROR|WARNING|TODO): (?:'([^']+)' )?line (\d+): (.*)$/s.exec(message);
    return where ? `content/story/${where[1] ?? root}:${where[2]}: ${where[3]}` : message;
  });
  return {json: errors.length ? null : story.ToJson(), errors: located};
}

module.exports = function storyContent({test = false, dir = contentDir} = {}) {
  const {read, sources} = reader(dir);
  const root = test ? 'test.ink' : 'main.ink';
  const worldFiles = test ? ['world.json', 'test-world.json'] : ['world.json'];
  const worlds = worldFiles.map(file => JSON.parse(read(file)));
  const world = {
    places: worlds.flatMap(world => world.places),
    facts: Object.assign({}, ...worlds.map(world => world.facts)),
    claims: Object.assign({}, ...worlds.map(world => world.claims)),
    people: Object.assign({}, ...worlds.map(world => world.people))
  };
  const placeIds = [...world.places.map(place => place.id), ...HARBOURS.map(port => port.id)];
  const files = sources(root), shape = outline(files), compiled = compile(read, root);
  const daily = compile(read, 'daily.ink');
  const errors = [...daily.errors, ...compiled.errors, ...worldFiles.flatMap((file, i) => checkWorld(worlds[i], file, read, placeIds))];
  const checked = check(files, world, shape, read);
  errors.push(...checked.errors);
  if (errors.length) throw Error('剧本有误：\n' + errors.join('\n'));
  const triggers = shape.knots.filter(knot => knot.tags.some(tag => tag.key === 'on')).map(knot => {
    const value = key => knot.tags.find(tag => tag.key === key)?.value;
    const [on, subject] = value('on').split(/\s+/);
    return {knot: knot.name, on, subject, when: value('when'), priority: Number(value('priority') ?? 0)};
  });
  const pictures = Object.fromEntries([...files.values()].flatMap(lines => lines.flatMap(line =>
    [...line.matchAll(/#\s*picture\s*:\s*(pictures\/[\w-]+\.png)/g)].map(([, file]) => [file, 'data:image/png;base64,' + read(file, null).toString('base64')]))));
  const subtitles = checked.hut ? JSON.parse(read('hut.zh.json')) : {};
  return {ink: compiled.json, daily: daily.json, triggers, ...world, pictures, foley: checked.foley, hut: checked.hut, subtitles};
};
