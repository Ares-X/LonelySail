'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {Script} = require('node:vm');
const {websiteFiles, ostCovers, ostAudio} = require('./build-website.cjs');
const {bundleObserver, pageTemplate} = require('./game-runtime.cjs');
const {locales} = require('./website-locales.cjs');
const official = 'https://wiki.lonelysail.app';
const routes = Object.keys(locales[0].pages).map(slug => slug && slug + '/');
const tracks = require('../website/ost-tracks.json');
const cueTranscripts = require('../website/ost-cues.json');
const hasLyrics = track => track.lyrics || cueTranscripts[track.id];
const covers = ostCovers(), audio = ostAudio();
assert.equal(tracks.length, 14, 'First edition track count');
assert.deepEqual(tracks.slice(0, 2).map(track => [track.id, track.motif]), [
  ['sail-on-lone-sail','sail-on-lone-sail'], ['sail-on-lone-sail-instrumental','sail-on-lone-sail']
]);
assert.equal(new Set(tracks.map(track => track.id)).size, tracks.length);
for (const track of tracks) {
  assert.match(track.id, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
  assert.equal(typeof track.title, 'string');
  assert.ok(track.title.trim() && Number.isFinite(track.seconds) && track.seconds > 0);
  assert.deepEqual(Object.keys(track.note), locales.map(locale => locale.lang));
  assert.ok(Object.values(track.note).every(note => note.trim()));
  assert.match(track.kind, /^(?:vocal|instrumental)$/);
  assert.ok(track.titleZh && track.titleZh.trim());
  assert.ok(!track.lyrics || (track.kind === 'vocal' && track.lyrics.every(stanza => stanza.trim())));
}
const websiteSources = fs.readdirSync(path.join(__dirname, '../website'), {recursive:true})
  .filter(name => /\.(js|css)$/.test(name)).map(name => name.split(path.sep).join('/'));
const coastFiles = Array.from(pageTemplate().matchAll(/\bdata-coast-src="([^"]+)"/g), match => match[1]);

const observerBundle = bundleObserver();

for (const preview of [false, true]) {
  const origin = preview ? 'https://lonelysail-staging.pages.dev' : official;
  const mount = preview ? '/discover/' : '/';
  const game = preview ? '/' : 'https://lonelysail.app/';
  const files = websiteFiles(preview, observerBundle);
  const publishedAssets = new Set([...files.keys()]
    .filter(name => name.startsWith('assets/website/'))
    .map(name => name.slice('assets/website/'.length).replace(/\.[a-f0-9]{16}\./, '.')));
  for (const name of websiteSources) {
    assert.ok(publishedAssets.has(name), 'Website script or stylesheet missing from the build: ' + name);
  }
  const chapters = new Map();
  const observer = mount+'observer/';
  const observerHTML = files.get(observer.slice(1)+'index.html');
  assert.match(observerHTML, /<html\b[^>]*\bdata-observer\b/);
  assert.match(observerHTML, /name="robots" content="noindex"/);
  assert.doesNotMatch(observerHTML, /\bdata-(?:game|assets|images)=|rel="(?:preload|prefetch)"/);
  const resources = Array.from(observerHTML.matchAll(/\s(?:data-)?src="([^"]+)"/g), match => match[1]);
  for (const url of resources) {
    assert.ok(url.startsWith('/assets/') && files.has(url.slice(1)), 'Observer resource must ship on this host: '+url);
    assert.match(url,/\.[\da-f]{16}\.[\w]+$/);
  }
  const scripts = resources.filter(url => url.endsWith('.js'));
  assert.equal(scripts.length,1, 'One observer entry point');
  const materialFiles = resources.filter(url => !url.endsWith('.js')).map(url => url.slice(1).replace(/\.[\da-f]{16}(?=\.[\w]+$)/,''));
  assert.deepEqual(materialFiles,coastFiles, 'The observer must request exactly the game’s coastal material layers in order');
  assert.match(scripts[0],/^\/assets\/website\/observer\.[\da-f]{16}\.js$/);
  const program = files.get(scripts[0].slice(1)).replace(/\\\r?\n/g,'');
  assert.ok(program.includes('lonelysail:scene'), 'Missing scene message handler in the observer entry');
  const models = JSON.parse(observerHTML.match(/<script id="observer-runtime" type="application\/json" data-models='([^']+)'/)[1]);
  assert.ok(Object.keys(models).length, 'Observer must resolve the models referenced by its scenes');
  for (const [id,url] of Object.entries(models)) {
    assert.ok(program.includes(id), 'Missing model ID in the observer program: '+id);
    assert.ok(url.startsWith('/assets/') && /\.[a-f0-9]{16}\.glb$/.test(url) && files.has(url.slice(1)), 'Missing observer model: '+id);
  }
  for (const [name, content] of files) {
    if (name.endsWith('.js')) new Script(content, {filename:name});
  }
  for (const locale of locales) {
    for (const route of routes) {
      const publicPath = '/' + locale.prefix + route, localPath = mount + locale.prefix + route;
      const html = files.get(localPath.slice(1) + 'index.html');
      assert.ok(html, 'Missing ' + localPath);
      assert.ok(html.includes('href="' + mount + locale.prefix + 'ost/"'), 'Missing soundtrack navigation at ' + localPath);
      if (route === 'ost/') {
        const order = [...html.matchAll(/<li id="([^"]+)">/g)].map(([, id]) => id);
        assert.deepEqual(order, tracks.map(track => track.id), 'Preserve album order in ' + localPath);
        const durationTags = [...html.matchAll(/<time class="album-track-time" datetime="PT([\d.]+)S">/g)];
        assert.deepEqual(durationTags.map(([, duration]) => Number(duration)), tracks.map(track => track.seconds));
        assert.match(html, /<a href="[^"]+ost\/" aria-current="page">/);
        const sources = [...html.matchAll(/data-track-audio="([^"]+)"/g)].map(([,url]) => url);
        assert.deepEqual(sources, audio ? tracks.map(track => audio[track.id]) : []);
        const players = [...html.matchAll(/<audio\b[^>]*>/g)].map(match => match[0]);
        assert.equal(players.length, audio ? 1 : 0);
        if (audio) {
          assert.match(players[0], /preload="auto"/);
          assert.match(html, /data-toggle/);
          assert.match(html, /type="range"[^>]*data-seek/);
          assert.equal(html.includes('class="album-art"'), !!covers);
          assert.doesNotMatch(players[0], /\b(?:src|autoplay)=/);
          assert.match(html, /class="album-player" id="album-player" hidden/);
          assert.match(html, /class="album-play" type="button" hidden/);
        }
        assert.doesNotMatch(html, /<source\b[^>]*src="[^"]+\.mp3|\s(?:src|href)="[^"]+\.mp3/);
        const restless = html.slice(html.indexOf('<li id="the-restless-main">')).split('</li>', 1)[0];
        const original = restless.match(/<div lang="en">(.*?)<\/div><\/details>/s);
        assert.ok(original, localPath);
        assert.match(original[1], /Cold taste of the brine, cedar and rain<\/p>$/, localPath);
        assert.doesNotMatch(original[1], /[\p{Script=Han}？]/u, localPath);
        const lyricControls = html.match(/<details class="album-lyrics">/g) || [];
        assert.equal(lyricControls.length, tracks.filter(hasLyrics).length);
        assert.equal((html.match(/class="album-lyrics-missing"/g) || []).length, tracks.filter(track => track.kind === 'vocal' && !hasLyrics(track)).length);
        for (const track of tracks.filter(track => !track.lyrics && cueTranscripts[track.id])) {
          const item = html.slice(html.indexOf('<li id="' + track.id + '">')).split('</li>', 1)[0];
          const panel = item.match(/<details class="album-lyrics"><summary>[^<]+<\/summary><div>(.*?)<\/div><\/details>/s);
          assert.ok(panel, 'Transcript can be opened without configured audio: ' + localPath);
          const decode = value => value.replaceAll('&quot;', '"').replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&');
          const rows = [...panel[1].matchAll(/<p><span lang="en">([^<]*)<\/span>(?:<br><span lang="zh-Hans">([^<]*)<\/span>)?<\/p>/g)];
          assert.deepEqual(rows.map(([, en, zh]) => [decode(en), zh === undefined ? undefined : decode(zh)]),
            cueTranscripts[track.id].cues.map(({en, zh}) => [en, locale.lang === 'zh-CN' ? zh : undefined]), localPath);
        }
        const thumbTags = [...html.matchAll(/<img class="album-thumb" src="([^"]+)"[^>]*loading="lazy"/g)];
        assert.deepEqual(thumbTags.map(([, url]) => url), covers ? tracks.map(track => covers.tracks[track.motif ?? track.id]) : []);
        if (covers) assert.ok(html.includes('<img class="album-cover" src="' + covers.hero + '"'));
        else {
          assert.match(html, /class="album-chart"/);
          assert.doesNotMatch(html, /assets\.lonelysail\.app\/ost\/covers\//);
        }
      } else {
        assert.doesNotMatch(html, /data-track-audio|ost-player\.[a-f0-9]{16}\.js|assets\.lonelysail\.app\/ost\/audio/);
      }
      if (!route) assert.ok(html.includes('data-renderer="'+observer+'"'), 'Missing observer at '+localPath);
      assert.ok(html.includes('<html lang="' + locale.lang + '">'),localPath);
      assert.ok(html.includes('<link rel="canonical" href="' + official + publicPath + '">'),localPath);
      if (!preview) {
        assert.ok(files.get('sitemap.xml').includes('<loc>' + official + publicPath + '</loc>'));
        assert.ok(files.get('_headers').includes(publicPath + '\n  Cache-Control: public, max-age=0, must-revalidate, no-transform\n'));
      }
      assert.equal((html.match(/<h1[\s>]/g) || []).length, 1, localPath);
      assert.ok(html.includes('href="' + game + '"'), 'Missing game link ' + localPath);
      if (route==='guide/') {
        assert.ok(html.includes('href="' + game + 'download/lonelysail.html"'), 'Missing game download at ' + localPath);
      }
      for (const target of locales) {
        assert.ok(html.includes('rel="alternate" hreflang="' + target.lang + '" href="' + official + '/' + target.prefix + route + '"'));
        assert.ok(html.includes('hreflang="' + target.lang + '" href="' + mount + target.prefix + route + '"'), 'Missing language switch at ' + localPath);
      }
      const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map(match => match[1]);
      assert.equal(new Set(ids).size, ids.length, 'Duplicate ID at ' + localPath);
      if (chapters.has(route)) assert.deepEqual(ids,chapters.get(route),'Language switch must retain anchors at ' + localPath);
      else chapters.set(route,ids);
      for (const [, value] of html.matchAll(/(?:\s(?:href|src)|data-(?:src|passage|renderer))="([^"]+)"/g)) {
        const target = new URL(value.replaceAll('&amp;', '&'), origin + localPath);
        if (target.origin !== origin) continue;
        const name = target.pathname.slice(1);
        if (name.startsWith('assets/')) assert.ok(files.has(name), 'Missing ' + value);
        else if (target.pathname.startsWith(mount)) {
          const destination = files.get(name + 'index.html');
          assert.ok(destination, 'Missing linked page ' + value);
          if (target.hash) assert.ok(destination.includes('id="' + target.hash.slice(1) + '"'), 'Missing anchor ' + value);
        }
      }
    }
  }
}
console.log('Verified ' + locales.length * routes.length + ' localized pages on both hosts, including soundtrack order, scripts, language alternatives, matching chapter anchors, media and game links.');
