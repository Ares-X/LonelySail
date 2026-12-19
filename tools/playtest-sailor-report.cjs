'use strict';

// #1065: Interpret private browser observations; never drive the game or infer success from silence.
// Minute samples are logical play time, not wall time. Dense 0..180 and observed [] are distinct from unknown/null.
const {portPaymentEvidence} = require('./playtest-sailor-port-receipts.cjs');
const MEMORY_GROWTH_LIMIT = .2;
const PERSONALITIES = ['fisher', 'trader', 'wanderer', 'explorer'];
const EXEMPT = new Set(['fishing', 'overnight', 'waiting-cargo']);
const INCIDENT = new Set(['shipwreck', 'overboard', 'grounded']);
const id = x => typeof x === 'string' && x.length > 0;
const nonnegative = x => Number.isFinite(x) && x >= 0;
const number = x => Number.isFinite(x) ? x : null;
const check = (condition, known = true) => !known ? 'unverified' : condition ? 'pass' : 'fail';
const ceilHour = m => Math.max(1, Math.ceil(m / 60));
const keyOf = (run, kind, m, subject = '') => [run.personality, run.seed, kind, m, subject].join(':');

function logAttempt(episode, minute, run, append) {
  if (episode.count < 3) return;
  const {action, startMinute, endMinute, count, reason} = episode;
  append('repeated-failure', startMinute, endMinute, {key:keyOf(run,'repeated-failure',startMinute,action),
    action, count, reason, unresolved:minute === null});
}

function analyzeRun(run) {
  const {personality, seed, samples, targetMinutes = 180, completed, terminal} = run;
  if (!PERSONALITIES.includes(personality) || !Number.isInteger(seed) || !Array.isArray(samples) ||
    !Number.isInteger(targetMinutes) || targetMinutes < 1) throw Error('Invalid sailor run identity or samples');
  let prior = -1;
  for (const m of samples) {
    if (!Number.isInteger(m?.minute) || m.minute > targetMinutes || m.minute <= prior)
      throw Error('Minute samples must be unique, increasing and in range');
    prior = m.minute;
  }
  const dense = samples.length === targetMinutes + 1;
  const full = dense && completed === true && samples.at(-1)?.minute === targetMinutes;
  const hours = Array.from({length:Math.ceil(targetMinutes / 60)}, (_,i)=>({
    hour:i+1, endMinute:Math.min((i+1)*60,targetMinutes), money:null, wanted:null, bought:[], novelKinds:[], observedEventMinutes:0, albumSaved:0, newChoices:[], fish:0, deliveries:0
  }));
  const flags = [], incidents = [], faults = [], seenEvents = new Set(), seenNovelty = new Set(), seenChoices = new Set();
  const attempted = new Map(), warnings = new Map(), savedPhotoIds = new Set();
  const append = (kind, startMinute, endMinute, details = {}) => {
    const flag = {key:keyOf(run,kind,startMinute), kind, startMinute, endMinute, duration:endMinute-startMinute, ...details};
    flags.push(flag);
    return flag;
  };
  const at = new Map(samples.map(s=>[s.minute,s]));
  const presence = samples.filter(s=>id(s.place) && id(s.activity) && Number.isFinite(s.speedMps) && nonnegative(s.money)).length;
  let stuck, dull, noNoveltySince, frame, unknownEvents = 0, visibleErrors = 0, framesObserved = 0;
  let eventsObserved = 0, choicesObserved = 0, targetsObserved = 0;
  const terminateStuck = (cutoff, ending) => {
    if (!stuck) return;
    append('stuck',stuck.startMinute,stuck.endMinute,{...stuck, unresolved:ending && stuck.endMinute === cutoff});
    stuck = null;
  };
  const terminateDull = (cutoff, ending) => {
    if (dull) append('bored',dull.startMinute,dull.endMinute,{place:at.get(dull.startMinute)?.place ?? null,unresolved:ending && dull.endMinute === cutoff});
    dull = null;
  };
  const terminateFrame = (cutoff, ending) => {
    if (frame !== undefined) append('stalled-frame',frame,cutoff,{unresolved:ending});
    frame = undefined;
  };
  const consumeEvents = (items,n,place,hour,partial=false) => {
    let newActivity = false;
    if (Array.isArray(items)) {
      for (const e of items) {
        if (!id(e?.kind)) {unknownEvents++; continue;}
        // A verified album save is activity evidence, not another scored discovery.
        if (e.kind === 'photo' && e.source === 'in-game-shutter' && id(e.id) && !savedPhotoIds.has(e.id)) {
          savedPhotoIds.add(e.id);
          if (hour) hour.albumSaved++;
        }
        const isAttempt = e.kind === 'attempt-failed' || e.kind === 'attempt-succeeded';
        const occurrence = isAttempt ? e.attemptId :
          id(e.id) ? e.id : nonnegative(e.atSeconds) ? String(e.atSeconds) : null;
        const eventKey = occurrence && [isAttempt?'attempt':e.kind,isAttempt?e.action:'',occurrence].join(':');
        if (isAttempt && (!id(e.action) || !id(e.attemptId)) ||
          (INCIDENT.has(e.kind) || ['fish-caught','delivery-completed','purchase','warning','novelty'].includes(e.kind)) && !eventKey) {
          unknownEvents++;
          if (!INCIDENT.has(e.kind)) continue;
        }
        if (eventKey && seenEvents.has(eventKey)) continue;
        if (eventKey) seenEvents.add(eventKey);
        if (e.kind === 'novelty') {
          if (!id(e.id)) {unknownEvents++; continue;}
          if (!seenNovelty.has(e.id)) {seenNovelty.add(e.id);if (hour) hour.novelKinds.push(e.id);newActivity = true;}
        } else if (e.kind === 'fish-caught') {
          if (hour) hour.fish++;
        } else if (e.kind === 'delivery-completed') {
          if (hour) hour.deliveries++;
        } else if (e.kind === 'purchase') {
          if (hour) hour.bought.push({minute:n,item:e.item ?? null,amount:number(e.amount),...(partial?{partial}: {})});
        } else if (e.kind === 'warning') {
          if (id(e.id) && (e.visible === true || e.playerVisible === true) && id(e.message || e.reason))
            warnings.set(e.id,{minute:n,atSeconds:number(e.atSeconds),text:e.message || e.reason});
        } else if (INCIDENT.has(e.kind)) {
          const atSeconds = number(e.atSeconds), when = warnings.get(e.warningId);
          const earlier = when && (atSeconds !== null && when.atSeconds !== null ? when.atSeconds < atSeconds : when.minute < n);
          const hud=e.priorHudNotice;
          const priorHudNotice=e.kind==='shipwreck'&&hud?.source==='visible-voyage-danger'&&
            typeof hud.text==='string'&&hud.text.trim()&&nonnegative(hud.atSeconds)&&atSeconds!==null&&hud.atSeconds<atSeconds
            ? {source:hud.source,atSeconds:hud.atSeconds,text:hud.text} : null;
          incidents.push({kind:e.kind, minute:n, atSeconds, place, reason:id(e.reason)?e.reason:null,
            warning:earlier ? when : null,...(priorHudNotice?{priorHudNotice}:{}),...(partial?{partial}: {})});
        } else if (isAttempt) {
          const current = attempted.get(e.action);
          if (e.kind === 'attempt-succeeded') {
            if (current) logAttempt(current,n,run,append);
            attempted.delete(e.action);
          } else {
            const s = current ?? {action:e.action,startMinute:n,count:0};
            s.count++; s.endMinute = n; s.reason = id(e.reason)?e.reason:s.reason ?? null;
            attempted.set(e.action,s);
          }
        }
      }
    } else {
      for (const item of attempted.values()) logAttempt(item,n,run,append);
      attempted.clear();
    }
    return newActivity;
  };
  for (let i=0; i<samples.length; i++) {
    const m = samples[i], n = m.minute, hour = hours[ceilHour(n)-1];
    const gap = i>0 && samples[i-1].minute !== n-1;
    if (gap) {
      const end = samples[i-1].minute;
      terminateStuck(end,false); terminateDull(end,false); terminateFrame(end,false);
      for (const item of attempted.values()) logAttempt(item,end,run,append);
      attempted.clear(); noNoveltySince = undefined;
    }
    if (m.targetId === null && m.targetDistanceM === null ||
      id(m.targetId) && nonnegative(m.targetDistanceM)) targetsObserved++;
    if (n === hour.endMinute) {
      hour.money = number(m.money);
      hour.wanted = Array.isArray(m.wanted) ? m.wanted.filter(id) : null;
    }
    if (Array.isArray(m.pageErrors)) {
      visibleErrors++;
      for (const error of m.pageErrors) faults.push({minute:n, place:m.place ?? null,error:String(error)});
    }
    // The opening snapshot doesn't measure elapsed play; a real fault on it still counts below.
    if (n > 0 && at.has(n-1) && typeof m.frameStalled === 'boolean') framesObserved++;
    if (m.frameStalled === true) frame ??= n;
    else terminateFrame(n-1,false);
    let newActivity = false;
    if (Array.isArray(m.eligibleChoices)) {
      choicesObserved++;
      for (const choice of m.eligibleChoices) {
        if (!id(choice) || seenChoices.has(choice)) continue;
        seenChoices.add(choice);
        if (n > 0) {hour.newChoices.push(choice); newActivity = true;}
      }
    }
    const known = Array.isArray(m.events), unknownBefore = unknownEvents;
    if (known) eventsObserved++;
    if (consumeEvents(m.events,n,m.place ?? null,hour)) newActivity = true;
    // Keep proven IDs from a partially readable minute, without treating it as fully observed.
    if (known && n > 0 && at.has(n-1) && unknownEvents === unknownBefore) hour.observedEventMinutes++;
    if (!known || !Array.isArray(m.eligibleChoices)) {
      terminateDull(n-1,false); noNoveltySince = undefined;
    } else if (newActivity) {
      terminateDull(n-1,false); noNoveltySince = n;
    } else {
      noNoveltySince ??= n;
      if (n-noNoveltySince >= 5) dull = {startMinute:noNoveltySince,endMinute:n};
    }
    const window = [at.get(n-3),at.get(n-2),at.get(n-1),m];
    const stable = id(m.targetId) && window.every(s=>s?.targetId === m.targetId && id(s.activity) &&
      !EXEMPT.has(s.activity) && nonnegative(s.targetDistanceM) && s.targetDistanceM > 25);
    const gain = stable ? window[0].targetDistanceM - Math.min(...window.map(s=>s.targetDistanceM)) : null;
    if (stable && gain < 25) {
      if (stuck && stuck.targetId !== m.targetId) terminateStuck(n-1,false);
      stuck ??= {startMinute:n-3,targetId:m.targetId,place:m.place ?? null,closestInWindowM:gain};
      stuck.endMinute = n; stuck.endDistanceM = m.targetDistanceM;
    } else terminateStuck(n-1,false);
  }
  const last = samples.at(-1)?.minute ?? -1;
  // The collector drains the unfinished interval only here. Its labels do not add an observed minute,
  // make the coverage dense, extend a frame/stall window or turn an incomplete run into a complete one.
  const tailMinute = Math.max(1,last+1);
  const tailEvents = terminal?.events, tailErrors = terminal?.pageErrors;
  if (Array.isArray(tailEvents)) consumeEvents(tailEvents,tailMinute,terminal.place ?? null,
    tailMinute <= targetMinutes ? hours[ceilHour(tailMinute)-1] : null,true);
  if (Array.isArray(tailErrors)) for (const error of tailErrors) faults.push({minute:tailMinute,partial:true,
    atSeconds:number(terminal.atSeconds),place:terminal.place ?? null,error:String(error)});
  terminateStuck(last,true); terminateDull(last,true); terminateFrame(last,true);
  for (const item of attempted.values()) logAttempt(item,null,run,append);
  const stranded = (terminal === 'stuck' || terminal?.kind === 'stuck');
  const possibleStuck = flags.some(f=>f.kind === 'stuck' && f.unresolved);
  const heap = [60,120,180].map(minute=>number(at.get(minute)?.heapBytes));
  const memory = {hourEndBytes:heap, growth:heap[0] > 0 && heap[2] > 0 ? (heap[2]-heap[0])/heap[0] : null,
    climbedAtAllThreeHours:heap.every(x=>x>0) ? heap[0]<heap[1] && heap[1]<heap[2] : null};
  const duration = samples.reduce((count,s)=>count+(at.has(s.minute-1)?1:0),0);
  const observed = {samples:samples.length,dense,full,presence,events:eventsObserved,choices:choicesObserved,
    pageErrors:visibleErrors,frame:framesObserved,targets:targetsObserved,unknownEvents,activeMinutes:duration};
  return {personality,seed,targetMinutes,terminal:terminal ?? null,observed,memory,hours,
    flags:flags.sort((a,b)=>a.startMinute-b.startMinute),incidents,faults,permanentStuck:stranded,possibleStuck};
}

function hasVerifiedTraderShortfall(run,log) {
  if (run.personality!=='trader' || log.targetMinutes!==180 || !run.observed.full ||
      run.observed.events!==run.observed.samples || run.observed.unknownEvents) return false;
  // The collector drains the terminal queue at the same snapshot as the final minute.
  const {terminal}=log, last=log.samples.at(-1);
  if (terminal?.kind!=='completed' || !Array.isArray(terminal.events) || !nonnegative(last.simSeconds) ||
      last.simSeconds+1e-6<180*60 || terminal.atSeconds!==last.simSeconds ||
      !id(last.place) || terminal.place!==last.place) return false;
  const unverifiedDelivery=e=>e?.kind==='attempt-unverified' && (e.action==='deliver' || !id(e.action));
  const uncertainHours=new Set();
  for (const {minute,events} of log.samples) for (const e of events) if (unverifiedDelivery(e)) {
    uncertainHours.add(ceilHour(minute));
    if (nonnegative(e.atSeconds)) uncertainHours.add(ceilHour(e.atSeconds/60));
  }
  // Do not add a tail receipt to the stock score, but it can invalidate a shortfall.
  for (const e of terminal.events) if (e?.kind==='delivery-completed' || unverifiedDelivery(e)) {
    if (!nonnegative(e.atSeconds) || e.atSeconds>terminal.atSeconds) return false;
    uncertainHours.add(ceilHour(e.atSeconds/60));
  }
  return run.hours.some(h=>h.deliveries<2 && !uncertainHours.has(h.hour));
}

function analyzeRound(logs, reviews = []) {
  const runs=logs.map(analyzeRun);
  const distinct=new Set(runs.map(r=>[r.personality,r.seed].join(':')));
  if (distinct.size!==runs.length) throw Error('Duplicate sailor personality/seed');
  const each=Object.fromEntries(PERSONALITIES.map(p=>[p,runs.filter(r=>r.personality===p)]));
  const matrix=runs.length===12 && Object.values(each).every(x=>x.length===3);
  const full=matrix && runs.every(r=>r.observed.full && r.targetMinutes===180);
  const has = k=>full && runs.every(r=>r.observed[k]===r.observed.samples);
  const events=has('events') && runs.every(r=>!r.observed.unknownEvents);
  // Only a shared-seed matrix can be refuted before the full event gate.
  const traderSeeds=new Set(each.trader.map(r=>r.seed));
  const sameSeeds=matrix && logs.every(log=>log.targetMinutes===180) && runs.every(r=>traderSeeds.has(r.seed));
  const traderMeetsRate=each.trader.every(r=>r.hours.every(h=>h.deliveries>=2));
  const traderShortfall=(events || sameSeeds) && runs.some((r,i)=>hasVerifiedTraderShortfall(r,logs[i]));
  const faults=runs.flatMap(r=>r.faults);
  const active = runs.reduce((n,r)=>n+r.observed.activeMinutes/60,0);
  const bored=runs.flatMap(r=>r.flags.filter(f=>f.kind==='bored'));
  const shipwrecks=runs.flatMap(r=>r.incidents.filter(e=>e.kind==='shipwreck'));
  const frameFlags=runs.flatMap(r=>r.flags.filter(f=>f.kind==='stalled-frame'));
  const grouped=new Map();
  for (const r of runs) {
    const put=(kind,action,minutes,flag)=>{
      const k=[kind,action??''].join(':');
      const row=grouped.get(k) ?? {kind,action:action??null,occurrences:0,minutes:0,affected:new Set(),example:flag};
      row.occurrences++;row.minutes+=minutes;row.affected.add(r.personality+':'+r.seed);grouped.set(k,row);
    };
    for (const f of r.flags) put(f.kind,f.action,f.duration,f.key);
    for (const e of r.incidents) put(e.kind,null,0,keyOf(r,e.kind,e.minute));
    for (const f of r.faults) put('page-error',null,0,keyOf(r,'page-error',f.minute));
  }
  const severity = {'shipwreck':4,'page-error':4,'stalled-frame':4,'overboard':3,'grounded':3,'stuck':2,'repeated-failure':1,'bored':1};
  const top=[...grouped.values()].map(x=>({...x,affected:x.affected.size})).sort((a,b)=>
    severity[b.kind]-severity[a.kind] || b.affected-a.affected || b.minutes-a.minutes || b.occurrences-a.occurrences).slice(0,5);
  const eligible = runs.flatMap(r=>r.flags.filter(f=>f.kind==='stuck'||f.kind==='bored')).sort((a,b)=>b.duration-a.duration);
  const reviewMap=new Map();
  for (const x of reviews) {
    if (typeof x?.confirmed !== 'boolean' || !id(x.evidence) || !eligible.some(f=>f.key===x.key) || reviewMap.has(x.key))
      throw Error('Review must uniquely match a reported flag and cite video evidence');
    reviewMap.set(x.key,x);
  }
  const reviewSelected=[...reviewMap.values()].slice(0,5);
  const falseReports=reviewSelected.filter(x=>!x.confirmed).length;
  const worstBored = Math.max(0,...bored.map(f=>f.duration));
  const perHourBored = active ? bored.length/active : null, shipwrecksPerThreeHours = active ? shipwrecks.length*3/active : null;
  const boredomKnown = events && has('choices');
  const clearStuck = !runs.some(r=>r.permanentStuck || r.possibleStuck);
  const growth = runs.map(r=>r.memory.growth);
  const failedOrKnown=(failed,known)=>failed?'fail':check(true,known);
  return {runs, full, totalObservedHours:active, top, reviewCandidates:eligible.slice(0,5),
    metrics:{pageErrors:faults.length,stalledFrames:frameFlags.length,boredPerHour:boredomKnown ? perHourBored : null,
      worstBoredMinutes:boredomKnown || bored.length ? worstBored : null,
      shipwrecksPerThreeHours, reviewedCount:reviewSelected.length,falseReports},
    gates:{
      videoCredibility:failedOrKnown(falseReports>=3,reviewSelected.length===5),
      pageErrors:failedOrKnown(faults.length>0,has('pageErrors')),
      stalledFrames:failedOrKnown(frameFlags.length>0,full && runs.every(r=>r.observed.frame===r.targetMinutes)),
      permanentStuck:failedOrKnown(runs.some(r=>r.permanentStuck),has('targets') && has('presence') && clearStuck),
      memory:failedOrKnown(growth.some(x=>x!==null && x > MEMORY_GROWTH_LIMIT),full && growth.every(x=>x!==null)),
      boredom:failedOrKnown(worstBored>7 || boredomKnown && perHourBored>1,boredomKnown),
      secondAndThirdHourNovelty:check(runs.every(r=>[1,2].every(i=>r.hours[i]?.novelKinds.length>0)),events),
      fisherCatchRate:check(each.fisher.every(r=>r.hours.every(h=>h.fish>=6)),events),
      traderDeliveryRate:check(traderMeetsRate,traderMeetsRate ? events : traderShortfall),
      shipwreckRate:check(shipwrecksPerThreeHours<=1,events),
      shipwreckWarnings:check(shipwrecks.every(e=>!!e.warning),events)
    }};
}

function renderReport(round, logs = []) {
  const fixed = x=>x===null?'未测':x.toFixed(2);
  const {boredPerHour,worstBoredMinutes} = round.metrics;
  const boredom = boredPerHour===null ? '发闷频率未测' : '发闷 '+fixed(boredPerHour)+' 次/小时';
  const longest = worstBoredMinutes===null ? '最长时段未测' :
    (boredPerHour===null ? '已记录最长 ' : '最长 ')+worstBoredMinutes+' 分钟';
  const observedNovelty = (h, count = h.novelKinds.length, compact = false)=>{
    const plannedMinutes = h.endMinute - (h.hour-1)*60;
    if (h.observedEventMinutes===plannedMinutes) return count;
    if (compact) return count ? '已记 '+count : '未完整';
    return '未完整（'+h.observedEventMinutes+'/'+plannedMinutes+' 分钟，已记 '+count+'）';
  };
  const noveltyBreakdown = h=>[
    ...['place:', 'species:', 'observed:'].map(prefix=>
      h.novelKinds.filter(kind=>kind.startsWith(prefix) && kind.length>prefix.length).length), h.albumSaved
  ].map(count=>observedNovelty(h,count,true));
  const observedWhen = e=>'第 '+e.minute+' 分钟'+(e.partial?'未满':'');
  const cell = x=>String(x ?? '未测').replaceAll('|','\\|').replaceAll(/[\r\n]/g,' ');
  const lines=['# 自动水手报告','#1065 · 分析真实采样日志，不替代视频复核。',
    '本轮：'+round.runs.length+' 局，观察 '+fixed(round.totalObservedHours)+' 小时。',
    '| 验收项 | 状态 |','| --- | --- |',...Object.entries(round.gates).map(([k,v])=>'| '+k+' | '+v+' |'),
    boredom+'，'+longest+'；沉船 '+fixed(round.metrics.shipwrecksPerThreeHours)+' 次/三小时。',
    '视频复核 '+round.metrics.reviewedCount+'/5，已知误报 '+round.metrics.falseReports+'。',
    '## 先修这些',...round.top.map(x=>'- '+cell(x.kind)+(x.action?'/'+cell(x.action):'')+'：'+x.affected+' 局 / '+x.occurrences+' 次，示例 '+cell(x.example)),
    '## 每小时',
    '船匠报价取自策略最近一次为这艘船在改装界面选中的项目，不代表玩家想买、现在买得起或已经成交。',
    '评分新增沿用原口径（含地点和鱼种），不等于看见海上见闻。手记新发现只计原手记确认；新存照片不是另一个发现。旧类别不明的记录仍保留在评分新增里。',
    '| 性格/种子 | 小时 | 时末余额 | 购买记录 | 船匠报价 | 评分新增 | 新到地点 | 新上鱼种 | 手记新发现 | 新存照片 | 上鱼 | 交货 |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |'];
  for (const r of round.runs) {
    for (const h of r.hours) lines.push('| '+[r.personality+'/'+r.seed,h.hour,h.money,h.bought.map(b=>b.item ?? '未知物品').join('、')||'无',
      h.wanted===null?null:h.wanted.join('、')||'无',observedNovelty(h),...noveltyBreakdown(h),h.fish,h.deliveries].map(cell).join(' | ')+' |');
  }
  const traders = logs.filter(run=>run.personality==='trader');
  if (traders.length) {
    lines.push('## 已核对的港务付款',
      '只列交易事件与原港务付款对得上的玻璃运单。列出的金额是扣款前毛额；未证不等于未付款。时钟为原始游戏秒数。',
      '| 种子 | 运单编号 | 接单港 | 接单秒 | 收货港 | 付款秒 | 毛额（银币） |',
      '| --- | --- | --- | --- | --- | --- | --- |');
    for (const run of traders) {
      const receipts = portPaymentEvidence(run);
      const rows = receipts ? receipts.map(({id,accepted,settled})=>
        [run.seed,id,accepted.port,accepted.atGameSeconds,settled.port,settled.atGameSeconds,settled.grossSilver]) :
        [[run.seed,'未证',null,null,null,null,null]];
      for (const row of rows) lines.push('| '+row.map(cell).join(' | ')+' |');
    }
  }
  lines.push('## 待看录像', ...round.reviewCandidates.map(x=>'- '+cell(x.key)+'：第 '+x.startMinute+'–'+x.endMinute+' 分钟'));
  lines.push('## 风险时刻及原因', ...round.runs.flatMap(r=>r.incidents.map(e=>'- '+cell(r.personality+'/'+r.seed)+' '+observedWhen(e)+' '+cell(e.kind)+'（'+cell(e.place)+'）：'+cell(e.reason)+'；预警：'+cell(e.warning?.text)+
    (e.priorHudNotice?'；上次采样可见风险提示（游戏第 '+fixed(e.priorHudNotice.atSeconds)+' 秒，未作因果关联）：'+cell(e.priorHudNotice.text):''))));
  const executionFaults=round.runs.flatMap(r=>[
    ...r.faults.map(x=>'- '+cell(r.personality+'/'+r.seed)+' '+observedWhen(x)+'页面报错：'+cell(x.error)),
    ...r.flags.filter(x=>x.kind==='stalled-frame').map(x=>'- '+cell(r.personality+'/'+r.seed)+' 第 '+x.startMinute+'–'+x.endMinute+' 分钟没有画面推进'),
    ...(r.memory.growth > MEMORY_GROWTH_LIMIT ?
      ['- '+cell(r.personality+'/'+r.seed)+' JS 已用堆超限：第 1／2／3 小时末 '+
        r.memory.hourEndBytes.map(cell).join(' / ')+' B；首尾 +'+fixed(100*r.memory.growth)+'%（点采样）'] :
      r.memory.climbedAtAllThreeHours?['- '+cell(r.personality+'/'+r.seed)+' 内存小时末逐次上涨：'+r.memory.hourEndBytes.join(' / ')+' B']:[])
  ]);
  if (executionFaults.length) lines.push('## 页面、画面、内存',...executionFaults);
  return lines.join('\n')+'\n';
}

module.exports = {analyzeRun, analyzeRound, renderReport};

