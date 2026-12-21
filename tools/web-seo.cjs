'use strict';

const site = 'https://lonelysail.app';
const homepage = site + '/';
const languages = ['en', 'zh-CN'];
const name = 'LonelySail';
const alternateName = '孤帆';
const wiki = 'https://wiki.lonelysail.app/';
const coverAlt = 'A sailing ship at sea in LonelySail';

function socialMetadata({url, title, description, image}) {
  return [
    '<meta property="og:type" content="website">',
    '<meta property="og:locale" content="en_US">',
    '<meta property="og:locale:alternate" content="zh_CN">',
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

function addGameSeo(files, html, assetURL) {
  const image = homepage + assetURL('assets/ui/harbour-cover.webp');
  const title = html.match(/<title>([^<]+)<\/title>/)?.[1];
  const description = html.match(/<meta name="description" content="([^"]+)"\s*>/)?.[1];
  if (!title || !description) throw new Error('Missing game title or description');
  const home = {
    url: homepage, title, description, image,
  };
  const website = {
    '@type': 'WebSite', '@id': homepage + '#website', url: homepage, name, alternateName, inLanguage: languages,
    mainEntity: {'@id': homepage + '#game'},
  };
  const game = {
    '@type': 'VideoGame', '@id': homepage + '#game', url: homepage, name,
    alternateName, description: home.description, inLanguage: languages,
    genre: 'Sailing simulation', gamePlatform: 'Web browser', softwareRequirements: 'WebGPU or WebGL 2',
    image, mainEntityOfPage: homepage, subjectOf: {'@id': wiki + '#webpage'},
  };
  files.set('robots.txt', [
    'User-agent: *', 'Allow: /', 'Disallow: /api/', '', 'Sitemap: ' + site + '/sitemap.xml', '',
  ].join('\n'));
  files.set('sitemap.xml', [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    '  <url><loc>' + homepage + '</loc></url>',
    '</urlset>', '',
  ].join('\n'));

  return withSeo(html, home, [website, game]);
}

module.exports = {addGameSeo};
