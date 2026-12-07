'use strict';

const {execFileSync} = require('node:child_process');
const {locales} = require('./website-locales.cjs');

const pages = locales.flatMap(({prefix}) => ['changelog', 'journal', 'roadmap'].map(
  slug => 'website/' + prefix + slug + '.html'
));

function git(...args) {
  return execFileSync('git', args, {encoding:'utf8', stdio:['ignore', 'pipe', 'pipe']});
}

function articleText(html) {
  // These are the site's editorial HTML fragments. Compare the article itself,
  // ignoring its masthead, dates, markup and source formatting.
  return html.replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(header|script|style|template|time)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/<\/?(?:p|li|ul|ol|section|div|h[1-6]|br)\b[^>]*>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;|&#160;|&#xa0;/gi, ' ')
    .replace(/\s+/g, ' ').trim();
}

function readPages(ref) {
  const tree = git('rev-parse', '--verify', '--end-of-options', ref + '^{tree}').trim();
  const files = git('ls-tree', '-z', tree, '--', ...pages);
  const contents = new Map();
  for (const entry of files.split('\0').filter(Boolean)) {
    const [record, name] = entry.split('\t');
    const [mode, type, oid] = record.split(' ');
    if (type === 'blob' && mode.startsWith('100')) contents.set(name, articleText(git('cat-file', 'blob', oid)));
  }
  return contents;
}

function main() {
  const [base, candidate] = process.argv.slice(2);
  if (!base || !candidate || process.argv.length !== 4) throw Error('用法：node tools/check-release-docs.cjs <上一生产版本> <发布候选版本>');
  const before = readPages(base);
  const after = readPages(candidate);
  const missing = pages.filter(page => !after.get(page) || before.get(page) === after.get(page));
  if (missing.length) {
    throw Error('生产发布文档未同步。请在 release/next 中为本次发布更新以下页面的正文：\n' + missing.join('\n'));
  }
  console.log('生产发布文档检查通过：' + pages.length + ' 个页面已更新。');
}

try { main(); }
catch (error) { console.error(error.message); process.exitCode = 1; }
