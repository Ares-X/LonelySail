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
  const pick=items=>items[Math.floor(Math.random()*items.length)];
  // Two shuffle bags, without repeats within a round or across its boundary.
  const departureLines=[["岸上的灯火渐渐远去。","今夜不急着归航。"],["海图上还有许多空白。","趁风还在，去看看远处的海。"],["海图上有些地方没有名字。","归来的水手很少谈起那些地方。"],["远处的灯塔守着归港的船。","再往外，便是你未曾见过的海。"],["天地辽阔，此身如舟。"],["夜色渐深，岸线已看不见了。","远处还有一盏灯没有熄灭。"]];
  const loadingLines=["有几座岛只留在了旧海图上。","夜航时，船尾偶尔会拖出一道淡蓝色的水痕。","有些港口的航道，已经和旧海图上画的不一样了。","有水手说，曾在离岸很远的雾里见过灯火。","沉船上的钟，已经许多年没有响过。","暴风雨过后，岸边常能见到断桨和碎木，偶尔还有几件来历不明的旧物。","邮船还没靠岸，栈桥上就已经有人在等信了。","阳光照下来，甲板上的海水渐渐干了，只留下一层薄盐。","一连几日无风，日志上记的仍是同一个港口。","云散以后，桅杆上方露出一片星空。"];
  function copyRotation(lines, element) {
    let remaining=[], last;
    return ()=>{
      if (!remaining.length) remaining=lines.slice();
      last=pick(remaining.filter(line=>line!==last));
      remaining=remaining.filter(line=>line!==last);
      const span=document.createElement('span');
      for (const [index,line] of (Array.isArray(last)?last:[last]).entries()) {
        if (index) span.append(document.createElement('br'));
        span.append(line);
      }
      element.replaceChildren(span);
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
  installDeparturePassages({current:()=>departurePassages[current],stop});
  if (isDepartureQueued()) stop();
})();
