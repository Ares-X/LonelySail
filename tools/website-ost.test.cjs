'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');
const vm = require('node:vm');

const source = fs.readFileSync(require.resolve('../website/ost-player.js'), 'utf8');

function fixture() {
  const node = dataset => Object.assign(new EventTarget(), {
    dataset, classList:{add(){}, remove(){}, toggle(_, playing){this.playing = playing;}}, setAttribute(){}, focus(){},
    click(){this.dispatchEvent(new Event('click'));}
  });
  const buttons = ['a', 'b'].map(id => node({trackAudio:id + '.mp3', trackName:id}));
  const player = node({error:'Could not play'}), close = node({}), title = {}, status = {};
  const audio = Object.assign(node({}), {
    paused:true, currentTime:0,
    play(){this.paused = false; return Promise.resolve();},
    pause(){this.paused = true;},
    load(){},
    removeAttribute(){this.src = '';}
  });
  player.querySelector = key => ({audio, '[role="status"]':status, button:close})[key];
  const requests = [], released = [];
  vm.runInNewContext(source, {
    document:{getElementById:id => id === 'album-player' ? player : title,
      querySelectorAll:() => buttons, body:node({})},
    URL:{createObjectURL:blob => 'blob:' + blob, revokeObjectURL:url => released.push(url)},
    HTMLMediaElement:{HAVE_FUTURE_DATA:3}, AbortController,
    fetch:(url, {signal}) => new Promise(resolve => requests.push({url, signal, resolve}))
  });
  return {player, close, audio, status, buttons, requests, released};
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
