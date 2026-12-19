'use strict';

// One row per role/world. Short tool smokes never earn a production matrix verdict.
const roles=['fisher','trader','wanderer','explorer'];
const priority=['stuck','page-error','runtime-halted','render-unavailable','clock-stalled','shipwreck','destination-no-progress',
 'bait-gap','memory','trader-rate','fisher-rate','no-discovery','quiet','grounded'];
const visibleActions=new Set(['cargo-accepted','delivery-completed','fish-cast','wish-observed','purchase','bait-changed','bait-stock-restored','photo','reboarded']);
function summarize(run){
 if(run.schemaVersion!==3)throw Error('Only the current sentinel report records the observations needed here');
 const {personality:role,seed,terminal,samples,events,timing}=run;
 const knownDuration=Number.isFinite(timing.player)&&timing.player>0;
 const full=terminal==='completed'&&!run.cleanupErrors?.length&&run.minutes===90&&timing.player>=5400-1e-6;
 const findings=[],seen=new Set(),novel=[],opportunities=[],warnings=new Map();
 const credited=new Map(events.filter(e=>e.kind===(role==='trader'?'delivery-completed':'fish-caught')).map(e=>[e.id,e.atSeconds]));
 const recorded=(t)=>Math.max(0,Math.min(timing.player,t));
 const flag=(kind,at,detail,key,proof)=>findings.push({role,seed,kind,at:recorded(at),detail,key,...proof});
 let dry=null,largestGap=0,shipwrecks=0,stuck=0,arrivals=0,attempted=0,inconclusive=0;
 let uncertainPayments=false;
 const supply=(end)=>{
   if(dry===null)return;
   const dt=end-dry;largestGap=Math.max(largestGap,dt);
   if(dt>300)flag('bait-gap',dry+300,'断饵后 '+Math.round(dt/60)+' 玩家分钟未补到饵');
   dry=null;
 };
 for(const e of events){
   if(e.kind==='warning'&&e.playerVisible)warnings.set(e.id,e);
   const proof={evidence:e.evidence,evidenceError:e.evidenceError};
   if(e.kind==='stuck'){
     stuck++;
     flag('stuck',e.atSeconds,'卡死：'+e.place+'，连续 '+e.seconds.toFixed(1)+' 玩家秒未离开入区点 50 米半径'+
       (e.grounding?'（当时显示触底）':''),e.place,proof);
   }
   if(e.kind==='shipwreck'){
     shipwrecks++;
     const warned=warnings.get(e.warningId);
     const delay=warned&&Number.isFinite(e.warningToWreck)&&warned.atSeconds<=e.atSeconds ? e.warningToWreck : null;
     const input=(e.inputs||[]).map(({after,operation,key})=>after.toFixed(1)+' 秒 '+
       ({down:'按下',up:'松开',press:'按',click:'点'}[operation]||operation)+' '+key).join('、');
     const timing=delay===null?(warned?'观测到警示，中间有未绘帧，连续间隔未知':'未记录到可对应的警示，间隔未知'):
       '从首次看见'+(e.sameCrest?'同编号海浪警示':'这段警示')+'到沉船 '+delay.toFixed(1)+' 玩家秒（不判定原因）';
     flag('shipwreck',e.atSeconds,'沉船：'+timing+(warned?'；警示「'+warned.reason+'」':'')+
       '；'+(input?'警示后实际输入：'+input:'未记录到该段输入'),e.reason??undefined,proof);
   }
   if(e.kind==='grounded')flag('grounded',e.atSeconds,'触底');
   if(e.kind==='route-start')attempted++;
   if(e.kind==='destination-arrived')arrivals++;
   if(e.kind==='route-ended')inconclusive++;
   if(e.kind==='attempt-unverified'&&e.action==='deliver')uncertainPayments=true;
   if(e.kind==='fishing-supplies-needed')dry??=e.atSeconds;
   if((e.kind==='purchase'&&e.baitId||e.kind==='bait-changed'||e.kind==='bait-stock-restored')&&Number.isFinite(e.stock)&&e.stock>0)supply(e.atSeconds);
   if(visibleActions.has(e.kind))opportunities.push(e.atSeconds);
   if(e.kind==='novelty'&&!seen.has(e.id)){
     seen.add(e.id);novel.push(e.atSeconds);opportunities.push(e.atSeconds);
   }
 }
 supply(timing.player);
 for(const e of run.errors)flag('page-error',e.player,e.text);
 if(['runtime-halted','render-unavailable','clock-stalled'].includes(terminal))flag(terminal,timing.player,terminal);
 const choices=new Set(samples[0]?.choices||[]);
 for(const s of samples.slice(1)){
   for(const id of s.choices??[])if(!choices.has(id)){choices.add(id);opportunities.push(s.player);}
 }
 // A cancelled pilot or a route still running at cutoff does not prove an unreachable port.
 // Only flag a continuing, unbroken route with no measured headway for ten minutes.
 let leg=[];
 for(const s of samples){
   if(!s.target||s.range===null){leg=[];continue;}
   if(leg.length&&leg[0].target!==s.target)leg=[];
   leg.push(s);
   if(leg.length===11){
     if(Math.min(...leg.map(p=>p.range))>=leg[0].range-1 && s.range>25){
       flag('destination-no-progress',s.player,s.target+'：连续十个玩家分钟未向目标靠近',s.target);leg=[];
     }else leg.shift();
   }
 }
 const end=timing.player;
 const heap30=samples.find(s=>Math.abs(s.player-1800)<.001)?.heap;
 const heapEnd=samples.at(-1)?.heap;
 const growth=full&&heap30>0&&heapEnd>0?(heapEnd-heap30)/heap30:null;
 if(growth!==null&&growth>.2)flag('memory',end,'强制 GC 后比第 30 分钟高 '+Math.round(100*growth)+'%');
 const got=role==='trader'||role==='fisher'?credited.size:null;
 const windows=[];
 if(got!==null)for(let start=0;start<end-1e-5;start+=3600){
   const stop=Math.min(end,start+3600),duration=stop-start;
   const count=[...credited.values()].filter(t=>(t>start||t===0&&start===0)&&t<=stop+1e-6).length;
   windows.push({stop,count,rate:count*3600/duration});
 }
 const rate=got!==null&&knownDuration?got*3600/end:null;
 const targetRate=role==='trader'?6:10;
 if(full&&!uncertainPayments)for(const w of windows)if(w.rate<targetRate)
   flag(role==='trader'?'trader-rate':'fisher-rate',w.stop,'截至第 '+Math.round(w.stop/60)+' 玩家分钟的窗口，每小时 '+w.rate.toFixed(1)+'，目标 '+targetRate);
 for(let t=1800;t<=end+1e-5;t+=1800){
   if(!novel.some(n=>n>t-1800&&n<=t+1e-6))flag('no-discovery',t,'半小时内没有首次出现的地点、鱼种或见闻记录');
 }
 opportunities.sort((a,b)=>a-b);
 const gaps=[];let previous=0;
 for(const t of [...opportunities,end]){
   if(t-previous>300)gaps.push(previous+300);
   previous=t;
 }
 for(let i=1;i<gaps.length;i++)if(gaps[i]-gaps[i-1]<3600)
   flag('quiet',gaps[i],'一小时内出现两段超过五分钟未观察到新事物或可用操作');
 return {role,seed,full,terminal,player:end,sea:timing.sea,findings,arrivals,attempted,
   open:inconclusive+Number(Boolean(run.openRoute)),shipwrecks,stuck,warnings:warnings.size,pageErrors:run.errors.length,
   growth,rate,got,windows,largestGap,uncertainPayments,quietPeriods:gaps.length,cleanupErrors:run.cleanupErrors??[],reason:run.error??null,
   review:run.review??[],wallSeconds:run.wallSeconds};
}
function topFive(rows){
 // Rank distinct issue classes rather than producing five clips of the same problem.
 const grouped=new Map();
 for(const row of rows)for(const f of row.findings){
   const g=grouped.get(f.kind)??{...f,count:0};g.count++;grouped.set(f.kind,g);
 }
 return [...grouped.values()].sort((a,b)=>priority.indexOf(a.kind)-priority.indexOf(b.kind)||b.count-a.count)
   .slice(0,5).map((f,i)=>({...f,rank:i+1}));
}
function report(rows,batchCleanup=[],buildInfo={}){
 const min=(n)=>(n/60).toFixed(1),fmt=n=>n===null?'—':n.toFixed(1), safe=s=>String(s).replace(/\u001b\[[\d;]*m/g,'').replaceAll('|','\\|').replace(/[\r\n]+/g,' ');
 const route=rows.reduce((a,r)=>[a[0]+r.attempted,a[1]+r.arrivals,a[2]+r.open],[0,0,0]);
 const completed=rows.filter(r=>r.full).length;
 const shared=new Set(rows.map(r=>r.seed));
 const matrix=rows.length===12&&shared.size===3&&roles.every(role=>new Set(rows.filter(r=>r.role===role).map(r=>r.seed)).size===3);
 const half=rows.some(r=>r.findings.some(f=>f.kind==='no-discovery'));
 const idle=rows.some(r=>r.findings.some(f=>f.kind==='quiet'));
 const minutes=rows.reduce((a,r)=>a+r.player/60,0);
 const wrecks=rows.reduce((a,r)=>a+r.shipwrecks,0);
 const stuck=rows.reduce((a,r)=>a+r.stuck,0), warnings=rows.reduce((a,r)=>a+r.warnings,0);
 const lines=['# 自动水手 · 玩家时间',
   '卡死 '+stuck+' 段：入区点 50 米半径内满 180 玩家秒，不含真正泊定、过夜和实际垂钓；没画出的时间不算证据。',
   '覆盖：'+rows.length+'/12 局；完整 90 分钟 '+completed+' 局。'+(matrix&&completed===12&&!batchCleanup.length?'时长齐全。':'非完整验收；不能把空白当通过。'),
   '页面报错 '+rows.reduce((a,r)=>a+r.pageErrors,0)+'；循标 '+route[0]+' 次，观察到抵达 '+route[1]+'，中断或截止未定 '+route[2]+'。未定不算到不了。',
   '沉船 '+wrecks+' 次 / '+minutes.toFixed(1)+' 玩家分钟；可见警示 '+warnings+' 条（同一已知浪编号不重复）。半小时新见闻：'+(half?'有空档':rows.some(r=>r.player>=1800)?'未记录空档':'未覆盖半小时')+'；五分钟无事：'+(idle?'有一小时重复发生':rows.some(r=>r.player>=3600)?'未记录一小时重复发生':'未覆盖一小时')+'。',
   '| 卡死 | 水手/种子 | 玩家/海上 分 | 到港/启航 | 交单或上鱼/玩家小时 | 最长断饵 分 | GC 内存 90 对 30 | 结束 |',
   '|---:|---|---:|---:|---:|---:|---:|---|'];
 for(const r of rows)lines.push('| '+r.stuck+' | '+r.role+'/'+r.seed+' | '+min(r.player)+' / '+min(r.sea)+' | '+r.arrivals+'/'+r.attempted+
   ' | '+(r.windows.length?r.windows.map(w=>fmt(w.rate)).join(' / '):'—')+(r.uncertainPayments?'（有未确认交款）':'')+' | '+(r.role==='fisher'?min(r.largestGap):'—')+
   ' | '+(r.growth===null?'—':fmt(r.growth*100)+'%')+' | '+safe([r.reason??r.terminal,...r.cleanupErrors].join('；'))+' |');
 if(batchCleanup.length)lines.push('','关闭浏览器失败：'+batchCleanup.map(safe).join('；'));
 lines.push('','## 前五类观察');
 const top=topFive(rows);
 if(buildInfo.build)lines.push('诊断 HTML SHA-256：`'+buildInfo.build+'`。`QA_HTML` 指向该构建的本地文件。');
 for(const f of top){
   const command='node tools/playtest-sailor.cjs --game "$QA_HTML" --minutes '+(buildInfo.minutes??90)+' --role '+f.role+
     ' --seed '+f.seed+(buildInfo.softwareGpu?' --software-gpu':'')+' --output issue-'+f.rank+'.json --report issue-'+f.rank+'.md';
   const replay=rows.find(r=>r.role===f.role&&r.seed===f.seed)?.review.find(r=>r.kind===f.kind&&r.key===f.key)?.matched;
   const image=f.evidence??replay?.evidence;
   const proof=image?'['+image.type+']('+encodeURI(image.file)+')':'未取得原运行图'+(f.evidenceError?'（'+safe(f.evidenceError)+'）':'');
   lines.push(f.rank+'. '+safe(f.detail)+'（'+f.role+'/'+f.seed+'，玩家 '+min(f.at)+' 分；同类 '+f.count+' 次）。'+proof+'。',
     '   复现：`'+command+'`');
 }
 if(!top.length)lines.push('这批未记录到可列举的问题。');
 lines.push('','空档只按已观察的见闻、按钮和确认过的动作计，不代表场景没有其它选择。复现未命中不能替代原运行图。');
 return lines.join('\n')+'\n';
}
module.exports={summarize,topFive,report};
