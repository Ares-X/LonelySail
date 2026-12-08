// Executable reference for #322, not wired into the game or Ledger.
// Only the owning game feature may submit a verified fact. This module never
// grants coins, changes weather, creates cargo, or advances a game clock.
export const clues = Object.freeze({
  keeper_letter: ['dialogue', 'archive'],
  coastal_activity: ['delivery', 'catch', 'return', 'observation'],
  pine_log: ['discovery', 'archive'],
  mail_dates: ['delivery', 'archive'],
  migration: ['observation', 'archive'],
  east_register: ['discovery', 'archive'],
  west_sextant: ['salvage', 'archive'],
  harbour_archive: ['archive'],
  final_journal: ['discovery', 'archive']
});

export function initialStory() {
  return { prologue: 'unseen', clues: {}, homecoming: false };
}

export function setPrologue(story, result, mode = 'voyage') {
  if (!['arrived', 'skipped'].includes(result)) throw new Error('Invalid prologue result');
  if (mode !== 'voyage' || story.prologue !== 'unseen') return story;
  return { ...story, prologue: result };
}

// evidenceRef refers to an existing owner-record ID, not an invented reward.
// Keep at most one reference per source type per clue. A later physical find
// can supplement an archive copy, but repeating the same fact is a no-op.
export function recordClue(story, id, source, evidenceRef, mode = 'voyage') {
  if (mode !== 'voyage') return story;
  if (!Object.hasOwn(clues, id) || !clues[id].includes(source))
    throw new Error('Invalid clue/source: ' + id + '/' + source);
  if (typeof evidenceRef !== 'string' || !evidenceRef.trim())
    throw new Error('Missing evidence reference');
  const previous = story.clues[id] || {};
  if (Object.hasOwn(previous, source)) return story;
  return { ...story, clues: { ...story.clues, [id]: { ...previous, [source]: evidenceRef } } };
}

export function deriveProgress(story) {
  const has = id => Object.hasOwn(story.clues, id) && Object.keys(story.clues[id]).length > 0;
  // Neither branch is mandatory. Early discoveries retain their provenance.
  // An old mail stamp or a harbour archive corroborates either branch.
  const northRoute = (has('east_register') || has('west_sextant')) &&
    (has('mail_dates') || has('harbour_archive'));
  const finalJournal = northRoute && has('final_journal');
  const complete = {
    prologue: story.prologue !== 'unseen',
    coast: has('keeper_letter') && has('coastal_activity'),
    pine: has('pine_log'),
    mail: has('mail_dates'),
    stars: has('migration'),
    east: has('east_register'),
    west: has('west_sextant'),
    chart: northRoute,
    polar: finalJournal,
    homecoming: finalJournal && story.homecoming
  };
  // Suggestions are not locks; even a fresh player can visit any legal water.
  // Keep the immediate choices small; UI may track zero or one of them.
  const goals = [];
  const add = (id, title, reason) => goals.push({ id, title, reason });
  if (!complete.prologue) add('prologue', '雨中的灯塔', '开始或跳过序章');
  if (complete.prologue && !complete.coast && !northRoute)
    add('coast', '靠海而生', '阅读守望人的信，选择一种真实近岸活动');
  if (complete.prologue && !complete.pine && !northRoute)
    add('pine', '岛上的一夜', '风剪松岛安全锚地或港口抄本');
  if (complete.prologue && !complete.mail && !northRoute)
    add('mail', '云镜海的邮差', '正式邮班或港口旧信记录');
  if ((complete.mail || complete.pine || complete.stars) && !northRoute) {
    if (!complete.stars) add('stars', '潮声里的星光', '观测迁徙或查学者资料');
    if (!complete.east) add('east', '鲸群经过的地方', '东线证据或可达邮站旧档');
    if (!complete.west) add('west', '风暴海峡', '西线外围调查或旧救援记录');
  }
  if (!northRoute && (complete.east || complete.west))
    goals.unshift({ id: 'chart', title: '海图之外', reason: '通过普通旧档或旧信交叉印证' });
  if (northRoute && !finalJournal)
    goals.unshift({ id: 'polar', title: '世界尽头的冰川', reason: '北冕观测站手记或安全档案替代' });
  if (finalJournal && !complete.homecoming)
    goals.unshift({ id: 'homecoming', title: '归帆', reason: '返航后选择点灯、留言或写下归航记录' });
  return { complete, northRoute, finalJournal, goals: goals.slice(0, 3) };
}

export function finishHomecoming(story, mode = 'voyage') {
  if (mode !== 'voyage' || story.homecoming || !deriveProgress(story).finalJournal) return story;
  return { ...story, homecoming: true };
}
