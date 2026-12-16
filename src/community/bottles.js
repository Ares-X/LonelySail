import { UI } from '../voyage/aboard.js';
import { byId } from '../ui/dom.js';
import { readLocal as readStorage, writeLocal as writeStorage } from '../storage/keys.js';
import { bootRoot } from '../startup/cover-state.js';
import { DEPARTURE, Globe } from '../world/geography.js';
import { communityV1 } from './world-v1.js';
import { Weather } from '../world/weather.js';
import { Chart } from '../navigation/chart.js';

const SeaBottles = {
  init() {
    const entry=byId('sea-bottles-open'), panel=byId('sea-bottles');
    const endpoint=bootRoot.dataset.communityApi;
    if (!entry || !endpoint || !globalThis.crypto?.subtle || !globalThis.indexedDB) return;
    const preference='lonelysail.bottles.enabled', blockKey='lonelysail.bottles.hidden';
    const enabled=byId('sea-bottles-enabled'), controls=byId('sea-bottles-controls');
    const list=byId('sea-bottles-list'), status=byId('sea-bottles-status');
    const more=byId('sea-bottles-more'), message=byId('sea-bottles-message');
    const actions=[byId('sea-bottles-nearby'),byId('sea-bottles-mine'),byId('sea-bottles-send'),more];
    const readLocal=(key,fallback)=>{
      try { return JSON.parse(readStorage(key)) ?? fallback; } catch { return fallback; }
    };
    const writeLocal=(key,value)=>writeStorage(key,JSON.stringify(value));
    const savedBlocks=readLocal(blockKey,[]);
    const blocked=new Set(Array.isArray(savedBlocks) ? savedBlocks.filter(id=>typeof id==='string').slice(-200) : []);
    let controller=null, mode=null, area=null, cursor=null, rows=[];
    const position=()=>{
      return {x:Globe.xNear(Math.round(Weather.absX()),DEPARTURE.x),z:Math.round(Weather.absZ())};
    };
    const canUseLocalWaters=()=>{
      if (communityV1.contains(Weather.absZ())) return true;
      status.textContent='此海域暂未开放投放和寻找漂流瓶。仍可查看或撤回自己的漂流瓶。';
      return false;
    };
    const isCurrent=signal=>panel.open && enabled.checked && !signal.aborted;
    const stop=()=>{
      controller?.abort();
      controller=null;
      actions.forEach(button=>{ button.disabled=false; });
      rows=[]; mode=area=cursor=null;
      list.replaceChildren();
      more.hidden=true;
      status.textContent='';
    };
    const hide=(id,article)=>{
      blocked.delete(id);
      blocked.add(id);
      if (blocked.size>200) blocked.delete(blocked.values().next().value);
      writeLocal(blockKey,[...blocked]);
      article.remove();
    };

    function open() {
      panel.showModal();
      if (enabled.checked && canUseLocalWaters()) status.textContent='可查看附近海域，或投放一封短笺。';
    }
    function render(next,nextMode,append=false) {
      mode=nextMode;
      rows=append ? [...new Map([...rows,...next].map(bottle=>[bottle.id,bottle])).values()] : next;
      list.replaceChildren();
      more.hidden=mode!=='nearby' || !cursor;
      for (const bottle of rows) {
        if (mode==='nearby' && blocked.has(bottle.id)) continue;
        const article=document.createElement('li');
        const text=document.createElement('p');
        text.textContent=bottle.text;
        article.append(text);
        const button=(label,click)=>{
          const control=document.createElement('button');
          control.type='button';
          control.textContent=label;
          control.addEventListener('click',click);
          return control;
        };
        if (mode==='mine') {
          article.append(button('撤回',()=>run(async signal=>{
            await request('/v1/bottles/'+encodeURIComponent(bottle.id),{method:'DELETE',signed:true,signal});
            if (!isCurrent(signal)) return;
            render(rows.filter(item=>item.id!==bottle.id),'mine');
            status.textContent='已撤回漂流瓶。';
          })));
        } else {
          article.append(button('标到海图',()=>{
            if (!Chart.markSharedWaypoint(bottle.x,bottle.z)) {
              status.textContent='瓶子的位置无法设为安全航点。';
              return;
            }
            panel.close();
          }),button('屏蔽',()=>{
            hide(bottle.id,article);
            status.textContent='已在此浏览器屏蔽这只瓶子。';
          }),button('举报',()=>run(async signal=>{
            await request('/v1/bottles/'+encodeURIComponent(bottle.id)+'/report',{method:'POST',signed:true,signal});
            if (!isCurrent(signal)) return;
            hide(bottle.id,article);
            status.textContent='已提交举报，并在此浏览器屏蔽这只瓶子。';
          })));
        }
        list.append(article);
      }
    }
    function run(action) {
      if (!panel.open || !enabled.checked || controller) return;
      const pending=new AbortController();
      controller=pending;
      const timeout=setTimeout(()=>pending.abort(new DOMException('请求超时','TimeoutError')),10000);
      actions.forEach(button=>{ button.disabled=true; });
      status.textContent='正在连接……';
      // Aborting fetch cannot interrupt a pending IndexedDB or WebCrypto operation.
      // Settle the UI deadline independently; aborted work cannot publish stale results.
      const aborted=new Promise((_,reject)=>{
        pending.signal.addEventListener('abort',()=>reject(pending.signal.reason),{once:true});
      });
      Promise.race([aborted,action(pending.signal)]).catch(error=>{
        if (controller!==pending || !panel.open) return;
        if (error?.name==='TimeoutError') status.textContent='漂流瓶请求超时。若刚才投放或撤回，请先查看我的漂流瓶确认状态。';
        else if (error.status===429) status.textContent='漂流瓶请求已达限额，请稍后再试。';
        else if (error.status===404) status.textContent='这只瓶子已漂远、过期或被撤回。';
        else if (error.status===400) status.textContent=error.message;
        else if (error.status===409) status.textContent='请求已处理，请查看漂流瓶状态。';
        else status.textContent='暂时无法连接漂流瓶服务。可以继续航行。';
      }).finally(()=>{
        clearTimeout(timeout);
        if (controller===pending) {
          controller=null;
          actions.forEach(button=>{ button.disabled=false; });
        }
      });
    }
    async function request(path,{method='GET',data,signed=false,signal}={}) {
      const url=new URL(path,endpoint), body=data===undefined ? '' : JSON.stringify(data);
      const headers={};
      if (data!==undefined) headers['Content-Type']='application/json';
      if (signed) {
        const {challenge}=await request('/v1/challenge',{signal});
        Object.assign(headers,await SeaBottles.signRequest({domain:'lonelysail:bottles:v1',url,method,challenge,body,signal}));
      }
      const result=await fetch(url,{method,headers,body:data===undefined ? undefined : body,
        credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store',signal});
      if (!result.ok) {
        const fallback='短笺或当前位置无法投放。';
        const detail=result.status===400 ? await result.json().catch(()=>null) : null;
        throw Object.assign(new Error(typeof detail?.message==='string' ? detail.message : fallback),{status:result.status});
      }
      return result.json();
    }
    async function nearby(signal,append=false) {
      const nextArea=append ? area : position();
      const query=new URLSearchParams({...nextArea,world:1});
      if (append && cursor) query.set('cursor',cursor);
      const result=await request('/v1/bottles?'+query,{signal});
      if (!isCurrent(signal)) return;
      // Commit the query position and cursor together with the displayed page.
      area=nextArea;
      cursor=result.nextCursor ?? null;
      render(result.bottles,'nearby',append);
      status.textContent=list.childElementCount ? '附近海域的漂流瓶' : '这片海域暂时没有漂流瓶。';
    }

    entry.hidden=false;
    entry.addEventListener('click',()=>{
      byId('chart').close();
      open();
    });
    panel.querySelector('.panel-close').addEventListener('click',()=>panel.close());
    panel.addEventListener('close',()=>{
      if (panel.open) return;
      stop();
      message.value='';
      if (!document.querySelector('dialog[open]:not(#port-office)')) {
        UI.togglePanel('chart',byId('port-office').open);
      }
      if (byId('chart').open) entry.focus();
    });
    enabled.checked=readLocal(preference,false)===true;
    controls.hidden=!enabled.checked;
    enabled.addEventListener('change',()=>{
      writeLocal(preference,enabled.checked);
      controls.hidden=!enabled.checked;
      if (!enabled.checked) { stop(); message.value=''; }
      else canUseLocalWaters();
    });
    actions[0].addEventListener('click',()=>{ if (canUseLocalWaters()) run(nearby); });
    actions[1].addEventListener('click',()=>run(async signal=>{
      const {bottles}=await request('/v1/bottles/mine',{signed:true,signal});
      if (!isCurrent(signal)) return;
      cursor=null;
      render(bottles,'mine');
      status.textContent=bottles.length ? '我的漂流瓶' : '你还没有投放漂流瓶。';
    }));
    more.addEventListener('click',()=>{
      if (mode==='nearby' && cursor && canUseLocalWaters()) run(signal=>nearby(signal,true));
    });
    byId('sea-bottles-form').addEventListener('submit',event=>{
      event.preventDefault();
      if (!canUseLocalWaters()) return;
      const text=message.value.trim();
      if (!text) { status.textContent='请先写一封短笺。'; return; }
      run(async signal=>{
        await request('/v1/bottles',{method:'POST',data:{...position(),text,world:1},signed:true,signal});
        if (!isCurrent(signal)) return;
        if (message.value.trim()===text) message.value='';
        rows=[]; mode=area=cursor=null;
        list.replaceChildren();
        more.hidden=true;
        status.textContent='已投放漂流瓶。';
      });
    });
    document.addEventListener('visibilitychange',()=>{
      if (document.hidden) stop();
    });
    addEventListener('pagehide',stop);
  },

  encode(bytes) {
    return btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
  },

  async signRequest({domain,url,method,challenge,body='',signal}) {
    if (typeof challenge!=='string' || challenge.length>512) throw new Error('Invalid challenge');
    signal.throwIfAborted();
    const key=await this.identity();
    signal.throwIfAborted();
    const canonical=[domain,url.origin,method,url.pathname+url.search,challenge,body].join('\n');
    const signature=await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},key.privateKey,new TextEncoder().encode(canonical));
    signal.throwIfAborted();
    return {'X-LS-Key':key.publicKey,'X-LS-Challenge':challenge,'X-LS-Signature':this.encode(signature)};
  },

  async identity() {
    const db=await new Promise((resolve,reject)=>{
      const open=indexedDB.open('lonelysail.community',1);
      open.onupgradeneeded=()=>open.result.createObjectStore('keys');
      open.onsuccess=()=>resolve(open.result);
      open.onerror=()=>reject(open.error);
    });
    try {
      const read=()=>new Promise((resolve,reject)=>{
        const query=db.transaction('keys','readonly').objectStore('keys').get('captain-v1');
        query.onsuccess=()=>resolve(query.result);
        query.onerror=()=>reject(query.error);
      });
      const existing=await read();
      if (existing) return existing;
      const pair=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},false,['sign','verify']);
      const identity={privateKey:pair.privateKey,publicKey:this.encode(await crypto.subtle.exportKey('raw',pair.publicKey))};
      try {
        await new Promise((resolve,reject)=>{
          const write=db.transaction('keys','readwrite');
          write.objectStore('keys').add(identity,'captain-v1');
          write.oncomplete=resolve;
          write.onabort=()=>reject(write.error);
        });
        return identity;
      } catch (error) {
        if (error?.name!=='ConstraintError') throw error;
        return await read();
      }
    } finally { db.close(); }
  }
};

export { SeaBottles };
