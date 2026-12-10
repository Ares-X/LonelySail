import { Treasury } from '../harbour/treasury.js';

// What story content may ask the game to do, written as Ink tags: `# name: arg arg`.
// Each command belongs to the module that carries it out. Ledger commands are committed
// together with the facts of the stretch that gave them; the rest are staged by the
// dialogue and the cutscene. Add a command only when content being written needs it.
export const storyCommands={
  // `# reward: coins 20 met_zhou` pays 20 silver the first time the captain learns met_zhou,
  // in the same transaction. The fact is the receipt: replaying the passage pays nothing.
  reward:{args:['coins','amount','fact'], pay(draft,amount,label) { Treasury.post(draft,amount,'剧情 · '+label); }}
};

// Knot tags that place a passage in the trigger table (`# on: arrive test_buoy`,
// `# when: some_function`, `# priority: 2`). The build reads them; the runner skips them.
export const triggerTags=['on','when','priority'];

export function readTag(tag) {
  const match=/^\s*([a-z_]+)\s*:\s*(.*?)\s*$/.exec(tag);
  if (!match || triggerTags.includes(match[1])) return null;
  return {name:match[1], args:match[2] ? match[2].split(/\s+/) : []};
}
