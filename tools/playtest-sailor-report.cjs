'use strict';

const ROW_VERSION=4;
const roles=['fisher','trader','wanderer','explorer'];
const priority=['stuck','page-error','runtime-halted','render-unavailable','clock-stalled','shipwreck','destination-no-progress',
 'bait-gap','memory','trader-rate','fisher-rate','no-discovery','quiet','grounded'];
const visibleActions=new Set(['cargo-accepted','delivery-completed','fish-cast','wish-observed','purchase','bait-changed','bait-stock-restored','photo','reboarded']);
function summarize(run){
 if(run.schemaVersion!==ROW_VERSION)throw Error('Only the current sentinel report records the observations needed here');
 const {personality:role,seed,terminal,samples,events,timing}=run;
 const {player:end,sea,drawn,missedFrames}=timing;
 const uninterrupted=missedFrames===0&&Math.abs(end-drawn)<=1e-6;
 const full=terminal==='completed'&&!run.cleanupErrors?.length&&run.minutes===90&&uninterrupted&&drawn>=5400-1e-6;
 const findings=[],seen=new Set(),novel=[],opportunities=[],warnings=new Map();
 const credited=new Map(events.filter(e=>e.kind===(role==='trader'?'delivery-completed':'fish-caught')).map(e=>[e.id,e.atSeconds]));
 const flag=(kind,at,detail,key,frame)=>{
   const proof=frame===undefined?null:run.proofs?.find(p=>p.kind===kind&&p.key===key&&p.at===at&&p.frame===frame);
   findings.push({role,seed,kind,at,detail,key,frame,evidence:proof?.evidence,evidenceError:proof?.evidenceError});
 };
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
   if(e.kind==='stuck'){
     stuck++;
     flag('stuck',e.atSeconds,'卡死：'+e.place+'，连续 '+e.seconds.toFixed(1)+' 玩家秒未离开入区点 50 米半径'+
       (e.grounding?'（当时显示触底）':''),e.place,e.frame);
   }
   if(e.kind==='shipwreck'){
     shipwrecks++;
     const warned=warnings.get(e.warningId);
     const delay=warned&&Number.isFinite(e.warningToWreck)&&warned.atSeconds<=e.atSeconds ? e.warningToWreck : null;
     const input=(e.inputs||[]).map(({after,operation,key})=>after.toFixed(1)+' 秒 '+
       ({down:'按下',up:'松开',press:'按',click:'点'}[operation]||operation)+' '+key).join('、');
     const interval=delay!==null?'从本段首次可见警示到沉船 '+delay.toFixed(1)+' 玩家秒（不判定原因）':
       warned&&e.interrupted?'警示时段有未绘帧，连续间隔未知':'未记录到当前危险时段的可见警示，间隔未知';
     const anchor={warning:'警示后',overboard:'落水后',safe:'从最后一次确认安全起'}[e.inputAnchor?.kind]??(warned&&input?'警示后':null);
     flag('shipwreck',e.atSeconds,'沉船：'+interval+(warned?'；警示「'+warned.reason+'」':'')+
       (e.sameCrest?'；记录到同编号浪警与冲击':'')+
       '；'+(anchor?anchor+(input?'记录的键盘／登船输入（时间线）：'+input:'未记录到键盘／登船输入'):'动作窗口不明'),e.reason??undefined,e.frame);
   }
   if(e.kind==='grounded')flag('grounded',e.atSeconds,'触底',undefined,e.frame);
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
 supply(end);
 for(const e of run.errors)flag('page-error',e.player,e.text,undefined,e.frame);
 if(['runtime-halted','render-unavailable','clock-stalled'].includes(terminal))flag(terminal,end,terminal,undefined,timing.frame);
 // A cancelled route, or one spanning a draw gap, proves no ten-minute stall.
 const choices=new Set(samples[0]?.choices||[]);
 let leg=[];
 for(const s of samples){
   for(const id of s.choices??[])if(!choices.has(id)){choices.add(id);opportunities.push(s.player);}
   if(!s.target||s.range===null){leg=[];continue;}
   if(leg.length&&(leg[0].target!==s.target||leg[0].routeStart!==s.routeStart||leg[0].missedFrames!==s.missedFrames))leg=[];
   leg.push(s);
   while(s.player-leg[0].player>600+1e-6)leg.shift();
   if(s.player-leg[0].player>=600-1e-6&&s.range>25&&Math.min(...leg.map(p=>p.range))>=leg[0].range-1){
     flag('destination-no-progress',s.player,s.target+'：连续十个玩家分钟未向目标靠近',s.target,s.frame);
     leg=[];
   }
 }
 const heap30=samples.find(s=>Math.abs(s.player-1800)<.001)?.heap;
 const heapEnd=samples.at(-1)?.heap;
 const growth=full&&heap30>0&&heapEnd>0?(heapEnd-heap30)/heap30:null;
 if(growth!==null&&growth>.2)flag('memory',end,'强制 GC 后比第 30 分钟高 '+Math.round(100*growth)+'%',undefined,samples.at(-1).frame);
 const got=['trader','fisher'].includes(role)?credited.size:null;
 const windows=[];
 if(got!==null)for(let start=0;start<end-1e-5;start+=3600){
   const stop=Math.min(end,start+3600);
   const count=[...credited.values()].filter(t=>(t>start||t===0&&start===0)&&t<=stop+1e-6).length;
   windows.push({stop,rate:count*3600/(stop-start)});
 }
 const rate=got!==null&&end>0?got*3600/end:null;
 const targetRate=role==='trader'?6:10;
 if(full&&!uncertainPayments)for(const w of windows)if(w.rate<targetRate)
   flag(role==='trader'?'trader-rate':'fisher-rate',w.stop,'截至第 '+Math.round(w.stop/60)+' 玩家分钟的窗口，每小时 '+w.rate.toFixed(1)+'，目标 '+targetRate);
 for(let t=1800;uninterrupted&&t<=end+1e-5;t+=1800){
   if(!novel.some(n=>n>t-1800&&n<=t+1e-6))flag('no-discovery',t,'半小时内没有首次出现的地点、鱼种或见闻记录');
 }
 opportunities.sort((a,b)=>a-b);
 const gaps=[];let previous=0;
 for(const t of [...opportunities,end]){
   if(t-previous>300)gaps.push(previous+300);
   previous=t;
 }
 for(let i=1;uninterrupted&&i<gaps.length;i++)if(gaps[i]-gaps[i-1]<3600)
   flag('quiet',gaps[i],'一小时内出现两段超过五分钟未观察到新事物或可用操作');
 return {role,seed,full,terminal,player:end,sea,drawn,missedFrames,uninterrupted,findings,arrivals,attempted,
   open:inconclusive+Number(Boolean(run.openRoute)),shipwrecks,stuck,warnings:warnings.size,pageErrors:run.errors.length,
   growth,rate,got,windows,largestGap,uncertainPayments,quietPeriods:gaps.length,cleanupErrors:run.cleanupErrors??[],reason:run.error??null,
   review:run.review??[],wallSeconds:run.wallSeconds};
}
function topFive(rows){
 // Prefer the first original frame in each class, without borrowing another event's picture.
 const grouped=new Map();
 for(const row of rows)for(const f of row.findings){
   const old=grouped.get(f.kind);
   if(!old||(!old.evidence&&f.evidence))grouped.set(f.kind,{...f,count:old?.count??0});
   grouped.get(f.kind).count++;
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
 const any=kind=>rows.some(r=>r.findings.some(f=>f.kind===kind));
 const covered=seconds=>rows.some(r=>r.uninterrupted&&r.drawn>=seconds);
 const minutes=rows.reduce((a,r)=>a+r.player/60,0);
 const wrecks=rows.reduce((a,r)=>a+r.shipwrecks,0);
 const stuck=rows.reduce((a,r)=>a+r.stuck,0), warnings=rows.reduce((a,r)=>a+r.warnings,0);
 const lines=['# 自动水手 · 玩家时间',
   '卡死 '+stuck+' 段：入区点 50 米半径内满 180 玩家秒，不含真正泊定、过夜和实际垂钓；没画出的时间不算证据。',
   '覆盖：'+rows.length+'/12 局；完整 90 分钟 '+completed+' 局。'+(matrix&&completed===12&&!batchCleanup.length?'时长齐全。':'非完整验收；不能把空白当通过。'),
   '页面报错 '+rows.reduce((a,r)=>a+r.pageErrors,0)+'；循标 '+route[0]+' 次，观察到抵达 '+route[1]+'，中断或截止未定 '+route[2]+'。未定不算到不了。',
   '沉船 '+wrecks+' 次 / '+minutes.toFixed(1)+' 推算玩家分钟；可见警示 '+warnings+' 条（同一已知浪编号不重复）。半小时新见闻：'+(any('no-discovery')?'有空档':covered(1800)?'未记录空档':'未连续验到半小时')+'；五分钟无事：'+(any('quiet')?'有一小时重复发生':covered(3600)?'未记录一小时重复发生':'未连续验到一小时')+'。',
   '| 卡死 | 水手/种子 | 有画面／推算玩家／海上 分 | 缺帧次数／未验玩家秒 | 到港/启航 | 交单或上鱼/玩家小时 | 最长断饵 分 | GC 内存 90 对 30 | 结束 |',
   '|---:|---|---:|---:|---:|---:|---:|---:|---|'];
 for(const r of rows)lines.push('| '+r.stuck+' | '+r.role+'/'+r.seed+' | '+min(r.drawn)+' / '+min(r.player)+' / '+min(r.sea)+' | '+r.missedFrames+' / '+fmt(Math.max(0,r.player-r.drawn))+' | '+r.arrivals+'/'+r.attempted+
   ' | '+(r.windows.length?r.windows.map(w=>fmt(w.rate)).join(' / '):'—')+(r.uncertainPayments?'（有未确认交款）':'')+' | '+(r.role==='fisher'?min(r.largestGap):'—')+
   ' | '+(r.growth===null?'—':fmt(r.growth*100)+'%')+' | '+safe([r.reason??r.terminal,...r.cleanupErrors].join('；'))+' |');
 if(batchCleanup.length)lines.push('','关闭浏览器失败：'+batchCleanup.map(safe).join('；'));
 lines.push('','## 前五类观察');
 const top=topFive(rows);
 if(buildInfo.build)lines.push('诊断 HTML SHA-256：`'+buildInfo.build+'`。`QA_HTML` 指向同一构建；沿用游戏海图的 24× 请求与实际降速。'+
   (buildInfo.customChrome?' `CHROME` 指向原运行所用的浏览器。':''));
 for(const f of top){
   const command='node tools/playtest-sailor.cjs --game "$QA_HTML" --minutes '+(buildInfo.minutes??90)+' --role '+f.role+
     ' --seed '+f.seed+(buildInfo.customChrome?' --chrome "$CHROME"':'')+(buildInfo.softwareGpu?' --software-gpu':'')+' --output issue-'+f.rank+'.json --report issue-'+f.rank+'.md';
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
module.exports={ROW_VERSION,summarize,topFive,report};
