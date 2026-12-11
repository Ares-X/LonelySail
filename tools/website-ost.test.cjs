'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');
const vm = require('node:vm');

const source = fs.readFileSync(require.resolve('../website/ost-player.js'), 'utf8');

test('only the selected OST track downloads to EOF while native playback is free to pause', async () => {
  const node = dataset => Object.assign(new EventTarget(), {
    dataset, classList:{add(){}, remove(){}, toggle(){}}, setAttribute(){}, focus(){},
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
  assert.equal(requests.length, 0);
  buttons[0].click();
  assert.equal(audio.paused, false);
  assert.equal(audio.src, 'a.mp3');
  assert.deepEqual(requests.map(r => r.url), ['a.mp3']);
  audio.currentTime = 9;
  buttons[0].click();
  assert.equal(audio.paused, true);
  assert.equal(requests[0].signal.aborted, false);
  requests[0].resolve({status:200, headers:new Headers({'content-type':'audio/mpeg'}), blob:async () => 'complete-a'});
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
