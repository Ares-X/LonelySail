const $ = id=>document.getElementById(id);
const elements = Object.fromEntries(['version','search','category','state','list','title','status','description','show-images','show-model','stage','hero','message','caption','thumbs','model-controls','meta','runtime','lighting','clips','clip-row','play','wire','local'].map(id=>[id,$(id)]));
const e = elements;
const categories = {vessels:'船只 / 船舱',wildlife:'海洋生物',archaeology:'遗迹',camp:'露营',harbour:'港口',coast:'海岸'};
let assets = [], selected, view, viewer, generation = 0, pending, localURL;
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
function renderList(){
  const q=e.search.value.toLocaleLowerCase().trim();
  const items=assets.filter(a=>(!e.category.value||a.category===e.category.value)&&(!e.state.value||a.status===e.state.value)&&(!q||[a.title,a.id,a.description].join(' ').toLocaleLowerCase().includes(q)));
  e.list.replaceChildren();
  for(const a of items){
    const b=document.createElement('button');b.className='asset';pressed(b,a===selected);
    const title=document.createElement('span');title.textContent=a.title;
    const info=document.createElement('small');info.textContent=(categories[a.category]||a.category)+' · '+a.status;
    b.append(title,info);b.onclick=()=>select(a);e.list.append(b);
  }
  if(!items.length)e.list.textContent='没有匹配素材';
}
function renderMetadata(a){
  e.meta.replaceChildren();
  const data=[['ID',a.id],['类别',categories[a.category]||a.category],['状态',a.status],['模型大小',a.model?bytes(a.model.bytes):'暂无'],['面数',a.triangles],['顶点',a.vertices],['材质 primitive',a.materialPrimitives],['尺寸 (m)',a.dimensionsMetersXYZ?.map(n=>n.toFixed(2)).join(' × ')],['LOD',a.lod],['动画',a.animation],['作者',a.author],['许可证',a.license],['SHA-256',a.model?.sha256]];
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
  selected=a;e.title.textContent=a.title;e.status.textContent=a.status;e.description.textContent=a.description||'';
  e['show-model'].disabled=!a.model;e['show-images'].disabled=!a.images.length;
  const url=new URL(location.href);if(a.id==='local')url.searchParams.delete('asset');else url.searchParams.set('asset',a.id);history.replaceState(null,'',url);
  renderMetadata(a);renderList();
  if(a.images.length||!a.model)showImages();else void showModel();
}
function showImages(){
  clearViewer();view='images';pressed(e['show-images'],true);pressed(e['show-model'],false);
  e.thumbs.hidden=false;e.thumbs.replaceChildren();e.caption.textContent='';
  function imageAt(i){
    const img=selected.images[i];e.hero.src=img.url;e.hero.alt=img.label;e.hero.hidden=false;e.caption.textContent=img.label;message('');
    for(const [index,button] of Array.from(e.thumbs.children).entries())pressed(button,index===i);
  }
  if(!selected.images.length){e.hero.hidden=true;e.hero.removeAttribute('src');message('暂无已提交参考图。');return;}
  selected.images.forEach((img,i)=>{
    const button=document.createElement('button');button.className='thumb';
    const pic=document.createElement('img');pic.src=img.url;pic.alt='';pic.loading='lazy';
    const name=document.createElement('span');name.textContent=img.label;
    button.append(pic,name);button.onclick=()=>imageAt(i);e.thumbs.append(button);
  });
  imageAt(0);
}
async function showModel(){
  clearViewer();view='model';pressed(e['show-model'],true);pressed(e['show-images'],false);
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
  select({id:'local',title:file.name,category:'本地',status:'本地候选',description:'只在当前浏览器查看。',images:[],model:{url:localURL,bytes:file.size}});
};
window.addEventListener('pagehide',event=>{if(!event.persisted){clearViewer();if(localURL)URL.revokeObjectURL(localURL);}});
try{
  const response=await fetch('./manifest.json',{cache:'no-cache'});if(!response.ok)throw Error('HTTP '+response.status);
  const manifest=await response.json();assets=manifest.assets;
  e.version.textContent=manifest.commit.slice(0,10)+' · '+new Date(manifest.updatedAt).toLocaleString();
  for(const c of [...new Set(assets.map(a=>a.category))])e.category.add(new Option(categories[c]||c,c));
  if(!assets.length){message('暂无素材');}else select(assets.find(a=>a.id===new URL(location.href).searchParams.get('asset'))||assets[0]);
}catch(err){e.version.textContent='清单读取失败';message('素材清单读取失败：'+err.message);}
