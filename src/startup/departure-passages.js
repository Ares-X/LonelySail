(() => {
  const {bootRoot,bootQuery,voyageStoragePrefix,browserCall,isDepartureQueued,installDeparturePassages,startupText,applyStartupLanguage,languageTag}=window.LoneSailCover;
  applyStartupLanguage();
  // The harbour uses normal game weather presets. Count each scene from its first visible frame.
  const weather=JSON.parse(document.currentScript.dataset.departureWeather);
  const departurePassages=[
    {hour:6.35,daylight:true,period:'dawn',label:'mist',weather:weather.freeWeatherMorningMist}, {hour:13.4,daylight:true,period:'afternoon',label:'breeze',weather:weather.freeWeatherLightBreeze},
    {hour:17.65,period:'dusk',label:'clear',weather:weather.freeWeatherClear}, {hour:21.2,period:'nightSail',label:'lightRain',weather:weather.freeWeatherLightRain},
    {hour:16.3,period:'afternoon',label:'storm',weather:weather.freeWeatherStorm}, {hour:19.7,period:'nightfall',label:'thunderstorm',weather:weather.freeWeatherThunderstorm},
    {hour:10.6,period:'morning',label:'heavyRain',weather:weather.freeWeatherDownpour}
  ];
  const formatDeparturePassage=passage=>startupText(passage.period)+' · '+startupText(passage.label);
  const pick=items=>items[Math.floor(Math.random()*items.length)];
  // Two shuffle bags, without repeats within a round or across its boundary.
  const departureLines=['intro1','intro2','intro3','intro4','intro5','intro6'];
  const loadingLines=['load1','load2','load3','load4','load5','load6','load7','load8','load9','load10'];
  function copyRotation(lines, element) {
    let remaining=[], last;
    document.addEventListener('startuplanguagechange',write);
    function write() {
      const span=document.createElement('span');
      span.lang=languageTag();
      for (const [index,line] of startupText(last).split('\n').entries()) {
        if (index) span.append(document.createElement('br'));
        span.append(line);
      }
      element.replaceChildren(span);
    }
    return ()=>{
      if (!remaining.length) remaining=lines.slice();
      last=pick(remaining.filter(line=>line!==last));
      remaining=remaining.filter(line=>line!==last);
      write();
    };
  }
  const showIntro=copyRotation(departureLines,document.getElementById('departure-intro'));
  const showLoading=copyRotation(loadingLines,document.getElementById('boot-quote'));
  showIntro();
  showLoading();

  // The visible loading card can outlive the harbour preview (including direct
  // scene links and early castoff). Never change weather or progress from this timer.
  let copyTimer;
  const loadingCard=()=>bootRoot.matches('[data-direct-voyage],[data-departing]');
  function scheduleCopy() {
    clearTimeout(copyTimer);
    if (bootRoot.dataset.boot!=='loading') {
      copyObserver.disconnect();
      document.removeEventListener('visibilitychange',scheduleCopy);
      window.removeEventListener('pagehide',pauseCopy);
      window.removeEventListener('pageshow',restoreCopy);
      return;
    }
    if (document.hidden || (!loadingCard() && bootRoot.hasAttribute('data-scene-presented'))) return;
    copyTimer=setTimeout(()=>{
      (loadingCard()?showLoading:showIntro)();
      scheduleCopy();
    },11000);
  }
  function pauseCopy() { clearTimeout(copyTimer); }
  function restoreCopy(event) { if (event.persisted) scheduleCopy(); }
  const copyObserver=new MutationObserver(scheduleCopy);
  copyObserver.observe(bootRoot,{attributes:true,attributeFilter:['data-boot','data-departing','data-direct-voyage','data-scene-presented']});
  document.addEventListener('visibilitychange',scheduleCopy);
  window.addEventListener('pagehide',pauseCopy);
  window.addEventListener('pageshow',restoreCopy);
  scheduleCopy();

  if (bootRoot.hasAttribute('data-direct-voyage') || bootQuery.has('practice') || bootQuery.has('mark') || location.hash)
    return;
  const all=departurePassages.map((_,index)=>index);
  const seed=bootQuery.get('seed'), seeded=seed!==null && /^\d{1,10}$/.test(seed) && Number(seed)<=0xffffffff;
  const key=voyageStoragePrefix+'departure-scenes';
  // A shared origin remembers openings across tabs. If storage is unavailable,
  // the history entry still remembers this tab's openings on reload.
  function readHistory() {
    if (seeded) return {};
    for (const name of ['localStorage','sessionStorage']) {
      const saved=browserCall(()=>JSON.parse(window[name].getItem(key)));
      if (saved) return saved;
    }
    return history.state?.[key] || {};
  }
  function remember(openings) {
    if (seeded) return;
    const value={openings};
    for (const name of ['localStorage','sessionStorage']) {
      if (browserCall(()=>{ window[name].setItem(key,JSON.stringify(value)); return true; },false)) return;
    }
    browserCall(()=>history.replaceState({...history.state,[key]:value},''));
  }
  const saved=readHistory();
  let openings=Array.isArray(saved.openings) ? saved.openings.filter(i=>all.includes(i)) : [];
  const lastOpening=openings.at(-1);
  // A first voyage sails on from the hour shown here, so it opens with the day ahead of it.
  const daylight=all.filter(i=>departurePassages[i].daylight);
  let choices=all.filter(i=>!openings.includes(i));
  if (!choices.length) {
    openings=[];
    choices=all.filter(i=>i!==lastOpening);
  }
  const current=seeded ? Number(seed)%all.length : pick(lastOpening===undefined ? daylight : choices);
  remember([...openings,current]);
  const label=document.getElementById('departure-weather');
  // The start page opens in the harbour, then the game names each distant sea it cuts to.
  let sea=null;
  function show() {
    label.textContent=sea ? startupText(sea) : formatDeparturePassage(departurePassages[current]);
    label.lang=languageTag();
  }
  show();
  label.hidden=false;
  document.addEventListener('startuplanguagechange',show);
  let timer;
  function schedule() {
    clearTimeout(timer);
    if (!document.hidden && bootRoot.hasAttribute('data-scene-presented')) timer=setTimeout(advance,11000);
  }
  function advance() {
    if (document.hidden) return;
    showIntro();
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
  installDeparturePassages({current:()=>departurePassages[current],caption(key) { sea=key; show(); },stop});
  if (isDepartureQueued()) stop();
})();
