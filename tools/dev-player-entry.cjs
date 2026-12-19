'use strict';
const {config}=require('./dev-player-boot.cjs');
const {DEV_ARTIFACT}=require('./dev-panel-core.cjs');

module.exports=function developerPlayerEntry(authorization) {
  const p=config(authorization.origin,authorization.buildId);
  const scenario=authorization.scenario===true;
  return `
(async()=>{
  const p=${JSON.stringify(p)};
  if(location.origin!==p.origin || window.top!==window || !isSecureContext ||
     document.documentElement.dataset.lonelysailDevPanel!==p.buildId ||
     localStorage.getItem('lonelysail.dev-origin.v1')!==p.buildId ||
     ['RTCPeerConnection','WebSocket','WebTransport','EventSource'].some(name=>typeof window[name]!=='undefined'))throw Error(${JSON.stringify('Developer player boot proof missing: '+DEV_ARTIFACT)});
  const q=new URLSearchParams(location.search);
  if(q.has('test')||q.has('practice'))throw Error('Use the ordinary game selector for developer tests');
  ${scenario?`if(typeof window.__devBlockFiles!=='function')throw Error('Scenario import guard missing');
  window.__devBlockFiles();delete window.__devBlockFiles;
  for(const name of ['new-game','save-import','save-export','save-previous','boot-reload']){
    const button=document.getElementById(name);
    if(button){
      button.disabled=true;
      button.title=document.documentElement.dataset.gameLanguage==='zh'
        ?'请关闭测试窗口，再开一个新的隔离航程。'
        :'Close this test window to start a fresh isolated voyage.';
    }
  }`:''}
  // Dynamic imports keep every player module (including stores) after proof.
  await import('./src/game-entry.js');
  const [{createDevPanelCore},{initManualTestPanel},{voyageSlot},{Weather,OVR},{Boat},{voyageRate},{modalPaused},{PassagePilot}]=await Promise.all([
    import('./dev-panel-core.cjs'),import('./dev-panel-ui.mjs'),import('./src/storage/keys.js'),
    import('./src/world/weather.js'),import('./src/vessels/boat-state.js'),import('./src/startup/frame-loop.js'),
    import('./src/ui/voyage-pause.js'),import('./src/navigation/pilotage.js')]);
  const core=createDevPanelCore({developerBuild:true,mode:voyageSlot,readSnapshot:()=>{
    const wind=Weather.cur?.wind;
    return {hour:Weather.hour,windMps:wind,speedMps:Math.hypot(Boat.u,Boat.v),clockPaused:Weather.paused};
  }});
  // The existing three player modes and the ordinary frame loop are still in use.
  // This invokes the private UI only in the compiled, origin-proved variant.
  const root=document.documentElement, host=document.body, tools=document.getElementById('actions');
  if(!tools)throw Error('Developer panel slot is unavailable');
  const opener=document.createElement('button');
  const locale=()=>root.dataset.gameLanguage==='zh'?'zh':'en';
  opener.type='button';opener.className='hud-button';opener.hidden=true;
  opener.textContent=locale()==='zh'?'测试':'Test';tools.append(opener);
  const denied=()=>core.apply();
  const adapter=Object.freeze({
    canOpen:()=>root.dataset.boot==='ready' && !document.querySelector('dialog[open]') && core.canOpen(),
    getState(){
      const ready=root.dataset.boot==='ready'&&core.open(), read=ready&&core.getState();
      const value=ready?Weather.ovr:-1;
      return Object.freeze({active:false,editable:false,canPick:false,chartPicking:false,selectedPosition:null,
        weatherOptions:[{value,label:value<0?(locale()==='zh'?'自然':'Natural'):(OVR[value]?.name||'—')}],weatherPreset:value,
        windSpeed:read?.windMps??null,windFrom:read?.windFrom??null,clockMinutes:Number.isFinite(read?.hour)?Math.floor((read.hour%24+24)%24*60):0,
        simulationRate:ready?voyageRate():1,simulationPaused:ready&&modalPaused(PassagePilot.target)});
    },
    subscribe(fn){
      const timer=setInterval(fn,500);
      return ()=>clearInterval(timer);
    },
    apply:denied,armChartPick:denied,placeSelected:denied,restoreNatural:denied,leaveTest:denied
  });
  ${scenario?`const [{createScenarioBinding},{connectWeatherScenario},{Waves},{bearingDeg},{connectChartPlacement},{mountNearbyWater}]=await Promise.all([
    import('./dev-scenario-binding.mjs'),import('./src/dev/scenario-weather-runtime.js'),
    import('./src/world/waves.js'),import('./src/core/math.js'),import('./dev-chart-world.mjs'),import('./dev-chart-nearby-ui.mjs')]);
  let liveUntil=0, stopped=false, armed=false;
  let timer=null, activeProbe=null;
  const ownLocation=()=>location.origin===p.origin && location.pathname==='/' &&
    ['', '?voyage=free','?voyage=hardcore'].includes(location.search) && !location.hash;
  const prove=()=>!stopped && ownLocation() && window.top===window && isSecureContext &&
    localStorage.getItem('lonelysail.dev-origin.v1')===p.buildId &&
    document.documentElement.dataset.lonelysailDevPanel===p.buildId && !navigator.serviceWorker.controller &&
    ['RTCPeerConnection','WebSocket','WebTransport','EventSource'].every(name=>typeof window[name]==='undefined') &&
    performance.now()<liveUntil;
  const halt=()=>{stopped=true;clearTimeout(timer);activeProbe?.abort();binding.revoke();};
  const status=document.createElement('p');status.setAttribute('role','status');
  const binding=createScenarioBinding({prove,connect:connectWeatherScenario,connectPlacement:connectChartPlacement,
    base:{...adapter,getState(){return {...adapter.getState(),weatherOptions:[
      {value:-1,label:locale()==='zh'?'自然':'Natural'},...OVR.map((x,value)=>({value,label:x.name}))]};}},
    readActual(){
      const speed=Weather.cur?.wind,theta=Waves.windAng,hour=Weather.hour;
      return {windSpeed:Number.isFinite(speed)&&speed>=0?speed:null,
        windFrom:speed>0&&Number.isFinite(theta)?bearingDeg(Math.PI-theta):null,
        clockMinutes:Number.isFinite(hour)&&hour>=0&&hour<24?hour*60:null};
    },
    onExit(){halt();status.textContent=locale()==='zh'?'测试已结束；测试中的航程不会撤回。请关闭此测试页面。':'Test ended. Earlier test activity was not undone. Close this test page.';}
  });
  async function heartbeat(){
    if(stopped)return;
    const begin=performance.now();const ctl=new AbortController();activeProbe=ctl;
    const deadline=setTimeout(()=>ctl.abort(),600);
    try{
      const r=await fetch('/__dev-live',{cache:'no-store',credentials:'omit',redirect:'error',signal:ctl.signal});
      if(!stopped&&r.status===204&&r.headers.get('x-dev-build')===p.buildId&&ownLocation()){
        liveUntil=begin+900;
      }else{liveUntil=0;if(armed)halt();}
    }catch{liveUntil=0;if(armed)halt();}
    finally{clearTimeout(deadline);activeProbe=null;if(!stopped)timer=setTimeout(heartbeat,250);}
  }
  const cleanup=initManualTestPanel({adapter:binding.adapter,host,opener,fallbackFocus:document.getElementById('c')||opener,locale});
  const panel=document.getElementById('manual-test-panel');
  const stopNearby=mountNearbyWater({panel,adapter:binding.adapter,locale});
  window.addEventListener('pagehide',stopNearby,{once:true});
  const enable=document.createElement('button');enable.type='button';enable.className='hud-button';
  const sync=()=>{enable.textContent=locale()==='zh'?'启用测试':'Enable testing';
    enable.disabled=!document.documentElement.hasAttribute('data-underway')||!binding.canActivate();
    enable.hidden=armed||stopped;};
  const interval=setInterval(sync,250);
  const help=document.createElement('p');
  help.textContent=locale()==='zh'?'恢复自然条件仅清除天气和风的测试设置，不会撤回航程。':'Restore natural conditions clears only test weather and wind, not voyage progress.';
  panel?.append(enable,help,status);sync();
  // Lifecycle revocation is independent of UI. Normal stock starts stay original.
  enable.addEventListener('click',ev=>{if(enable.disabled)return;const result=binding.activate(ev);armed=result.ok;sync();});
  for(const kind of ['pagehide','popstate','hashchange'])window.addEventListener(kind,halt,{once:true});
  navigator.serviceWorker.addEventListener('controllerchange',halt,{once:true});
  window.addEventListener('pagehide',()=>clearInterval(interval),{once:true});
  heartbeat();`:`const cleanup=initManualTestPanel({adapter,host,opener,fallbackFocus:document.getElementById('c')||opener,locale});`}
  window.addEventListener('pagehide',()=>{
    cleanup?.();core.safeRestore();opener.remove();
  },{once:true});
})().catch(error=>{
  const status=document.querySelector('#err');
  if(status)status.textContent=error.message;
  else console.error(error);
});`;
};
