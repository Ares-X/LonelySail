'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {createHash, randomUUID} = require('node:crypto');
const {execFileSync} = require('node:child_process');

const lockFile = 'assets.lock.json';
// Every worktree of a clone shares one content-addressed cache in the Git common directory (as Git LFS does),
// so a fresh worktree restores the formal assets without the network. Outside Git the cache stays in the root.
function cacheRoot(root) {
  try {
    const common = execFileSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'],
      {cwd:root, encoding:'utf8', stdio:['ignore', 'pipe', 'ignore']}).trim();
    return path.join(common, 'lonelysail-assets');
  } catch {
    return path.join(root, '.cache/asset-blobs');
  }
}
const sha256 = /^[a-f0-9]{64}$/;
const assetPath = /^assets\/(?:[\w-][\w.-]*\/)*[\w-][\w.-]*\.[a-z\d]+$/;
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const isDigest = hash => typeof hash === 'string' && sha256.test(hash);

function readLock(root) {
  const file = path.join(root, lockFile);
  const {assetsCommit, manifestUrl, sha256: hash} = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (!/^[a-f0-9]{40}$/.test(assetsCommit) || !isDigest(hash) || typeof manifestUrl !== 'string') {
    throw Error('Invalid asset lock: ' + file);
  }
  const url = new URL(manifestUrl);
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash ||
      url.pathname !== '/releases/' + hash + '.json') {
    throw Error('Asset lock must use an immutable HTTPS release manifest: ' + manifestUrl);
  }
  return {assetsCommit, url, hash};
}

function parseManifest(bytes, lock) {
  if (digest(bytes) !== lock.hash) throw Error('Asset manifest SHA-256 mismatch: ' + lock.url);
  const {schemaVersion, files} = JSON.parse(bytes.toString('utf8'));
  if (schemaVersion !== 1 || !Array.isArray(files)) throw Error('Invalid asset manifest: ' + lock.url);
  const paths = new Set();
  const prefixPaths = new Set();
  for (const file of files) {
    const {path: name, sha256: hash, bytes: size, mime, url} = file;
    if (typeof name !== 'string' || !assetPath.test(name) || !isDigest(hash) ||
        !Number.isSafeInteger(size) || size <= 0 || typeof mime !== 'string' || !mime.trim() ||
        url !== 'media/' + hash.slice(0, 20) + path.posix.extname(name)) {
      throw Error('Invalid formal asset reference: ' + name);
    }
    const canonical = name.toLowerCase();
    if (paths.has(canonical) || prefixPaths.has(canonical)) throw Error('Conflicting asset path: ' + name);
    for (let parent = path.posix.dirname(canonical); parent !== 'assets'; parent = path.posix.dirname(parent)) {
      if (paths.has(parent)) throw Error('Conflicting asset path: ' + name);
      prefixPaths.add(parent);
    }
    paths.add(canonical);
  }
  if (!files.some(file => file.path === 'assets/catalog.json')) throw Error('Missing formal assets/catalog.json');
  return files;
}

function readBytes(root, relative) {
  const file = safeFile(root, relative);
  const entry = fs.lstatSync(file, {throwIfNoEntry:false});
  if (!entry) return null;
  if (!entry.isFile()) throw Error('Expected a regular asset or cache file: ' + relative);
  return fs.readFileSync(file);
}

function safeFile(root, relative, createDirectories = false) {
  const parts = relative.split('/');
  const filename = parts.pop();
  let dir = root;
  for (const part of parts) {
    dir = path.join(dir, part);
    const entry = fs.lstatSync(dir, {throwIfNoEntry:false});
    if (entry && !entry.isDirectory()) throw Error('Expected an asset or cache directory: ' + dir);
    if (!entry && createDirectories) fs.mkdirSync(dir, {recursive:true});
  }
  return path.join(dir, filename);
}

function writeBytes(root, relative, bytes) {
  const target = safeFile(root, relative, true);
  const temporary = target + '.tmp-' + randomUUID();
  try {
    fs.writeFileSync(temporary, bytes, {flag:'wx'});
    fs.renameSync(temporary, target);
  } finally {
    fs.rmSync(temporary, {force:true});
  }
}

const matches = (bytes, file) => bytes && bytes.length === file.bytes && digest(bytes) === file.sha256;
const cachedManifest = lock => 'manifest-' + lock.hash + '.json';

async function download(url, fetchAsset) {
  const response = await fetchAsset(url, {redirect:'error', signal:AbortSignal.timeout(60000)});
  if (!response.ok) throw Error('Asset download failed (' + response.status + '): ' + url);
  return Buffer.from(await response.arrayBuffer());
}

function preparedManifest(root) {
  const lock = readLock(root);
  const bytes = readBytes(cacheRoot(root), cachedManifest(lock));
  if (!bytes) throw Error('Run npm run assets:prepare before checking the formal assets.');
  return parseManifest(bytes, lock);
}

function assetReader(root) {
  const allowed = new Set(preparedManifest(root).map(file => file.path));
  return name => {
    if (!allowed.has(name)) throw Error('Unpinned formal asset: ' + name);
    return fs.readFileSync(path.join(root, name));
  };
}

async function prepareAssets(root, fetchAsset = fetch) {
  const lock = readLock(root), cache = cacheRoot(root);
  fs.mkdirSync(cache, {recursive:true});
  const summary = {manifestGETs:0, objectGETs:0, bytes:0, cacheHits:0, alreadyRestored:0, restored:0};
  const manifestCache = cachedManifest(lock);
  let manifestBytes = readBytes(cache, manifestCache);
  if (!manifestBytes || digest(manifestBytes) !== lock.hash) {
    manifestBytes = await download(lock.url, fetchAsset);
    summary.manifestGETs++;
  }
  const files = parseManifest(manifestBytes, lock);
  if (summary.manifestGETs) writeBytes(cache, manifestCache, manifestBytes);

  for (const file of files) {
    if (matches(readBytes(root, file.path), file)) {
      summary.alreadyRestored++;
      continue;
    }
    let bytes = readBytes(cache, file.sha256);
    if (matches(bytes, file)) {
      summary.cacheHits++;
    } else {
      const url = new URL(file.url, lock.url.origin);
      bytes = await download(url, fetchAsset);
      if (!matches(bytes, file)) throw Error('Asset size or SHA-256 mismatch: ' + file.path);
      writeBytes(cache, file.sha256, bytes);
      summary.objectGETs++;
      summary.bytes += bytes.length;
    }
    writeBytes(root, file.path, bytes);
    summary.restored++;
  }
  console.log('Formal assets ' + lock.assetsCommit.slice(0, 12) + ': ' + JSON.stringify(summary));
  return summary;
}

module.exports = {assetReader, prepareAssets, preparedManifest};
if (require.main === module) prepareAssets(path.join(__dirname, '..'));
