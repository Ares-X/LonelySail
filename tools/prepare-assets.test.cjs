'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {execFileSync} = require('node:child_process');
const {assetReader, prepareAssets, preparedManifest} = require('./prepare-assets.cjs');

const origin = 'https://assets.example.test';
const hash = bytes => createHash('sha256').update(bytes).digest('hex');

function rootFor(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'lonelysail-formal-assets-'));
  t.after(() => fs.rmSync(root, {recursive:true, force:true}));
  return root;
}

function release(root, assets, edit = files => files) {
  const responses = new Map(), requests = [];
  const files = edit(Object.entries(assets).map(([name, content]) => {
    const sha256 = hash(content);
    const url = 'media/' + sha256.slice(0, 20) + path.extname(name);
    responses.set(origin + '/' + url, content);
    return {path:name, sha256, bytes:Buffer.byteLength(content), mime:'application/octet-stream', url};
  }));
  const manifest = JSON.stringify({schemaVersion:1, files});
  const sha256 = hash(manifest), manifestUrl = origin + '/releases/' + sha256 + '.json';
  responses.set(manifestUrl, manifest);
  fs.writeFileSync(path.join(root, 'assets.lock.json'), JSON.stringify({assetsCommit:'a'.repeat(40), manifestUrl, sha256}));
  return {
    files, responses, requests, manifestUrl,
    fetchAsset(url, options) {
      assert.equal(options.redirect, 'error');
      const address = url.href;
      requests.push(address);
      assert.ok(responses.has(address), 'Unexpected asset request ' + address);
      return new Response(responses.get(address));
    }
  };
}

test('fresh builds fetch only missing release objects, reuse a warm cache and roll back', async t => {
  const root = rootFor(t);
  const assets = {'assets/catalog.json':'[]', 'assets/props/one.glb':'one', 'assets/props/copy.glb':'one'};
  const first = release(root, assets);
  const cold = await prepareAssets(root, first.fetchAsset);
  assert.equal(cold.manifestGETs, 1);
  assert.equal(cold.objectGETs, 2);
  assert.equal(cold.bytes, 5);
  assert.equal(cold.cacheHits, 1);
  assert.equal(cold.restored, 3);
  assert.deepEqual(preparedManifest(root), first.files);

  first.requests.length = 0;
  fs.rmSync(path.join(root, 'assets'), {recursive:true});
  const warm = await prepareAssets(root, first.fetchAsset);
  assert.deepEqual(first.requests, []);
  assert.equal(warm.cacheHits, 3);
  const ready = await prepareAssets(root, first.fetchAsset);
  assert.equal(ready.alreadyRestored, 3);

  const second = release(root, {...assets, 'assets/props/one.glb':'updated'});
  const increment = await prepareAssets(root, second.fetchAsset);
  assert.equal(increment.objectGETs, 1);
  assert.equal(increment.bytes, 7);
  assert.equal(fs.readFileSync(path.join(root, 'assets/props/one.glb'), 'utf8'), 'updated');

  release(root, assets);
  const rollback = await prepareAssets(root, first.fetchAsset);
  assert.equal(rollback.objectGETs, 0);
  assert.equal(rollback.cacheHits, 1);
  assert.equal(fs.readFileSync(path.join(root, 'assets/props/one.glb'), 'utf8'), 'one');
  const stale = 'assets/props/removed.glb';
  fs.writeFileSync(path.join(root, stale), 'old');
  const readAsset = assetReader(root);
  assert.equal(readAsset('assets/props/one.glb').toString(), 'one');
  assert.throws(() => readAsset(stale), /Unpinned formal asset/);
});

test('a fresh worktree restores from the clone-wide cache without the network', async t => {
  const root = rootFor(t);
  const git = (...args) => execFileSync('git', args, {cwd:root, stdio:'ignore'});
  git('init', '-q');
  const assets = {'assets/catalog.json':'[]', 'assets/props/one.glb':'one'};
  const first = release(root, assets);
  git('add', 'assets.lock.json');
  git('-c', 'user.name=t', '-c', 'user.email=t@example.test', 'commit', '-qm', 'lock');
  await prepareAssets(root, first.fetchAsset);
  assert.equal(fs.existsSync(path.join(root, '.cache')), false);

  const worktree = path.join(root, 'fresh');
  git('worktree', 'add', '-q', '--detach', worktree);
  first.requests.length = 0;
  const fresh = await prepareAssets(worktree, first.fetchAsset);
  assert.deepEqual(first.requests, []);
  assert.equal(fresh.cacheHits, 2);
  assert.deepEqual(preparedManifest(worktree), first.files);
});

test('tampered manifest or object cannot hydrate unverified bytes', async t => {
  const root = rootFor(t);
  const releaseData = release(root, {'assets/catalog.json':'[]'});
  const known = releaseData.responses.get(releaseData.manifestUrl);
  releaseData.responses.set(releaseData.manifestUrl, known + ' ');
  await assert.rejects(prepareAssets(root, releaseData.fetchAsset), /Asset manifest SHA-256 mismatch/);
  assert.deepEqual(releaseData.requests, [releaseData.manifestUrl]);

  releaseData.responses.set(releaseData.manifestUrl, known);
  const fileURL = origin + '/' + releaseData.files[0].url;
  releaseData.responses.set(fileURL, '{}');
  await assert.rejects(prepareAssets(root, releaseData.fetchAsset), /Asset size or SHA-256 mismatch/);
  assert.equal(fs.existsSync(path.join(root, 'assets/catalog.json')), false);
});

test('invalid relative paths, foreign URLs and symlink destinations cannot escape the workspace', async t => {
  const root = rootFor(t);
  const assets = {'assets/catalog.json':'[]'};
  const escapedPath = release(root, assets, ([file]) => [{...file, path:'assets/../outside.json'}]);
  await assert.rejects(prepareAssets(root, escapedPath.fetchAsset), /Invalid formal asset reference/);
  assert.deepEqual(escapedPath.requests, [escapedPath.manifestUrl]);

  const foreignURL = release(root, assets, ([file]) => [{...file, url:'https://unexpected.example.test/test.json'}]);
  await assert.rejects(prepareAssets(root, foreignURL.fetchAsset), /Invalid formal asset reference/);
  assert.deepEqual(foreignURL.requests, [foreignURL.manifestUrl]);

  const outside = rootFor(t);
  fs.symlinkSync(outside, path.join(root, 'assets'), 'dir');
  const safe = release(root, assets);
  await assert.rejects(prepareAssets(root, safe.fetchAsset), /Expected an asset or cache directory/);
  assert.deepEqual(fs.readdirSync(outside), []);
});
