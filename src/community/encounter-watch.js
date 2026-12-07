const EncounterWatch = {
  network:null,

  init() {
    const endpoint=bootRoot.dataset.communityApi;
    if (!endpoint || !globalThis.RTCPeerConnection || !globalThis.crypto?.subtle || !globalThis.indexedDB) return;
    const panel=byId('chart-encounters'), start=byId('encounter-toggle');
    const watch=byId('encounter-watch'), leave=byId('encounter-leave');
    const chartStatus=byId('encounter-chart-status'), deckStatus=byId('encounter-deck-status');
    const messages={
      idle:'', connecting:'正在连接信令…', searching:'正在搜寻附近玩家…',
      negotiating:'发现船只，正在尝试直连…', connected:'已与附近玩家直连',
      retrying:'连接中断，正在重试…', superseded:'已在另一个标签页开启偶遇。',
      unavailable:'暂时无法联机，可以继续单机航行。',
      paused:'回到正常速度自由航行后继续搜寻。',
      offline:'网络已断开，可以继续单机航行。'
    };
    let requested=false, suspended=false, timer=null;
    const show=state=>{
      if (panel.dataset.state===state) return;
      const message=messages[state] ?? messages.unavailable;
      panel.dataset.state=state;
      watch.dataset.state=state;
      chartStatus.textContent=message;
      deckStatus.textContent=message;
    };
    const eligible=()=>underway && !runtimeHalted && !fromRlyeh && voyage?.site!=='temple' &&
      !TempleView.active && !CampShore.active && !PassagePilot.target && !manualPace.fast;
    const network=new EncounterNetwork({
      endpoint,
      getPose:()=>eligible() && !document.hidden && !suspended ?
        {x:Weather.absX(),z:Weather.absZ(),heading:Boat.heading,ship:Boat.ship.id,sail:Boat.area} : null,
      isShip:id=>FLEET.some(ship=>ship.id===id),
      onStatus:state=>{ if (requested && state!=='idle') show(state); },
      onPose:pose=>EncounterVessel.receive(pose),
      onPeerLost:()=>EncounterVessel.clear()
    });
    this.network=network;

    function sync() {
      if (!requested) return;
      if (document.hidden || suspended) { network.stop(); return; }
      if (navigator.onLine===false) { network.stop(); show('offline'); return; }
      if (!eligible()) { network.stop(); show('paused'); return; }
      network.start();
    }
    function disable() {
      requested=false;
      clearInterval(timer);
      timer=null;
      network.stop();
      watch.hidden=true;
      start.textContent='开启偶遇';
      start.setAttribute('aria-pressed','false');
      show('idle');
    }
    start.addEventListener('click',()=>{
      if (requested) { disable(); return; }
      requested=true;
      start.textContent='关闭偶遇';
      start.setAttribute('aria-pressed','true');
      watch.hidden=false;
      sync();
      timer=setInterval(sync,500);
    });
    leave.addEventListener('click',disable);
    document.addEventListener('visibilitychange',sync);
    addEventListener('online',sync);
    addEventListener('offline',sync);
    document.addEventListener('freeze',()=>{ suspended=true; sync(); });
    document.addEventListener('resume',()=>{ suspended=false; sync(); });
    addEventListener('pagehide',disable);
    panel.hidden=false;
  }
};
