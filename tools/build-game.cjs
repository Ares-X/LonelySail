'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {buildSync} = require('esbuild');
const bundleGame = require('./bundle-game.cjs');
const {addWebSeo} = require('./web-seo.cjs');

const root = path.resolve(__dirname, '..');
const src = path.join(root, 'src');
const read = file => fs.readFileSync(path.join(src, file), 'utf8');
const digest = bytes => createHash('sha256').update(bytes).digest('hex').slice(0, 16);
const mime = {'.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.glb': 'model/gltf-binary', '.mp4': 'video/mp4', '.mp3': 'audio/mpeg'};
const mediaReference = /(?<=["'(])assets\/(?:[\w-]+\/)+[\w-]+\.[a-z0-9]+(?=["')])/g;

function assemble() {
  const css = buildSync({
    absWorkingDir: root, entryPoints: ['src/styles/game.css'],
    bundle: true, external: ['assets/*'], charset: 'utf8', metafile: true, write: false
  });
  const template = read('page.html').replace(/<!-- include (views\/[\w-]+\.html) -->/g,
    (_, file) => read(file).trimEnd());
  for (const slot of ['startup', 'styles', 'game']) {
    if (template.split('<!-- ' + slot + ' -->').length !== 2) throw Error('Missing or repeated template slot: ' + slot);
  }
  const page = template.replace('<!-- styles -->', () => '<style>\n' + css.outputFiles[0].text + '</style>');
  return {page, startup: read('startup/cover.js'), styles: Object.keys(css.metafile.inputs)};
}

function webAnalytics() {
  const measurementId = process.env.LONELYSAIL_GA_MEASUREMENT_ID || '';
  const cloudflareToken = process.env.LONELYSAIL_CF_ANALYTICS_TOKEN || '';
  if (measurementId && !/^G-[A-Z0-9]+$/.test(measurementId)) {
    throw Error('LONELYSAIL_GA_MEASUREMENT_ID must be a GA4 web measurement ID');
  }
  if (cloudflareToken && !/^[\da-f]{32}$/.test(cloudflareToken)) {
    throw Error('LONELYSAIL_CF_ANALYTICS_TOKEN must be a Cloudflare Web Analytics site token');
  }
  if (!measurementId && !cloudflareToken) return '';

  return '<script data-measurement-id="' + measurementId + '" data-cloudflare-token="' + cloudflareToken + '">\n' +
    read('startup/web-analytics.js') + '</script>\n';
}

function renderEdition(online, code, {page, startup}) {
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

  const runtime = code.replace(mediaReference, assetURL);
  let html = page.replace(mediaReference, assetURL)
    .replace('<!-- startup -->', () => '<script>\n' + startup + '</script>');
  if (online) {
    const discover = read('discover.html').replace(mediaReference, file => '/' + assetURL(file));
    const seo = addWebSeo(files, html, discover, assetURL);
    const analytics = webAnalytics();
    html = seo.html.replace('</head>', () => analytics + '</head>');
    files.set('discover/index.html', seo.discover.replace('</head>', () => analytics + '</head>'));
    html = html.replace('<!-- discover-link -->', '<a id="discover-link" href="/discover/">认识孤帆 <span aria-hidden="true">↗</span></a>');
    const configuredApi = process.env.LONELYSAIL_COMMUNITY_API;
    if (configuredApi) {
      const api = new URL(configuredApi);
      const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(api.hostname);
      if ((api.protocol !== 'https:' && !(loopback && api.protocol === 'http:')) ||
          api.username || api.password || api.pathname !== '/' || api.search || api.hash) {
        throw Error('LONELYSAIL_COMMUNITY_API must be an HTTPS origin or an HTTP loopback origin');
      }
      html = html.replace('<html ', () => '<html data-community-api="' + api.origin + '" ');
    }
    const bundle = 'game.' + digest(runtime) + '.js';
    files.set(bundle, runtime);
    html = html.replace('<!-- game -->', () => '<script data-game="' + bundle + '">\n' + read('startup/web-entry.js') + '</script>');
  } else {
    html = html.replace(/^[ \t]*<!-- discover-link -->\n/m, '').replaceAll('data-coast-src=', 'src=');
    html = html.replace(/^<link rel="preload" as="image"[^>]*>\n/m, '')
      .replace('<!-- game -->', () => '<script>\n' + runtime + '</script>');
  }
  files.set(online ? 'index.html' : 'lonelysail.html', html);
  return files;
}

function renderBuild(online, options = {}) {
  const game = bundleGame(root, options);
  const shell = assemble();
  if (options.checkSources) {
    const included = new Set([...game.sources, ...shell.styles, 'src/startup/cover.js', 'src/startup/web-entry.js',
      'src/startup/web-analytics.js']);
    for (const name of fs.readdirSync(src, {recursive: true})) {
      const relative = 'src/' + name.split(path.sep).join('/');
      if (/\.(js|css)$/.test(relative) && !included.has(relative)) {
        throw Error('Source is unreachable from the game or page entry: ' + relative);
      }
    }
  }
  const offline = renderEdition(false, game.code, shell);
  if (!online) return offline;
  const files = renderEdition(true, game.code, shell);
  files.set('download/lonelysail.html', offline.get('lonelysail.html'));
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
  if (command && !['--check', '--web', '--pages'].includes(command)) {
    throw Error('Usage: node tools/build-game.cjs [--web|--check]');
  }
  const files = renderBuild(true, {checkSources: true});
  if (command === '--check') require('./check-source.cjs')(files);
  const record = path.join(root, '.pages-files.json');
  if (fs.existsSync(record)) {
    // Only prune content-addressed files listed by this checkout's previous build.
    for (const name of JSON.parse(fs.readFileSync(record, 'utf8'))) {
      if (!files.has(name) && /^(?:game\.[\da-f]{16}\.js|assets\/[\w-]+\/[\w-]+\.[\da-f]{16}\.(?:webp|jpg|png|woff2|glb|js|mp4|mp3))$/.test(name)) {
        fs.rmSync(path.join(pages, name), {force: true});
      }
    }
  }
  write(files, pages);
  fs.writeFileSync(path.join(root, 'lonelysail.html'), files.get('download/lonelysail.html'));
  fs.writeFileSync(record, JSON.stringify([...files.keys()]));
  console.log('已生成网页、发布下载和本地离线版。');
}

module.exports = {renderBuild};
if (require.main === module) main();
