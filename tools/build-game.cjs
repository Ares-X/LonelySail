'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const bundleRenderers = require('./bundle-three.cjs');

const root = path.resolve(__dirname, '..');
const src = path.join(root, 'src');
const read = file => fs.readFileSync(path.join(src, file), 'utf8');
const digest = bytes => createHash('sha256').update(bytes).digest('hex').slice(0, 16);
const mime = {'.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2'};
const mediaReference = /(?<=["'(])assets\/(?:[\w-]+\/)+[\w-]+\.[a-z0-9]+(?=["')])/g;

function assemble() {
  const manifest = JSON.parse(read('manifest.json'));
  // Preserve declaration order and classic-script scope for offline saves and review tools.
  const join = files => files.map(read).join('\n');
  const template = read('page.html').replace(/<!-- include (views\/[\w-]+\.html) -->/g,
    (_, file) => read(file).trimEnd());
  for (const slot of ['startup', 'styles', 'renderer', 'game']) {
    if (template.split('<!-- ' + slot + ' -->').length !== 2) throw Error('Missing or repeated template slot: ' + slot);
  }
  const styles = join(manifest.styles), startup = read('startup/cover.js'), game = join(manifest.scripts);
  const page = template.replace('<!-- styles -->', () => '<style>\n' + styles + '</style>');
  return {startup, game, page};
}

function renderBuild(online, renderers = bundleRenderers(root)) {
  const {startup, game, page} = assemble();
  const files = new Map(), media = new Map();
  function assetURL(file) {
    if (media.has(file)) return media.get(file);
    const bytes = fs.readFileSync(path.join(root, file));
    const ext = path.extname(file);
    if (!mime[ext]) throw Error('Unknown media format: ' + file);
    const url = online ? file.slice(0, -ext.length) + '.' + digest(bytes) + ext
      : 'data:' + mime[ext] + ';base64,' + bytes.toString('base64');
    if (online) files.set(url, bytes);
    media.set(file, url);
    return url;
  }

  const runtime = game.replace(mediaReference, assetURL);
  const rendererURLs = online ? renderers.map(({id, asset, code}) => {
    const url = 'assets/render/' + asset + '.' + digest(code) + '.js';
    files.set(url, code);
    return ' data-' + id + '="' + url + '"';
  }).join('') : '';
  const rendererEntry = '<script' + rendererURLs + '>\n' + read('startup/renderer-loader.js') +
    '\n' + read('startup/renderer-entry.js') + '</script>';
  let html = page.replace(mediaReference, assetURL)
    .replace('<!-- startup -->', () => '<script>\n' + startup + '</script>')
    .replace('<!-- renderer -->', () => rendererEntry);
  if (online) {
    const bundle = 'game.' + digest(runtime) + '.js';
    files.set(bundle, runtime);
    html = html.replace('<!-- game -->', () => '<script data-game="' + bundle + '">\n' + read('startup/web-entry.js') + '</script>');
  } else {
    const embedded = renderers.map(({id, code}) =>
      '<script id="' + id + '" type="text/plain" data-renderer-module>' + code + '</script>').join('\n');
    html = html.replaceAll('data-coast-src=', 'src=');
    html = html.replace(/^<link rel="preload" as="image"[^>]*>\n/m, '')
      .replace('<!-- game -->', () => '<script id="offline-game" type="text/plain">\n' + runtime +
        '</script>\n<script>\n' + read('startup/offline-entry.js') +
        '</script>\n' + embedded);
  }
  files.set(online ? 'index.html' : 'lone_sail_v2.html', html);
  return files;
}

function write(files, dir) {
  for (const [name, bytes] of files) {
    const target = path.join(dir, name);
    fs.mkdirSync(path.dirname(target), {recursive: true});
    fs.writeFileSync(target, bytes);
  }
}

function main() {
  const pages = path.join(root, 'dist');
  const command = process.argv[2];
  if (command === '--check') {
    const renderers = bundleRenderers(root);
    const modules = new Set(renderers.flatMap(renderer => renderer.sources));
    const manifest = JSON.parse(read('manifest.json'));
    const ordered = [...manifest.scripts, ...manifest.styles, ...modules, 'startup/web-entry.js',
      'startup/offline-entry.js', 'startup/cover.js', 'startup/renderer-entry.js', 'startup/renderer-loader.js'];
    const sources = fs.readdirSync(src, {recursive:true}).filter(name => /\.(js|css)$/.test(name)).map(name => name.split(path.sep).join('/'));
    const included = new Set();
    for (const file of ordered) {
      if (included.has(file)) throw Error('Source included more than once: ' + file);
      included.add(file);
    }
    const orphans = sources.filter(file => !included.has(file));
    if (orphans.length) throw Error('Source missing from the game manifest or renderer imports: ' + orphans.join(', '));

    const [[file, expected]] = renderBuild(false, renderers);
    if (fs.readFileSync(path.join(root, file), 'utf8') !== expected) {
      console.error('离线版与 src/ 不一致。请运行 npm run build 重新生成。');
      process.exitCode = 1;
    }
    renderBuild(true, renderers);
  } else if (!command || command === '--web' || command === '--pages') {
    const renderers = bundleRenderers(root);
    if (!command) write(renderBuild(false, renderers), root);
    // dist is generated. Only remove obsolete hashed files from our previous build.
    const files = renderBuild(true, renderers);
    const record = path.join(root, '.pages-files.json');
    if (fs.existsSync(record)) {
      for (const name of JSON.parse(fs.readFileSync(record, 'utf8'))) {
        if (!files.has(name) && /^(?:(?:game|assets\/render\/three(?:-classic)?)\.[\da-f]{16}\.js|assets\/[\w-]+\/[\w-]+\.[\da-f]{16}\.(?:webp|jpg|png|woff2))$/.test(name))
          fs.rmSync(path.join(pages, name), {force:true});
      }
    }
    write(files, pages);
    fs.writeFileSync(record, JSON.stringify([...files.keys()]));
    console.log('已生成 dist/index.html 与 ' + (files.size-1) + ' 个按内容命名的资源' + (command ? '。' : '，以及可离线打开的 lone_sail_v2.html。'));
  } else {
    console.error('Usage: node tools/build-game.cjs [--web|--check]');
    process.exitCode = 2;
  }
}

module.exports = {renderBuild};
if (require.main === module) main();
