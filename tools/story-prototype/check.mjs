import { content } from './catalog.mjs';
import { initialStory, setPrologue, recordClue, deriveProgress, finishHomecoming } from './progress.mjs';

export function runChecks() {
  const tests = [];
  const test = (name, f) => { f(); tests.push(name); };
  const assert = (ok, message = 'assertion failed') => { if (!ok) throw new Error(message); };
  const fresh = () => setPrologue(initialStory(), 'skipped');
  const add = (state, id, source) => recordClue(state, id, source, 'fixture:' + id + ':' + source);
  test('catalog contains 82 unique design IDs with complete actions', () => {
    assert(content.length === 82);
    assert(new Set(content.map(x => x.id)).size === content.length);
    assert(content.every(x => x.title && x.action && x.status === 'design'));
    assert(content.filter(x => x.kind === 'sideStory').length === 44);
    assert(content.filter(x => x.kind === 'uncanny').length === 8);
    assert(content.filter(x => x.kind === 'regionalProject').length === 8);
    assert(content.filter(x => x.kind === 'relationship').length === 6);
    assert(content.filter(x => x.kind === 'investigation').length === 6);
    assert(content.filter(x => x.kind === 'expedition').length === 10);
    assert(content.filter(x => x.kind === 'regionalProject').every(x => x.stages.length >= 3 && x.stages.length <= 5 && x.region));
    assert(content.filter(x => ['relationship', 'investigation'].includes(x.kind)).every(x => x.stages.length >= 3));
  });
  test('prologue completion and skip are idempotent', () => {
    const s = initialStory();
    assert(deriveProgress(s).goals[0].id === 'prologue');
    const a = setPrologue(s, 'arrived');
    assert(a.prologue === 'arrived' && deriveProgress(a).complete.prologue);
    assert(setPrologue(a, 'skipped') === a);
  });
  test('preview actions cannot change formal progress', () => {
    const s = initialStory();
    assert(setPrologue(s, 'arrived', 'preview') === s);
    assert(recordClue(s, 'pine_log', 'discovery', 'preview:one', 'preview') === s);
    assert(finishHomecoming(s, 'preview') === s);
  });
  test('repeated facts do not mutate state; provenance can supplement', () => {
    const s = fresh();
    const a = add(s, 'pine_log', 'archive');
    assert(add(a, 'pine_log', 'archive') === a);
    const b = add(a, 'pine_log', 'discovery');
    assert(Object.keys(b.clues.pine_log).length === 2);
    assert(!Object.hasOwn(s.clues, 'pine_log'));
  });
  test('unknown clue, disallowed source and missing ref rejected', () => {
    for (const [id,source,ref] of [['unknown','archive','x'],['pine_log','catch','x'],['pine_log','archive','']]) {
      let rejected = false;
      try { recordClue(fresh(), id, source, ref); } catch { rejected = true; }
      assert(rejected);
    }
  });
  test('east only unlocks north without west or horror', () => {
    let s = add(fresh(), 'east_register', 'discovery');
    assert(!deriveProgress(s).northRoute);
    assert(deriveProgress(s).goals[0].id === 'chart');
    s = add(s, 'mail_dates', 'archive');
    const p = deriveProgress(s);
    assert(p.northRoute && !p.complete.west && p.goals[0].id === 'polar');
  });
  test('west archive path works with no east, mail delivery, or supernatural encounter', () => {
    let s = add(fresh(), 'west_sextant', 'archive');
    s = add(s, 'harbour_archive', 'archive');
    assert(deriveProgress(s).northRoute && !deriveProgress(s).complete.east);
    s = add(s, 'final_journal', 'archive');
    assert(deriveProgress(s).finalJournal);
    assert(deriveProgress(s).goals[0].id === 'homecoming');
    const done = finishHomecoming(s);
    assert(deriveProgress(done).complete.homecoming);
    assert(finishHomecoming(done) === done);
  });
  test('early polar evidence is recognized later; early homecoming cannot finalize', () => {
    let s = add(fresh(), 'final_journal', 'discovery');
    assert(!deriveProgress(s).finalJournal);
    assert(finishHomecoming(s) === s);
    s = add(s, 'east_register', 'archive');
    s = add(s, 'harbour_archive', 'archive');
    assert(deriveProgress(s).finalJournal);
  });
  test('JSON save round trip preserves independent facts and completion', () => {
    let s = add(fresh(), 'west_sextant', 'salvage');
    s = add(s, 'harbour_archive', 'archive');
    s = add(s, 'final_journal', 'discovery');
    s = finishHomecoming(s);
    const restored = JSON.parse(JSON.stringify(s));
    assert(JSON.stringify(deriveProgress(restored)) === JSON.stringify(deriveProgress(s)));
    assert(deriveProgress(restored).complete.homecoming);
  });
  test('coastal activity can be fishing or observation, not mandatory freight', () => {
    for (const source of ['catch','observation','return','delivery']) {
      let s = add(fresh(), 'keeper_letter', 'dialogue');
      s = add(s, 'coastal_activity', source);
      assert(deriveProgress(s).complete.coast);
    }
  });
  test('goals bounded, no automatic tracking, no currency or inventory fields', () => {
    const s = fresh();
    assert(deriveProgress(s).goals.length <= 3);
    assert(!Object.hasOwn(s,'coins') && !Object.hasOwn(s,'inventory') && !Object.hasOwn(s,'tracked'));
  });
  return tests;
}

const tests = runChecks();
console.log(tests.map(name => 'PASS ' + name).join('\n'));
console.log(tests.length + ' checks passed');
