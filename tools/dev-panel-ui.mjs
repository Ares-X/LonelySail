// Manual test controls. This view never persists, changes mode, or mutates game state directly.
const labels = {
  zh: {
    title:'人工测试', close:'关闭人工测试面板', active:'隔离测试中',
    hint:'关闭面板不会结束测试。',
    readOnly:'当前只能查看，不能更改航程。',
    weather:'天气预设', windSpeed:'目标风速（米/秒）', windFrom:'目标来向（°，0° 为北）',
    natural:'自然', clock:'船钟', clockTarget:'目标船钟', simulationRate:'目标模拟倍速（×）', simulationPaused:'暂停模拟',
    pick:'在海图上选点', picking:'请在海图上选一个位置。', place:'移船到选点',
    restore:'恢复自然条件', leave:'退出测试', noPosition:'尚未选点。', moveUnavailable:'此版本不能在海图移船。', coordinates:'选点坐标（米）',
    land:'陆地，不能放船', unknownDepth:'水深未测', depth:'水深（米）', placed:'船已移至选点',clear:'满足放船净空',
    clearance:'水深、周围净空或海图边界不满足放船条件', unavailable:'暂不能判断能否放船',
    chartless:'这片海域在正常航行中无法用海图定位。',
    actualRate:'实效倍率', actualWind:'实况风速', actualFrom:'实况来向', unmeasured:'未测',
    rejected:'操作未应用', committed:'已应用，但暂时读不到结果。请勿重复操作。',
    exitCommitted:'退出已应用，但暂时读不到结果。请勿再次点击退出。',
    uncertain:'无法确认操作是否应用。请勿重复操作；移船后若画面未就绪，请关闭测试窗口。', pendingReadback:'结果待确认'
  },
  en: {
    title:'Manual testing', close:'Close manual test panel', active:'Isolated test',
    hint:'Closing this panel keeps the test running.',
    readOnly:'Read-only. You cannot change the voyage yet.',
    weather:'Weather preset', windSpeed:'Target wind speed (m/s)', windFrom:'Target wind from (°, 0° is north)',
    natural:'Natural', clock:'Ship clock', clockTarget:'Target ship time', simulationRate:'Target simulation speed (×)', simulationPaused:'Pause simulation',
    pick:'Pick a spot on the chart', picking:'Choose a position on the chart.', place:'Move boat to this spot',
    restore:'Restore natural conditions', leave:'Exit testing', noPosition:'No position selected.', moveUnavailable:'You can’t move the boat on the chart in this version.', coordinates:'Selected position (m)',
    land:'On land. Cannot place the boat.', unknownDepth:'Depth not measured', depth:'Water depth (m)',
    placed:'Boat moved to the selected spot',clear:'Clearance confirmed', clearance:'This spot fails the depth, clearance or chart boundary check.',
    unavailable:'Boat placement has not been confirmed.', chartless:'This area has no chart fix during normal sailing.',
    actualRate:'Effective simulation speed', actualWind:'Actual wind speed', actualFrom:'Actual wind from', unmeasured:'Not measured',
    rejected:'Not applied', committed:'Applied, but the result could not be read back. Do not repeat it.',
    exitCommitted:'Exit was applied, but the result could not be read back. Do not exit again.',
    uncertain:'Could not confirm the action. Do not repeat it. If the chart move did not settle, close this test window.', pendingReadback:'Result not confirmed'
  }
};

const reasons = {
  'write-isolation-unverified':['还未确认测试改动与原档隔离','Save isolation has not been verified'],
  'placement-unavailable':['请先收竿、起锚并回到手动操船，再在海图选点','Return to manual sailing before choosing a chart position'],
  'unsafe-placement':['选点没有足够净空；船仍在原处','The boat stayed put: insufficient clearance at this position'],
  'operation-in-progress':['另一项操作仍在进行','Another action is in progress'],
  'invalid-controls':['请检查输入','Check the control values'],
  'empty-controls':['没有待应用的改动','No changes to apply'],
  'unknown-control':['有一项控件尚不受支持','One control is not supported'],
  'invalid-control':['请检查输入','Check the control value'],
  'preparation-failed':['测试状态准备失败','Could not prepare the test state'],
  'commit-not-run':['改动未执行','The change did not run'],
  'preview-unavailable':['当前读不到测试状态','The test state is unavailable']
};
const reasonText=(reason,lang)=>typeof reason==='string' && Object.hasOwn(reasons,reason) ? reasons[reason][lang==='zh' ? 0 : 1] : '';

const measuredDecimal=new Intl.NumberFormat('en',{useGrouping:false,maximumFractionDigits:2});
const measuredBearing=new Intl.NumberFormat('en',{useGrouping:false,maximumFractionDigits:0});
const clockText = minutes=>String(Math.floor(minutes/60)).padStart(2,'0')+':'+String(minutes%60).padStart(2,'0');
const clockMinutes = value=>{
  const [hour, minute]=value.split(':').map(Number);
  return hour*60+minute;
};
const shortcut = e=>e.code==='Backquote' && e.shiftKey && !e.altKey && !e.ctrlKey && !e.metaKey;
const editing = e=>e.target instanceof Element && (e.target.isContentEditable ||
  Boolean(e.target.closest('input, select, textarea, [role="textbox"]')));

const isPoint=point=>Number.isFinite(point?.x) && Number.isFinite(point?.z);
const canPlace=selection=>isPoint(selection?.point) && selection.blockedBy===null;
const samePoint=(a,b)=>a.x===b.x && a.z===b.z;

function make(parent,type,properties) {
  const node=document.createElement(type);
  Object.assign(node,properties);
  parent.append(node);
  return node;
}

export function initManualTestPanel({adapter,host,opener,fallbackFocus,locale}) {
  if (!opener) return;
  const listeners=new AbortController(), options={signal:listeners.signal}, panelKeys=new Set();
  let previousFocus, pending=false, problemState=null, unconfirmed=null, optionSignature='', queue=Promise.resolve();

  const style=make(host,'style',{textContent:`
#manual-test-panel:not([hidden]){position:fixed;z-index:10;inset:var(--hud-top,12px) var(--hud-right,12px) auto auto;width:min(22rem,calc(100vw - 24px));max-height:calc(100dvh - 72px);overflow:auto;overscroll-behavior:contain;background:var(--panel,#102932);border:1px solid var(--line,#aa9370);border-radius:6px;color:var(--paper,#f3ebd7);font:14px/1.45 var(--sans,sans-serif);padding:12px;pointer-events:auto}
#manual-test-panel .panel-head{padding:0}
#manual-test-panel label{display:grid;grid-template-columns:1fr minmax(0,8rem);align-items:center;gap:6px;min-height:40px}
#manual-test-panel :is(input:not([type=checkbox]),select){min-width:0;width:100%;font:inherit}
#manual-test-panel .manual-test-actions{display:flex;flex-wrap:wrap;gap:6px}
#manual-test-position{overflow-wrap:anywhere}
#actions #manual-test-opener[data-test-state]::after{content:'●';position:absolute;inset-block-start:5px;inset-inline-end:5px;color:var(--hud-brass);font:9px/1 var(--sans);letter-spacing:0;pointer-events:none}
#actions #manual-test-opener[data-test-state=pending]::after{content:'!'}
@media(max-width:620px){#manual-test-panel:not([hidden]){inset:auto 12px calc(var(--hud-foot,12px) + 54px);width:auto;max-height:min(75dvh,35rem)}#manual-test-panel .hud-button{min-height:44px}}
`});
  const panel=make(host,'aside',{id:'manual-test-panel',hidden:true,tabIndex:-1});
  panel.setAttribute('aria-labelledby','manual-test-title');
  panel.setAttribute('role','region');
  const header=make(panel,'header',{className:'panel-head'});
  const title=make(header,'h2',{id:'manual-test-title'});
  const closeButton=make(header,'button',{type:'button',className:'panel-close',textContent:'×'});
  const fields=make(panel,'div',{className:'manual-test-fields'});
  const inputs={};
  function field(key,type,props={}) {
    const container=make(fields,'label',{});
    const name=make(container,'span',{});
    const control=make(container,type,props);
    inputs[key]={name,control};
    return control;
  }
  const weather=field('weather','select');
  const windSpeed=field('windSpeed','input',{type:'number',min:'0',step:'any',inputMode:'decimal'});
  const windFrom=field('windFrom','input',{type:'number',min:'0',max:'359',step:'any',inputMode:'decimal'});
  const clock=field('clock','input',{type:'time',step:'60',required:true});
  const rate=field('simulationRate','input',{type:'number',step:'any',inputMode:'decimal',required:true});
  const paused=field('simulationPaused','input',{type:'checkbox'});

  const effective=make(panel,'p',{className:'manual-test-effective'});
  const controls=make(panel,'div',{className:'manual-test-actions'});
  const button=(parent)=>make(parent,'button',{type:'button',className:'hud-button'});
  const pick=button(controls), place=button(controls), restore=button(controls), leave=button(controls);
  const position=make(panel,'p',{id:'manual-test-position'});
  position.setAttribute('aria-live','polite');
  position.setAttribute('aria-atomic','true');
  place.setAttribute('aria-describedby',position.id);
  const readOnly=make(panel,'p',{className:'manual-test-readonly',hidden:true});
  readOnly.setAttribute('role','status');
  const hint=make(panel,'p',{className:'manual-test-hint'});
  const problem=make(panel,'p',{className:'manual-test-message',hidden:true});
  problem.setAttribute('role','status');
  // Show status in the existing toolbar button without adding a second hit area.
  opener.id='manual-test-opener';
  opener.setAttribute('aria-controls',panel.id);

  function textTo(node,text) {
    if (node.textContent!==text) node.textContent=text;
  }

  function render(force=false) {
    const state=adapter.getState();
    const lang=locale()==='zh' ? 'zh' : 'en', t=labels[lang];
    panel.lang=lang==='zh' ? 'zh-Hans' : 'en';
    textTo(title,t.title); textTo(hint,t.hint);
    const status=unconfirmed ? t.pendingReadback : state.active ? t.active : '';
    if (status) opener.dataset.testState=unconfirmed ? 'pending' : 'active';
    else delete opener.dataset.testState;
    opener.setAttribute('aria-label',status ? t.title+': '+status : t.title);
    opener.title=opener.getAttribute('aria-label');
    opener.hidden=!adapter.canOpen();
    closeButton.setAttribute('aria-label',t.close);
    for (const [key,{name}] of Object.entries(inputs)) textTo(name,t[key==='clock' && state.editable===true ? 'clockTarget' : key]);
    for (const control of [windSpeed,windFrom]) control.placeholder=t.natural;

    const sign=JSON.stringify(state.weatherOptions);
    if (optionSignature!==sign) {
      optionSignature=sign;
      weather.replaceChildren(...state.weatherOptions.map(({value,label})=>new Option(label,String(value))));
    }
    const bindValue=(control,value)=>{
      if ((force || document.activeElement!==control) && control.value!==value) control.value=value;
    };
    const requested=state.view?.requested ?? state.requested;
    const chosen=key=>requested && Object.hasOwn(requested,key) ? requested[key] : state[key];
    bindValue(weather,String(chosen('weatherPreset')));
    bindValue(windSpeed,String(chosen('windSpeed') ?? ''));
    bindValue(windFrom,String(chosen('windFrom') ?? ''));
    const currentClock=chosen('clockMinutes');
    bindValue(clock,Number.isFinite(currentClock) ? clockText(currentClock) : '');
    bindValue(rate,String(chosen('simulationRate') ?? ''));
    paused.checked=chosen('simulationPaused')===true;
    const actual=state.view===undefined ? state.effective : state.view?.effective;
    const reading=(label,value,unit,format=measuredDecimal)=>label+': '+(Number.isFinite(value) && value>=0 ? format.format(value===0 ? 0 : value)+unit : t.unmeasured);
    textTo(effective,[reading(t.actualRate,actual?.simulationRate,'×'),
      reading(t.actualWind,actual?.windSpeed,' m/s'),reading(t.actualFrom,actual?.windFrom,'°',measuredBearing)].join(' · '));
    textTo(pick,t.pick); textTo(place,t.place); textTo(restore,t.restore); textTo(leave,t.leave);
    const selected=state.selectedPosition, point=selected?.point;
    if (state.canPick===false) textTo(position,t.moveUnavailable);
    else if (isPoint(point)) {
      const {depthMetres,blockedBy,chartless}=selected;
      const coords=t.coordinates+': X '+String(point.x)+' · Z '+String(point.z);
      const depth=blockedBy==='land' ? t.land : Number.isFinite(depthMetres) ? t.depth+': '+String(depthMetres) : t.unknownDepth;
      const validity=blockedBy===null ? t.clear : blockedBy==='clearance' ? t.clearance : blockedBy==='land' ? '' : t.unavailable;
      textTo(position,[coords,depth,validity,samePoint(state.placedPosition??{},point)?t.placed:'',chartless ? t.chartless : '',state.chartPicking ? t.picking : ''].filter(Boolean).join(' · '));
    } else textTo(position,state.chartPicking ? t.picking : t.noPosition);
    const receipt=unconfirmed ? (unconfirmed.committed ? (unconfirmed.kind==='leave' ? t.exitCommitted : t.committed) : t.uncertain) : '';
    const problemText=problemState ? [problemState.rejected ? t.rejected : '',problemState.rejected ? reasonText(problemState.reason,lang) : problemState.reason].filter(Boolean).join(': ') : '';
    const warning=[problemText,receipt].filter(Boolean).join(' ');
    textTo(problem,warning); problem.hidden=!warning;
    const editable=state.editable===true, writable=editable && !unconfirmed;
    textTo(readOnly,t.readOnly); readOnly.hidden=editable;
    place.disabled=pending || !writable || !canPlace(selected);
    pick.disabled=pending || state.canPick===false;
    restore.disabled=pending || !writable;
    leave.disabled=pending || !editable || unconfirmed?.kind==='leave';
    restore.hidden=hint.hidden=!state.active;
    leave.hidden=!(state.active || unconfirmed);
    for (const {control} of Object.values(inputs)) control.disabled=pending || !writable;
    opener.setAttribute('aria-expanded',String(!panel.hidden));
  }

  function close() {
    const restoreFocus=panel.contains(document.activeElement);
    panel.hidden=true;
    problemState=null;
    render();
    if (!restoreFocus || document.querySelector('dialog:modal')) return;
    // A voyage opened by keyboard often starts on body. Focusing it can leave
    // the hidden field as the next keystroke's target until the next frame.
    if (previousFocus!==document.body && previousFocus?.isConnected && previousFocus.getClientRects().length) {
      previousFocus.focus({preventScroll:true});
      if (document.activeElement===previousFocus) return;
    }
    fallbackFocus.focus({preventScroll:true});
  }

  function toggle() {
    if (!panel.hidden) {close(); return true;}
    if (!adapter.canOpen() || document.querySelector('dialog:modal')) return false;
    previousFocus=document.activeElement;
    panel.hidden=false;
    render(true);
    panel.focus({preventScroll:true});
    return true;
  }

  function perform(action,after,kind='apply') {
    const command=kind!=='apply', inspectOnly=kind==='pick';
    const allowed=()=>{
      const state=adapter.getState();
      return adapter.canOpen() && (inspectOnly ? state.canPick!==false : state.editable===true &&
        (!unconfirmed || (kind==='leave' && unconfirmed.kind!=='leave')));
    };
    if (pending || !allowed()) return;
    if (command) {pending=true; render();}
    queue=queue.then(async ()=>{
      if (listeners.signal.aborted) return;
      problemState=null;
      try {
        if (!allowed()) return;
        const result=await action();
        if (result?.ok===false) {
          if (result.reason==='commit-unconfirmed' && !inspectOnly) unconfirmed={committed:false,kind};
          else problemState={rejected:true,reason:result.reason};
          return;
        }
        // A confirmed exit has no editor left to read back from.
        const ended=kind==='leave' && result?.ok===true && result.ended===true;
        if (result?.ok===true && result.applied===true && result.view==null && !ended) {
          unconfirmed={committed:true,kind};
          return;
        }
        if (result!==undefined && result?.ok!==true) {
          if (!inspectOnly) unconfirmed={committed:false,kind};
          else problemState={rejected:true,reason:''};
          return;
        }
        if (kind==='leave') unconfirmed=null;
        after?.();
      } catch (cause) {problemState={reason:cause instanceof Error ? cause.message : String(cause)};}
      finally {
        if (command) pending=false;
        if (!listeners.signal.aborted) render();
      }
    });
  }
  function change(control,key,read) {
    control.addEventListener('change',()=>{
      if (!control.reportValidity()) return;
      const value=read(control);
      perform(()=>adapter.apply({[key]:value}));
    },options);
  }
  const optionalNumber=control=>control.value==='' ? null : control.valueAsNumber;
  change(weather,'weatherPreset',control=>Number(control.value));
  change(windSpeed,'windSpeed',optionalNumber);
  change(windFrom,'windFrom',optionalNumber);
  change(clock,'clockMinutes',control=>clockMinutes(control.value));
  change(rate,'simulationRate',control=>control.valueAsNumber);
  change(paused,'simulationPaused',control=>control.checked);
  pick.addEventListener('click',()=>perform(()=>adapter.armChartPick(),null,'pick'),options);
  place.addEventListener('click',()=>{
    const selected=adapter.getState().selectedPosition;
    if (!canPlace(selected)) return;
    const {x,z}=selected.point;
    perform(()=>{
      const current=adapter.getState().selectedPosition;
      if (canPlace(current) && samePoint(current.point,{x,z})) return adapter.placeSelected();
    },null,'place');
  },options);
  restore.addEventListener('click',()=>perform(()=>adapter.restoreNatural(),null,'restore'),options);
  leave.addEventListener('click',()=>perform(()=>adapter.leaveTest(),()=>panel.focus({preventScroll:true}),'leave'),options);
  closeButton.addEventListener('click',close,options);
  opener.addEventListener('click',toggle,options);

  panel.addEventListener('keydown',e=>{
    // Keep field and button defaults, but don't send their keys to the helm.
    if (!e.repeat) panelKeys.add(e.code);
    if (e.key==='Escape' && !e.isComposing && !e.defaultPrevented) {e.preventDefault(); close();}
    e.stopPropagation();
  },options);
  panel.addEventListener('keyup',e=>{
    if (panelKeys.delete(e.code)) e.stopPropagation();
  },options);
  window.addEventListener('keyup',e=>{
    if (!panel.contains(e.target) && panelKeys.delete(e.code)) e.stopPropagation();
  },{capture:true,...options});
  window.addEventListener('blur',()=>panelKeys.clear(),options);
  window.addEventListener('keydown',e=>{
    if (!panel.contains(e.target) && panelKeys.has(e.code)) {
      if (e.repeat) {e.stopPropagation(); return;}
      panelKeys.delete(e.code);
    }
    if (!shortcut(e) || e.repeat || e.isComposing || e.defaultPrevented || editing(e) ||
      document.querySelector('dialog:modal') || !toggle()) return;
    e.preventDefault(); e.stopPropagation();
  },{capture:true,...options});

  const unsubscribe=adapter.subscribe(()=>render());
  render();
  return ()=>{
    listeners.abort(); unsubscribe(); opener.hidden=true; panel.remove(); style.remove();
  };
}
