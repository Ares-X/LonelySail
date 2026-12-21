import { UI } from '../voyage/aboard.js';
import { byId } from '../ui/dom.js';
import { readLocal as readStorage, writeLocal as writeStorage } from '../storage/keys.js';
import { bootRoot } from '../startup/cover-state.js';
import { DEPARTURE, Globe } from '../world/geography.js';
import { communityV1 } from './world-v1.js';
import { Weather } from '../world/weather.js';
import { Chart } from '../navigation/chart.js';
import { applyCommunityText, communityText } from './player-text.js';
const badRequestText={
  INVALID_TEXT:'bottleBadText', INVALID_POSITION:'bottleBadPosition',
  INVALID_WORLD:'bottleBadWorld', INVALID_CURSOR:'bottleBadCursor'
};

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
      status.textContent=communityText('bottleOutside');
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
      applyCommunityText(panel);
      panel.showModal();
      if (enabled.checked && canUseLocalWaters()) status.textContent=communityText('bottleReady');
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
          article.append(button(communityText('bottleWithdraw'),()=>run(async signal=>{
            await request('/v1/bottles/'+encodeURIComponent(bottle.id),{method:'DELETE',signed:true,signal});
            if (!isCurrent(signal)) return;
            render(rows.filter(item=>item.id!==bottle.id),'mine');
            status.textContent=communityText('bottleWithdrawn');
          })));
        } else {
          article.append(button(communityText('bottleMark'),()=>{
            if (!Chart.markSharedWaypoint(bottle.x,bottle.z)) {
              status.textContent=communityText('bottleUnsafe');
              return;
            }
            panel.close();
          }),button(communityText('bottleHide'),()=>{
            hide(bottle.id,article);
            status.textContent=communityText('bottleHidden');
          }),button(communityText('bottleReport'),()=>run(async signal=>{
            await request('/v1/bottles/'+encodeURIComponent(bottle.id)+'/report',{method:'POST',signed:true,signal});
            if (!isCurrent(signal)) return;
            hide(bottle.id,article);
            status.textContent=communityText('bottleReported');
          })));
        }
        list.append(article);
      }
    }
    function run(action) {
      if (!panel.open || !enabled.checked || controller) return;
      const pending=new AbortController();
      controller=pending;
      const timeout=setTimeout(()=>pending.abort(new DOMException('Bottle request timed out','TimeoutError')),10000);
      actions.forEach(button=>{ button.disabled=true; });
      status.textContent=communityText('bottleConnecting');
      // Aborting fetch cannot interrupt a pending IndexedDB or WebCrypto operation.
      // Settle the UI deadline independently; aborted work cannot publish stale results.
      const aborted=new Promise((_,reject)=>{
        pending.signal.addEventListener('abort',()=>reject(pending.signal.reason),{once:true});
      });
      Promise.race([aborted,action(pending.signal)]).catch(error=>{
        if (controller!==pending || !panel.open) return;
        if (error?.name==='TimeoutError') status.textContent=communityText('bottleTimeout');
        else if (error.status===429) status.textContent=communityText('bottleRate');
        else if (error.status===404) status.textContent=communityText('bottleGone');
        else if (error.status===400) status.textContent=communityText(Object.hasOwn(badRequestText,error.code) ? badRequestText[error.code] : 'bottleBadRequest');
        else if (error.status===409) status.textContent=communityText('bottleReplay');
        else status.textContent=communityText('bottleOffline');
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
        const detail=result.status===400 ? await result.json().catch(()=>null) : null;
        throw Object.assign(new Error(detail?.message || 'Bottle request failed'),{status:result.status,code:detail?.code});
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
      status.textContent=list.childElementCount ? communityText('bottleNearby') : communityText('bottleEmpty');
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
      status.textContent=bottles.length ? communityText('bottleMine') : communityText('bottleNoOwn');
    }));
    more.addEventListener('click',()=>{
      if (mode==='nearby' && cursor && canUseLocalWaters()) run(signal=>nearby(signal,true));
    });
    byId('sea-bottles-form').addEventListener('submit',event=>{
      event.preventDefault();
      if (!canUseLocalWaters()) return;
      const text=message.value.trim();
      if (!text) { status.textContent=communityText('bottleBlank'); return; }
      run(async signal=>{
        await request('/v1/bottles',{method:'POST',data:{...position(),text,world:1},signed:true,signal});
        if (!isCurrent(signal)) return;
        if (message.value.trim()===text) message.value='';
        rows=[]; mode=area=cursor=null;
        list.replaceChildren();
        more.hidden=true;
        status.textContent=communityText('bottleLaunched');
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
