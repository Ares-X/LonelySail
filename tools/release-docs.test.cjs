'use strict';

const assert = require('node:assert/strict');
const {execFileSync, spawnSync} = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const {locales} = require('./website-locales.cjs');
const {lastDeployed} = require('../.github/ci/check-production-docs.cjs');

const checker = path.join(__dirname, 'check-release-docs.cjs');
const productionChecker = path.join(__dirname, '../.github/ci/check-production-docs.cjs');
const pages = locales.flatMap(locale => ['journal', 'changelog', 'roadmap'].map(slug => ({
  file: 'website/' + locale.prefix + slug + '.html',
  title: locale.pages[slug].name
})));
const original = 'Captains can meet at the harbour.';
const update = 'Captains can exchange invitations at sea.';
const next = 'Captains can now cancel an invitation at sea.';

function repository(t) {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'lonelysail-release-docs-'));
  t.after(() => fs.rmSync(cwd, {recursive:true, force:true}));
  // git may invoke a test from a hook with GIT_DIR or GIT_INDEX_FILE set.
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_')));
  Object.assign(env, {
    GIT_CONFIG_NOSYSTEM:'1', GIT_CONFIG_GLOBAL:os.devNull,
    GIT_AUTHOR_NAME:'Release test', GIT_AUTHOR_EMAIL:'release@example.test',
    GIT_COMMITTER_NAME:'Release test', GIT_COMMITTER_EMAIL:'release@example.test'
  });
  function git(...args) {
    return execFileSync('git', args, {cwd, env, encoding:'utf8'}).trim();
  }
  function write(file, contents) {
    const full = path.join(cwd, file);
    fs.mkdirSync(path.dirname(full), {recursive:true});
    fs.writeFileSync(full, contents);
  }
  function article(page, paragraph) {
    return '<header class="article-head"><h1>' + page.title + '</h1></header>\n' +
      '<div class="article-body"><section><h2 id="harbour">' + page.title + '</h2>\n' +
      '<p>' + paragraph + '</p></section></div>\n';
  }
  function publish(paragraph) {
    for (const page of pages) write(page.file, article(page, paragraph));
  }
  function commit(message) {
    git('add', '-A');
    git('commit', '--quiet', '-m', message);
    return git('rev-parse', 'HEAD');
  }
  function check(base, candidate, missingFiles = []) {
    assert.ok(fs.existsSync(checker), 'CLI is missing: ' + checker);
    const result = spawnSync(process.execPath, [checker, base, candidate], {cwd, env, encoding:'utf8'});
    if (result.error) throw result.error;
    assert.equal(result.signal, null);
    const diagnostic = [base + ' → ' + candidate, result.stdout, result.stderr].join('\n');
    if (!missingFiles.length) {
      assert.equal(result.status, 0, diagnostic);
      return;
    }
    assert.notEqual(result.status, 0, diagnostic);
    const reported = (result.stdout + '\n' + result.stderr).match(/website\/[\w/-]+\.html/g) || [];
    assert.deepEqual(reported.sort(), [...missingFiles].sort(), diagnostic);
  }
  git('init', '--quiet');
  publish(original);
  return {cwd, env, git, write, article, publish, commit, check};
}

test('every localized release page must change between the two specified commits', t => {
  const repo = repository(t);
  const base = repo.commit('Published documentation');
  repo.publish(update);
  for (const missing of pages) {
    repo.write(missing.file, repo.article(missing, original));
    const partial = repo.commit('Skip ' + missing.file);
    // The working copy is complete, but the requested commit still lacks this page.
    repo.write(missing.file, repo.article(missing, update));
    repo.check(base, partial, [missing.file]);
  }
  const complete = repo.commit('Update the final page');
  fs.rmSync(path.join(repo.cwd, pages[0].file));
  repo.check(base, complete);
});

test('deleting a required page cannot stand in for a release update', t => {
  const repo = repository(t);
  const base = repo.commit('Published documentation');
  repo.publish(update);
  fs.rmSync(path.join(repo.cwd, pages[0].file));
  repo.check(base, repo.commit('Remove one translation'), [pages[0].file]);
});

test('whitespace, HTML comments and an empty replacement do not update a page', t => {
  const repo = repository(t);
  const base = repo.commit('Published documentation');
  const page = pages.at(-1);
  repo.publish(update);
  const untouched = repo.article(page, original);
  const revisions = [
    ['Reformat paragraphs', untouched.replaceAll('><', '>\n    <').replaceAll(' ', '  ')],
    ['Add editorial comments', untouched.replace('<p>', '<!-- draft notes\nfor the next release -->\n<p>')],
    ['Remove all visible text', '<div class="article-body">  <!-- pending translation -->  </div>']
  ];
  for (const [message, html] of revisions) {
    repo.write(page.file, html);
    repo.check(base, repo.commit(message), [page.file]);
  }
});

test('an intervening documentation update that was reverted does not count', t => {
  const repo = repository(t);
  const base = repo.commit('Published documentation');
  repo.publish(update);
  const complete = repo.commit('Update every page');
  const page = pages[1];
  repo.write(page.file, repo.article(page, original));
  const reverted = repo.commit('Restore previous text');
  repo.check(base, reverted, [page.file]);
  // HEAD now has the revert. The explicitly supplied older candidate was still complete.
  repo.check(base, complete);
});

test('the previous production release becomes the baseline of the next release', t => {
  const repo = repository(t);
  const initial = repo.commit('Initial release');
  repo.publish(update);
  const release = repo.commit('First promotion');
  repo.check(initial, release);
  repo.write('game.js', 'const harbour = true;\n');
  const gameOnly = repo.commit('Next game change');
  repo.check(initial, gameOnly);
  repo.check(release, gameOnly, pages.map(page => page.file));
  repo.publish(next);
  repo.check(release, repo.commit('Document the second promotion'));
});

test('compare the current production tip even when the release branches have diverged', t => {
  const repo = repository(t);
  const common = repo.commit('Common ancestor');
  repo.publish(update);
  const candidate = repo.commit('Candidate branch documents every change');
  repo.git('checkout', '--quiet', '--detach', common);
  const page = pages.at(-1);
  repo.write(page.file, repo.article(page, update));
  const production = repo.commit('Production already published one of those pages');
  repo.check(common, candidate);
  repo.check(production, candidate, [page.file]);
});

test('new pages with visible content count on their first production release', t => {
  const repo = repository(t);
  fs.rmSync(path.join(repo.cwd, 'website'), {recursive:true});
  repo.write('README.md', '# Game\n');
  const base = repo.commit('Production before the website');
  repo.publish(update);
  repo.check(base, repo.commit('Add the localized release pages'));
});

test('the release baseline is the newest production deployment that succeeded', () => {
  const states = {3:['failure', 'in_progress'], 2:['inactive', 'success'], 1:['success']};
  const api = endpoint => endpoint.startsWith('deployments?')
    ? [{id:3, sha:'failed'}, {id:2, sha:'live'}, {id:1, sha:'older'}]
    : states[endpoint.match(/\d+/)[0]].map(state => ({state}));
  assert.equal(lastDeployed(api), 'live');
  assert.throws(() => lastDeployed(endpoint => endpoint.startsWith('deployments?') ? [] : null), /查不到/);
});

test('release notes that reached main ahead of the game still count for its release', t => {
  const repo = repository(t);
  const deployed = repo.commit('Deployed game');
  repo.publish(update);
  const website = repo.commit('Website reaches main without a deployment');
  repo.write('game.js', 'const harbour = true;\n');
  const release = repo.commit('Release the game');
  // A stand-in for `gh api`: one successful deployment of $DEPLOYED.
  const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'lonelysail-gh-'));
  t.after(() => fs.rmSync(bin, {recursive:true, force:true}));
  fs.writeFileSync(path.join(bin, 'gh'), '#!/bin/sh\ncase "$2" in\n' +
    '*/statuses*) echo \'[{"state":"success"}]\' ;;\n' +
    '*) echo "[{\\"id\\":1,\\"sha\\":\\"$DEPLOYED\\"}]" ;;\nesac\n', {mode:0o755});
  const gate = (live, candidate) => spawnSync(process.execPath, [productionChecker, candidate], {cwd:repo.cwd, encoding:'utf8',
    env:{...repo.env, PATH:bin + path.delimiter + process.env.PATH, GITHUB_REPOSITORY:'owner/game', DEPLOYED:live}});
  assert.equal(gate(deployed, release).status, 0, 'website first, then the game');
  assert.match(gate(deployed, website).stdout, /游戏与上一个正式版本相同/);
  assert.match(gate(release, release).stdout, /重新部署当前正式版本/);
  repo.write('game.js', 'const harbour = false;\n');
  const undocumented = gate(release, repo.commit('Change the game without notes'));
  assert.equal(undocumented.status, 1);
  assert.match(undocumented.stderr, /生产发布文档未同步/);
});
