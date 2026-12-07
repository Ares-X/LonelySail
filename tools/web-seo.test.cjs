'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const {renderBuild} = require('./build-game.cjs');

const scene = {code: ''};
const homepage = 'https://lonelysail.app/';
const discover = homepage + 'discover/';

test('web build writes canonical crawl and sharing metadata for both public pages', () => {
  const files = renderBuild(true, scene);
  const routes = [['index.html', homepage], ['discover/index.html', discover]];
  const titles = [];

  for (const [file, canonical] of routes) {
    const head = files.get(file).split('</head>')[0];
    const canonicalLinks = Array.from(head.matchAll(/<link rel="canonical" href="([^"]+)">/g), match => match[1]);
    assert.deepEqual(canonicalLinks, [canonical]);
    titles.push(head.match(/<title>([^<]+)<\/title>/)[1]);
    assert.match(head, /<meta name="description" content="[^"]+">/);
    assert.ok(head.includes('<meta property="og:url" content="' + canonical + '">'));

    const images = Array.from(head.matchAll(/<meta property="og:image" content="([^"]+)">/g), match => match[1]);
    assert.equal(images.length, 1);
    const image = new URL(images[0]);
    assert.equal(image.origin, new URL(homepage).origin);
    assert.match(image.pathname, /^\/assets\/ui\/harbour-cover\.[\da-f]{16}\.webp$/);
    assert.ok(files.has(image.pathname.slice(1)));
    assert.ok(head.includes('<meta name="twitter:image" content="' + image.href + '">'));

    const data = JSON.parse(head.match(/<script type="application\/ld\+json">([^<]+)<\/script>/)[1]);
    assert.equal(data['@context'], 'https://schema.org');
    const game = data['@graph'].find(entry => entry['@type'] === 'VideoGame');
    assert.equal(game.url, homepage);
    assert.equal(game.image, image.href);
    if (canonical === discover) {
      const about = data['@graph'].find(entry => entry['@type'] === 'AboutPage');
      assert.equal(about.url, discover);
      assert.equal(about.about['@id'], game['@id']);
    }
  }

  assert.notEqual(titles[0], titles[1]);
  const sitemap = files.get('sitemap.xml');
  assert.deepEqual(Array.from(sitemap.matchAll(/<loc>([^<]+)<\/loc>/g), match => match[1]), [homepage, discover]);
  assert.match(files.get('robots.txt'), /^Sitemap: https:\/\/lonelysail\.app\/sitemap\.xml$/m);
});

test('offline build omits web sharing markup and crawler files', () => {
  const files = renderBuild(false, scene);
  assert.deepEqual([...files.keys()], ['lonelysail.html']);
  const head = files.get('lonelysail.html').split('</head>')[0];
  assert.doesNotMatch(head, /property="og:|name="twitter:|application\/ld\+json/);
});
