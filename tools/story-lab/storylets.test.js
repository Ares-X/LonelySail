import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createStorylets} from './storylets.js';

const arrival='black hand sail call approach line tie aboard inside lantern soup towel lift still fire from'.split(' ');
const morning='window cape ribs bed fade log fog captain three six eight dark page wrong bailed shaw hattie ruth message release depart title end'.split(' ');

test('Storylet prologue emits each cue and rejoins after either outcome',()=>{
  for (const [index,replyCue] of ['nothing','light'].entries()) {
    const story=createStorylets();
    for (const id of arrival) assert.deepEqual(story.next(),{id});
    const answer={id:'answer',choices:['memory','follow']};
    assert.deepEqual(story.next(),answer);
    assert.deepEqual(story.next(),answer);
    assert.deepEqual(story.next(index),{id:replyCue});
    for (const id of morning) assert.deepEqual(story.next(),{id});
    assert.equal(story.next(),null);
  }
});
