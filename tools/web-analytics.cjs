'use strict';

const fs = require('node:fs');
const path = require('node:path');

function webAnalytics(website = 'game', scriptURL) {
  const prefix = website === 'wiki' ? 'LONELYSAIL_WIKI_' : 'LONELYSAIL_';
  const measurementId = process.env[prefix + 'GA_MEASUREMENT_ID'] || '';
  const cloudflareToken = process.env[prefix + 'CF_ANALYTICS_TOKEN'] || '';
  if (measurementId && !/^G-[A-Z0-9]+$/.test(measurementId)) {
    throw Error(prefix + 'GA_MEASUREMENT_ID must be a GA4 web measurement ID');
  }
  if (cloudflareToken && !/^[\da-f]{32}$/.test(cloudflareToken)) {
    throw Error(prefix + 'CF_ANALYTICS_TOKEN must be a Cloudflare Web Analytics site token');
  }
  if (!measurementId && !cloudflareToken) return '';

  const script = fs.readFileSync(path.join(__dirname, '../src/startup/web-analytics.js'), 'utf8');
  const attributes = ' data-website="' + website + '" data-measurement-id="' + measurementId +
    '" data-cloudflare-token="' + cloudflareToken + '"';
  if (scriptURL) return '<script defer' + attributes + ' src="' + scriptURL(script) + '"></script>';
  return '<script' + attributes + '>\n' + script + '</script>\n';
}

module.exports = {webAnalytics};
