'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {bundleObserver, mediaReference, observerPage} = require('./game-runtime.cjs');

const {webAnalytics} = require('./web-analytics.cjs');
const {locales} = require('./website-locales.cjs');
const {passages} = require('./website-passages.cjs');
const {assetReader, prepareAssets} = require('./prepare-assets.cjs');

const root = path.resolve(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, 'website', name), 'utf8');
const official = 'https://wiki.lonelysail.app/';
const game = 'https://lonelysail.app/';
const images = {
  '':passages[0].poster, guide:'assets/discover/glass-lagoon.webp',
  journal:'assets/ui/port-office.webp', changelog:'assets/discover/moon-arch.webp',
  roadmap:'assets/discover/aurora-sailing.webp'
};
const slugs = Object.keys(images);
const escapeText = value => value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<','&lt;').replaceAll('>', '&gt;');

function websiteFiles(preview = false, observerBundle = bundleObserver()) {
  const files = new Map();
  const media = new Map();
  const readAsset = assetReader(root);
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
  const style = resource('site.css'), homeStyle = resource('home.css');
  const homeScript = resource('home.js'), readerScript = resource('reader.js'), languageScript = resource('language.js');
  const observer = mount+'observer/';
  files.set(observer.slice(1)+'index.html',observerPage(observerBundle,asset,mediaURL));
  const layout = read('layout.html');
  const sitemap = [];
  const analytics = preview ? '' : webAnalytics('wiki', script => asset('assets/website/analytics.js', script));
  function renderPage(locale, slug) {
    const home = !slug, route = home ? '' : slug + '/';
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
    let content = read(locale.prefix + (slug || 'home') + '.html');
    const stillText = passages[0].text[locale.lang];
    if (home) {
      const scenes = passages.map(({id, from, to, poster, replay, text}) => {
        const {name, alt} = text[locale.lang];
        return `<span data-view="${id}" data-from="${from}" data-to="${to}" data-src="${poster}" data-passage="${replay}" data-alt="${escapeText(alt)}">${escapeText(name)}</span>`;
      });
      content = content.replace('{{SCENES}}', scenes.join('\n'))
        .replace('{{STILL_IMAGE}}', passages[0].poster).replace('{{STILL_NAME}}', escapeText(stillText.name))
        .replace('{{STILL_ALT}}', escapeText(stillText.alt));
    } else {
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
    const imageURL = new URL(mediaURL(images[slug]), official).href;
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
      CANONICAL:publicURL, SOCIAL_IMAGE:imageURL, SOCIAL_ALT:escapeText(home ? stillText.alt : page.alt), STYLE:style,
      STRUCTURED_DATA:JSON.stringify({'@context':'https://schema.org','@graph':graph}).replaceAll('<','\\u003c'),
      EXTRA_HEAD:home ? '<link rel="stylesheet" href="' + homeStyle + '">' : '',
      SLUG:slug || 'home', NAV:nav, LANGUAGE_MENU:switcher, CONTENT:content,
      SCRIPTS:'<script defer src="' + languageScript + '"></script><script defer src="' +
        (home ? homeScript : readerScript) + '"' + scriptLabels + '></script>' + (home ? analytics : '')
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

module.exports = {websiteFiles};
if (require.main === module) main();
