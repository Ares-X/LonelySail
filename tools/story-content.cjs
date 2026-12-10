'use strict';
// Story content, compiled at build time from content/story/ and handed to the game as one
// constant (STORY_CONTENT): the compiled Ink, the trigger table read from knot tags, and the
// places, facts and claims registered in world.json. The game build compiles main.ink; a
// diagnostic build compiles test.ink, which includes main.ink and exercises every event and
// command from the real entry points, and adds test-world.json.
const fs = require('node:fs');
const path = require('node:path');
const {Compiler, CompilerOptions} = require('inkjs/full');
const {storyCommands, triggerTags} = require('../src/story/commands.js');

const dir = path.join(__dirname, '..', 'content', 'story');
const read = file => fs.readFileSync(path.join(dir, file), 'utf8');

// Every file the root reaches through INCLUDE, in order, with its lines.
function sources(root, seen = new Map()) {
  if (seen.has(root)) return seen;
  const lines = read(root).split('\n');
  seen.set(root, lines);
  for (const line of lines) {
    const include = /^\s*INCLUDE\s+(\S+)\s*$/.exec(line);
    if (include) sources(include[1], seen);
  }
  return seen;
}

// Knot-level tags: the tag lines right under a knot header, before its first content.
function readTriggers(files) {
  const triggers = [];
  for (const [file, lines] of files) {
    let knot = null;
    lines.forEach((line, i) => {
      const header = /^\s*={2,}\s*(function\s+)?([A-Za-z_]\w*)/.exec(line);
      if (header) { knot = header[1] ? null : {knot: header[2], file, line: i + 1, tags: []}; return; }
      if (!knot) return;
      const tag = /^\s*#\s*([a-z_]+)\s*:\s*(.*?)\s*$/.exec(line);
      if (tag && triggerTags.includes(tag[1])) { knot.tags.push({key: tag[1], value: tag[2], line: i + 1}); return; }
      if (/^\s*(\/\/.*)?$/.test(line)) return;
      if (knot.tags.some(tag => tag.key === 'on')) triggers.push(knot);
      knot = null;
    });
  }
  return triggers.map(({knot, file, line, tags}) => {
    const value = key => tags.find(tag => tag.key === key)?.value;
    const [on, subject] = value('on').split(/\s+/);
    return {knot, on, subject, when: value('when'), priority: Number(value('priority') ?? 0), file, line};
  });
}

function compile(root) {
  const errors = [];
  const options = new CompilerOptions(null, [], false, message => errors.push(message),
    {ResolveInkFilename: name => name, LoadInkFileContents: name => read(name)});
  const story = new Compiler(read(root), options).Compile();
  if (errors.length || !story) throw Error('Ink 编译失败：\n' + errors.join('\n'));
  return story.ToJson();
}

// Line tags that are not in the command table.
function unknownCommands(files) {
  const found = [];
  for (const [file, lines] of files) lines.forEach((line, i) => {
    for (const [, name] of line.matchAll(/#\s*([a-z_]+)\s*:/g))
      if (!storyCommands[name] && !triggerTags.includes(name)) found.push(`content/story/${file}:${i + 1}: 没有这条命令：${name}`);
  });
  return found;
}

module.exports = function storyContent({test = false} = {}) {
  const root = test ? 'test.ink' : 'main.ink';
  const unknown = unknownCommands(sources(root));
  if (unknown.length) throw Error('剧本有误：\n' + unknown.join('\n'));
  const worlds = [JSON.parse(read('world.json')), ...(test ? [JSON.parse(read('test-world.json'))] : [])];
  const triggers = readTriggers(sources(root)).map(({file, line, ...trigger}) => trigger);
  return {
    ink: compile(root), triggers,
    places: worlds.flatMap(world => world.places),
    facts: Object.assign({}, ...worlds.map(world => world.facts)),
    claims: Object.assign({}, ...worlds.map(world => world.claims))
  };
};
module.exports.sources = sources;
module.exports.readTriggers = readTriggers;
