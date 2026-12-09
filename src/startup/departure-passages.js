(() => {
  const {bootRoot,bootQuery,voyageStoragePrefix,browserCall,isDepartureQueued,installDeparturePassages}=window.LoneSailCover;
  // The harbour uses normal game weather presets. Count each scene from its first visible frame.
  const departurePassages=[
    {hour:6.35,period:'清晨',weather:'晨间薄雾'}, {hour:13.4,period:'午后',weather:'微风'},
    {hour:17.65,period:'黄昏',weather:'晴朗'}, {hour:21.2,period:'夜航',weather:'小雨'},
    {hour:16.3,period:'午后',weather:'风暴'}, {hour:19.7,period:'入夜',weather:'雷暴'},
    {hour:10.6,period:'上午',weather:'暴雨'}
  ];
  const formatDeparturePassage=passage=>passage.period+' · '+passage.weather;
  if (bootRoot.hasAttribute('data-direct-voyage') || bootQuery.has('practice') || bootQuery.has('mark') || location.hash)
    return;
  const all=departurePassages.map((_,index)=>index);
  const pick=items=>items[Math.floor(Math.random()*items.length)];
  const seed=bootQuery.get('seed'), seeded=seed!==null && /^\d{1,10}$/.test(seed) && Number(seed)<=0xffffffff;
  const key=voyageStoragePrefix+'departure-scenes';
  // A shared origin remembers openings across tabs. If storage is unavailable,
  // the history entry still remembers this tab's last scene on reload.
  function readHistory() {
    if (seeded) return {};
    for (const name of ['localStorage','sessionStorage']) {
      const saved=browserCall(()=>JSON.parse(window[name].getItem(key)));
      if (saved) return saved;
    }
    return history.state?.[key] || {};
  }
  function remember(openings,shown) {
    if (seeded) return;
    const value={openings,shown};
    for (const name of ['localStorage','sessionStorage']) {
      if (browserCall(()=>{ window[name].setItem(key,JSON.stringify(value)); return true; },false)) return;
    }
    browserCall(()=>history.replaceState({...history.state,[key]:value},''));
  }
  const saved=readHistory();
  let openings=Array.isArray(saved.openings) ? saved.openings.filter(i=>all.includes(i)) : [];
  const lastOpening=openings.at(-1);
  let choices=all.filter(i=>!openings.includes(i) && i!==saved.shown);
  if (!choices.length) {
    openings=[];
    choices=all.filter(i=>i!==lastOpening && i!==saved.shown);
  }
  let current=seeded ? Number(seed)%all.length : pick(choices);
  remember([...openings,current],current);
  const label=document.getElementById('departure-weather');
  function show() {
    label.textContent=formatDeparturePassage(departurePassages[current]);
    label.hidden=false;
  }
  show();
  let remaining=all.filter(i=>i!==current), timer;
  function schedule() {
    clearTimeout(timer);
    if (!document.hidden && bootRoot.hasAttribute('data-scene-presented')) timer=setTimeout(advance,11000);
  }
  function advance() {
    if (document.hidden) return;
    // At the start of a new round the previous closing scene can appear later.
    if (!remaining.length) remaining=all.slice();
    current=pick(remaining.filter(i=>i!==current));
    remaining=remaining.filter(i=>i!==current);
    remember(readHistory().openings,current);
    show();
    document.dispatchEvent(new Event('departurepassagechange'));
    schedule();
  }
  function pause() { clearTimeout(timer); }
  function restore(event) { if (event.persisted) schedule(); }
  function stop() {
    pause();
    observer.disconnect();
    document.removeEventListener('visibilitychange',schedule);
    window.removeEventListener('pagehide',pause);
    window.removeEventListener('pageshow',restore);
  }
  const observer=new MutationObserver(records=>{
    if (isDepartureQueued() || bootRoot.matches('[data-underway],[data-direct-voyage],[data-boot="error"]')) stop();
    else if (records.some(record=>record.attributeName==='data-scene-presented')) schedule();
  });
  observer.observe(bootRoot,{attributes:true,attributeFilter:['data-underway','data-direct-voyage','data-departing','data-boot','data-scene-presented']});
  document.addEventListener('visibilitychange',schedule);
  window.addEventListener('pagehide',pause);
  window.addEventListener('pageshow',restore);
  installDeparturePassages({current:()=>departurePassages[current],stop});
  if (isDepartureQueued()) stop();
})();
