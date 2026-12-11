'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');
const vm = require('node:vm');

const source = fs.readFileSync(require.resolve('../website/ost-player.js'), 'utf8');

function fixture(random = () => .5) {
  const node = dataset => Object.assign(new EventTarget(), {
    dataset, classList:{add(){}, remove(){}, toggle(_, playing){this.playing = playing;}}, setAttribute(){}, focus(){},
    click(){this.dispatchEvent(new Event('click'));}
  });
  const buttons = ['a', 'b', 'c'].map(id => node({trackAudio:id + '.mp3', trackName:id}));
  const player = node({error:'Could not play'}), close = node({}), title = {}, status = {}, mode = {value:'sequential'};
  const audio = Object.assign(node({}), {
    paused:true, ended:false, readyState:3, currentTime:0,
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
  player.querySelector = key => ({audio, '[role="status"]':status, '[data-album-close]':close, '[data-album-playback]':mode})[key];
  const requests = [], released = [];
  vm.runInNewContext(source, {
    document:{getElementById:id => id === 'album-player' ? player : title,
      querySelectorAll:() => buttons, body:node({})},
    URL:{createObjectURL:blob => 'blob:' + blob, revokeObjectURL:url => released.push(url)},
    HTMLMediaElement:{HAVE_FUTURE_DATA:3}, AbortController, Math:{floor:Math.floor,random},
    fetch:(url, {signal}) => new Promise(resolve => requests.push({url, signal, resolve}))
  });
  return {player, close, audio, status, mode, title, buttons, requests, released};
}

const mp3 = {status:200, headers:new Headers({'content-type':'audio/mpeg'}), blob:async () => 'complete-a'};

test('only the selected OST track downloads to EOF while native playback is free to pause', async () => {
  const {player, close, audio, buttons, requests, released} = fixture();
  assert.equal(requests.length, 0);
  buttons[0].click();
  assert.equal(audio.paused, false);
  assert.equal(audio.src, 'a.mp3');
  assert.deepEqual(requests.map(r => r.url), ['a.mp3']);
  audio.currentTime = 9;
  buttons[0].click();
  assert.equal(audio.paused, true);
  assert.equal(requests[0].signal.aborted, false);
  requests[0].resolve(mp3);
  await new Promise(setImmediate);
  assert.equal(audio.src, 'a.mp3', 'background completion does not restart paused playback');
  buttons[0].click();
  assert.equal(requests.length, 1);
  assert.equal(audio.src, 'blob:complete-a');
  audio.currentTime = 0;
  audio.dispatchEvent(new Event('loadedmetadata'));
  assert.equal(audio.currentTime, 9);
  buttons[1].click();
  assert.deepEqual(requests.map(r => r.url), ['a.mp3', 'b.mp3']);
  assert.deepEqual(released, ['blob:complete-a']);
  close.click();
  assert.equal(requests[1].signal.aborted, true);
  assert.equal(audio.src, '');
  assert.equal(player.hidden, true);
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
  assert.equal(requests.length, 0);
  buttons[1].click();
  audio.dispatchEvent(new Event('ended'));
  assert.equal(title.textContent, 'b');
  audio.finish();
  assert.equal(title.textContent, 'c');
  assert.equal(requests[0].signal.aborted, true);
  audio.finish();
  assert.equal(title.textContent, 'a');
  assert.deepEqual(requests.map(r => r.url), ['b.mp3','c.mp3','a.mp3']);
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
  assert.equal(requests.length, 1);
  audio.currentSrc = 'b.mp3';
  audio.finish();
  assert.equal(title.textContent, 'a');
  audio.finish();
  assert.equal(title.textContent, 'c');
  assert.deepEqual(requests.map(r => r.url), ['b.mp3','a.mp3','c.mp3']);
});

test('repeat-one restarts the selected stream while downloading, then reuses the full Blob', async () => {
  const {audio, buttons, requests, mode, title, released} = fixture();
  buttons[0].click();
  mode.value = 'repeat-one';
  audio.finish();
  assert.equal(title.textContent, 'a');
  assert.equal(audio.src, 'a.mp3');
  assert.equal(audio.currentTime, 0);
  assert.equal(requests.length, 1);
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
  assert.equal(requests.length, 1);
  assert.deepEqual(released, []);
  mode.value = 'sequential';
  audio.finish();
  assert.equal(title.textContent, 'b');
  assert.deepEqual(released, ['blob:complete-a']);
  assert.deepEqual(requests.map(r => r.url), ['a.mp3', 'b.mp3']);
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
  assert.equal(requests.length, 1);
  buttons[2].click();
  assert.equal(requests[0].signal.aborted, true);
  assert.equal(title.textContent, 'c');
});
