// Runs after the game's interface exists, before the main runtime. Retain each
// game's file for this document: ordinary browser caches can be evicted mid-voyage.
(() => {
  const {bootRoot,bootWork,showError,installAssets}=window.LoneSailCover;
  const entry=document.currentScript, bundle=entry.dataset.game;
  const modelFiles=JSON.parse(entry.dataset.models);
  const files=new Set(JSON.parse(entry.dataset.assets || '[]'));
  const backgrounds=JSON.parse(entry.dataset.images);
  const downloads=new Map(), images=new Map(), imageRequests=new WeakMap(), imageFiles=new WeakMap();
  // The game paints the first sea. Give its high-priority preload a head start,
  // then let one asset download alongside it if the runtime is still on its way.
  const waiting=[];
  let active=0, parallel=bundle ? 0 : 6;
  const downloadTimeoutMs=120000;
  function pumpDownloads() {
    while (active<parallel && waiting.length) {
      const {url,reload,resolve,reject}=waiting.shift();
      active++;
      // A request that never finishes would hold the helm forever. Give up on it
      // so a startup file reaches the retry notice and an on-demand one retries.
      fetch(url,{priority:'low',cache:reload ? 'reload' : 'default',signal:AbortSignal.timeout(downloadTimeoutMs)}).then(response=>{
        if (!response.ok || response.headers.get('content-type')?.includes('text/html'))
          throw Error('航行资源读取失败：'+url+' ('+response.status+')');
        return response.blob();
      }).then(resolve,reject).finally(()=>{ active--; pumpDownloads(); });
    }
  }
  function readFile(url,reload=false) {
    if (!downloads.has(url)) {
      // A failed request is not retained: the next reader, or the retry below, asks again.
      downloads.set(url,new Promise((resolve,reject)=>{ waiting.push({url,reload,resolve,reject}); })
        .catch(error=>{ downloads.delete(url); throw error; }));
      pumpDownloads();
    }
    return downloads.get(url);
  }
  if (bundle) {
    bootRoot.setAttribute('data-entry-scheduled','');
    const pendingBundle=setTimeout(()=>{ parallel=1; pumpDownloads(); },1200);
    const script=document.createElement('script');
    script.src=bundle; script.fetchPriority='high';
    script.onerror=()=>showError('航行程序下载失败。请检查网络后刷新页面。');
    script.onload=()=>{
      clearTimeout(pendingBundle);
      parallel=6; pumpDownloads();
      if (bootRoot.dataset.boot==='loading' && !bootRoot.hasAttribute('data-controls-ready') && !bootRoot.hasAttribute('data-graphics-pending'))
        showError('航行程序未完整载入，请刷新页面。');
    };
    document.head.appendChild(script);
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
  const fontFiles=new Set([...files].filter(url=>url.endsWith('.woff2')));
  const resources=new Set([...files,...images.keys(),...backgrounds]);
  // The @font-face owns the decoded typeface and reuses it with HTTP caching disabled.
  for (const url of fontFiles) resources.delete(url);
  const onDemand=new Set(JSON.parse(entry.dataset.onDemand || '[]'));
  // The helm waits for the startup files alone. The rest stream in once those
  // are in the document and are retained the same way, so a first use never
  // needs the network, and a late one only waits for its own copy.
  const startup=[], later=[];
  for (const url of resources) (onDemand.has(url) ? later : startup).push(url);
  const total=startup.length+fonts.length;
  let done=0;
  function progress() {bootWork('files','正在准备航行资源',done,total);}
  progress();
  async function prepare(url,count,reload=false) {
    const targets=images.get(url) || [], background=backgrounds.indexOf(url);
    if (targets.length || background>=0 || icons.has(url)) {
      const pending=bundle ? readFile(url,reload) : null;
      const file=pending ? await pending : null;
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
      try { await Promise.all(live.map(image=>image.decode())); }
      catch (error) {
        // A successful HTTP response can still contain an undecodable image.
        // Drop only this failed copy, not a newer request, and release its URL.
        if (file) {
          if (downloads.get(url)===pending) downloads.delete(url);
          URL.revokeObjectURL(src);
        }
        throw error;
      }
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
    ...fonts.map(face=>face.load().then(()=>{done++;progress();}))]).then(()=>{});
  // An on-demand file retries on its own. A reader that needs it first shares the
  // request, and one that comes after a failed attempt fetches it again.
  const retryAfter=[2000,8000,30000];
  async function stream(url,attempt=0) {
    try { await prepare(url,false,attempt>0); }
    catch (error) {
      for (const image of images.get(url) || []) imageRequests.delete(image);
      if (attempt<retryAfter.length) { setTimeout(()=>stream(url,attempt+1),retryAfter[attempt]); return; }
      console.warn('按需资源暂不可用，下次使用时再试：'+url,error);
    }
  }
  ready.then(()=>{
    for (const url of later) {
      const pending=stream(url);
      for (const image of images.get(url) || []) imageRequests.set(image,pending);
    }
  },()=>{});
  // A slow runtime download must not hide an earlier file failure. Once the
  // game controls exist, its startup gate also stops the renderer on failure.
  installAssets({
    ready, modelFiles:Object.keys(modelFiles),
    onDemandModels:new Set(JSON.parse(entry.dataset.onDemandModels || '[]')),
    readFile(url,failed) {
      const source=Object.hasOwn(modelFiles,url) ? modelFiles[url] : bundle ? url : null;
      if (!source || (failed && !bundle)) return null;
      // A decoder can reject a successfully downloaded file. Replace only that
      // copy; concurrent decoders share the new request instead of invalidating it.
      if (failed && downloads.get(source)===failed) downloads.delete(source);
      return readFile(source,Boolean(failed));
    },
    imageReady:image=>imageRequests.get(image),
    imageFile:image=>imageFiles.get(image) || null
  });
  ready.catch(error=>{
    if (bootRoot.dataset.boot==='loading' && !bootRoot.hasAttribute('data-controls-ready'))
      showError('航行资源未能载入。请检查网络后刷新页面。',error.message);
  });
})();
