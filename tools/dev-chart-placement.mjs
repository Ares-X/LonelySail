// Only bundled in an origin-proved, disposable player. Picking never moves the boat.
export function projectChart(view, x, y, wrap) {
  if (!view || ![x,y,view.cx,view.cz,view.w,view.h,view.scale,view.l,view.r,view.t,view.b].every(Number.isFinite) ||
      view.scale<=0 || x<0 || x>=view.w || y<0 || y>=view.h ||
      x<view.l || x>=view.r || y<view.t || y>=view.b) return null;
  // The paper outside the chart's own clip has no world longitude to wrap.
  return {x:wrap(view.cx-(x-view.w/2)/view.scale), z:view.cz-(y-view.h/2)/view.scale};
}

// Reuse the Free chart's 60 m rings, 16 bearings and 1.2 km cap. Unlike
// Free travel, a result is only a proposal; the player still controls the move.
export function nearbyWater(origin, wrap, inspectNearby) {
  for (let distance=60;distance<=1200;distance+=60) for(let i=0;i<16;i++){
    const angle=i*Math.PI/8;
    const p={x:wrap(origin.x+distance*Math.sin(angle)),z:origin.z+distance*Math.cos(angle)};
    const spot=inspectNearby(p);
    if (spot?.blockedBy===null) return {spot,distance};
  }
  return false;
}

export function createChartPlacement({lease,openChart,closeChart,listenPick,inspect,canMove,move,position,wrap,inspectNearby}) {
  let selected=null,placed=null, suggestion=null, usingSuggestion=false, picking=false, busy=false, closed=false;
  const active=()=>!closed && lease();
  const deny=(reason)=>({ok:false,reason});
  const same=(a,b)=>a.x===b.x && a.z===b.z;
  const canSuggest=()=>active() && !picking && !busy && !placed && selected!==null && selected.blockedBy!==null && canMove();
  const disarm=listenPick(point=>{
    if(!active() || !picking || !point) return false;
    selected=inspect(point); picking=false;closeChart();return true;
  },()=>{picking=false;});
  return {
    state:()=>({canPick:active(),chartPicking:picking,selectedPosition:usingSuggestion?suggestion.spot:selected,placedPosition:placed,
      originalPosition:selected,nearbySuggestion:suggestion,usingSuggestion,canSuggest:canSuggest()}),
    searchNearby(){
      if (!canSuggest()) return deny('placement-unavailable');
      suggestion=nearbyWater(selected.point,wrap,inspectNearby); usingSuggestion=false;
      return {ok:true,applied:false};
    },
    chooseNearby(point, use){
      if (!canSuggest() || !suggestion || !same(suggestion.spot.point,point)) return deny('placement-unavailable');
      usingSuggestion=use===true;
      return {ok:true,applied:false};
    },
    armChartPick(){
      if(!active() || busy || !canMove()) return deny('placement-unavailable');
      selected=null;placed=null;suggestion=null;usingSuggestion=false;picking=true;
      if(!openChart()){picking=false;return deny('preparation-failed');}
      return {ok:true,applied:false};
    },
    async placeSelected(){
      if(!active() || picking || busy || !selected || !canMove())return deny('placement-unavailable');
      const candidate=usingSuggestion ? inspectNearby(suggestion.spot.point) : inspect(selected.point);
      if (!usingSuggestion) selected=candidate;
      if (candidate?.blockedBy!==null){
        if (usingSuggestion){suggestion=null;usingSuggestion=false;}
        return deny('unsafe-placement');
      }
      busy=true;
      try{
        const ok=await move(candidate.point,active);
        if(ok!==true || !active())return deny(ok===false?'commit-not-run':'commit-unconfirmed');
        const p=position();
        if(!p || Math.abs(p.x-candidate.point.x)>.001 || Math.abs(p.z-candidate.point.z)>.001)return deny('commit-unconfirmed');
        placed={x:p.x,z:p.z};return {ok:true,applied:true,point:placed};
      }catch{return deny('commit-unconfirmed');}
      finally{busy=false;}
    },
    close(){closed=true;selected=null;suggestion=null;usingSuggestion=false;picking=false;disarm();}
  };
}
