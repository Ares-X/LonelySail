// Only bundled in an origin-proved, disposable player. Picking never moves the boat.
export function projectChart(view, x, y, wrap) {
  if (!view || ![x,y,view.cx,view.cz,view.w,view.h,view.scale,view.l,view.r,view.t,view.b].every(Number.isFinite) ||
      view.scale<=0 || x<0 || x>=view.w || y<0 || y>=view.h ||
      x<view.l || x>=view.r || y<view.t || y>=view.b) return null;
  // The paper outside the chart's own clip has no world longitude to wrap.
  return {x:wrap(view.cx-(x-view.w/2)/view.scale), z:view.cz-(y-view.h/2)/view.scale};
}

export function createChartPlacement({lease,openChart,closeChart,listenPick,inspect,canMove,move,position}) {
  let selected=null,placed=null, picking=false, busy=false, closed=false;
  const active=()=>!closed && lease();
  const deny=(reason)=>({ok:false,reason});
  const disarm=listenPick(point=>{
    if(!active() || !picking || !point) return false;
    selected=inspect(point); picking=false;closeChart();return true;
  },()=>{picking=false;});
  return {
    state:()=>({canPick:active(),chartPicking:picking,selectedPosition:selected,placedPosition:placed}),
    armChartPick(){
      if(!active() || busy || !canMove()) return deny('placement-unavailable');
      selected=null;placed=null;picking=true;
      if(!openChart()){picking=false;return deny('preparation-failed');}
      return {ok:true,applied:false};
    },
    async placeSelected(){
      if(!active() || picking || busy || !selected || !canMove())return deny('placement-unavailable');
      const candidate=inspect(selected.point);selected=candidate;
      if(candidate.blockedBy!==null)return deny('unsafe-placement');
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
    close(){closed=true;selected=null;picking=false;disarm();}
  };
}
