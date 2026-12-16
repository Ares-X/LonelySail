'use strict';

const {execFileSync} = require('node:child_process');
const {constants} = require('node:buffer');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

function offlineRevision(root, ref = 'HEAD', {diagnostics=false} = {}) {
  const git = (...args) => execFileSync('git', args, {cwd: root, maxBuffer: constants.MAX_LENGTH});
  const commit = git('rev-parse', '--verify', '--end-of-options', ref + '^{commit}').toString().trim();
  const tracked = git('ls-tree', '--name-only', commit, '--', 'lonelysail.html', 'lone_sail_v2.html')
    .toString().trim().split('\n');
  for (const name of ['lonelysail.html', 'lone_sail_v2.html']) {
    if (tracked.includes(name)) return {commit, html: git('cat-file', 'blob', commit + ':' + name)};
  }

  // Build with the revision's tools and lockfile, independently of the working tree.
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'lonelysail-revision-'));
  try {
    const archive = path.join(temporary, 'source.tar');
    const source = path.join(temporary, 'source');
    fs.mkdirSync(source);
    git('archive', '--format=tar', '--output=' + archive, commit);
    execFileSync('tar', ['-xf', archive, '-C', source]);
    const options = {
      cwd: source,
      env: {...process.env, TMPDIR: temporary, TEMP: temporary, TMP: temporary, LONELYSAIL_COMMUNITY_API: ''},
      shell: process.platform === 'win32'
    };
    execFileSync('npm', ['ci', '--include=dev', '--prefer-offline', '--ignore-scripts', '--no-fund', '--no-audit'], options);
    if (fs.existsSync(path.join(source, 'assets.lock.json'))) {
      // Restore the archived revision's pinned assets, not the calling checkout's assets/.
      const common = git('rev-parse', '--path-format=absolute', '--git-common-dir').toString().trim();
      const cache = path.join(common, 'lonelysail-assets');
      fs.mkdirSync(cache, {recursive:true});
      fs.mkdirSync(path.join(source, '.cache'), {recursive:true});
      fs.symlinkSync(cache, path.join(source, '.cache', 'asset-blobs'), 'junction');
      execFileSync(process.execPath, ['tools/prepare-assets.cjs'], {...options,stdio:'inherit'});
    }
    if (diagnostics) {
      const filename = execFileSync(process.execPath, ['-e', "process.stdout.write(require('./tools/qa-build.cjs').qaGamePath())"], options).toString();
      return {commit, html:fs.readFileSync(filename)};
    }
    execFileSync('npm', ['run', 'build'], options);
    return {commit, html: fs.readFileSync(path.join(source, 'lonelysail.html'))};
  } finally {
    fs.rmSync(temporary, {recursive: true, force: true});
  }
}

module.exports = {offlineRevision};
