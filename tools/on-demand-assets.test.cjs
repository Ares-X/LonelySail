'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const {isOnDemand, onDemandPrefixes} = require('./game-runtime.cjs');

test('on-demand files include decorative fonts and art and the models of scenes away from the berth', () => {
  for (const file of ['assets/ui/favicon.39d666af0a0e3cd4.png', 'assets/ui/chart-paper.webp', 'assets/ui/chart-landmarks.66913a67fac9f681.webp',
    'assets/ui/chart-world.74ebfb808677672a.webp', 'assets/ui/logbook-paper.2a59b88754be3f8f.webp',
    'assets/ui/nature-site.8d8744125ea699b1.jpg', 'assets/ui/port-office.ba2b1dbfbd41adca.webp',
    'assets/ui/cargo-plates.d89ea4cc6aae6bb8.webp', 'assets/ui/mail-boat.3158fafe681d0cdb.webp',
    'assets/fonts/sail-chart.208db83a9fb6cc3b.woff2',
    'assets/camp/stone-fire-pit.f8a620acee444f46.glb', 'assets/wildlife/green-sea-turtle.d3dee429cf7eb770.glb',
    'assets/vessels/cabin-lantern.bc0a44d23cb1250f.glb', 'assets/archaeology/kiln-wreck.ab8e5abee24f14e3.glb']) {
    assert.equal(isOnDemand(file), true, file);
  }
  // Anything unlisted, including a file added later, stays a startup resource.
  for (const file of ['assets/coast/bedrock-albedo.bcdc0f646f85e4e6.jpg',
    'assets/harbour/delivery-crate.92277c877f9a1564.glb', 'assets/fonts/new-face.123456789abcdef0.woff2',
    'assets/fonts/sail-chart-alternate.123456789abcdef0.woff2',
    'assets/ui/harbour-cover.c761e01d42766fbb.webp',
    'assets/vessels/a-later-ship.glb', 'assets/ui/a-later-panel.webp']) {
    assert.equal(isOnDemand(file), false, file);
  }
  assert.ok(onDemandPrefixes.every(prefix => prefix.startsWith('assets/') && !prefix.endsWith('.')));
});

test('the published build marks every on-demand file and keeps the startup set complete', () => {
  const {renderBuild} = require('./build-game.cjs');
  const files = renderBuild(true, {previewWebsite: false});
  const lists = html => {
    const get = name => JSON.parse(html.match(new RegExp("data-" + name + "='([^']*)'"))[1].replace(/&quot;/g, '"'));
    return {assets: get('assets'), onDemand: get('on-demand'), models: get('on-demand-models'), everyModel: Object.keys(get('models'))};
  };
  const web = lists(files.get('index.html').toString('utf8'));
  assert.ok(!web.assets.some(name => name.startsWith('assets/audio/')));
  assert.ok(!files.get('download/lonelysail.html').includes('audio/mpeg'));
  assert.ok(web.onDemand.length > 0 && web.onDemand.length < web.assets.length);
  assert.deepEqual(web.onDemand, web.assets.filter(isOnDemand));
  const startup = web.assets.filter(url => !web.onDemand.includes(url));
  for (const prefix of ['assets/coast/', 'assets/harbour/'])
    assert.ok(startup.some(url => url.startsWith(prefix)), prefix + ' stays a startup resource');
  assert.ok(web.onDemand.some(url => url.includes('/favicon.')), 'the icon streams after the helm');
  const chartFont = web.onDemand.find(url => url.startsWith('assets/fonts/sail-chart.'));
  assert.ok(chartFont, 'chart lettering does not gate the helm');
  assert.ok(files.get('sw.js').includes(JSON.stringify(chartFont)), 'the font is still in verified local-cache releases');
  assert.deepEqual(web.models, web.everyModel.filter(isOnDemand));
  assert.ok(web.everyModel.filter(url => url.startsWith('assets/harbour/')).every(url => !web.models.includes(url)),
    'the berth cargo is prepared before the helm');
  // The standalone edition embeds its files and still names the models that parse on demand.
  const offline = lists(files.get('download/lonelysail.html').toString('utf8'));
  assert.deepEqual(offline.assets, []);
  assert.deepEqual(offline.models, web.models);
});
