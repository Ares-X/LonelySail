import {score} from './film/score.js';
// What story content may ask the game to do, written as Ink tags: `# name: arg arg`, and
// what each argument must be. The build checks every tag against this table; the module
// that owns the effect carries it out. Ledger commands are committed together with the
// facts of the stretch that gave them. Add a command only when content being written needs it.

// Offset, duration in seconds and channel count in the story foley bank.
export const storyFoley={
  amosMatch:[.12,1.17,1], brothPour:[1.41,1.26,1],
  bowlSet:[2.79,.68,1], stirFire:[3.59,1.49,1],
  woodStep:[5.2,.34,1], caneTap:[5.66,.2,1],
  ledgerOpen:[5.98,.87,1], penScratch:[6.97,1.8,1]
};

export const storyCommands={
  // `# reward: coins 20 met_zhou` pays 20 silver the first time the captain learns met_zhou,
  // in the same transaction. The fact is the receipt: replaying the passage pays nothing.
  reward:['coins','amount','fact'],
  // `# speaker: amos averted` sets the speaker and expression until the next speaker tag.
  // `# speaker: amos` starts calm; `# speaker: -` returns to narration.
  speaker:['person','expression?'],
  // Staging, put back when the passage ends (src/story/cutscene.js):
  camera:['view'],      // follow, vista or deck
  clock:['hour'],       // run the clock to this hour and hold it there
  weather:['preset'],   // a weather preset by name (src/world/weather-presets.js)
  helm:['helm'],        // take: the boat holds its heading and the player's orders wait; return: hand back
  sound:['sound'],
  action:['action'],
  picture:['picture'],  // show pictures/<file>.png in the dialogue; - takes it down
  // `# wait: arrive lighthouse_rock` hides the dialogue until that event, then shows the line.
  // `-` in place of the subject takes any.
  wait:['event','subject']
};

// The words some arguments are chosen from.
export const storyWords={
  view:['follow','vista','deck'], helm:['take','return'], sound:['thunder',...Object.keys(storyFoley)],
  action:Object.keys(score),
  expression:['calm','averted','weary']
};

// Knot tags that place a passage in the trigger table (`# on: arrive test_buoy`,
// `# when: some_function`, `# priority: 2`). The build reads them; the runner skips them.
export const triggerTags=['on','when','priority'];

export function readTag(tag) {
  const match=/^\s*([a-z_]+)\s*:\s*(.*?)\s*$/.exec(tag);
  if (!match || triggerTags.includes(match[1])) return null;
  return {name:match[1], args:match[2] ? match[2].split(/\s+/) : []};
}
