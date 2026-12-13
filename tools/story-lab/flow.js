import {storyRecord} from '../../src/story/facts.js';
import cues from './cues.json' with {type:'json'};

// Replay only the cursor. Never replay presentation or ledger effects.
export function seek(engine,id,answer) {
  let node=engine.next();
  while (node.id!==id) {
    if (node.id==='end') throw Error('Unreachable cue '+id);
    node=engine.next(node.choices ? node.choices.indexOf(answer ?? node.choices[0]) : undefined);
  }
  return node;
}

export function complete(story,node,status,content=cues) {
  const cue=content[node.id];
  if (cue.wait && !status[cue.wait]) return false;
  if (cue.fact) storyRecord.learn(story,cue.fact,'prologue:'+node.id);
  if (cue.claim) storyRecord.hear(story,cue.claim,'amos:'+node.id);
  return true;
}
