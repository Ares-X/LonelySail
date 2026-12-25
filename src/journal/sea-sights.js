// What the skipper may write about the sky on one page, rarest first.
// The words live in src/i18n/sea-sights.*.js.
export const seaSights=['night-glow','night-lamp','mirror','after-storm','dusk-broken','dusk-gold','moon-path','dawn-mist','dawn-clear','fog','grey'];

export const linesPerSight=3;
const minutesAfterStorm=120, greyMinutes=8*60, quietDays=4;

// Weather, sun and moon heights as drawn. sinceStorm and greyFor are minutes on the ship's clock.
export function sightInView({W,sun,moon,hour,sinceStorm,greyFor}) {
  const day=sun>.02, morning=hour<12, low=sun>-.03 && sun<.10;
  if (W.rain>.05 || W.snow>.05 || W.lightning>.05) return null;
  if (W.fogA>.6) return day ? 'fog' : null;
  if (day && W.wind<.7 && W.swell<.4 && W.fogA<.1) return 'mirror';
  if (day && sinceStorm<minutesAfterStorm && W.cloud<.5 && W.wind<13.9 && W.swell>.7) return 'after-storm';
  if (low && morning && W.fogA>.1 && W.fogA<.42 && W.cloud<.5) return 'dawn-mist';
  if (W.fogA>.1) return null;
  if (low && W.cloud<.25) return morning ? 'dawn-clear' : 'dusk-gold';
  if (low && !morning && W.cloud<.62) return 'dusk-broken';
  if (sun<-.12 && moon>.06 && W.cloud<.4) return 'moon-path';
  return greyFor>=greyMinutes && hour>16 && day ? 'grey' : null;
}

// One line a day. A rarer sight takes the page, and the same one is not written
// again for a few days, so most ordinary days stay without a line.
export function noteSight(book,page,sight) {
  const rank=seaSights.indexOf(sight);
  if (rank<0 || (page.sight && seaSights.indexOf(page.sight)<=rank)) return;
  if (!book.days.slice(-quietDays).some(day=>day.sight===sight)) page.sight=sight;
}

export const timesSeenBefore=(days,index)=>days.slice(0,index).filter(day=>day.sight===days[index].sight).length;
