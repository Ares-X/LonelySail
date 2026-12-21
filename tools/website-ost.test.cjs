'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');
const vm = require('node:vm');

const {ostCues} = require('./build-website.cjs');
const source = fs.readFileSync(require.resolve('../website/ost-player.js'), 'utf8');

function fixture(random = () => .5, translate = true, ids = ['a', 'b', 'c']) {
  const node = dataset => Object.assign(new EventTarget(), {
    dataset, style:{setProperty(){}, removeProperty(){}}, classList:{add(){}, remove(){}, toggle(_, playing){this.playing = playing;}}, setAttribute(){}, focus(){},
    click(){this.dispatchEvent(new Event('click'));},
    removeAttribute(){}, children:[], append(child){this.children.push(child);}, replaceChildren(...children){this.children = children;}
  });
  const buttons = ids.map(id => {
    const button = node({trackId:id, trackAudio:id + '.mp3', trackName:id});
    button.closest = () => ({querySelector:() => ({src:(id === 'b' ? 'a' : id) + '.webp'})});
    return button;
  });
  const cover = {src:'hero.webp', alt:'Album'}, art = {}, caption = {};
  const player = node({error:'Could not play'}), close = node({}), title = {}, status = {};
  const modes = ['sequential', 'shuffle', 'repeat-one'].map(value => Object.assign(node({modeChoice:value}), {textContent:value}));
  const modeButton = Object.assign(node({modeLabel:'Playback mode'}), {querySelectorAll:() => []});
  const modeMenu = Object.assign(node({}), {hidden:true, querySelectorAll:() => modes});
  const mode = {set value(value) { modes.find(option => option.dataset.modeChoice === value).click(); }};
  const audio = Object.assign(node({}), {
    volume:1, duration:42, paused:true, ended:false, readyState:3, currentTime:0,
    play(){this.paused = false; this.ended = false; this.dispatchEvent(new Event('play')); return Promise.resolve();},
    finish(){this.paused = true; this.ended = true; this.currentTime = 42; this.dispatchEvent(new Event('ended'));},
    pause(){this.paused = true;},
    load(){},
    removeAttribute(){this.src = '';}
  });
  Object.defineProperty(audio, 'src', {
    get(){return this.source ?? '';},
    set(url){this.source = this.currentSrc = url; this.currentTime = 0; this.ended = false;}
  });
  const lyrics = Object.assign(node({}), {hidden:true, hasAttribute:() => translate});
  const cueBody = node({}), cueReserve = node({});
  lyrics.querySelector = key => ({'[data-album-cue]':cueBody, '[data-album-cue-reserve]':cueReserve})[key];
  Object.defineProperty(lyrics, 'children', {get:() => cueBody.children});
  const cues = {content:{textContent:JSON.stringify({
    a:[{start:1,end:3,en:'TEST <first>',zh:'测试甲'}, {start:5,end:9,en:'TEST second',zh:'测试乙'}],
    c:[{start:0,end:18,en:'TEST third track',zh:'测试丙'}]
  })}};
  const launch = Object.assign(node({}), {querySelector:() => ({}), getBoundingClientRect:() => ({bottom:0})});
  const controls = Object.fromEntries(['previous','next','toggle','number','elapsed','duration','seek','volume','mute']
    .map(key => ['[data-' + key + ']', node({})]));
  player.querySelector = key => ({...controls, audio, '.album-art':art, '[role="status"]':status, '[data-album-close]':close, '[data-album-playback]':modeButton,
    '[data-album-lyrics]':lyrics, '[data-album-cues]':cues})[key];
  const requests = [], released = [];
  vm.runInNewContext(source, {
    document:Object.assign(new EventTarget(), {getElementById:id => ({'album-player':player, 'album-playback-choices':modeMenu,
      'album-current-title':title})[id],
      querySelector:key => ({'.album':node({}), '.album-launch':launch, '.album-cover':cover, '.album-caption':caption})[key],
      querySelectorAll:() => buttons, createElement:() => node({}), body:node({})}),
    window:new EventTarget(),
    URL:{createObjectURL:blob => 'blob:' + blob, revokeObjectURL:url => released.push(url)},
    HTMLMediaElement:{HAVE_METADATA:1,HAVE_FUTURE_DATA:3}, AbortController, Math:Object.assign(Object.create(Math), {random}),
    fetch:(url, options) => new Promise((resolve, reject) => requests.push({url, options, resolve, reject}))
  });
  return {player, launch, cover, caption, art, close, audio, status, mode, title, lyrics, cueReserve, buttons, requests, released};
}

const mp3 = {status:200, headers:new Headers({'content-type':'audio/mpeg'}), blob:async () => 'complete-a'};

test('the sleeve and thumbnail follow shared artwork, natural advance, pause and close', () => {
  const {buttons, audio, cover, art, caption, close} = fixture();
  buttons[1].click();
  assert.equal(cover.src, 'hero.webp');
  assert.equal(art.src, 'a.webp');
  audio.finish();
  assert.equal(cover.src, 'c.webp');
  assert.equal(art.src, 'c.webp');
  assert.equal(caption.textContent, 'c');
  assert.equal(cover.alt, '');
  buttons[2].click();
  assert.equal(cover.src, 'c.webp');
  close.click();
  assert.equal(cover.src, 'hero.webp');
  assert.equal(cover.alt, 'Album');
  assert.equal(caption.textContent, '');
});

test('hero and dock share playback, manual skips wrap, and sliders control the audio', () => {
  const {launch, player, audio, title} = fixture();
  const control = key => player.querySelector('[data-' + key + ']');
  launch.click();
  assert.equal(title.textContent, 'a');
  control('toggle').click();
  assert.equal(audio.paused, true);
  launch.click();
  assert.equal(audio.paused, false);
  control('previous').click();
  assert.equal(title.textContent, 'c');
  control('next').click();
  assert.equal(title.textContent, 'a');
  control('seek').value = '12';
  control('seek').dispatchEvent(new Event('input'));
  assert.equal(audio.currentTime, 12);
  control('volume').value = '35';
  control('volume').dispatchEvent(new Event('input'));
  assert.equal(audio.volume, .35);
  control('mute').click();
  assert.equal(audio.muted, true);
});

test('album prefetch is bounded, prioritizes selected tracks, and never gates native playback', async () => {
  const {player, close, audio, buttons, requests, released} = fixture(() => .5, true, ['a','b','c','d','e']);
  assert.deepEqual(requests.map(r => r.url), ['a.mp3','b.mp3','c.mp3']);
  assert.equal(audio.src, '');
  assert.equal(audio.paused, true);
  buttons[4].click();
  assert.equal(audio.paused, false);
  assert.equal(audio.src, 'e.mp3', 'play before even its background fetch starts');
  assert.equal(requests.length, 3);
  requests[0].resolve(mp3);
  await new Promise(setImmediate);
  assert.deepEqual(requests.map(r => r.url), ['a.mp3','b.mp3','c.mp3','e.mp3']);
  audio.currentTime = 9;
  buttons[0].click();
  assert.equal(audio.src, 'blob:complete-a');
  assert.equal(audio.currentTime, 0, 'new cached song starts at zero');
  close.click();
  assert.equal(audio.src, '');
  assert.equal(player.hidden, true);
  requests[1].reject(Error('Network failure'));
  await new Promise(setImmediate);
  assert.deepEqual(requests.map(r => r.url), ['a.mp3','b.mp3','c.mp3','e.mp3','d.mp3']);
  requests[2].resolve(mp3);
  requests[3].resolve({...mp3, blob:async () => 'complete-e'});
  requests[4].resolve(mp3);
  await new Promise(setImmediate);
  buttons[4].click();
  assert.equal(audio.src, 'blob:complete-e', 'closing did not cancel album downloads');
  assert.deepEqual(released, []);
  assert.equal(requests.length, 5);
  buttons[1].click();
  assert.equal(audio.src, 'b.mp3', 'failed prefetch can still stream');
  assert.equal(requests.at(-1).url, 'b.mp3', 'selecting a failed prefetch retries it');
});

test('completion does not interrupt a healthy stream or paused track; resume reuses the full copy', async () => {
  const {audio, buttons, requests} = fixture();
  buttons[0].click();
  assert.equal(audio.src, 'a.mp3');
  audio.currentTime = 9;
  buttons[0].click();
  requests[0].resolve(mp3);
  await new Promise(setImmediate);
  assert.equal(audio.src, 'a.mp3');
  assert.equal(audio.paused, true);
  buttons[0].click();
  assert.equal(audio.src, 'blob:complete-a');
  audio.dispatchEvent(new Event('loadedmetadata'));
  assert.equal(audio.currentTime, 9);
  assert.equal(requests.length, 3);
});

test('an old native play rejection cannot override successful playback of the complete local copy', async () => {
  const {audio, status, buttons, requests} = fixture();
  let rejectNative;
  audio.play = function() {
    this.paused = false;
    if (this.src === 'a.mp3') return new Promise((_, reject) => { rejectNative = reject; });
    this.dispatchEvent(new Event('playing'));
    return Promise.resolve();
  };
  buttons[0].click();
  audio.currentTime = 7;
  audio.readyState = 2;
  requests[0].resolve(mp3);
  await new Promise(setImmediate);
  assert.equal(audio.src, 'blob:complete-a');
  audio.currentTime = 0;
  audio.dispatchEvent(new Event('loadedmetadata'));
  rejectNative(new DOMException('The previous source was replaced', 'AbortError'));
  await new Promise(setImmediate);
  assert.equal(audio.currentTime, 7);
  assert.equal(status.textContent, '');
  assert.equal(buttons[0].classList.playing, true);
});

test('a real failure from either active playback source is still shown', async () => {
  for (const failOnBlob of [false, true]) {
    const {audio, status, buttons, requests} = fixture();
    audio.play = function() {
      this.paused = false;
      const isBlob = this.src.startsWith('blob:');
      return isBlob === failOnBlob ? Promise.reject(Error('Could not decode')) : Promise.resolve();
    };
    buttons[0].click();
    if (failOnBlob) {
      audio.readyState = 2;
      requests[0].resolve(mp3);
    }
    await new Promise(setImmediate);
    assert.equal(status.textContent, 'Could not play');
    assert.equal(buttons[0].classList.playing, false);
  }
});

test('playback starts on a gesture, then advances only on natural end and wraps in order', () => {
  const {audio, buttons, requests, title, close} = fixture();
  audio.dispatchEvent(new Event('ended'));
  assert.equal(requests.length, 3);
  buttons[1].click();
  audio.dispatchEvent(new Event('ended'));
  assert.equal(title.textContent, 'b');
  audio.finish();
  assert.equal(title.textContent, 'c');
  audio.finish();
  assert.equal(title.textContent, 'a');
  assert.deepEqual(requests.map(r => r.url), ['a.mp3','b.mp3','c.mp3']);
  close.click();
  audio.finish();
  assert.equal(requests.length, 3);
});

test('shuffle excludes the current track, and a stale source must not advance', () => {
  const {audio, buttons, requests, mode, title} = fixture(() => .999);
  buttons[1].click();
  mode.value = 'shuffle';
  audio.currentSrc = 'a.mp3';
  audio.finish();
  assert.equal(title.textContent, 'b');
  assert.equal(requests.length, 3);
  audio.currentSrc = 'b.mp3';
  audio.finish();
  assert.equal(title.textContent, 'a');
  audio.finish();
  assert.equal(title.textContent, 'c');
  assert.deepEqual(requests.map(r => r.url), ['a.mp3','b.mp3','c.mp3']);
});

test('repeat-one restarts the selected stream while downloading, then reuses the full Blob', async () => {
  const {audio, buttons, requests, mode, title, released} = fixture();
  buttons[0].click();
  mode.value = 'repeat-one';
  audio.finish();
  assert.equal(title.textContent, 'a');
  assert.equal(audio.src, 'a.mp3');
  assert.equal(audio.currentTime, 0);
  assert.equal(requests.length, 3);
  requests[0].resolve(mp3);
  await new Promise(setImmediate);
  assert.equal(audio.src, 'a.mp3');
  audio.finish();
  assert.equal(audio.src, 'blob:complete-a');
  assert.equal(audio.currentTime, 0);
  audio.dispatchEvent(new Event('loadedmetadata'));
  assert.equal(audio.currentTime, 0, 'must not restore the preview EOF');
  audio.finish();
  assert.equal(audio.src, 'blob:complete-a');
  assert.equal(audio.currentTime, 0);
  assert.equal(requests.length, 3);
  assert.deepEqual(released, []);
  mode.value = 'sequential';
  audio.finish();
  assert.equal(title.textContent, 'b');
  assert.deepEqual(released, []);
  assert.deepEqual(requests.map(r => r.url), ['a.mp3','b.mp3','c.mp3']);
});

test('changing mode while paused or seeking does not play or fetch another track', () => {
  const {audio, buttons, requests, mode, title} = fixture();
  buttons[0].click();
  buttons[0].click();
  mode.value = 'shuffle';
  audio.currentTime = 21;
  audio.dispatchEvent(new Event('seeking'));
  audio.dispatchEvent(new Event('ended'));
  assert.equal(audio.paused, true);
  assert.equal(title.textContent, 'a');
  assert.equal(requests.length, 3);
  buttons[2].click();
  assert.equal(requests.length, 3);
  assert.equal(title.textContent, 'c');
});

const displayed = lyrics => (lyrics.children[0]?.children ?? []).map(({lang, textContent}) => [lang, textContent]);
function tick(audio, time, event = 'timeupdate') {
  audio.currentTime = time;
  audio.dispatchEvent(new Event(event));
}

test('lyrics follow the media clock, show only one cue, keep gaps, and only add Chinese on the Chinese page', () => {
  for (const translated of [true, false]) {
    const {audio, lyrics, buttons, requests, close} = fixture(() => .5, translated);
    assert.equal(requests.length, 3);
    buttons[0].click();
    assert.equal(requests.length, 3);
    assert.equal(lyrics.hidden, false);
    assert.deepEqual(displayed(lyrics), []);
    tick(audio, 1);
    assert.deepEqual(displayed(lyrics), [['en','TEST <first>'], ...(translated ? [['zh-Hans','测试甲']] : [])]);
    const activeLine = lyrics.children[0];
    tick(audio, 2);
    assert.equal(lyrics.children[0], activeLine, 'do not replay scrolling on every audio tick');
    tick(audio, 3);
    assert.deepEqual(displayed(lyrics), []);
    tick(audio, 5.2, 'seeking');
    assert.equal(displayed(lyrics)[0][1], 'TEST second');
    buttons[0].click();
    audio.dispatchEvent(new Event('pause'));
    assert.equal(displayed(lyrics)[0][1], 'TEST second');
    buttons[1].click();
    assert.equal(lyrics.hidden, true);
    assert.deepEqual(displayed(lyrics), []);
    close.click();
    assert.equal(lyrics.hidden, true);
  }
});

test('seeking through a full-MP3 source change holds the current cue and ignores stale media events', async () => {
  const {audio, lyrics, buttons, requests} = fixture();
  buttons[0].click();
  tick(audio, 2);
  requests[0].resolve(mp3);
  await new Promise(setImmediate);
  tick(audio, 6, 'seeking');
  assert.equal(audio.src, 'blob:complete-a');
  assert.equal(displayed(lyrics)[0][1], 'TEST second');
  audio.currentSrc = 'a.mp3'; // queued native event before currentSrc has adopted the Blob
  tick(audio, 0, 'loadedmetadata');
  assert.equal(audio.currentTime, 0, 'stale native metadata must not consume the saved seek');
  assert.equal(displayed(lyrics)[0][1], 'TEST second');
  audio.currentSrc = 'blob:complete-a';
  tick(audio, 0, 'loadedmetadata');
  assert.equal(audio.currentTime, 6, 'only metadata for the active Blob restores the saved seek');
  assert.equal(displayed(lyrics)[0][1], 'TEST second');
  buttons[2].click();
  assert.deepEqual(displayed(lyrics), []);
  audio.currentSrc = 'blob:complete-a';
  tick(audio, 8);
  assert.deepEqual(displayed(lyrics), []);
  audio.currentSrc = 'c.mp3';
  tick(audio, 1, 'loadedmetadata');
  assert.equal(displayed(lyrics)[0][1], 'TEST third track');
});

test('repeat restarts the lyric timeline and shuffle never retains a prior track line', () => {
  const {audio, lyrics, mode, buttons} = fixture(() => .9);
  buttons[0].click();
  tick(audio, 7);
  mode.value = 'repeat-one';
  audio.finish();
  assert.deepEqual(displayed(lyrics), []);
  tick(audio, 1.2);
  assert.equal(displayed(lyrics)[0][1], 'TEST <first>');
  mode.value = 'shuffle';
  audio.finish();
  assert.deepEqual(displayed(lyrics), []);
  tick(audio, 0.5);
  assert.equal(displayed(lyrics)[0][1], 'TEST third track');
});

test('published timelines are vocal-only, ordered, primary-source-specific and cannot outlive a track', () => {
  const id = 'sail-on-lone-sail', hash = 'a'.repeat(64);
  const line = {start:1,end:2,en:'TEST original',zh:'测试'};
  const example = {[id]:{audioSha256:hash,cues:[line]}};
  const audio = {[id]:'https://assets.lonelysail.app/ost/audio/v1/' + hash + '.mp3'};
  assert.deepEqual(ostCues(example, audio), {[id]:[line]});
  assert.deepEqual(ostCues(example, null), {});
  assert.deepEqual(ostCues(example, {[id]:audio[id].replace(hash,'b'.repeat(64))}), {});
  for (const invalid of [
    {'sail-on-lone-sail-instrumental':example[id]},
    {[id]:{audioSha256:hash,cues:[{...line, end:300}]}},
    {[id]:{audioSha256:hash,cues:[line,{...line,start:1.9,end:2.5}]}},
    {[id]:{audioSha256:hash,cues:[{...line,zh:''}]}},
  ]) assert.throws(() => ostCues(invalid, audio), /Invalid OST cue/);
});
