// Runs after the game's interface exists, before the main runtime. Retain each
// game's file for this document: ordinary browser caches can be evicted mid-voyage.
(() => {
  const {bootRoot,bootWork,showError,installAssets}=window.LoneSailCover;
  const entry=document.currentScript, bundle=entry.dataset.game;
  const modelFiles=JSON.parse(entry.dataset.models);
  const files=new Set(JSON.parse(entry.dataset.assets || '[]'));
  const backgrounds=JSON.parse(entry.dataset.images);
  const downloads=new Map(), images=new Map(), imageRequests=new WeakMap();
  const trace=new URLSearchParams(location.search).get('boottrace')==='1';
  let traceCount=0;
  function traceAsset(stage,url) {
    if (!trace || traceCount>=180 || url?.startsWith('data:')) return;
    try {
      const leaf=url?.split(/[?#]/,1)[0].split('/').pop()
        .replace(/\.[0-9a-f]{16}(?=\.)/,'').replace(/[^a-zA-Z0-9._-]/g,'-').slice(0,80);
      performance.mark('ls.asset.'+stage+(leaf ? '.'+leaf : ''));
      traceCount++;
    } catch { /* Diagnostics must not interfere with asset preparation. */ }
  }
  traceAsset('start');
  // The game paints the first sea. Give its high-priority preload a head start,
  // then let one asset download alongside it if the runtime is still on its way.
  const waiting=[];
  let active=0, parallel=bundle ? 0 : 6;
  function pumpDownloads() {
    while (active<parallel && waiting.length) {
      const {url,resolve,reject}=waiting.shift();
      active++;
      traceAsset('fetch-start',url);
      fetch(url,{priority:'low'}).then(response=>{
        if (!response.ok || response.headers.get('content-type')?.includes('text/html'))
          throw Error('航行资源读取失败：'+url+' ('+response.status+')');
        return response.blob();
      }).then(blob=>{
        traceAsset('blob-ready',url);
        resolve(blob);
      },error=>{
        traceAsset('fetch-error',url);
        reject(error);
      }).finally(()=>{ active--; pumpDownloads(); });
    }
  }
  function readFile(url) {
    if (!downloads.has(url)) {
      downloads.set(url,new Promise((resolve,reject)=>{ waiting.push({url,resolve,reject}); }));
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
      if (bootRoot.dataset.boot==='loading' && !bootRoot.hasAttribute('data-controls-ready'))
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
  const total=resources.size+fonts.length;
  let done=0;
  function progress() {bootWork('files','正在准备航行资源',done,total);}
  progress();
  async function prepare(url) {
    const targets=images.get(url) || [], background=backgrounds.indexOf(url);
    if (targets.length || background>=0 || icons.has(url)) {
      const src=bundle ? URL.createObjectURL(await readFile(url)) : url;
      for (const icon of icons.get(url) || []) icon.href=src;
      if (background>=0) bootRoot.style.setProperty('--voyage-image-'+background,'url("'+src+'")');
      // A template belongs to an inert document. Decode its image in the live
      // document and let the visible clone keep the same local URL.
      const active=[];
      for (const image of targets) {
        if (image.dataset.src) image.dataset.src=src;
        if (image.dataset.coastSrc) image.dataset.coastSrc=src;
        if (image.getAttribute('src')!==src) image.src=src;
        if (image.isConnected) active.push(image);
      }
      if (!active.length) {
        const image=new Image();
        image.src=src;
        active.push(image);
      }
      traceAsset('decode-start',url);
      try {
        await Promise.all(active.map(image=>image.decode()));
        traceAsset('decode-ready',url);
      } catch (error) {
        traceAsset('decode-error',url);
        throw error;
      }
    } else {
      await readFile(url);
    }
    done++;progress();
  }
  const preparation=Array.from(resources,url=>{
    const ready=prepare(url);
    for (const image of images.get(url) || []) imageRequests.set(image,ready);
    return ready;
  });
  // The renderer must await the same decode before uploading all six coast layers.
  const ready=Promise.all([...preparation,
    ...fonts.map(face=>{
      if (trace) traceAsset('font-start',face.family);
      return face.load().then(()=>{
        if (trace) traceAsset('font-ready',face.family);
        done++;progress();
      },error=>{
        if (trace) traceAsset('font-error',face.family);
        throw error;
      });
    })]).then(()=>{ traceAsset('ready'); });
  // A slow runtime download must not hide an earlier file failure. Once the
  // game controls exist, its startup gate also stops the renderer on failure.
  installAssets({
    ready, modelFiles:Object.keys(modelFiles),
    readFile(url) {
      if (Object.hasOwn(modelFiles,url)) return readFile(modelFiles[url]);
      return bundle ? readFile(url) : null;
    },
    imageReady:image=>imageRequests.get(image)
  });
  ready.catch(error=>{
    traceAsset('error');
    if (bootRoot.dataset.boot==='loading' && !bootRoot.hasAttribute('data-controls-ready'))
      showError('航行资源未能载入。请检查网络后刷新页面。',error.message);
  });
})();
