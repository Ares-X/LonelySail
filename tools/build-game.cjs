'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {buildSync} = require('esbuild');
const bundleGame = require('./bundle-game.cjs');
const {bundleObserver, isOnDemand, mediaReference, pageTemplate, runtimeAssets} = require('./game-runtime.cjs');
const {addGameSeo} = require('./web-seo.cjs');
const {webAnalytics} = require('./web-analytics.cjs');
const {assertPlayerRelease} = require('./dev-panel-core.cjs');
const {websiteFiles} = require('./build-website.cjs');
const {addLocalCache} = require('./local-cache.cjs');
const {sceneCatalog, sceneOrigin} = require('../src/world/vantage-scenes.js');
const {DEPARTURE, Globe} = require('../src/world/geography.js');
const {assetReader, prepareAssets} = require('./prepare-assets.cjs');
const {detailPaths, readChestAssets} = require('./harbour-chest-textures.cjs');

const root = path.resolve(__dirname, '..');
const src = path.join(root, 'src');
const read = file => fs.readFileSync(path.join(src, file), 'utf8');
const digest = bytes => createHash('sha256').update(bytes).digest('hex').slice(0, 16);
const mime = {'.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.glb': 'model/gltf-binary', '.mp4': 'video/mp4', '.mp3': 'audio/mpeg'};

// Restrict to ordinary chase-camera scenes. 2.5 km leaves >1 km past the
// renderer's broad berth visibility even allowing scene warm-up and camera
// offset; any scripted, alternate-view, saved or unclear entry uses the old queue.
function farBerthEntry(scene) {
  if (scene.view || scene.site === 'temple' || scene.mythSite ||
      (scene.distance ?? 16) > 90 || Math.abs(scene.speed ?? 2.4) > 8) return false;
  const {x,z}=sceneOrigin(scene);
  return Math.hypot(Globe.dx(x-DEPARTURE.x),z-DEPARTURE.z)>2500;
}

function assemble() {
  const css = buildSync({
    absWorkingDir: root, entryPoints: ['src/styles/game.css'],
    bundle: true, external: ['assets/*'], charset: 'utf8', metafile: true, write: false
  });
  const template = pageTemplate();
  for (const slot of ['startup', 'styles', 'departure-passages', 'game']) {
    if (template.split('<!-- ' + slot + ' -->').length !== 2) throw Error('Missing or repeated template slot: ' + slot);
  }
  const page = template.replace('<!-- styles -->', () => '<style>\n' + css.outputFiles[0].text + '</style>');
  const startup = buildSync({
    absWorkingDir: root, entryPoints: ['src/startup/cover.js'], bundle: true, format: 'iife', charset: 'utf8',
    target: 'es2022', metafile: true, write: false
  });
  return {page, startup: startup.outputFiles[0].text, sources: Object.keys(startup.metafile.inputs),
    styles: Object.keys(css.metafile.inputs)};
}

function renderEdition(online, code, glsl, {page, startup, readAsset}, previewSite, cacheRelease = false) {
  const files = new Map(), media = new Map(), detail = new Set();
  function assetURL(file) {
    if (media.has(file)) return media.get(file);
    const bytes = readAsset(file);
    const ext = path.extname(file);
    if (!mime[ext]) throw Error('Unknown media format: ' + file);
    const url = online ? file.slice(0, -ext.length) + '.' + digest(bytes) + ext
      : 'data:' + mime[ext] + ';base64,' + bytes.toString('base64');
    if (online) files.set(url, bytes);
    if (detailPaths.includes(file)) detail.add(url);
    media.set(file, url);
    return url;
  }

  const {runtime, modelFiles} = runtimeAssets(code, assetURL);
  // Keep the first chart complete even if the on-demand queue stalls. Only
  // web needs the small impressions. Offline already carries both originals.
  if (online) {
    const {Transformer}=require('@napi-rs/image');
    const proofs=[['paper',800,38],['landmarks',720,50]].map(([name,width,quality])=>{
      const image=new Transformer(readAsset('assets/ui/chart-'+name+'.webp')).resize(width).webpSync(quality);
      return '<img id="chart-'+name+'-proof" hidden alt="" src="data:image/webp;base64,'+image.toString('base64')+'">';
    });
    page=page.replace('<!-- chart proofs -->',()=>proofs.join(''));
  }
  const backgrounds = [];
  const weather=require('../src/i18n/settings.zh.js').default;
  const departureWeather=Object.fromEntries(Object.entries(weather).filter(([key])=>/^freeWeather[A-Z]/.test(key)));
  let html = page.replace(/url\((["']?)(assets\/[\w/-]+\.(?:webp|png|jpg))\1\)/g, (_, quote, file) => {
    const url = assetURL(file);
    if (!backgrounds.includes(url)) backgrounds.push(url);
    return 'var(--voyage-image-' + backgrounds.indexOf(url) + ')';
  }).replace(mediaReference, assetURL)
    .replace('<!-- startup -->', () => '<script>\n' + startup + '</script>')
    .replace('<!-- departure-passages -->', () => "<script data-departure-weather='" + JSON.stringify(departureWeather).replace(/[&']/g,c=>c==='&'?'&amp;':'&#39;') + "'>\n" + read('startup/departure-passages.js') + '</script>');
  const gameScript = 'window.LoneSailCover.startGraphics(()=>{\n' + runtime + '\n});';
  // The shell retains only game resources, before adding social images or the preview website.
  const assets = online ? [...files.keys()].filter(url=>!detail.has(url)) : [];
  // On-demand files never hold back the helm; the shell streams them after the startup files.
  const assetData = " data-assets='" + JSON.stringify(assets) + "' data-models='" +
    JSON.stringify(modelFiles) + "' data-images='" + JSON.stringify(backgrounds) +
    "' data-on-demand='" + JSON.stringify(assets.filter(isOnDemand)) +
    "' data-on-demand-models='" + JSON.stringify(Object.keys(modelFiles).filter(isOnDemand)) + "'";
  if (online) {
    if (previewSite) {
      for (const [name, content] of previewSite) files.set(name, content);
    }
    html = addGameSeo(files, html, assetURL).replace('</head>', () => webAnalytics() + '</head>');
    const websiteURL = previewSite ? '/discover/' : 'https://wiki.lonelysail.app/';
    html = html.replace('<!-- discover-link -->', '<a id="discover-link" href="' + websiteURL + '"><span data-startup-text="about">LonelySail website</span> <span aria-hidden="true">↗</span></a>');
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
    const bundle = 'game.' + digest(gameScript) + '.js';
    files.set(bundle, gameScript);
    const shaders = 'glsl.' + digest(glsl) + '.json';
    files.set(shaders, glsl);
    html = html.replace('<meta charset="utf-8">', tag => tag + '\n<link rel="preload" as="fetch" crossorigin fetchpriority="high" href="' + bundle + '">');
    const farBerthScenes = sceneCatalog.filter(farBerthEntry).map(scene=>scene.id);
    html = html.replace('<!-- game -->', () => '<script data-game="' + bundle + '" data-glsl="' + shaders + '" data-game-bytes="' + Buffer.byteLength(gameScript) + '"' + assetData + " data-far-berth-scenes='" + JSON.stringify(farBerthScenes) + "'>\n" + read('startup/web-entry.js') + '</script>');
    if (cacheRelease) html = addLocalCache(files, html, [bundle, ...assets], shaders);
  } else {
    html = html.replace(/^[ \t]*<!-- discover-link -->\n/m, '').replaceAll('data-coast-src=', 'src=');
    html = html.replace(/^<link rel="preload" as="image"[^>]*>\n/m, '')
      .replace('<!-- game -->', () => '<script' + assetData + '>\n' + read('startup/web-entry.js') + '</script>\n<script type="application/json" id="voyage-glsl">' + glsl.replaceAll('<', '\\u003c') + '</script>\n<script>\n' + gameScript + '</script>');
  }
  files.set(online ? 'index.html' : 'lonelysail.html', html);
  return files;
}

function renderBuild(online, options = {}) {
  if(options.developerPlayer && (online || options.checkSources))
    throw Error('Developer player is an offline-only private artifact');
  const game = bundleGame(root, options);
  const shell = assemble();
  shell.readAsset = readChestAssets(assetReader(root));
  const previewWebsite = online && (options.previewWebsite ?? (process.env.GITHUB_REF_NAME !== 'main'));
  const observer = previewWebsite || options.checkSources ? bundleObserver() : null;
  if (options.checkSources) {
    if (game.sources.includes('src/startup/spectator.js') || observer.sources.includes('src/game-entry.js')) {
      throw Error('The observer and player bundles must use separate entry points');
    }
    const included = new Set([...game.sources, ...observer.sources, ...shell.styles, 'src/startup/spectator-cover.js',
      ...shell.sources, 'src/startup/web-entry.js', 'src/startup/web-analytics.js', 'src/startup/departure-passages.js',
      'src/story/preview.js' /* diagnostic builds only, see tools/qa-bundle.cjs */]);
    for (const name of fs.readdirSync(src, {recursive: true})) {
      const relative = 'src/' + name.split(path.sep).join('/');
      if (/\.(js|css)$/.test(relative) && !included.has(relative)) {
        throw Error('Source is unreachable from the game or page entry: ' + relative);
      }
    }
  }
  const offline = renderEdition(false, game.code, game.glsl, shell);
  if (!online) return offline;
  const previewSite = previewWebsite ? websiteFiles(true, observer) : null;
  // A diagnostic run measures its own network requests and can publish a
  // different bundle on the same fixture origin. Only player builds should
  // install an origin-wide cache.
  const files = renderEdition(true, game.code, game.glsl, shell, previewSite, !options.diagnostics);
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

async function main() {
  const pages = path.join(root, 'dist');
  const command = process.argv[2];
  if (command && !['--check', '--web', '--pages'].includes(command)) {
    throw Error('Usage: node tools/build-game.cjs [--web|--check]');
  }
  await prepareAssets(root);
  const files = renderBuild(true, {checkSources: true});
  assertPlayerRelease(files);
  if (command === '--check') return require('./check-source.cjs')(files);
  const record = path.join(root, '.pages-files.json');
  if (fs.existsSync(record)) {
    // Remove only preview pages and fingerprinted assets recorded by the previous build.
    for (const name of JSON.parse(fs.readFileSync(record, 'utf8'))) {
      if (!files.has(name) && /^(?:discover\/(?:(?:en|ja)\/)?(?:[a-z-]+\/)?index\.html|game\.[\da-f]{16}\.js|glsl\.[\da-f]{16}\.json|assets\/[\w-]+\/[\w-]+\.[\da-f]{16}\.(?:webp|jpg|png|woff2|glb|js|css|mp4|mp3))$/.test(name)) {
        fs.rmSync(path.join(pages, name), {force: true});
      }
    }
  }
  write(files, pages);
  if (!command) fs.writeFileSync(path.join(root, 'lonelysail.html'), files.get('download/lonelysail.html'));
  fs.writeFileSync(record, JSON.stringify([...files.keys()]));
  console.log(command ? '已生成网页与发布下载。' : '已生成网页、发布下载和本地离线版。');
}

module.exports = {renderBuild};
if (require.main === module) main();
