import { Story } from 'inkjs';
import { storyRecord } from '../../src/story/facts.js';
import { readTag } from '../../src/story/commands.js';

export function progress(tasks, story) {
  const result = new Map();
  const known = key => Object.hasOwn(story.facts, key) || Object.hasOwn(story.claims, key);
  function resolve(task) {
    if (result.has(task.id)) return result.get(task.id);
    const blocked = (task.after || []).filter(id => !resolve(tasks.find(t => t.id === id)).done);
    const count = task.goals.filter(known).length;
    const done = !blocked.length && count === task.goals.length;
    const status = blocked.length ? '前置未满足' : done ? '已完成' : count ? '进行中' : '可开始';
    const row = {...task, blocked, count, done, status};
    result.set(task.id, row);
    return row;
  }
  return tasks.map(resolve);
}

export function tags(values) {
  const fields = {};
  for (const tag of values) {
    const command = readTag(tag);
    if (command) fields[command.name] = command.args.join(' ');
  }
  return fields;
}

// In-memory rehearsal only. One Ink line per step. Never continue past a wait on the same click.
export function rehearsal(book, start, seed = {}) {
  const ink = new Story(book.ink);
  const story = storyRecord.fresh();
  for (const id of seed.facts || []) storyRecord.learn(story, id, 'preview');
  for (const id of seed.claims || []) storyRecord.hear(story, id, 'preview');
  const log = [];
  for (const [name, fn] of Object.entries({
    knows: id => Object.hasOwn(story.facts, id),
    heard: id => Object.hasOwn(story.claims, id),
    hour: () => seed.hour ?? 12, weather: () => seed.weather ?? 'clear', ship: () => seed.ship ?? 'sloop'
  })) ink.BindExternalFunction(name, fn, true);
  for (const [name, table] of [['learn', 'facts'], ['hear', 'claims']]) {
    ink.BindExternalFunction(name, id => {
      if (!Object.hasOwn(book[table], id)) throw Error(name + ' 未登记 ' + id);
      storyRecord[name](story, id, 'ink:' + book.slug);
      log.push(id);
    }, false);
  }
  ink.ChoosePathString(start);
  function next(choice) {
    if (ink.currentChoices.length) {
      const index = ink.currentChoices.findIndex(c => tags(c.tags).id === choice);
      if (index < 0) throw Error('当前没有选项 ' + choice);
      ink.ChooseChoiceIndex(index);
    }
    const text = ink.canContinue ? ink.Continue().trim() : '';
    const fields = tags(ink.currentTags);
    const options = ink.currentChoices.map(c => ({id:tags(c.tags).id, text:c.text}));
    const end = !ink.canContinue && !options.length;
    return {text, fields, options, end, key:fields.id || text};
  }
  return {next, story, log};
}

export function trace(book, route) {
  const run = rehearsal(book, route.start || book.entry, route);
  const visited = new Set();
  const remaining = [...route.choices];
  let choice;
  for (let step = 0; step < 1000; step++) {
    const line = run.next(choice);
    if (line.key) visited.add(line.key);
    if (line.text && !line.text.startsWith('@') && !line.fields.id)
      throw Error(book.slug+' 排演输出缺少台词编号 '+line.text);
    if (line.options.length) {
      choice = remaining.shift();
      if (!choice) throw Error('排演缺少选项 ' + line.options.map(o => o.id).join(' / '));
      visited.add(choice);
    }
    if (line.end) {
      if (remaining.length) throw Error('未抵达分支 ' + remaining.join(', '));
      if (route.end && !run.log.includes(route.end)) throw Error('排演未触发 ' + route.end);
      return {visited, story:run.story};
    }
  }
  throw Error('排演超过 1000 步，请检查循环或拆分路径');
}
