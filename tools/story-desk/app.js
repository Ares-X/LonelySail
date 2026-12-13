import {rehearsal, progress} from './engine.js';
import {storyRecord} from '../../src/story/facts.js';

const data = JSON.parse(document.querySelector('#catalog').textContent);
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const pill = s => '<span class="pill">'+esc(s)+'</span>';
const origin = where => '<small>'+esc(where)+'</small>';
const button = (label, action, key='', cls='') => '<button class="'+cls+'" data-action="'+action+'" data-key="'+esc(key)+'">'+label+'</button>';
const pages = {
  graph:['剧情脉络','M4 4h6v5H4z M14 15h6v5h-6z M7 9v8h7 M14 4h6v5h-6z M10 6h4'],
  lines:['双语对白','M3 4h18v13H9l-5 4V4 M7 9h10 M7 13h6'],
  tasks:['任务进度','M9 5H5v16h14V5h-4 M9 3h6v4H9z M8 14l3 3 5-6'],
  assets:['演出清单','M3 5h18v15H3z M3 10h18 M8 5l-3 5 M14 5l-3 5 M20 5l-3 5'],
  bridge:['接入检查','M4 12l5 5L20 5 M4 5h5 M14 19h6'],
  cast:['人物关系','M16 21v-2a6 6 0 0 0-12 0v2 M14 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M17 4q6 4 0 8 M18 15q3 1 3 6'],
  plan:['主线与支线','M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z M9 3v15 M15 6v15'],
  clues:['伏笔与回收','M10 13q3 3 6 0l4-4a4 4 0 0 0-6-6l-3 3 M14 11q-3-3-6 0l-4 4a4 4 0 0 0 6 6l3-3'],
  history:['历史时间线','M3 12a9 9 0 1 0 3-7L3 8 M3 3v5h5 M12 7v6l4 2']
};
const icon = d => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="'+d+'"/></svg>';
$('book').innerHTML = data.books.map(b=>'<option value="'+b.slug+'">'+esc(b.title)+'</option>').join('');
$('nav').innerHTML = Object.entries(pages).map(([id,[title,path]])=>(id==='cast'?'<h4>世界设定</h4>':'')+button(icon(path)+title,'view',id)).join('');
let book=data.books.find(b=>b.slug==='rain') || data.books[0], view='graph', scene, person=data.people.amos?'amos':Object.keys(data.people)[0], group='', seed, run;
const who = key => data.people[key]?.zh.split('·')[0] || data.roles[key] || key || '文字';
const name = key => book.scenes[key]?.title || key;
const lines = key => book.lines.filter(l=>l.scene===key);
const caption = id => book.facts[id] || book.claims[id] || id;
const jump = key => button(esc(name(key))+' ↗','scene',key,'link');
const label = (id,key) => button(esc(id),'view',key,'link');
function resetBook(){
  scene = Object.keys(book.scenes).find(k=>book.scenes[k].edges.length>1) || book.entry;
  seed = storyRecord.fresh();
  $('book').value=book.slug;
}
function heading(detail, extra='') {
  return '<div class="heading"><div><h1>'+pages[view][0]+'</h1><p>'+esc(detail)+'</p></div>'+extra+'</div>';
}
function lineRow(l) {
  return '<article class="line"><div>'+pill(l.choice?'选项':who(l.speaker))+
    ' '+origin(l.id)+'</div><strong>'+esc(l.en)+'</strong><div>'+esc(l.zh || '待翻译')+'</div></article>';
}
function graph(){
  const list=Object.entries(book.scenes);
  const s=book.scenes[scene], translated=book.lines.filter(l=>l.zh).length;
  const effects=book.effects.filter(e=>e.scene===scene);
  return heading(book.title+'　 /　'+list.length+' 个段落　·　'+book.routes.length+' 条排演路径',
      label('中英对照　'+translated+' / '+book.lines.length,'lines'))+
    book.routeErrors.map(message=>'<p role="alert">'+esc(message)+'</p>').join('')+
    '<div class="split"><section class="map"><div class="mapTitle">段落与去向 <small>INK</small></div>'+
    list.map(([k,v],i)=>{
      const branch=v.edges.some(e=>e.choice);
      const count=lines(k).length;
      return '<div class="stop '+(scene===k?'active':'')+'">'+button(
        '<b>'+String(i+1).padStart(2,'0')+'</b><span>'+esc(v.title)+'</span>'+
        (branch?pill('分支'):v.waits.length?pill('等待'):count?'<small>'+count+' 句</small>':'<small>演出</small>'),'scene',k,'node')+
        '<div class="edges">'+(v.edges.map(e=>button((e.choice?esc(book.zh[e.choice]||e.choice)+' ':'')+'→ '+esc(name(e.target)),'scene',e.target,'edge')).join('')||'<small>结束</small>')+'</div></div>';
    }).join('')+'</section><section class="panel inspector"><h4>段落详情　 /　'+esc(scene)+'</h4><h2>'+esc(s.title)+'</h2>'+
    origin(s.where)+'<div class="actions">'+button('▷　从此排演','play',scene,'solid')+button('查看源文','source',scene)+'</div>'+
    (s.cues.length?'<h4>演出与等待</h4>'+s.cues.map(c=>pill(c.key+' '+(c.wait||(c.ms?c.ms+' ms':'')))).join(' '):'')+
    lines(scene).map(lineRow).join('')+
    (effects.length?'<h4>读写记录</h4>'+effects.map(e=>'<p>'+esc(e.fn)+' · '+esc(caption(e.key))+'</p>').join(''):'')+
    '<h4>后续段落</h4>'+ (s.edges.map(e=>jump(e.target)).join(' ') || '结束')+'</section></div>';
}
function tabs(options) {
  return '<div class="tabs">'+['全部',...options].map(k=>button(esc(k),'group',k,(group||'全部')===k?'on':'')).join('')+'</div>';
}
function dialogue(){
  const list=book.lines.filter(l=>!group || (group==='缺译'?!l.zh:group==='未覆盖'?!l.hits:l.choice));
  return heading('按稳定编号配对，覆盖次数来自实际 Ink 排演。',button('导出译稿 ↓','export'))+
    tabs(['选项','缺译','未覆盖'])+'<section class="panel">'+(list.map(l=>'<div class="row">'+
    lineRow(l)+'<div>'+jump(l.scene)+'<br>'+origin(l.where)+'<br>'+pill(l.hits+' 条路径')+'</div></div>').join('')||'没有匹配台词')+'</section>';
}
function taskRows(story){
  const tasks=progress(book.tasks,story);
  return tasks.map(t=>'<article class="task"><div class="between"><strong>'+esc(t.title)+'</strong>'+pill(t.status)+'</div>'+
    '<progress value="'+t.count+'" max="'+t.goals.length+'"></progress> '+t.count+' / '+t.goals.length+
    '<p>'+t.goals.map(k=>esc(caption(k))).join(' · ')+'</p>'+
    ((t.after||[]).length?'<p>前置　'+t.after.map(id=>esc(tasks.find(p=>p.id===id).title)).join('、')+'</p>':'')+
    jump(t.scene)+'</article>').join('');
}
function tasks(){
  return heading('仅推演任务条件。勾选起始状态后可从任意段落排演，不写入游戏。',button('清空推演','reset'))+
    '<div class="split"><section class="panel">'+taskRows(seed)+'</section><section class="panel inspector"><h2>起始状态</h2>'+
    ['facts','claims'].map(type=>'<h4>'+(type==='facts'?'已知事实':'听到的证词')+'</h4>'+
    Object.entries(book[type]).map(([k,title])=>'<label class="check"><input type="checkbox" data-type="'+type+'" value="'+k+'" '+(Object.hasOwn(seed[type],k)?'checked':'')+'>'+esc(title)+'</label>'+
      '<div class="refs">'+origin(k)+' '+book.effects.filter(e=>e.key===k).map(e=>esc(e.fn)+' '+(e.scene?jump(e.scene):origin(e.where))).join(' ')+'</div>').join('')).join('')+'</section></div>';
}
function assets(){
  const voice=book.lines.filter(l=>l.speaker==='voice');
  return heading('登记 '+book.assets.length+' 项　·　待定稿 '+book.assets.filter(a=>a.status!=='定稿').length+' 项　·　梦语 '+voice.length+' 句',button('导出配音稿 ↓','voice'))+
    tabs(['占位','制作中','定稿'])+'<section class="panel">'+(book.assets.filter(a=>!group||a.status===group).map(a=>
      '<article class="row"><div>'+pill(a.type)+' '+esc(a.name)+' '+origin(a.ref||'')+'</div>'+jump(a.at)+pill(a.status)+'</article>').join('')||'此状态下没有登记项')+
      '<h4>梦语配音</h4>'+voice.map(lineRow).join('')+'</section>';
}
function cast(){
  const p=data.people[person];
  return heading('人物信息取自设定表。关系与下方的设定资料仅供创作者查看。')+
    '<div class="split"><section class="panel cast">'+Object.entries(data.people).map(([id,c])=>button(
    '<b>'+esc(c.zh[0])+'</b><span>'+esc(c.zh)+'<br>'+origin(c.name)+'</span>','person',id,id===person?'on':'')).join('')+
    '</section><section class="panel inspector"><h4>'+esc(p.name)+'</h4><h2>'+esc(p.zh)+'</h2><p>'+esc(p.role)+'</p>'+origin(p.where)+
    '<h4>关系</h4>'+(data.relations.filter(([a,,b])=>a===person||b===person).map(([a,r,b])=>
      '<div class="row">'+button(esc(who(a)),'person',a)+esc(r)+' → '+button(esc(who(b)),'person',b)+'</div>').join('')||'暂无登记')+
    '<h4>本稿对白</h4>'+(book.lines.filter(l=>l.speaker===person).map(l=>lineRow(l)+jump(l.scene)).join('')||'暂无对白')+'</section></div>';
}
function beat(item){
  return '<article class="beat">'+pill(item.section)+'<h3>'+esc(item.cells[0])+'</h3>'+
    item.cells.slice(1).map((c,i)=>'<p><b>'+esc(item.headers[i+1])+'</b>　'+esc(c)+'</p>').join('')+origin(item.where)+'</article>';
}
function plan(){
  return heading('设定节拍 · '+data.plan.length+' 条。编剧大纲与可运行稿分开统计。')+
    tabs([...new Set(data.plan.map(p=>p.section))])+'<div class="cards">'+data.plan.filter(p=>!group||p.section===group).map(beat).join('')+'</div>';
}
function clues(){
  return heading('由台词定位伏笔，由设定节拍追溯计划中的回收。')+
    '<div class="cards">'+book.clues.map(c=>{
      const l=book.lines.find(l=>l.id===c.setup), p=data.plan.find(p=>p.title===c.payoff);
      return '<section class="panel"><h3>'+esc(c.note)+'</h3>'+jump(l.scene)+lineRow(l)+
        '<h4>计划回收 ↓</h4>'+(p?beat(p):'未安排')+'</section>';
    }).join('')+'</div>';
}
function history(){
  return heading('三十年编年史 · 设定资料，含未揭露的真相。')+
    '<section class="panel">'+data.timeline.map(({cells:[year,ruth,samuel,event],where})=>
      '<article class="task"><h3>'+esc(year==='0'?'当年':year+' 年前')+'</h3>'+pill('露丝 '+ruth)+' '+pill('塞缪尔 '+samuel)+
      '<p>'+esc(event)+'</p>'+origin(where)+'</article>').join('')+'</section>';
}
function bridge(){
  return heading('两种游戏入口的编译快照。登记名称相同不代表稿件已经接入。')+
    '<div class="cards">'+data.targets.map(t=>{
      if(t.error) return '<section class="panel"><h3>'+esc(t.file)+'</h3><pre>'+esc(t.error)+'</pre></section>';
      const match=(id,table)=>{
        const other=table==='facts'?'claims':'facts';
        if(Object.hasOwn(t[other],id)) return '类型冲突';
        return Object.hasOwn(t[table],id)?'已登记':'待登记';
      };
      return '<section class="panel"><h3>'+esc(t.file)+'　'+(t.file==='test.ink'?'诊断':'正式')+'</h3>'+
        '<p>'+t.triggers.length+' 个触发入口 · '+t.people.length+' 位可交谈人物</p>'+
        ['facts','claims'].map(type=>'<h4>本稿'+(type==='facts'?'事实':'证词')+'</h4>'+
          Object.keys(book[type]).map(id=>'<div class="between">'+origin(id)+pill(match(id,type))+'</div>').join('')).join('')+
        '<h4>事件 → 游戏段落</h4>'+t.triggers.map(v=>'<p>'+esc([v.on,v.subject].filter(Boolean).join(' '))+
          ' → '+origin(v.knot)+(v.when?' · '+esc(v.when):'')+'</p>').join('')+'</section>';
    }).join('')+'</div>';
}
function search(q){
  const match=s=>JSON.stringify(s).toLowerCase().includes(q.toLowerCase());
  const results = [
    ...book.lines.filter(match).map(l=>lineRow(l)+jump(l.scene)),
    ...Object.entries(book.scenes).filter(match).map(([k,s])=>jump(k)+origin(s.where)),
    ...Object.entries(data.people).filter(match).map(([id,p])=>button(esc(p.zh)+' · '+esc(p.name),'person',id)),
    ...book.tasks.filter(match).map(t=>button('任务 · '+esc(t.title),'view','tasks')),
    ...book.clues.filter(match).map(c=>button('伏笔 · '+esc(c.note),'view','clues')),
    ...data.relations.filter(([a,r,b])=>match([a,r,b,who(a),who(b)])).map(([a,r,b])=>button(esc(who(a)+' · '+r+' → '+who(b)),'person',a)),
    ...book.assets.filter(match).map(a=>button('演出 · '+esc(a.name),'scene',a.at)),
    ...book.effects.filter(e=>match([e,caption(e.key)])).map(e=>origin(e.where)+' '+esc(e.fn)+' '+esc(caption(e.key))+' '+(e.scene?jump(e.scene):'')),
    ...data.plan.filter(match).map(beat),
    ...data.timeline.filter(match).map(t=>button(esc(t.cells.join(' · ')),'view','history'))
  ];
  return '<h1>检索结果 · '+results.length+'</h1><section class="panel">'+results.map(r=>'<div class="hit">'+r+'</div>').join('')+'</section>';
}
function draw(){
  const q=$('search').value.trim();
  $('main').innerHTML=q?search(q):({graph,lines:dialogue,tasks,cast,plan,history,clues,assets,bridge})[view]();
  for(const el of $('nav').querySelectorAll('button')) el.classList.toggle('on',!q && el.dataset.key===view);
}
function move(next){
  view=next;
  group='';
  $('search').value='';
  $('dialog').close();
  draw();
  window.scrollTo(0,0);
}
function modal(title,content){
  $('dialog').innerHTML='<div class="between"><h2>'+esc(title)+'</h2>'+button('关闭','close')+'</div>'+content;
  if(!$('dialog').open) $('dialog').showModal();
}
function advance(choice){
  const {text,fields,options,end}=run.next(choice);
  if (text) $('transcript').insertAdjacentHTML('beforeend',text.startsWith('@')?
    '<p>'+pill(text)+' '+esc(fields.ms?fields.ms+' ms':'')+'</p>':
    lineRow({speaker:fields.speaker,id:fields.id,en:text,zh:book.zh[fields.id]}));
  $('transcript').scrollTop=$('transcript').scrollHeight;
  $('controls').innerHTML=options.length?options.map(o=>button(esc(o.text)+'<br>'+esc(book.zh[o.id]),'choose',o.id)).join(''):
    end?'<b>排演结束</b>':button(fields.wait?'模拟事件 · '+esc(fields.wait):'继续 →','next','','solid');
  $('changes').textContent=run.log.map(caption).join(' · ')||'尚无新增记录';
  $('status').innerHTML=taskRows(run.story);
}
function play(start){
  run=rehearsal(book,start,{facts:Object.keys(seed.facts),claims:Object.keys(seed.claims)});
  modal('排演 · '+name(start),'<p>独立副本 · 等待事件由你模拟。关闭后丢弃全部变化。</p><div class="preview"><div><div id="transcript"></div><div id="controls"></div></div><aside><h4>新增事实与证词</h4><p id="changes"></p><div id="status"></div></aside></div>');
  advance();
}
function download(voice){
  const rows=book.lines.filter(l=>!voice||l.speaker==='voice').map(l=>[l.id,l.scene,who(l.speaker),l.en,l.zh,l.where]);
  rows.unshift(['ID','段落','人物','English','中文','来源']);
  const csv=rows.map(row=>row.map(v=>'"'+String(v).replace(/^[=+@-]/,"'$&").replaceAll('"','""')+'"').join(',')).join('\r\n');
  const link=document.createElement('a');
  link.download=book.slug+(voice?'-voice':'-translation')+'.csv';
  link.href=URL.createObjectURL(new Blob(['\ufeff',csv],{type:'text/csv'}));
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),1000);
}
document.addEventListener('click',e=>{
  const el=e.target.closest('[data-action]');
  if(!el) return;
  const {action,key}=el.dataset;
  switch(action){
    case 'view': move(key); break;
    case 'scene':
      scene=key;
      if(view!=='graph'||$('search').value) move('graph');
      else { $('dialog').close(); draw(); }
      document.querySelector('.stop.active').scrollIntoView({block:'nearest'});
      if(innerWidth<850) document.querySelector('.inspector').scrollIntoView({block:'start'});
      break;
    case 'group': group=key==='全部'?'':key; draw(); break;
    case 'person': person=key; move('cast'); if(innerWidth<850) document.querySelector('.inspector').scrollIntoView(); break;
    case 'reset': seed=storyRecord.fresh(); draw(); break;
    case 'play': play(key||book.entry); break;
    case 'next': advance(); break;
    case 'choose':
      $('transcript').insertAdjacentHTML('beforeend',lineRow(book.lines.find(l=>l.id===key)));
      advance(key); break;
    case 'close': $('dialog').close(); break;
    case 'source': modal(name(key),origin(book.scenes[key].where)+'<pre>'+esc(book.scenes[key].source)+'</pre>'); break;
    case 'voice': case 'export': download(action==='voice'); break;
  }
});
$('book').onchange=()=>{book=data.books.find(b=>b.slug===$('book').value);resetBook();move('graph');};
$('main').onchange=e=>{
  const {checked,value,dataset:{type}}=e.target;
  if (!checked) delete seed[type][value];
  else storyRecord[type==='facts'?'learn':'hear'](seed,value,'preview');
  draw();
};
$('search').oninput=()=>{draw();window.scrollTo(0,0);};
document.addEventListener('keydown',e=>{
  if(e.key==='/' && !$('dialog').open && document.activeElement!==$('search')){
    e.preventDefault();$('search').focus();
  }
});
resetBook();
draw();
