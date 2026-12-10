'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const {renderBuild} = require('./build-game.cjs');

const homepage = 'https://lonelysail.app/';
const {websiteFiles, ostCovers, ostAudio} = require('./build-website.cjs');
const wiki = 'https://wiki.lonelysail.app/';

function checkSharing(files, file, canonical, cover) {
  const head = files.get(file).split('</head>')[0];
  assert.deepEqual(Array.from(head.matchAll(/<link rel="canonical" href="([^"]+)">/g), match => match[1]), [canonical]);
  assert.match(head, /<meta name="description" content="[^"]+">/);
  assert.ok(head.includes('<meta property="og:url" content="' + canonical + '">'));
  const images = Array.from(head.matchAll(/<meta property="og:image" content="([^"]+)">/g), match => match[1]);
  assert.equal(images.length, 1);
  const image = new URL(images[0]);
  if (cover) assert.equal(image.href, cover);
  else {
    assert.equal(image.origin, new URL(canonical).origin);
    assert.match(image.pathname, /\.[\da-f]{16}\.webp$/);
    assert.ok(files.has(image.pathname.slice(1)));
  }
  assert.ok(head.includes('<meta name="twitter:image" content="' + image.href + '">'));
  const data = JSON.parse(head.match(/<script type="application\/ld\+json">([^<]+)<\/script>/)[1]);
  assert.equal(data['@context'], 'https://schema.org');
  const game = data['@graph'].find(entry => entry['@type'] === 'VideoGame');
  assert.equal(game.url, homepage);
  return {head, graph:data['@graph'], game, image};
}

test('game advertises its canonical share image and host-specific sitemap', () => {
  const files = renderBuild(true, {previewWebsite:false});
  assert.ok(files.get('index.html').includes('id="discover-link" href="' + wiki + '"'));
  assert.ok(![...files.keys()].some(name => name.startsWith('discover/')));
  assert.doesNotMatch(files.get('index.html'), /data-track-audio|assets\.lonelysail\.app\/ost\/audio/);
  const {game, image} = checkSharing(files,'index.html',homepage);
  assert.match(image.pathname, /^\/assets\/ui\/harbour-cover\./);
  assert.equal(game.image, image.href);
  assert.deepEqual(Array.from(files.get('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g), match => match[1]), [homepage]);
  assert.match(files.get('robots.txt'), /^Sitemap: https:\/\/lonelysail\.app\/sitemap\.xml$/m);
});

test('all public and preview language pages share canonical localized cards and structured data', () => {
  for (const preview of [false,true]) {
    const files = websiteFiles(preview);
    const urls = [];
    for (const [prefix,lang] of [['','zh-CN'],['en/','en'],['ja/','ja']]) {
      for (const slug of ['', 'guide/', 'journal/', 'changelog/', 'roadmap/', 'ost/']) {
        const canonical = wiki + prefix + slug;
        urls.push(canonical);
        const path = (preview ? 'discover/' : '') + prefix + slug + 'index.html';
        const cover = slug === 'ost/' ? ostCovers()?.hero : null;
        const {graph,game,image} = checkSharing(files,path,canonical,cover);
        const page = graph.find(entity => entity['@type'] === (slug ? 'WebPage' : 'AboutPage'));
        assert.equal(page.url,canonical);
        assert.equal(page.inLanguage,lang);
        assert.equal(page.image,image.href);
        assert.equal(page.about['@id'],game['@id']);
      }
    }
    if (!preview) {
      assert.deepEqual(Array.from(files.get('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g), match => match[1]), urls);
      assert.ok(files.get('robots.txt').includes('Sitemap: ' + wiki + 'sitemap.xml'));
      assert.ok(files.get('_headers').includes('https://:project.pages.dev/*\n  X-Robots-Tag: noindex'));
    }
  }
});

test('album covers accept only a complete public immutable image set', () => {
  const officialCover = 'https://assets.lonelysail.app/ost/covers/v1/' + '1'.repeat(64) + '.webp';
  const tracks = require('../website/ost-tracks.json');
  const config = {hero:officialCover, tracks:Object.fromEntries(tracks.map(track => [track.motif ?? track.id, officialCover]))};
  assert.deepEqual(ostCovers(JSON.stringify(config)), config);
  assert.equal(ostCovers(''), null);
  assert.throws(() => ostCovers(JSON.stringify({...config, hero:officialCover + '?signature=1'})));
  assert.throws(() => ostCovers(JSON.stringify({...config, hero:officialCover.replace('assets.lonelysail.app', 'example.com')})));
  assert.throws(() => ostCovers(JSON.stringify({...config, tracks:{}})));
});

test('album audio accepts only a complete public immutable MP3 set', () => {
  const officialAudio = 'https://assets.lonelysail.app/ost/audio/v1/' + '1'.repeat(64) + '.mp3';
  const tracks = require('../website/ost-tracks.json');
  const config = Object.fromEntries(tracks.map(track => [track.id, officialAudio]));
  assert.deepEqual(ostAudio(JSON.stringify(config)), config);
  assert.equal(ostAudio(''), null);
  assert.throws(() => ostAudio(JSON.stringify({...config, [tracks[0].id]:officialAudio + '?signature=1'})));
  assert.throws(() => ostAudio(JSON.stringify({...config, [tracks[0].id]:officialAudio.replace('assets.lonelysail.app', 'example.com')})));
  assert.throws(() => ostAudio(JSON.stringify({...config, extra:officialAudio})));
  assert.throws(() => ostAudio('{}'));
});

test('offline build omits web sharing markup and crawler files', () => {
  const files = renderBuild(false);
  assert.deepEqual([...files.keys()].sort(), ['lonelysail-webgl2.html','lonelysail.html']);
  for (const html of files.values()) {
    const head = html.split('</head>')[0];
    assert.doesNotMatch(head, /property="og:|name="twitter:|application\/ld\+json/);
    assert.doesNotMatch(html, /data-track-audio|assets\.lonelysail\.app\/ost\/audio|serviceWorker\.register/);
  }
});

test('compatibility is pinned and loaded on demand, not installed by the main Service Worker', () => {
  const {createHash}=require('node:crypto');
  const files=renderBuild(true,{previewWebsite:false});
  const main=files.get('index.html'), entry=main.match(/data-webgl2="(webgl2\.[0-9a-f]{16}\.html)"/)[1];
  const compat=files.get(entry), legacyJS=compat.match(/data-game="(game\.[0-9a-f]{16}\.js)"/)[1];
  assert.equal(entry,'webgl2.'+createHash('sha256').update(compat).digest('hex').slice(0,16)+'.html');
  assert.doesNotMatch(compat,/serviceWorker\.register|data-community-api=/);
  assert.ok(!files.get('sw.js').includes(legacyJS) && !files.get('sw.js').includes(entry));
  assert.ok(!main.includes(legacyJS) && !files.get(legacyJS).includes('lone-sail.harbour'));
  const direct=files.get('compat/index.html');
  assert.ok(direct.includes('<script>location.replace("../'+entry+'")</script>') && direct.includes('href="../'+entry+'"'));
  assert.doesNotMatch(direct,/<script[^>]+src|<link|<img|<iframe|serviceWorker/);
  assert.match(compat,/WebGL2 兼容版 · 独立航簿/);
  assert.ok(files.get('download/lonelysail-webgl2.html').includes('webgl2-sail.'));
});
