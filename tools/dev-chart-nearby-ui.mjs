// Only the private scenario mounts this below its existing map readout.
const copy={
  zh:{original:'原选点',nearby:'建议水域',offset:'距原点',depth:'水深',search:'查找附近水域',
    noWater:'1.2 公里内未找到满足测深和净空要求的采样点。',choose:'选用建议点',cancel:'取消选用',confirm:'已选用建议点；请点「移船到选点」确认。'},
  en:{original:'Original point',nearby:'Suggested water',offset:'From original',depth:'Depth',search:'Find nearby water',
    noWater:'No sampled point within 1.2 km passed the depth and clearance checks.',choose:'Use suggested point',cancel:'Cancel selection',confirm:'Suggested point selected. Confirm with “Move boat to this spot.”'}
};
export function mountNearbyWater({panel,adapter,locale}){
  const root=document.createElement('div'),text=document.createElement('p');
  text.id='manual-test-nearby';text.setAttribute('role','status');
  const actions=document.createElement('div');actions.className='manual-test-actions';
  const button=()=>{const b=document.createElement('button');b.type='button';b.className='hud-button';b.setAttribute('aria-describedby',text.id);return b;};
  const search=button(),choose=button();
  actions.append(search,choose);root.append(text,actions);
  panel.querySelector('#manual-test-position').after(root);
  const set=(n,value)=>{if(n.textContent!==value)n.textContent=value;};
  let shown=null,using=false;
  function render(){
    const {originalPosition,nearbySuggestion,usingSuggestion,canSuggest,placedPosition}=adapter.getState();
    root.hidden=!originalPosition || originalPosition.blockedBy===null;
    if(root.hidden){shown=null;return;}
    const zh=locale()==='zh',t=copy[zh?'zh':'en'];
    const n=new Intl.NumberFormat(zh?'zh-CN':'en',{maximumFractionDigits:2,useGrouping:false});
    const point=p=>'X '+n.format(p.x)+' · Z '+n.format(p.z);
    shown=nearbySuggestion || null;using=usingSuggestion===true;
    set(text,[t.original+': '+point(originalPosition.point),shown &&
      t.nearby+': '+point(shown.spot.point)+' · '+t.offset+': '+shown.distance+' m · '+t.depth+': '+n.format(shown.spot.depthMetres)+' m',
      nearbySuggestion===false && t.noWater,using && !placedPosition && t.confirm].filter(Boolean).join(' / '));
    set(search,t.search);set(choose,using?t.cancel:t.choose);
    search.hidden=Boolean(shown)||!canSuggest;choose.hidden=!shown||!canSuggest;
  }
  search.onclick=event=>{adapter.searchNearby(event);render();if(!choose.hidden)choose.focus();};
  choose.onclick=event=>{if(shown)adapter.chooseNearby(event,shown.spot.point,!using);render();};
  const stop=adapter.subscribe(render);render();
  return ()=>{stop();root.remove();};
}
