// Runs after the game's interface exists, before the main runtime. Retain each
// game's file for this document: ordinary browser caches can be evicted mid-voyage.
(() => {
  const {bootRoot,bootQuery,bootWork,showError,installAssets,isDepartureQueued,browserCall,departureRecoveryKey,graphicsRecoveryMode}=window.LoneSailCover;
  const entry=document.currentScript, bundle=entry.dataset.game;
  const modelFiles=JSON.parse(entry.dataset.models);
  const files=new Set(JSON.parse(entry.dataset.assets || '[]'));
  const backgrounds=JSON.parse(entry.dataset.images);
  const downloads=new Map(), images=new Map(), imageRequests=new WeakMap(), imageFiles=new WeakMap();
  const spyglassURL=modelFiles['assets/vessels/cabin-spyglass.glb'];
  // The published model URL carries the first 16 hex characters of its SHA-256.
  // Leave embedded offline media and unfingerprinted URLs to their existing readers.
  const spyglassDigest=bundle &&
    /^assets\/vessels\/cabin-spyglass\.([a-f0-9]{16})\.glb$/.exec(spyglassURL)?.[1];
  let invalidSpyglass, invalidSpyglassRead, reloadedSpyglass=false;
  function rejectSpyglass() {
    invalidSpyglass??=Error('船舱望远镜响应不完整或与发布指纹不符');
    throw invalidSpyglass;
  }
  // The game paints the first sea. Give its high-priority preload a head start,
  // then let one asset download alongside it if the runtime is still on its way.
  const waiting=[];
  let active=0, parallel=bundle ? 0 : 6;
  const downloadTimeoutMs=120000;
  function pumpDownloads() {
    while (active<parallel && waiting.length) {
      const {url,resolve,reject}=waiting.shift();
      active++;
      // A request that never finishes would hold the helm forever. Give up on it
      // so a startup file reaches the retry notice and an on-demand one retries.
      const reload=url===spyglassURL && reloadedSpyglass;
      fetch(url,{priority:'low',signal:AbortSignal.timeout(downloadTimeoutMs),...(reload ? {cache:'reload'} : {})})
        .then(response=>{
          const checkSpyglass=url===spyglassURL && spyglassDigest;
          if (checkSpyglass && response.status===206) rejectSpyglass();
          if (!response.ok || response.headers.get('content-type')?.includes('text/html'))
            throw Error('航行资源读取失败：'+url+' ('+response.status+')');
          if (!checkSpyglass) return response.blob();
          return response.blob().then(async file=>{
            if (!file.size) rejectSpyglass();
            if (globalThis.crypto?.subtle) {
              const hash=await crypto.subtle.digest('SHA-256',await file.arrayBuffer());
              const prefix=Array.from(new Uint8Array(hash,0,8),byte=>byte.toString(16).padStart(2,'0')).join('');
              if (prefix!==spyglassDigest) rejectSpyglass();
            }
            return file;
          });
        }).then(resolve,reject).finally(()=>{ active--; pumpDownloads(); });
    }
  }
  function readFile(url) {
    if (!downloads.has(url)) {
      const pending=new Promise((resolve,reject)=>{ waiting.push({url,resolve,reject}); }).catch(error=>{
        // Keep only the rejection, never the mismatched Blob. A model reader
        // may replace this exact record once; the background streamer may not.
        if (url===spyglassURL && invalidSpyglass && error===invalidSpyglass) invalidSpyglassRead=pending;
        else if (!(url===spyglassURL && reloadedSpyglass)) downloads.delete(url);
        throw error;
      });
      downloads.set(url,pending);
      pumpDownloads();
    }
    return downloads.get(url);
  }
  if (bundle) bootRoot.setAttribute('data-entry-scheduled','');
  // The published web page with its local cache compares its release with the server's before the program runs
  // (tools/local-cache.cjs). It reloads into a newer release once that has installed: nothing has set sail yet.
  const current=window.lonelySailRelease?.((done,total)=>bootWork('update',done,total));
  (current || Promise.resolve(false)).then(updated=>{
    if (!updated) { bootWork('update',1,1); if (bundle) startProgram(); return; }
    // A departure asked for during the update casts off by itself in the new release (cover.js reads this key).
    if (isDepartureQueued()) browserCall(()=>sessionStorage.setItem(departureRecoveryKey,location.href));
    location.reload();
  });
  function startProgram() {
    const pendingBundle=setTimeout(()=>{ parallel=1; pumpDownloads(); },1200);
    const failed=()=>showError('航行程序下载失败。请检查网络后刷新页面。');
    const run=()=>{
      const script=document.createElement('script');
      script.src=bundle; script.fetchPriority='high';
      script.onerror=failed;
      script.onload=()=>{
        clearTimeout(pendingBundle);
        parallel=6; pumpDownloads();
        if (bootRoot.dataset.boot==='loading' && !bootRoot.hasAttribute('data-program-started'))
          showError('航行程序未完整载入，请刷新页面。');
      };
      document.head.appendChild(script);
    };
    // A script element reports no progress, so the program is first read as a stream (the build wrote its size) and then
    // run from the HTTP cache. Its own URL keeps Chrome's compiled-code cache across visits.
    const size=+entry.dataset.gameBytes;
    let received=0;
    bootWork('program',0,size);
    fetch(bundle,{priority:'high'}).then(async response=>{
      if (!response.ok || response.headers.get('content-type')?.includes('text/html')) throw Error(response.status);
      const reader=response.body.getReader();
      for (let part; !(part=await reader.read()).done;) {
        received+=part.value.length;
        // Completed only once the script has run (startGraphics).
        bootWork('program',Math.min(received,size-1),size);
      }
      run();
    }).catch(failed);
  }

  // Include image sources held in templates, which the browser only displays
  // once a letter, chart or harbour panel is first opened.
  for (const root of [document,...Array.from(document.querySelectorAll('template'),t=>t.content)]) {
    for (const image of root.querySelectorAll('img')) {
      const url=image.dataset.coastSrc || image.dataset.src || image.getAttribute('src');
      if (!url || !(files.has(url) || url.startsWith('data:image/'))) continue;
      if (!images.has(url)) images.set(url,[]);
      images.get(url).push(image);
    }
  }
  const icons=new Map();
  for (const link of document.querySelectorAll('link[rel~="icon"],link[rel="apple-touch-icon"]')) {
    const url=link.getAttribute('href');
    if (!files.has(url)) continue;
    if (!icons.has(url)) icons.set(url,[]);
    icons.get(url).push(link);
  }
  const fonts=Array.from(document.fonts || []);
  const chartFont=fonts.find(face=>face.family.replace(/^(['"])(.*)\1$/,'$2')==='Sail Chart');
  const startupFonts=fonts.filter(face=>face!==chartFont);
  const resources=new Set([...files,...images.keys(),...backgrounds]);
  // Keep the fonts in the browser's font loader instead of fetching a second copy as a Blob.
  for (const url of files) if (url.endsWith('.woff2')) resources.delete(url);
  const onDemand=new Set(JSON.parse(entry.dataset.onDemand || '[]'));
  const onDemandModels=new Set(JSON.parse(entry.dataset.onDemandModels || '[]'));
  const deferredModels=new Set();
  // Recognize only an ordinary far practice opened fresh. All near, unknown,
  // mixed, and resumed entries keep the same queue order as the normal launch.
  if (bundle && JSON.parse(entry.dataset.farBerthScenes || '[]').includes(bootQuery.get('scene')) &&
      bootQuery.get('practice')==='' && !graphicsRecoveryMode && !isDepartureQueued() &&
      browserCall(()=>history.state===null && !location.hash,false)) {
    const keys=[...bootQuery.keys()];
    if (keys.length===new Set(keys).size && keys.every(key=>key==='practice' || key==='scene' || key==='seed')) {
      for (const [model,url] of Object.entries(modelFiles)) if (model.startsWith('assets/harbour/')) {
        onDemandModels.add(model); deferredModels.add(url);
      }
    }
  }
  // The helm waits for the startup files alone. The rest stream in once those
  // are in the document and are retained the same way, so a first use never
  // needs the network, and a late one only waits for its own copy.
  const startup=[], later=[];
  for (const url of resources) if (!deferredModels.has(url)) (onDemand.has(url) ? later : startup).push(url);
  const total=startup.length+startupFonts.length;
  let done=0;
  function progress() {bootWork('files',done,total);}
  progress();
  async function prepare(url,count) {
    const targets=images.get(url) || [], background=backgrounds.indexOf(url);
    if (targets.length || background>=0 || icons.has(url)) {
      const file=bundle ? await readFile(url) : null;
      const src=file ? URL.createObjectURL(file) : url;
      for (const icon of icons.get(url) || []) icon.href=src;
      if (background>=0) bootRoot.style.setProperty('--voyage-image-'+background,'url("'+src+'")');
      // A template belongs to an inert document. Decode its image in the live
      // document and let the visible clone keep the same local URL.
      const live=[];
      for (const image of targets) {
        if (image.dataset.src) image.dataset.src=src;
        if (image.dataset.coastSrc) image.dataset.coastSrc=src;
        if (image.getAttribute('src')!==src) image.src=src;
        // The renderer uploads the coast scans from the retained file itself, so
        // decoding the hidden element as well would only repeat that work.
        if (file && image.dataset.coastSrc) imageFiles.set(image,file);
        else if (image.isConnected) live.push(image);
      }
      if (targets.length && !targets.some(image=>image.isConnected)) {
        const image=new Image();
        image.src=src;
        live.push(image);
      }
      await Promise.all(live.map(image=>image.decode()));
    } else {
      await readFile(url);
    }
    if (count) {done++;progress();}
  }
  const preparation=startup.map(url=>{
    const ready=prepare(url,true);
    for (const image of images.get(url) || []) imageRequests.set(image,ready);
    return ready;
  });
  const ready=Promise.all([...preparation,
    ...startupFonts.map(face=>face.load().then(()=>{done++;progress();}))]).then(()=>{});
  // An on-demand file retries on its own. A reader that needs it first shares the
  // request, and one that comes after a failed attempt fetches it again.
  const retryAfter=[2000,8000,30000];
  async function stream(url,attempt=0) {
    try { await prepare(url,false); }
    catch (error) {
      if (url===spyglassURL && (reloadedSpyglass || (invalidSpyglass && error===invalidSpyglass))) return;
      for (const image of images.get(url) || []) imageRequests.delete(image);
      if (attempt<retryAfter.length) { setTimeout(()=>stream(url,attempt+1),retryAfter[attempt]); return; }
      console.warn('按需资源暂不可用，下次使用时再试：'+url,error);
    }
  }
  ready.then(()=>{
    // Warm the chart lettering for later use without making it a condition of sailing.
    if (chartFont) chartFont.load().catch(error=>console.warn('海图字体未能载入，使用系统字体。',error));
    for (const url of later) {
      const pending=stream(url);
      for (const image of images.get(url) || []) imageRequests.set(image,pending);
    }
  },()=>{});
  // A slow runtime download must not hide an earlier file failure. Once the
  // game controls exist, its startup gate also stops the renderer on failure.
  installAssets({
    ready, modelFiles:Object.keys(modelFiles),
    onDemandModels,
    readFile(url) {
      if (Object.hasOwn(modelFiles,url)) {
        const path=modelFiles[url];
        if (invalidSpyglassRead && path===spyglassURL && !reloadedSpyglass &&
            downloads.get(path)===invalidSpyglassRead) {
          reloadedSpyglass=true;
          downloads.delete(path);
          invalidSpyglassRead=null;
        }
        return readFile(path);
      }
      return bundle ? readFile(url) : null;
    },
    imageReady:image=>imageRequests.get(image),
    imageFile:image=>imageFiles.get(image) || null
  });
  ready.catch(error=>{
    if (bootRoot.dataset.boot==='loading' && !bootRoot.hasAttribute('data-controls-ready'))
      showError('航行资源未能载入。请检查网络后刷新页面。',error.message);
  });
})();
