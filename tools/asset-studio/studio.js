const $ = id=>document.getElementById(id);
const elements = Object.fromEntries(['version','search','category','state','list','title','status','description','show-images','show-model','stage','hero','message','caption','thumbs','model-controls','meta','runtime','lighting','clips','clip-row','play','wire','local','overview-button','gallery','gallery-grid','gallery-count','gallery-empty','detail','meta-empty','asset-links','related-section','related','count-all','count-draft','count-official'].map(id=>[id,$(id)]));
const e = elements;
const categories = {vessels:'船只 / 船舱',wildlife:'海洋生物',archaeology:'遗迹',camp:'露营',harbour:'港口',coast:'海岸'};
let assets = [], selected, view, viewer, generation = 0, pending, localURL, scope='all', buildCommit;
function message(text) {e.message.textContent=text;e.message.hidden=!text;}
function pressed(button,value){button.setAttribute('aria-pressed',String(value));}
function bytes(value){return Number.isFinite(value)?(value/1024).toFixed(1)+' KiB':'—';}
function clearViewer(){
  generation++;
  pending?.abort();pending=undefined;
  if(viewer){viewer.dispose();viewer=undefined;}
  e['model-controls'].hidden=true;
  e.runtime.textContent='选择有 3D 模型的资产查看。';
}
function kindLabel(a){return a.kind==='official'?'正式':a.kind==='draft'?'草稿':'本地';}
function stateTag(a){
  const tag=document.createElement('span');tag.className='stage-tag '+(a.kind||'');
  tag.textContent=kindLabel(a)+' · '+a.status;return tag;
}
function filtered(){
  const q=e.search.value.toLocaleLowerCase().trim();
  return assets.filter(a=>(scope==='all'||a.kind===scope)&&(!e.category.value||a.category===e.category.value)&&
    (!e.state.value||a.status===e.state.value)&&(!q||[a.title,a.id,a.assetId,a.description,a.version].join(' ').toLocaleLowerCase().includes(q)));
}
function renderList(){
  const items=filtered();
  e.list.replaceChildren();
  for(const a of items){
    const b=document.createElement('button');b.className='asset';pressed(b,a===selected);
    const title=document.createElement('span');title.textContent=a.title;
    const info=document.createElement('small');info.textContent=(categories[a.category]||a.category)+' · '+a.version;
    b.append(title,info,stateTag(a));b.onclick=()=>select(a);e.list.append(b);
  }
  if(!items.length)e.list.textContent='没有匹配素材';
  e['count-all'].textContent=String(assets.length);
  e['count-draft'].textContent=String(assets.filter(a=>a.kind==='draft').length);
  e['count-official'].textContent=String(assets.filter(a=>a.kind==='official').length);
  if(!e.gallery.hidden)renderGallery(items);
}
function renderGallery(items){
  e['gallery-count'].textContent=items.length+' 项';
  e['gallery-empty'].hidden=items.length>0;e['gallery-grid'].replaceChildren();
  for(const a of items){
    const card=document.createElement('button');card.className='gallery-card';
    const visual=document.createElement('span');visual.className='visual';
    if(a.images.length){
      const img=document.createElement('img');img.src=a.images[0].url;img.alt=a.images[0].label;img.loading='lazy';
      img.onerror=()=>{visual.replaceChildren(fileType(a));};visual.append(img);
    }else visual.append(fileType(a));
    const body=document.createElement('span');body.className='card-body';
    const title=document.createElement('strong');title.textContent=a.title;
    const info=document.createElement('small');info.textContent=(categories[a.category]||a.category)+' · '+a.version;
    const detail=document.createElement('small');detail.textContent=a.model?bytes(a.model.bytes)+(a.triangles==null?'':' · '+a.triangles.toLocaleString()+' 面'):a.images.length+' 张参考 / 游戏图';
    body.append(stateTag(a),title,info,detail);card.append(visual,body);card.onclick=()=>select(a);e['gallery-grid'].append(card);
  }
}
function fileType(a){const span=document.createElement('span');span.className='file-type';span.textContent=a.model?'GLB':'参考图';return span;}
function showOverview(){
  clearViewer();selected=undefined;view='overview';
  if(localURL){URL.revokeObjectURL(localURL);localURL=undefined;}
  e.hero.removeAttribute('src');e.thumbs.replaceChildren();e.detail.hidden=true;e.gallery.hidden=false;
  e.meta.replaceChildren();e['meta-empty'].hidden=false;e['related-section'].hidden=true;
  const url=new URL(location.href);url.searchParams.delete('asset');history.replaceState(null,'',url);
  renderList();
}
function setScope(next){
  scope=next;e.state.value='';
  for(const button of document.querySelectorAll('[data-scope]'))pressed(button,button.dataset.scope===scope);
  showOverview();
}
function link(label,url,download){
  const a=document.createElement('a');a.textContent=label;a.href=url;
  if(download)a.download=download;else{a.target='_blank';a.rel='noopener noreferrer';}
  return a;
}
function renderLinks(a,image){
  e['asset-links'].replaceChildren();
  if(image)e['asset-links'].append(link('查看高清原图 ↗',image.url));
  if(a.model)e['asset-links'].append(link('下载 GLB',a.model.url,a.assetId+'-'+a.version+'.glb'));
  if(a.catalogPath&&buildCommit)e['asset-links'].append(link('GitHub 素材清单 ↗','https://github.com/Ares-X/LonelySail/blob/'+buildCommit+'/'+a.catalogPath));
  if(Number.isInteger(a.issue))e['asset-links'].append(link('开发 Issue #'+a.issue+' ↗','https://github.com/Ares-X/LonelySail/issues/'+a.issue));
}
function renderRelated(a){
  e.related.replaceChildren();
  const related=assets.filter(other=>other.assetId===a.assetId&&other.id!==a.id);
  e['related-section'].hidden=!related.length;
  for(const other of related){
    const button=document.createElement('button');button.textContent=kindLabel(other)+' · '+other.version+' · '+other.status;
    button.onclick=()=>select(other);e.related.append(button);
  }
}
function renderMetadata(a){
  e.meta.replaceChildren();e['meta-empty'].hidden=true;
  const data=[['素材 ID',a.assetId],['版本',a.version],['类型',kindLabel(a)],['记录 ID',a.id],['类别',categories[a.category]||a.category],['状态',a.status],['模型大小',a.model?bytes(a.model.bytes):'暂无'],['面数',a.triangles],['顶点',a.vertices],['材质 primitive',a.materialPrimitives],['尺寸 (m)',a.dimensionsMetersXYZ?.map(n=>n.toFixed(2)).join(' × ')],['LOD',a.lod],['动画',a.animation],['作者',a.author],['许可证',a.license||(a.kind==='draft'?'未记录，正式集成前确认':undefined)],['SHA-256',a.model?.sha256]];
  for(const [label,value] of data){
    if(value==null)continue;
    const row=document.createElement('div'),dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=label;dd.textContent=String(value);row.append(dt,dd);e.meta.append(row);
  }
  if(a.source&&/^https:\/\//.test(a.source)){
    const row=document.createElement('div'),dt=document.createElement('dt'),dd=document.createElement('dd'),aLink=document.createElement('a');
    dt.textContent='来源';aLink.href=a.source;aLink.target='_blank';aLink.rel='noopener noreferrer';aLink.textContent='原始素材 ↗';dd.append(aLink);row.append(dt,dd);e.meta.append(row);
  }
}
function select(a){
  if(localURL&&a.id!=='local'){URL.revokeObjectURL(localURL);localURL=undefined;}
  selected=a;e.gallery.hidden=true;e.detail.hidden=false;e.title.textContent=a.title;e.status.textContent=kindLabel(a)+' · '+a.status;
  e.description.textContent=(a.description||'')+(a.kind==='official'?' · 当前开发版资产库，不代表已发布生产版。':'');
  e['show-model'].disabled=!a.model;e['show-images'].disabled=!a.images.length;
  const url=new URL(location.href);if(a.id==='local')url.searchParams.delete('asset');else url.searchParams.set('asset',a.id);history.replaceState(null,'',url);
  renderMetadata(a);renderRelated(a);renderLinks(a);renderList();
  if(a.images.length||!a.model)showImages();else void showModel();
}
function showImages(){
  clearViewer();view='images';pressed(e['show-images'],true);pressed(e['show-model'],false);
  e.thumbs.hidden=false;e.thumbs.replaceChildren();e.caption.textContent='';
  function imageAt(i){
    const img=selected.images[i];e.hero.src=img.url;e.hero.alt=img.label;e.hero.hidden=false;e.caption.textContent=img.label;message('');renderLinks(selected,img);
    for(const [index,button] of Array.from(e.thumbs.children).entries())pressed(button,index===i);
  }
  if(!selected.images.length){e.hero.hidden=true;e.hero.removeAttribute('src');renderLinks(selected);message('暂无已提交参考图。');return;}
  selected.images.forEach((img,i)=>{
    const button=document.createElement('button');button.className='thumb';
    const pic=document.createElement('img');pic.src=img.url;pic.alt='';pic.loading='lazy';
    const name=document.createElement('span');name.textContent=img.label;
    button.append(pic,name);button.onclick=()=>imageAt(i);e.thumbs.append(button);
  });
  imageAt(0);
}
async function showModel(){
  clearViewer();view='model';renderLinks(selected);pressed(e['show-model'],true);pressed(e['show-images'],false);
  e.hero.hidden=true;e.hero.removeAttribute('src');e.thumbs.hidden=true;e.caption.textContent='拖动旋转 · 滚轮缩放 · 右键平移';
  if(!selected.model){message('暂无可预览的 3D 模型');return;}
  const token=generation,controller=new AbortController();pending=controller;
  message('加载 WebGPU 预览…');
  try{
    const {createViewer}=await import('./viewer.js');
    if(token!==generation)return;
    const next=await createViewer(e.stage,selected.model.url,controller.signal,stats=>{if(token===generation)e.runtime.textContent=stats;});
    if(token!==generation){next.dispose();return;}
    viewer=next;message('');e['model-controls'].hidden=false;e.lighting.value='day';pressed(e.wire,false);pressed(e.play,false);e.play.textContent='播放';
    e.clips.replaceChildren();
    next.clips.forEach((name,i)=>e.clips.add(new Option(name,String(i))));
    e['clip-row'].hidden=!next.clips.length;
  }catch(err){if(token===generation){message('3D 预览不可用：'+err.message);e.runtime.textContent='未运行 WebGPU 模型预览。';}}
}
e['show-images'].onclick=showImages;e['show-model'].onclick=()=>void showModel();
e.hero.onerror=()=>{if(view==='images')message('图片加载失败，请刷新页面。');};
e['overview-button'].onclick=showOverview;
for(const button of document.querySelectorAll('[data-scope]'))button.onclick=()=>setScope(button.dataset.scope);
e.search.oninput=renderList;e.category.onchange=renderList;e.state.onchange=renderList;
for(const button of document.querySelectorAll('[data-view]'))button.onclick=()=>viewer?.cameraView(button.dataset.view);
e.lighting.onchange=()=>viewer?.light(e.lighting.value);
e.wire.onclick=()=>{if(viewer){const on=e.wire.getAttribute('aria-pressed')!=='true';viewer.wire(on);pressed(e.wire,on);}};
e.play.onclick=()=>{if(viewer){const on=e.play.getAttribute('aria-pressed')!=='true';viewer.play(Number(e.clips.value),on);pressed(e.play,on);e.play.textContent=on?'暂停':'播放';}};
e.clips.onchange=()=>{if(viewer){viewer.play(Number(e.clips.value),true);pressed(e.play,true);e.play.textContent='暂停';}};
e.local.onchange=()=>{
  const file=e.local.files[0];if(!file)return;
  if(localURL)URL.revokeObjectURL(localURL);
  localURL=URL.createObjectURL(file);
  select({id:'local',assetId:'local',version:'local',kind:'local',title:file.name,category:'本地',status:'本地候选',description:'只在当前浏览器查看。',images:[],model:{url:localURL,bytes:file.size}});
};
window.addEventListener('pagehide',event=>{if(!event.persisted){clearViewer();if(localURL)URL.revokeObjectURL(localURL);}});
try{
  const response=await fetch('./manifest.json',{cache:'no-cache'});if(!response.ok)throw Error('HTTP '+response.status);
  const manifest=await response.json();assets=manifest.assets;buildCommit=manifest.commit;
  e.version.textContent=manifest.commit.slice(0,10)+' · '+new Date(manifest.updatedAt).toLocaleString();
  for(const c of [...new Set(assets.map(a=>a.category))])e.category.add(new Option(categories[c]||c,c));
  const assetKey=new URL(location.href).searchParams.get('asset');
  const target=assets.find(a=>a.id===assetKey)||assets.find(a=>a.assetId===assetKey);
  if(target)select(target);else showOverview();
}catch(err){e.version.textContent='清单读取失败';e['gallery-empty'].hidden=false;e['gallery-empty'].textContent='素材清单读取失败：'+err.message;}
