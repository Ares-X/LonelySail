'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {bundleObserver, mediaReference, observerPage} = require('./game-runtime.cjs');

const {webAnalytics} = require('./web-analytics.cjs');
const {locales} = require('./website-locales.cjs');
const {passages} = require('./website-passages.cjs');
const albumTracks = require('../website/ost-tracks.json');
const albumCues = require('../website/ost-cues.json');
const {readChestAssets} = require('./harbour-chest-textures.cjs');
const {assetReader, prepareAssets} = require('./prepare-assets.cjs');

const root = path.resolve(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, 'website', name), 'utf8');
const official = 'https://wiki.lonelysail.app/';
const game = 'https://lonelysail.app/';
const images = {
  '':passages[0].poster, guide:'assets/discover/glass-lagoon.webp', lore:'assets/discover/moon-arch.webp',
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

function ostCues(data, audio) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw Error('Expected OST cues keyed by track ID.');
  const tracks = new Map(albumTracks.map(track => [track.id, track]));
  const playable = {};
  for (const [id, entry] of Object.entries(data)) {
    const track = tracks.get(id);
    if (track?.kind !== 'vocal' || !entry || !/^[a-f0-9]{64}$/.test(entry.audioSha256) ||
        !Array.isArray(entry.cues) || !entry.cues.length) throw Error('Invalid OST cue track: ' + id);
    let previousEnd = 0;
    for (const [i, cue] of entry.cues.entries()) {
      if (!cue || !Number.isFinite(cue.start) || !Number.isFinite(cue.end) ||
          cue.start < previousEnd || cue.start >= cue.end || cue.end > track.seconds ||
          typeof cue.en !== 'string' || !cue.en.trim() || typeof cue.zh !== 'string' || !cue.zh.trim()) {
        throw Error('Invalid OST cue: ' + id + ' #' + (i + 1));
      }
      previousEnd = cue.end;
    }
    // Timings describe these exact MP3 bytes, not future recordings with the same title.
    if (audio && new URL(audio[id]).pathname.endsWith('/' + entry.audioSha256 + '.mp3')) playable[id] = entry.cues;
  }
  return playable;
}

function renderAlbum(locale, page, covers, audio, cues) {
  const album = page.album;
  const icon = (path, attributes = '') => '<svg ' + attributes +
    ' aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor"' +
    ' stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="' + path + '"/></svg>';
  const toggleIcon = icon('M7 4.5 19 12 7 19.5Z', 'class="album-start"') +
    icon('M6 5h4v14H6zM14 5h4v14h-4z', 'class="album-pause"');
  const playAlbum = !audio ? '' : '<button type="button" hidden class="album-launch" data-pause="' + escapeText(album.pause) +
    '" data-resume="' + escapeText(album.resume) + '">' + toggleIcon + '<span>' + escapeText(album.playAlbum) + '</span></button>';
  const tracks = albumTracks.map((track, i) => {
    const number = String(i + 1).padStart(2, '0');
    const original = escapeText(track.title);
    const chinese = locale.lang === 'zh-CN';
    const name = '<span lang="en">' + original + '</span>' + (chinese
      ? '<span class="album-track-original" lang="zh-Hans">' + escapeText(track.titleZh) + '</span>' : '');
    const label = prefix => escapeText(prefix + track.title + (chinese ? '（' + track.titleZh + '）' : ''));
    const thumb = !covers ? '' : '<img class="album-thumb" src="' + escapeText(covers.tracks[track.motif ?? track.id]) +
      '" alt="" width="54" height="54" loading="lazy" decoding="async">';
    // Transcripts can be read even when the matching recording is not configured.
    const transcript = albumCues[track.id]?.cues;
    const lyricBody = track.lyrics
      ? '<div lang="en">' + track.lyrics.map(stanza => '<p>' + escapeText(stanza).replaceAll('\n', '<br>') + '</p>').join('') + '</div>'
      : transcript ? '<div>' + transcript.map(({en, zh}) => '<p><span lang="en">' + escapeText(en) +
        '</span>' + (chinese ? '<br><span lang="zh-Hans">' + escapeText(zh) + '</span>' : '') + '</p>').join('') + '</div>' : '';
    const lyrics = lyricBody
      ? '<details class="album-lyrics"><summary>' + escapeText(chinese && !track.lyrics ? album.bilingualLyricsLabel : album.lyricsLabel) +
        '</summary>' + lyricBody + '</details>'
      : track.kind === 'vocal' ? '<p class="album-lyrics-missing">' + escapeText(album.lyricsMissing) + '</p>' : '';
    const play = !audio ? '' : '<button class="album-play" type="button" hidden aria-controls="album-player" aria-label="' +
      label(album.playLabel) + '" data-track-id="' + escapeText(track.id) +
      '" data-track-audio="' + escapeText(audio[track.id]) + '" data-track-name="' + original +
      '" data-play-label="' + label(album.playLabel) + '" data-pause-label="' + label(album.pauseLabel) + '">' + toggleIcon + '</button>';
    return '<li id="' + track.id + '"><span class="album-position" aria-hidden="true">' + number + '</span>' + thumb +
      '<div class="album-track-text"><h3><a href="#' + track.id + '">' + name + '</a>' +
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
    ? '<div class="album-record"><div class="album-sleeve"><img class="album-cover" src="' + escapeText(covers.hero) + '" alt="' +
      escapeText(page.album.coverAlt) + '" width="640" height="640" fetchpriority="high"><span class="album-caption" lang="en"></span></div></div>'
    : '<div class="album-chart" aria-hidden="true">' + read('ost-chart.svg') + '</div>';
  const playbackModes = [
    ['sequential', album.sequential, 'M3 6h9M3 12h9M3 18h9m4-12 5 3-5 3V6Z'],
    ['shuffle', album.shuffle, 'M3 6h3c4 0 7 12 11 12h4m-4-4 4 4-4 4M3 18h3c1 0 2-.8 3-2M14 8c1-1.2 2-2 3-2h4m-4-4 4 4-4 4'],
    ['repeat-one', album.repeatOne, 'm17 2 4 4-4 4M3 11V9a3 3 0 0 1 3-3h15m-14 16-4-4 4-4m14-1v2a3 3 0 0 1-3 3H3m8-7 1-1v4']
  ];
  const modeToggle = '<button class="album-mode-toggle" type="button" data-album-playback data-mode-label="' +
    escapeText(album.playbackLabel) + '" aria-label="' + escapeText(album.playbackLabel + ': ' + album.sequential) +
    '" aria-haspopup="menu" aria-expanded="false" aria-controls="album-playback-choices">' +
    playbackModes.map(([key,,path], i) => icon(path, 'class="album-mode-icon" data-mode-icon="' + key + '"' + (i ? ' hidden' : ''))).join('') + '</button>';
  const modeMenu = '<div id="album-playback-choices" class="album-mode-menu" role="menu" aria-label="' +
    escapeText(album.playbackLabel) + '" hidden>' + playbackModes.map(([key,label,path], i) =>
      '<button type="button" role="menuitemradio" aria-checked="' + String(!i) + '" tabindex="-1" data-mode-choice="' +
      key + '">' + icon(path) + '<span>' + escapeText(label) + '</span></button>').join('') + '</div>';
  const transport = '<div class="album-transport">' +
    '<button type="button" data-previous aria-label="' + escapeText(album.previous) + '">' + icon('M5 5v14M18 5 8 12l10 7Z') + '</button>' +
    '<button type="button" data-toggle>' + toggleIcon + '</button>' +
    '<button type="button" data-next aria-label="' + escapeText(album.next) + '">' + icon('M19 5v14M6 5l10 7-10 7Z') + '</button></div>' +
    '<div class="album-progress"><span data-elapsed></span><input type="range" min="0" value="0" step="1" data-seek aria-label="' +
    escapeText(album.seek) + '"><span data-duration></span></div>';
  const volume = '<div class="album-volume"><button type="button" data-mute="' + escapeText(album.mute) + '" data-unmute="' +
    escapeText(album.unmute) + '">' + icon('M3 9h4l5-4v14l-5-4H3Z M16 9q3 3 0 6M19 6q6 6 0 12', 'class="album-sound"') +
    icon('M3 9h4l5-4v14l-5-4H3Z M16 10l5 5m0-5-5 5', 'class="album-silent"') + '</button>' +
    '<input type="range" min="0" max="100" value="100" data-volume aria-label="' + escapeText(album.volume) + '"></div>';
  const player = !audio ? '' : '<section class="album-player" id="album-player" hidden aria-labelledby="album-current-title" data-error="' +
    escapeText(album.playError) + '"><div class="wrap album-player-inner"><div class="album-player-heading">' +
    (covers ? '<img class="album-art" width="60" height="60" alt="">' : '') +
    '<div><p>' + escapeText(album.currentLabel) + ' <span data-number></span></p>' +
    '<h2 id="album-current-title" lang="en" aria-live="polite"></h2></div></div>' +
    '<div class="album-current-lyrics" role="region" aria-label="' + escapeText(album.syncedLyrics) +
    '" aria-live="off" hidden data-album-lyrics' + (locale.lang === 'zh-CN' ? ' data-translation' : '') + '>' +
    '<div class="album-cue-reserve" aria-hidden="true" data-album-cue-reserve></div><div class="album-cue-active" data-album-cue></div></div>' +
    '<audio preload="auto" aria-label="' + escapeText(album.playerLabel) + '"></audio>' + transport + volume + modeToggle +
    '<button class="album-player-close" type="button" data-album-close aria-label="' + escapeText(album.closeLabel) + '">' +
    icon('M6 6l12 12M18 6 6 18') + '</button><p class="album-player-status" role="status"></p></div>' +
    '<template data-album-cues>' + escapeText(JSON.stringify(cues)) + '</template></section>' + modeMenu;
  const markup = {PLAY_ALBUM:playAlbum, TRACKS:tracks.join('\n'), COVER:cover, PLAYER:player};
  return read('ost.html').replace(/\{\{([A-Z_]+)\}\}/g, (mark, key) => markup[key] ?? escapeText(tokens[key]));
}

function websiteFiles(preview = false, observerBundle = bundleObserver()) {
  const files = new Map();
  const media = new Map();
  const readAsset = readChestAssets(assetReader(root));
  const covers = ostCovers();
  const audio = ostAudio();
  const cues = ostCues(albumCues, audio);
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
    let content = album ? renderAlbum(locale, page, covers, audio, cues) : read(locale.prefix + (slug || 'home') + '.html');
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
    const webpage = {'@type':home ? 'AboutPage' : 'WebPage', '@id':publicURL + '#webpage', url:publicURL,
      inLanguage:locale.lang, name:page.title, description:page.description, image:imageURL,
      isPartOf:{'@id':official + '#website'}, about:{'@id':game + '#game'}};
    const graph = [
      {'@type':'WebSite', '@id':official + '#website', url:official, name:'LonelySail', alternateName:'孤帆', inLanguage:locales.map(item => item.lang)},
      {'@type':'VideoGame', '@id':game + '#game', url:game, name:'LonelySail', alternateName:'孤帆', gamePlatform:'Web browser'},
      webpage,
    ];
    if (!home) {
      const breadcrumb = publicURL + '#breadcrumb';
      webpage.breadcrumb = {'@id':breadcrumb};
      graph.push({'@type':'BreadcrumbList', '@id':breadcrumb, itemListElement:[
        {'@type':'ListItem', position:1, name:locale.pages[''].name, item:official + locale.prefix},
        {'@type':'ListItem', position:2, name:page.name, item:publicURL},
      ]});
    }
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

module.exports = {websiteFiles, ostCovers, ostAudio, ostCues};
if (require.main === module) main();
