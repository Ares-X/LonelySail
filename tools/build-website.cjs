'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {bundleObserver, mediaReference, observerPage} = require('./game-runtime.cjs');

const {webAnalytics} = require('./web-analytics.cjs');
const {locales} = require('./website-locales.cjs');
const {passages} = require('./website-passages.cjs');
const albumTracks = require('../website/ost-tracks.json');
const {assetReader, prepareAssets} = require('./prepare-assets.cjs');

const root = path.resolve(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, 'website', name), 'utf8');
const official = 'https://wiki.lonelysail.app/';
const game = 'https://lonelysail.app/';
const images = {
  '':passages[0].poster, guide:'assets/discover/glass-lagoon.webp',
  journal:'assets/ui/port-office.webp', changelog:'assets/discover/moon-arch.webp',
  roadmap:'assets/discover/aurora-sailing.webp', ost:'assets/discover/moon-arch.webp'
};
const slugs = Object.keys(images);
const albumCoverIds = [...new Set(albumTracks.map(({id, motif}) => motif ?? id))];
const escapeText = value => value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<','&lt;').replaceAll('>', '&gt;');

function displayDuration(seconds) {
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
}

// The covers belong to an independent public asset release, not the game asset lock.
function ostCovers(config = process.env.LONELYSAIL_OST_COVERS_JSON) {
  if (!config) return null;
  const {hero, tracks} = JSON.parse(config);
  const published = /^https:\/\/assets\.lonelysail\.app\/ost\/covers\/v[1-9][0-9]*\/[a-f0-9]{64}\.webp$/;
  if (typeof hero !== 'string' || !published.test(hero) || !tracks ||
      Object.keys(tracks).length !== albumCoverIds.length ||
      !albumCoverIds.every(id => typeof tracks[id] === 'string' && published.test(tracks[id]))) {
    throw Error('LONELYSAIL_OST_COVERS_JSON must specify the hero and each track as an immutable public cover URL.');
  }
  return {hero, tracks};
}

function ostAudio(config = process.env.LONELYSAIL_OST_AUDIO_JSON) {
  if (!config) return null;
  const audio = JSON.parse(config);
  const published = /^https:\/\/assets\.lonelysail\.app\/ost\/audio\/v[1-9][0-9]*\/[a-f0-9]{64}\.mp3$/;
  if (!audio || Object.keys(audio).length !== albumTracks.length ||
      !albumTracks.every(({id}) => typeof audio[id] === 'string' && published.test(audio[id]))) {
    throw Error('LONELYSAIL_OST_AUDIO_JSON must specify exactly one immutable public audio URL for every track.');
  }
  return audio;
}

function renderAlbum(locale, page, covers, audio) {
  const album = page.album;
  const tracks = albumTracks.map((track, i) => {
    const number = String(i + 1).padStart(2, '0');
    const original = escapeText(track.title);
    const chinese = locale.lang === 'zh-CN';
    const name = chinese ? escapeText(track.titleZh) : '<span lang="en">' + original + '</span>';
    const otherName = chinese ? '<span class="album-track-original" lang="en">' + original + '</span>' : '';
    const trackName = chinese ? track.titleZh : track.title;
    const label = prefix => escapeText(prefix + trackName);
    const thumb = !covers ? '' : '<img class="album-thumb" src="' + escapeText(covers.tracks[track.motif ?? track.id]) +
      '" alt="" width="54" height="54" loading="lazy" decoding="async">';
    const lyrics = track.lyrics
      ? '<details class="album-lyrics"><summary>' + escapeText(album.lyricsLabel) + '</summary><div lang="en">' +
        track.lyrics.map(stanza => '<p>' + escapeText(stanza).replaceAll('\n', '<br>') + '</p>').join('') + '</div></details>'
      : track.kind === 'vocal' ? '<p class="album-lyrics-missing">' + escapeText(album.lyricsMissing) + '</p>' : '';
    const play = !audio ? '' : '<button class="album-play" type="button" hidden aria-controls="album-player" aria-label="' +
      label(album.playLabel) + '" data-track-audio="' + escapeText(audio[track.id]) + '" data-track-name="' + escapeText(trackName) +
      '" data-play-label="' + label(album.playLabel) + '" data-pause-label="' + label(album.pauseLabel) + '"><span aria-hidden="true"></span></button>';
    return '<li id="' + track.id + '"><span class="album-position" aria-hidden="true">' + number + '</span>' + thumb +
      '<div class="album-track-text"><h3><a href="#' + track.id + '">' + name + '</a>' + otherName +
      '</h3><p class="album-track-copy"><span class="album-track-kind">' + escapeText(album[track.kind]) + '</span>' +
      escapeText(track.note[locale.lang]) + '</p>' + lyrics +
      '</div><div class="album-track-control"><time class="album-track-time" datetime="PT' + track.seconds + 'S">' +
      displayDuration(Math.round(track.seconds)) + '</time>' + play + '</div></li>';
  });
  const total = Math.round(albumTracks.reduce((sum, track) => sum + track.seconds, 0));
  const {heading, edition, previewEdition, deck, tracklist, about, countLabel, durationLabel, scoreNote, listenNote, previewNote} = album;
  const tokens = {
    ALBUM_TITLE:heading, EDITION:audio ? edition : previewEdition, DECK:deck, TRACKLIST:tracklist, ABOUT:about,
    COUNT_LABEL:countLabel, DURATION_LABEL:durationLabel, SCORE_NOTE:scoreNote, LISTEN_NOTE:audio ? listenNote : previewNote,
    TRACK_COUNT:String(tracks.length), TOTAL:displayDuration(total), TOTAL_ISO:'PT' + total + 'S'
  };
  const cover = covers
    ? '<img class="album-cover" src="' + escapeText(covers.hero) + '" alt="' +
      escapeText(page.album.coverAlt) + '" width="640" height="640" fetchpriority="high">'
    : '<div class="album-chart" aria-hidden="true">' + read('ost-chart.svg') + '</div>';
  const playbackModes = [['sequential', album.sequential], ['shuffle', album.shuffle], ['repeat-one', album.repeatOne]];
  const player = !audio ? '' : '<section class="album-player" id="album-player" hidden aria-labelledby="album-current-title" data-error="' +
    escapeText(album.playError) + '"><div class="wrap album-player-inner"><div class="album-player-heading"><p>' +
    escapeText(album.currentLabel) + '</p><h2 id="album-current-title" aria-live="polite"></h2></div><audio controls preload="none" aria-label="' +
    escapeText(album.playerLabel) + '"></audio><label class="album-playback">' + escapeText(album.playbackLabel) +
    '<select data-album-playback>' + playbackModes.map(([key, label]) => '<option value="' + key + '">' +
      escapeText(label) + '</option>').join('') + '</select></label><button type="button" data-album-close aria-label="' + escapeText(album.closeLabel) +
    '"><span aria-hidden="true">×</span></button><p class="album-player-status" role="status"></p></div></section>';
  const markup = {TRACKS:tracks.join('\n'), COVER:cover, PLAYER:player};
  return read('ost.html').replace(/\{\{([A-Z_]+)\}\}/g, (mark, key) => markup[key] ?? escapeText(tokens[key]));
}

function websiteFiles(preview = false, observerBundle = bundleObserver()) {
  const files = new Map();
  const media = new Map();
  const readAsset = assetReader(root);
  const covers = ostCovers();
  const audio = ostAudio();
  const mount = preview ? '/discover/' : '/';
  const targetGame = preview ? '/' : game;
  function asset(name, content) {
    const ext = path.extname(name);
    const hash = createHash('sha256').update(content).digest('hex').slice(0,16);
    const file = name.slice(0, -ext.length) + '.' + hash + ext;
    files.set(file, content);
    return '/' + file;
  }
  function mediaURL(name) {
    if (!media.has(name)) media.set(name, asset(name, readAsset(name)));
    return media.get(name);
  }
  function resource(name) {
    return asset('assets/website/' + name, read(name).replace(mediaReference, mediaURL));
  }
  const style = resource('site.css'), homeStyle = resource('home.css'), albumStyle = resource('ost.css');
  const homeScript = resource('home.js'), readerScript = resource('reader.js'), languageScript = resource('language.js');
  const albumScript = resource('ost-player.js');
  const observer = mount+'observer/';
  files.set(observer.slice(1)+'index.html',observerPage(observerBundle,asset,mediaURL));
  const layout = read('layout.html');
  const sitemap = [];
  const analytics = preview ? '' : webAnalytics('wiki', script => asset('assets/website/analytics.js', script));
  function renderPage(locale, slug) {
    const home = !slug, album = slug === 'ost', route = home ? '' : slug + '/';
    const base = mount + locale.prefix, publicURL = official + locale.prefix + route;
    const page = locale.pages[slug];
    const nav = slugs.slice(1).map(item =>
      '<a href="' + base + item + '/"' + (item === slug ? ' aria-current="page"' : '') + '>' + escapeText(locale.pages[item].name) + '</a>').join('');
    const alternatives = locales.map(item =>
      '<link rel="alternate" hreflang="' + item.lang + '" href="' + official + item.prefix + route + '">');
    alternatives.push('<link rel="alternate" hreflang="x-default" href="' + official + route + '">');
    const choices = locales.map(item => '<a data-language="' + item.lang + '" lang="' + item.lang + '" hreflang="' + item.lang +
      '" href="' + mount + item.prefix + route + '"' + (item === locale ? ' aria-current="true"' : '') + '>' + item.label + '</a>');
    const switcher = '<details class="language"><summary aria-label="' + escapeText(locale.languageLabel) +
      '"><span aria-hidden="true">◎</span> <span>' + locale.short + '</span></summary><nav aria-label="' +
      escapeText(locale.languageLabel) + '">' + choices.join('') + '</nav></details>';
    let content = album ? renderAlbum(locale, page, covers, audio) : read(locale.prefix + (slug || 'home') + '.html');
    const stillText = passages[0].text[locale.lang];
    if (home) {
      const scenes = passages.map(({id, from, to, poster, replay, text}) => {
        const {name, alt} = text[locale.lang];
        return `<span data-view="${id}" data-from="${from}" data-to="${to}" data-src="${poster}" data-passage="${replay}" data-alt="${escapeText(alt)}">${escapeText(name)}</span>`;
      });
      content = content.replace('{{SCENES}}', scenes.join('\n'))
        .replace('{{STILL_IMAGE}}', passages[0].poster).replace('{{STILL_NAME}}', escapeText(stillText.name))
        .replace('{{STILL_ALT}}', escapeText(stillText.alt));
    } else if (!album) {
      const headings = [...content.matchAll(/<h2 id="([\w-]+)">([^<]+)<\/h2>/g)];
      if (!headings.length) throw Error('Missing chapter headings in ' + base + route);
      const entries = headings.map(([, id, label]) => '<li><a href="#' + id + '">' + label + '</a></li>').join('');
      const photo = '<figure class="reader-photo"><img src="' + images[slug] + '" width="640" height="312" alt="' + escapeText(page.alt) + '"></figure>';
      const index = '<aside class="reader-index"><details open><summary>' + escapeText(locale.contentsLabel) +
        '</summary><nav aria-label="' + escapeText(locale.contentsLabel) + '"><ul>' + entries + '</ul></nav></details></aside>';
      content = '<main class="reader" id="main">' + content.replace('</header>', '</header>' + photo + index) + '</main>';
    }
    const scriptLabels = home ? ' data-play="' + escapeText(locale.playMotion) + '" data-pause="' + escapeText(locale.pauseMotion) +
      '" data-error="' + escapeText(locale.filmError) + '" data-direct="' + escapeText(locale.filmDirect) + '"' : '';
    const imageURL = album && covers ? covers.hero : new URL(mediaURL(images[slug]), official).href;
    const imageAlt = home ? stillText.alt : album && covers ? page.album.coverAlt : page.alt;
    const graph = [
      {'@type':'WebSite', '@id':official + '#website', url:official, name:'LonelySail', inLanguage:locales.map(item => item.lang)},
      {'@type':'VideoGame', '@id':game + '#game', url:game, name:'LonelySail', gamePlatform:'Web browser'},
      {'@type':home ? 'AboutPage' : 'WebPage', '@id':publicURL + '#webpage', url:publicURL,
        inLanguage:locale.lang, name:page.title, description:page.description, image:imageURL,
        isPartOf:{'@id':official + '#website'}, about:{'@id':game + '#game'}}
    ];
    const tokens = {
      LANG:locale.lang, OG_LOCALE:locale.ogLocale, BRAND:escapeText(locale.brand), SKIP:escapeText(locale.skipLink),
      HOME_LABEL:escapeText(locale.homeLabel), MAIN_NAV:escapeText(locale.mainNav), GAME_CTA:escapeText(locale.gameCTA),
      FOOTER_NAV:escapeText(locale.footerNav), GUIDE_LABEL:escapeText(locale.guideLabel),
      FEEDBACK:escapeText(locale.feedbackLabel), LAUNCH:escapeText(locale.launchLabel),
      TITLE:escapeText(page.title), DESCRIPTION:escapeText(page.description), ALTERNATES:alternatives.join('\n  '),
      CANONICAL:publicURL, SOCIAL_IMAGE:imageURL, SOCIAL_ALT:escapeText(imageAlt), STYLE:style,
      STRUCTURED_DATA:JSON.stringify({'@context':'https://schema.org','@graph':graph}).replaceAll('<','\\u003c'),
      EXTRA_HEAD:home || album ? '<link rel="stylesheet" href="' + (home ? homeStyle : albumStyle) + '">' : '',
      SLUG:slug || 'home', NAV:nav, LANGUAGE_MENU:switcher, CONTENT:content,
      SCRIPTS:'<script defer src="' + languageScript + '"></script>' +
        (album ? (audio ? '<script defer src="' + albumScript + '"></script>' : '')
          : '<script defer src="' + (home ? homeScript : readerScript) + '"' + scriptLabels + '></script>') +
        (home ? analytics : '')
    };
    const html = layout.replace(/\{\{([A-Z_]+)\}\}/g, (mark, key) => tokens[key] ?? mark)
      .replaceAll('{{RENDERER}}', observer).replaceAll('{{SITE}}', base).replaceAll('{{GAME}}', targetGame).replace(mediaReference, mediaURL);
    if (/\{\{[A-Z_]+\}\}/.test(html)) throw Error('Unresolved template slot in ' + base + route);
    files.set(base.slice(1) + route + 'index.html', html);
    sitemap.push('<url><loc>' + publicURL + '</loc></url>');
  }
  for (const locale of locales) {
    for (const slug of slugs) renderPage(locale, slug);
  }
  if (!preview) {
    files.set('sitemap.xml', '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + sitemap.join('') + '</urlset>\n');
    files.set('robots.txt', 'User-agent: *\nAllow: /\nSitemap: ' + official + 'sitemap.xml\n');
    // Serve the same HTML to browsers and crawlers, including the site's explicit analytics exclusions.
    const htmlHeaders = [...files.keys()].filter(name => name.endsWith('index.html')).map(name =>
      '/' + name.slice(0,-'index.html'.length) + '\n  Cache-Control: public, max-age=0, must-revalidate, no-transform\n');
    files.set('_headers', fs.readFileSync(path.join(root, '.github/cloudflare/_headers'), 'utf8') + '\n' + htmlHeaders.join('\n'));
    for (const locale of locales) {
      files.set(locale.prefix + '404.html', '<!doctype html><html lang="' + locale.lang + '"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>' +
        escapeText(locale.notFound) + '</title><link rel="stylesheet" href="' + style + '"><main class="wrap article-head"><h1>' +
        escapeText(locale.notFound) + '</h1><p><a href="/' + locale.prefix + '">' + escapeText(locale.returnHome) + ' →</a></p></main></html>');
    }
  }
  return files;
}

async function main() {
  await prepareAssets(root);
  const dir = path.join(root, 'dist-wiki');
  const output = websiteFiles();
  for (const [name, content] of output) {
    const target = path.join(dir, name);
    fs.mkdirSync(path.dirname(target), {recursive:true});
    fs.writeFileSync(target, content);
  }
  const assetRoot = path.join(dir, 'assets');
  for (const previous of fs.readdirSync(assetRoot, {recursive:true})) {
    const name = 'assets/' + previous.split(path.sep).join('/');
    if (!output.has(name) && /\.[a-f0-9]{16}\.(?:css|js|mp4|webp|png|jpg|mp3|glb)$/.test(name))
      fs.rmSync(path.join(dir, name));
  }
  console.log('已生成独立官网 dist-wiki/。');
}

module.exports = {websiteFiles, ostCovers, ostAudio};
if (require.main === module) main();
