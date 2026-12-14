'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');

const bundles = {a:'game.4cef162764f569c7.js', b:'game.9674b79eeb3c673d.js', launch:'game.3efb68f9c2ee0e91.js'};
const mime = {js:'text/javascript; charset=utf-8', json:'application/json', css:'text/css; charset=utf-8', glb:'model/gltf-binary',
  jpg:'image/jpeg', png:'image/png', webp:'image/webp', mp3:'audio/mpeg', mp4:'video/mp4', woff2:'font/woff2'};

function isolateStorage(prefix) {
  if (navigator.serviceWorker?.controller) return;
  for (const name of ['localStorage', 'sessionStorage']) {
    const store=window[name];
    const capture=new URLSearchParams(location.search).get('capture');
    const namespace=(name==='sessionStorage' || prefix.startsWith('wake633/launch/')) && /^[a-f0-9]{32}$/.test(capture) ? prefix+capture+'/' : prefix;
    const keys=()=>Array.from({length:store.length}, (_,i)=>store.key(i)).filter(k=>k.startsWith(namespace)).map(k=>k.slice(namespace.length));
    const api={getItem:key=>name==='localStorage' && prefix.startsWith('wake633/launch/') &&
      new URLSearchParams(location.search).has('qaMirror') && String(key).startsWith('lone-sail.render-level.') ?
      '4' : store.getItem(namespace+key), setItem:(key,value)=>store.setItem(namespace+key,value),
      removeItem:key=>store.removeItem(namespace+key), clear:()=>keys().forEach(key=>store.removeItem(namespace+key)),
      key:i=>keys()[i] ?? null};
    Object.defineProperty(window,name,{value:new Proxy(Object.create(null),{
      get:(_,key)=>key==='length' ? keys().length : Object.hasOwn(api,key) ? api[key] :
        typeof key==='string' ? api.getItem(key) ?? undefined : undefined,
      set:(_,key,value)=>{api.setItem(key,value); return true;},
      deleteProperty:(_,key)=>{api.removeItem(key); return true;},
      ownKeys:keys,
      getOwnPropertyDescriptor:(_,key)=>api.getItem(key)===null ? undefined : {configurable:true, enumerable:true}
    })});
  }
  if (prefix.startsWith('wake633/launch/')) { const id=new URLSearchParams(location.search).get('capture'); if (/^[a-f0-9]{32}$/.test(id)) prefix+=id+'/'; }
  const db=indexedDB;
  // Retain the exact IDBFactory wrapper with the private open/deleteDatabase methods.
  Object.defineProperty(window,'indexedDB',{value:db});
  for (const name of ['open','deleteDatabase']) {
    const call=db[name].bind(db);
    Object.defineProperty(db,name,{value:(key,...args)=>call(prefix+key,...args)});
  }
  if (db.databases) {
    const list=db.databases.bind(db);
    Object.defineProperty(db,'databases',{value:async()=>(await list()).filter(d=>d.name?.startsWith(prefix))
      .map(d=>({...d,name:d.name.slice(prefix.length)}))});
  }
  if (typeof BroadcastChannel==='function') {
    window.BroadcastChannel=class extends BroadcastChannel { constructor(name){super(prefix+name);} };
  }
  window.wake633Isolated=true;
}

function loadArm(arm, dir) {
  const root=fs.realpathSync(dir), bundle=bundles[arm];
  const hash=createHash('sha256').update(fs.readFileSync(path.join(root,bundle))).digest('hex');
  const shell=fs.readFileSync(path.join(root,'index.html'),'utf8');
  const cache=/<script>window\.lonelySailRelease=\(function cacheClient\([\s\S]*?<\/script>/g;
  const entry=new RegExp('(<script data-game="'+bundle.replaceAll('.','\\.')+'"[^>]*>)([\\s\\S]*?)(</script>)','g');
  // A/B use the released shell; the QA launch build has its own early trace and no PWA installer.
  const diagnostic = arm==='launch';
  if (!hash.startsWith(bundle.split('.')[1]) || [...shell.matchAll(cache)].length!==(diagnostic ? 0 : 1) ||
    [...shell.matchAll(entry)].length!==1 || diagnostic && !shell.includes('window.qaColourDeparture = {'))
    throw Error('Unexpected #633 build for preview '+arm);
  const label = diagnostic ? '启航诊断' : 'A/B 预览';
  const html=shell.replace(cache,'').replace(/<head[^>]*>/, head=>head+
    '<script>('+isolateStorage+')('+JSON.stringify('wake633/'+arm+(arm==='launch'?'/mirror-ab/':'/'))+')</script>')
    .replace(entry,(_,tag,script,end)=>tag+'if(window.wake633Isolated){\n'+script+
      '\n}else{LoneSailCover.showError("'+label+'无法隔离存档或已被本机站点缓存接管。");}'+end);
  return {root,bundle,html};
}

function wake633Preview(a,b,launch,gameRequested) {
  if (!a && !b && !launch) return null;
  if (Boolean(a) !== Boolean(b)) throw Error('Set both LAB_WAKE633_A and LAB_WAKE633_B to the prepared dist directories');
  const arms=a ? {a:loadArm('a',a), b:loadArm('b',b)} : {};
  if (launch) arms.launch=loadArm('launch',launch);
  return async (request,response,url)=>{
    const route=url.pathname.match(/^\/wake633\/([ab]|launch)(?:\/(.*))?$/);
    if (!route) return false;
    const [,arm,name]=route, build=arms[arm], noStore={'cache-control':'no-store','x-content-type-options':'nosniff'};
    const send=(status,headers,body)=>{response.writeHead(status,{...noStore,...headers});response.end(body);return true;};
    if (!build) return false;
    if (request.method!=='GET' && request.method!=='HEAD') return send(405,{allow:'GET, HEAD'});
    if (arm==='launch') {
      if (name===undefined || name==='' || name==='index.html') {
        if ([...url.searchParams.keys()].some(key=>key!=='seed' && key!=='qaColour' && key!=='qaY' && key!=='qaMirror' && !(key==='graphics' && url.searchParams.get(key)==='safe') && key!=='capture'))
          return send(400,{'content-type':'text/plain; charset=utf-8'},'Use the ordinary launch with qaColour and optional qaY only.');
        if (name===undefined) return send(302,{location:'/wake633/launch/'+url.search});
      }
    } else if (name===undefined || (name==='' || name==='index.html') && !url.searchParams.has('practice')) {
      const query=new URLSearchParams(url.search);
      if (!query.has('practice')) query.set('practice','');
      if (!query.has('scene')) query.set('scene','glass-lagoon');
      if (!query.has('seed')) query.set('seed','9848');
      return send(302,{location:'/wake633/'+arm+'/?'+query});
    }
    if (name==='' || name==='index.html') {
      const capture = url.searchParams.get('capture');
      const tracked = request.method==='GET' && /^[a-f0-9]{32}$/.test(capture) && gameRequested?.(capture,arm);
      return send(200,{'content-type':'text/html; charset=utf-8', 'content-security-policy':"worker-src 'none'; frame-ancestors 'none'"},
        request.method==='HEAD' ? undefined : tracked ? (arm==='launch' ? automation(build.html,capture) : wakePage(build.html,capture)) : build.html);
    }
    const ext=path.extname(name).slice(1);
    if (!Object.hasOwn(mime,ext) || name!==build.bundle && !/^(?:glsl\.[a-f0-9]{16}\.json|assets\/(?:[\w-]+\/)+[\w-]+\.[a-f0-9]{16}\.[a-z0-9]+)$/.test(name))
      return send(404,{'content-type':'text/plain; charset=utf-8'},'not found');
    const file=await fs.promises.realpath(path.join(build.root,name)).catch(()=>null);
    if (!file?.startsWith(build.root+path.sep)) return send(404,{'content-type':'text/plain; charset=utf-8'},'not found');
    const data=request.method==='HEAD' ? undefined : await fs.promises.readFile(file);
    return send(200,{'content-type':mime[ext]},data);
  };
}

module.exports = {wake633Preview};

// Local QA only. Keep a real tap if the player gets there before the automatic click.
function wakePage(html,id) {
  const page=require('./wake633-capture.cjs').injectWake633Capture(html);
  return page.replace('</head>',()=>'<script>('+autoStart.toString()+')('+JSON.stringify(id)+');</script></head>');
}
function automation(html,id) {
  return html.replace('if (!event.isTrusted || !event.target.closest', 'if (!event.target.closest')
    .replace("now - firstUnderway < 8000", "now - firstUnderway < 15000").replace("setTimeout(offerReport, 8200)", "setTimeout(offerReport, 15200)")
    .replace('frames.push(frame);', 'frames.push(frame); if ([1,100,250,500].includes(frames.length)) window.markDeparture("sample"+frames.length);')
    .replace("mark('launch');", "mark(event.isTrusted ? 'launch' : 'automatic-launch'); if (!event.isTrusted) window.markDeparture('autoLaunch');")
    .replace('    if (reportButton) return;', `    if (reportButton) return;
    window.markDeparture("reporting"); uploadDeparture(report(), "${id}");`)
    .replace('</head>', '<script>('+autoStart.toString()+')('+JSON.stringify(id)+');</script></head>');
}
function autoStart(id) {
  window.markDeparture = phase => navigator.sendBeacon?.('/lab/departure/'+id+'/phase', JSON.stringify({phase}));
  window.markDeparture('gameStarted');
  window.uploadDeparture = async (data,id) => {
    data.testDB=window.sailQA?.Ledger?.db?.name;
    if (document.documentElement.dataset.boot==='error') {
      data.failure={stage:document.documentElement.dataset.failStage,text:document.getElementById('err')?.textContent?.slice(0,4000)};
    }
    try {
      const response = await fetch('/lab/departure/'+id,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
      if (response.ok && (await response.json()).saved) location.replace('/lab?device=iphone&auto=1');
      else window.markDeparture('rejected');
    } catch (error) { window.markDeparture('uploadError'); console.error('启航诊断回传失败，可用保存按钮',error); }
  };
  if (window.wake633Capture) {
    window.addEventListener('error',()=>window.markDeparture('scriptError'),{once:true});
    document.addEventListener('visibilitychange',()=>window.markDeparture(document.hidden?'hidden':'visible'));
    window.addEventListener('pagehide',()=>window.markDeparture('leaving'),{once:true});
    window.addEventListener('wake633capture',event=>{
      window.markDeparture('reporting');
      window.uploadDeparture(event.detail,id);
    },{once:true});
    return;
  }
  const start = () => {
    if (document.hidden) return;
    document.removeEventListener('visibilitychange',start);
    setTimeout(()=>{
      if (document.hidden) return document.addEventListener('visibilitychange',start);
      if (window.qaColourDeparture?.report().clickedAt === null) document.getElementById('launch').click();
    },600);
  };
  document.addEventListener('visibilitychange',start);
  document.addEventListener('DOMContentLoaded',start,{once:true});
}
function navigateDeparture(id,mode) {
  const seed=mode.startsWith('pre-') ? mode.slice(4) : '9848';
  if (mode.startsWith('pre-')) mode='pre';
  const navigate = () => {
    if (document.hidden) return;
    document.removeEventListener('visibilitychange',navigate);
    navigator.sendBeacon?.('/lab/departure/'+id+'/phase', JSON.stringify({phase:'navigating'}));
    const path = mode==='a' || mode==='b' ? '/wake633/'+mode+'/?practice&scene=glass-lagoon&seed=9848&wakeCapture=1' : '/wake633/launch/?seed='+seed+'&qaColour='+(['pre','split','mrt'].includes(mode) ? 'blocks&qaMirror='+mode : mode);
    top.location.replace(path+'&capture='+id);
  };
  if (document.hidden) document.addEventListener('visibilitychange',navigate);
  else navigate();
}

function departureJob(out,tryGpuLock,body) {
  const flag=path.join(out,'departure-once'), statusDir=path.join(out,'departure-status');
  const statusFile=id=>path.join(statusDir,id+'.json');
  const json='application/json';
  let active;
  function write(file,value) {
    fs.writeFileSync(file+'.tmp',JSON.stringify(value));
    fs.renameSync(file+'.tmp',file);
  }
  function save(state) {
    fs.mkdirSync(statusDir,{recursive:true});
    write(statusFile(state.id),state);
  }
  function finish(status,now) {
    const {state,lock}=active;
    state.status=status;
    state.finishedAt=now;
    state.stages[status]=now;
    active=null;
    try { save(state); }
    finally { lock.release(); }
  }
  function expire(now=Date.now()) {
    if (active && now>=active.state.deadline) finish('timeout',now);
  }
  function mark(id,phase) {
    expire();
    if (active?.state.id!==id) return false;
    if (active.state.stages[phase]===undefined) {
      active.state.stages[phase]=Date.now();
      save(active.state);
    }
    return true;
  }
  function offer() {
    expire();
    if (active || !fs.existsSync(flag)) return;
    const mode=fs.readFileSync(flag,'utf8').trim();
    if (!['flash','blocks','a','b','pre','split','mrt'].includes(mode) && !/^pre-[0-9]{1,6}$/.test(mode)) return;
    if ((mode==='a'||mode==='b') && !process.env.LAB_WAKE633_A) return;
    const lock=tryGpuLock('ordinary launch '+mode,'iphone');
    if (!lock) return;
    const id=require('node:crypto').randomBytes(16).toString('hex'), now=Date.now();
    const state={id,mode,device:'iphone',status:'running',deadline:now+160000,stages:{offered:now}};
    try {
      fs.renameSync(flag,path.join(out,'departure-'+id+'.started'));
      save(state);
    } catch (error) {
      lock.release();
      throw error;
    }
    active={state,lock};
    return {url:'/lab/departure/'+id,label:'普通启航 · '+mode};
  }
  async function handle(request,url,send) {
    const route=url.pathname.match(/^\/lab\/departure\/([a-f0-9]{32})(?:\/(status|phase))?$/);
    if (!route) return false;
    const [,id,action]=route;
    expire();
    if (action==='status' && request.method==='GET') {
      const file=statusFile(id);
      if (!fs.existsSync(file)) return false;
      send(200,json,fs.readFileSync(file,'utf8'));
      return true;
    }
    if (active?.state.id!==id) return false;
    if (action==='phase' && request.method==='POST') {
      const {phase}=await body(request);
      if (!['navigating','gameStarted','autoLaunch','scriptError','hidden','visible','leaving','reporting','uploadError','rejected','sample1','sample100','sample250','sample500','finalizing'].includes(phase) || !mark(id,phase)) return false;
      send(200,json,'{"saved":true}');
      return true;
    }
    if (action) return false;
    const {mode}=active.state;
    if (request.method==='GET') {
      if (!mark(id,'redirectRequested')) return false;
      send(200,'text/html; charset=utf-8','<script>('+navigateDeparture+')('+JSON.stringify(id)+','+JSON.stringify(mode)+');</script>');
      return true;
    }
    if (request.method!=='POST' || request.headers['content-type']!=='application/json') return false;
    const data=await body(request);
    expire();
    if (active?.state.id!==id) return false;
    const wake=mode==='a'||mode==='b';
    if (wake ? data.schema!=='lonelysail.wake633/1' || data.arm!==mode || data.bundle!==bundles[mode] ||
      data.seed!==9848 || data.scene!=='glass-lagoon' || !Array.isArray(data.samples) || !data.stop :
      data.schema!=='lonelysail.qa-colour-departure/1' || !Array.isArray(data.marks)) return false;
    write(path.join(out,(wake?'wake-':'departure-')+id+'.json'),{bundle:wake?bundles[mode]:bundles.launch,mode,data});
    finish(data.failure || wake && data.stop!=='complete' ? 'failed' : 'completed',Date.now());
    send(200,json,'{"saved":true}');
    return true;
  }
  return {offer,handle,expire, running:()=>!!active, gameRequested:(id,arm)=>arm===(['a','b'].includes(active?.state.mode)?active.state.mode:'launch') && mark(id,'gameRequested')};
}
module.exports.departureJob=departureJob;
