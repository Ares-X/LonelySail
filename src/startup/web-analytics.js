// This script is included only in the web edition.
(() => {
  const website = document.currentScript.dataset.website === 'wiki';
  const origin = website ? 'https://wiki.lonelysail.app' : 'https://lonelysail.app';
  const url = new URL(location.href);
  if (url.origin !== origin || url.searchParams.has('test') || document.documentElement.dataset.languageRedirect === 'true') return;
  if (url.searchParams.get('practice') === 'companion' || url.hash.startsWith('#sail-with=')) return;
  const path = url.pathname;
  if (website ? !['/', '/en/', '/ja/'].includes(path) : path !== '/') return;

  const {measurementId, cloudflareToken} = document.currentScript.dataset;
  if (cloudflareToken) {
    const beacon = document.createElement('script');
    beacon.type = 'module';
    beacon.src = 'https://static.cloudflareinsights.com/beacon.min.js';
    beacon.dataset.cfBeacon = JSON.stringify({token: cloudflareToken, spa: false});
    beacon.referrerPolicy = 'origin';
    document.head.append(beacon);
  }
  if (!measurementId) return;

  window.dataLayer ??= [];
  function gtag() { window.dataLayer.push(arguments); }
  let referrer = '';
  try {
    const source = new URL(document.referrer);
    if (source.origin !== origin && (source.protocol === 'https:' || source.protocol === 'http:')) {
      referrer = source.origin;
    }
  } catch { /* Direct visits have no referrer. */ }
  const page = {page_location: origin + path, page_referrer: referrer, page_title: document.title};
  const campaign = {};
  for (const [query, field] of [
    ['utm_source', 'campaign_source'], ['utm_medium', 'campaign_medium'], ['utm_campaign', 'campaign_name'],
    ['utm_id', 'campaign_id'], ['utm_term', 'campaign_term'], ['utm_content', 'campaign_content'],
  ]) {
    const value = url.searchParams.get(query);
    if (value && value.length <= 100 && !/[\u0000-\u001f\u007f-\u009f]/u.test(value)) campaign[field] = value;
  }

  function event(name, parameters) {
    try {
      gtag('event', name, {...page, ...parameters, send_to: measurementId});
    } catch {
      // A provider failure must not interrupt the simulation.
    }
  }
  gtag('js', new Date());
  gtag('config', measurementId, {
    ...page, ...campaign, send_page_view: false, cookie_domain: 'none',
    allow_google_signals: false, allow_ad_personalization_signals: false,
  });
  event('page_view');

  const tag = document.createElement('script');
  tag.async = true;
  tag.src = 'https://www.googletagmanager.com/gtag/js?id=' + measurementId;
  tag.referrerPolicy = 'origin';
  document.head.append(tag);

  if (website) return;
  const root = document.documentElement;
  let ready = false;
  let entered = false;
  const milestones = [60, 300, 600];
  let activeSeconds = 0;
  window.recordLonelySailTime = seconds => {
    if (!entered || !milestones.length) return;
    // Add the portion of real frame time that the simulation actually advanced.
    activeSeconds += seconds;
    if (activeSeconds + 1e-7 >= milestones[0]) {
      event('play_milestone', {threshold_seconds: milestones.shift()});
    }
  };
  const observer = new MutationObserver(() => {
    if (root.dataset.boot !== 'ready') return;
    if (!ready) {
      ready = true;
      event('game_ready');
    }
    if (root.hasAttribute('data-underway')) {
      entered = true;
      event('voyage_start');
      observer.disconnect();
    }
  });
  observer.observe(root, {attributeFilter: ['data-boot', 'data-underway']});
})();
