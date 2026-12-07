'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const bundleScene = require('./bundle-three.cjs');
const buildDepartureSea = require('./build-departure-sea.cjs');
const {transformSync} = require('esbuild');
const {addWebSeo} = require('./web-seo.cjs');

const root = path.resolve(__dirname, '..');
const src = path.join(root, 'src');
const read = file => fs.readFileSync(path.join(src, file), 'utf8');
const digest = bytes => createHash('sha256').update(bytes).digest('hex').slice(0, 16);
const mime = {'.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.glb': 'model/gltf-binary', '.mp4': 'video/mp4', '.mp3': 'audio/mpeg'};
const mediaReference = /(?<=["'(])assets\/(?:[\w-]+\/)+[\w-]+\.[a-z0-9]+(?=["')])/g;

function assemble() {
  const manifest = JSON.parse(read('manifest.json'));
  // Preserve declaration order and classic-script scope for offline saves and review tools.
  const join = files => files.map(read).join('\n');
  const template = read('page.html').replace(/<!-- include (views\/[\w-]+\.html) -->/g,
    (_, file) => read(file).trimEnd());
  for (const slot of ['startup', 'styles', 'departure-sea', 'game']) {
    if (template.split('<!-- ' + slot + ' -->').length !== 2) throw Error('Missing or repeated template slot: ' + slot);
  }
  const styles = join(manifest.styles), startup = read('startup/cover.js');
  // The concatenated game and its browser review tools share classic-script bindings.
  // Compact the source while preserving names, shader strings and notices.
  const game = transformSync(join(manifest.scripts), {
    target:'es2022', charset:'utf8', minifyWhitespace:true, lineLimit:240, legalComments:'inline'
  }).code;
  const page = template.replace('<!-- styles -->', () => '<style>\n' + styles + '</style>');
  return {startup, game, page};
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

function renderBuild(online, scene = bundleScene(root)) {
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

  // Keep one copy of each model in the single-file build. The runtime takes
  // an already parsed glTF the first time each model enters the camera.
  const models=new Map();
  function scriptAssets(source) {
    const withModels=source.replace(/(["'])(assets\/[\w/-]+\.glb)\1/g,(_,quote,file)=>{
      if (!models.has(file)) models.set(file,models.size);
      return 'voyageModelFiles['+models.get(file)+']';
    });
    return withModels.replace(mediaReference,assetURL);
  }
  const sceneCode=scriptAssets(scene.code), gameCode=scriptAssets(game);
  const modelFiles=JSON.stringify(Array.from(models.keys(),assetURL));
  const runtime="'use strict';\nconst voyageModelFiles="+modelFiles+';\n'+sceneCode+
    '\nwindow.voyageAssetsReady=Promise.all([window.voyageAssetsReady,VoyageScene.prepareVoyageModels(voyageModelFiles)]).then(()=>{});'+
    '\nwindow.voyageAssetsReady.catch(()=>{});\n'+gameCode;
  // CSS backgrounds can first become visible long after casting off. Bind
  // them to the same in-memory files as the renderer and the illustrated chart.
  const backgrounds=[];
  let html=page.replace(/url\((["']?)(assets\/[\w/-]+\.(?:webp|png|jpg))\1\)/g,(_,quote,file)=>{
    const url=assetURL(file);
    if (!backgrounds.includes(url)) backgrounds.push(url);
    return 'var(--voyage-image-'+backgrounds.indexOf(url)+')';
  }).replace(mediaReference, assetURL)
    .replace('<!-- startup -->', () => '<script>\n' + startup + '</script>')
    .replace('<!-- departure-sea -->', () => '<script>\n'+buildDepartureSea()+'</script>');
  // Capture only references made by the game before collecting website assets.
  const mediaList=online ? JSON.stringify([...files.keys()]) : '[]';
  const assetData=" data-assets='"+mediaList+"' data-images='"+JSON.stringify(backgrounds)+"'";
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
    html = html.replace('<!-- game -->', () => '<script data-game="' + bundle + '"'+assetData+'>\n' + read('startup/web-entry.js') + '</script>');
  } else {
    html = html.replace(/^[ \t]*<!-- discover-link -->\n/m, '').replaceAll('data-coast-src=', 'src=');
    html = html.replace(/^<link rel="preload" as="image"[^>]*>\n/m, '')
      .replace('<!-- game -->', () => '<script'+assetData+'>\n'+read('startup/web-entry.js')+'</script>\n<script>\n' + runtime + '</script>');
  }
  files.set(online ? 'index.html' : 'lonelysail.html', html);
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
    const scene = bundleScene(root);
    const manifest = JSON.parse(read('manifest.json'));
    const ordered = [...manifest.scripts, ...manifest.styles, ...scene.sources, 'startup/web-entry.js', 'startup/cover.js',
      'startup/web-analytics.js', 'startup/departure-sea.js'];
    const sources = fs.readdirSync(src, {recursive:true}).filter(name => /\.(js|css)$/.test(name)).map(name => name.split(path.sep).join('/'));
    const included = new Set();
    for (const file of ordered) {
      if (included.has(file)) throw Error('Source included more than once: ' + file);
      included.add(file);
    }
    const orphans = sources.filter(file => !included.has(file));
    if (orphans.length) throw Error('Source missing from the game manifest or scene imports: ' + orphans.join(', '));

    const [[file, expected]] = renderBuild(false, scene);
    if (fs.readFileSync(path.join(root, file), 'utf8') !== expected) {
      console.error('离线版与 src/ 不一致。请运行 npm run build 重新生成。');
      process.exitCode = 1;
    }
    renderBuild(true, scene);
  } else if (!command || command === '--web' || command === '--pages') {
    const scene = bundleScene(root);
    if (!command) write(renderBuild(false, scene), root);
    // dist is generated. Only remove obsolete hashed files from our previous build.
    const files = renderBuild(true, scene);
    const record = path.join(root, '.pages-files.json');
    if (fs.existsSync(record)) {
      for (const name of JSON.parse(fs.readFileSync(record, 'utf8'))) {
        if (!files.has(name) && /^(?:game\.[\da-f]{16}\.js|assets\/[\w-]+\/[\w-]+\.[\da-f]{16}\.(?:webp|jpg|png|woff2|glb|js|mp4|mp3))$/.test(name))
          fs.rmSync(path.join(pages, name), {force:true});
      }
    }
    write(files, pages);
    fs.writeFileSync(record, JSON.stringify([...files.keys()]));
    console.log('已生成游戏、宣传页与 ' + (files.size-2) + ' 个按内容命名的资源' + (command ? '。' : '，以及可离线打开的 lonelysail.html。'));
  } else {
    console.error('Usage: node tools/build-game.cjs [--web|--check]');
    process.exitCode = 2;
  }
}

module.exports = {renderBuild};
if (require.main === module) main();
