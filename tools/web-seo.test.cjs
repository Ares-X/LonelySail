'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const {renderBuild} = require('./build-game.cjs');

const homepage = 'https://lonelysail.app/';
const {bundleObserver} = require('./game-runtime.cjs');
const {websiteFiles, ostCovers, ostAudio} = require('./build-website.cjs');
const {locales} = require('./website-locales.cjs');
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
  const {game, image, graph, head} = checkSharing(files,'index.html',homepage);
  assert.match(image.pathname, /^\/assets\/ui\/harbour-cover\./);
  assert.equal(game.image, image.href);
  const title = head.match(/<title>([^<]+)<\/title>/)[1];
  const description = head.match(/<meta name="description" content="([^"]+)">/)[1];
  assert.ok(head.includes('<meta property="og:title" content="' + title + '">'));
  assert.equal(game.description, description);
  assert.equal(game.alternateName, '孤帆');
  assert.equal(game.subjectOf['@id'], wiki + '#webpage');
  assert.equal(graph.find(entity => entity['@type'] === 'WebSite').mainEntity['@id'], game['@id']);
  assert.deepEqual(Array.from(files.get('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g), match => match[1]), [homepage]);
  assert.match(files.get('robots.txt'), /^Sitemap: https:\/\/lonelysail\.app\/sitemap\.xml$/m);
});

test('all public and preview language pages share canonical localized cards and structured data', () => {
  const observer = bundleObserver();
  for (const preview of [false,true]) {
    const files = websiteFiles(preview, observer);
    const urls = [];
    for (const [prefix,lang] of [['','zh-CN'],['en/','en'],['ja/','ja']]) {
      for (const slug of Object.keys(locales[0].pages).map(page => page && page + '/')) {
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
        if (slug) {
          const breadcrumb = graph.find(entity => entity['@type'] === 'BreadcrumbList');
          assert.equal(breadcrumb['@id'], page.breadcrumb['@id']);
          assert.deepEqual(breadcrumb.itemListElement.map(item => item.item), [wiki + prefix, canonical]);
          assert.deepEqual(breadcrumb.itemListElement.map(item => item.position), [1, 2]);
        }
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
  assert.deepEqual([...files.keys()], ['lonelysail.html']);
  const head = files.get('lonelysail.html').split('</head>')[0];
  assert.doesNotMatch(head, /property="og:|name="twitter:|application\/ld\+json/);
  assert.doesNotMatch(files.get('lonelysail.html'), /data-track-audio|assets\.lonelysail\.app\/ost\/audio/);
});
