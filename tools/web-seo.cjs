'use strict';

const site = 'https://lonelysail.app';
const homepage = site + '/';
const discoverPage = site + '/discover/';
const language = 'zh-CN';
const name = '孤帆 · LonelySail';
const coverAlt = '一艘红帆船迎着海上落日航行';

function socialMetadata({url, title, description, image}) {
  return [
    '<meta property="og:type" content="website">',
    '<meta property="og:locale" content="zh_CN">',
    '<meta property="og:site_name" content="' + name + '">',
    '<meta property="og:title" content="' + title + '">',
    '<meta property="og:description" content="' + description + '">',
    '<meta property="og:url" content="' + url + '">',
    '<meta property="og:image" content="' + image + '">',
    '<meta property="og:image:type" content="image/webp">',
    '<meta property="og:image:width" content="1680">',
    '<meta property="og:image:height" content="1020">',
    '<meta property="og:image:alt" content="' + coverAlt + '">',
    '<meta name="twitter:card" content="summary_large_image">',
    '<meta name="twitter:title" content="' + title + '">',
    '<meta name="twitter:description" content="' + description + '">',
    '<meta name="twitter:image" content="' + image + '">',
    '<meta name="twitter:image:alt" content="' + coverAlt + '">',
  ].join('\n');
}

function withSeo(html, page, graph) {
  const structuredData = JSON.stringify({'@context': 'https://schema.org', '@graph': graph})
    .replaceAll('<', '\\u003c');
  const canonical = '<link rel="canonical" href="' + page.url + '">';
  if (!html.includes(canonical)) throw new Error('Missing canonical link for ' + page.url);
  return html.replace(canonical, () => canonical + '\n' + socialMetadata(page) + '\n'
    + '<script type="application/ld+json">' + structuredData + '</script>');
}

function addWebSeo(files, html, discover, assetURL) {
  const image = homepage + assetURL('assets/ui/harbour-cover.webp');
  const home = {
    url: homepage, title: name + '｜帆船航海游戏', image,
    description: '驾驶帆船穿过八片相连的海域，在港口送信，到浅湾垂钓，或在岛上抛锚露营。',
  };
  const about = {
    url: discoverPage, title: '认识孤帆 · LonelySail｜玩法与实机预告', image,
    description: '看实机预告，选一处浅湾、石拱或冰川，在浏览器中开启一段练习航程。',
  };
  const website = {
    '@type': 'WebSite', '@id': homepage + '#website', url: homepage, name, inLanguage: language,
  };
  const game = {
    '@type': 'VideoGame', '@id': homepage + '#game', url: homepage, name,
    alternateName: 'LonelySail', description: home.description, inLanguage: language,
    genre: '航海模拟', gamePlatform: 'Web browser', softwareRequirements: 'WebGL 2',
    image, mainEntityOfPage: homepage,
  };
  const aboutPage = {
    '@type': 'AboutPage', '@id': discoverPage + '#webpage', url: discoverPage,
    name: about.title, description: about.description, inLanguage: language,
    isPartOf: {'@id': website['@id']}, about: {'@id': game['@id']},
  };

  files.set('robots.txt', [
    'User-agent: *', 'Allow: /', 'Disallow: /api/', '', 'Sitemap: ' + site + '/sitemap.xml', '',
  ].join('\n'));
  files.set('sitemap.xml', [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...[homepage, discoverPage].map(url => '  <url><loc>' + url + '</loc></url>'),
    '</urlset>', '',
  ].join('\n'));

  return {
    html: withSeo(html, home, [website, game]),
    discover: withSeo(discover, about, [website, game, aboutPage]),
  };
}

module.exports = {addWebSeo};
