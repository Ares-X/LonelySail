import {T,createState,inputVector,advance,doorInReach,useDoor,adjustView,cameraFor,makeScene} from './harbor-world.mjs';

const ALLOWED=new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyQ','KeyR','BracketLeft','BracketRight','KeyE','Digit0']);
export function boot(doc=document,host=window, Renderer=T.WebGLRenderer){
  const viewport=doc.querySelector('#view'),msg=doc.querySelector('#request'),prompt=doc.querySelector('#prompt');
  const status=doc.querySelector('#status'),backend=doc.querySelector('#backend'),fatal=doc.querySelector('#failure');
  const world=makeScene(),state=createState(),keys=new Set(),touches=new Map();
  const camera=new T.OrthographicCamera(-8,8,6,-6,.15,100);
  const root=doc.documentElement;
  let renderer,alive=true,frameId=0,previous=null,frames=0,hot=false,vp=[0,0],cached='';
  const snapshot=()=>Object.freeze({x:state.x,z:state.z,door:state.door,doorOpen:state.desired!==0,
      inside:state.inside,visited:state.visited,returned:state.returned,angle:state.angle,angleTarget:state.angleTarget,
      viewport:[...vp],backend:root.dataset.backend,frames});
  host.harborDemo=Object.freeze({snapshot});
  try {
    renderer=new Renderer({antialias:true,alpha:false,powerPreference:'default'});
    renderer.setPixelRatio(Math.min(host.devicePixelRatio||1,1.65));
    renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;
    renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;
    viewport.append(renderer.domElement);
    renderer.domElement.setAttribute('aria-label','可漫步的三维港口和值班室');
    root.dataset.backend='three-webgl2';
    backend.textContent='程序化 3D';
  } catch(err){
    root.dataset.backend='unavailable';backend.textContent='WebGL2 未启动';
    fatal.hidden=false;fatal.textContent='这个浏览器没有成功启用 WebGL2，未启动实时试玩。请用支持 WebGL2 的浏览器打开同一个离线文件。';
    if(typeof console!=='undefined')console.error(err);
    return {snapshot,dispose(){}};
  }
  const size=()=>[Math.max(1,viewport.clientWidth),Math.max(1,viewport.clientHeight)];
  function refresh(settle=false){
    const next=size();if(next[0]!==vp[0]||next[1]!==vp[1]){vp=next;renderer.setSize(...vp,false);}
    cameraFor(state,camera,...vp,settle);
  }
  function action(key){
    if(key==='KeyE')useDoor(state);
    if(key==='KeyQ'||key==='BracketLeft')adjustView(state,-1);
    if(key==='KeyR'||key==='BracketRight')adjustView(state,1);
    if(key==='Digit0')state.angleTarget=0;
  }
  function describe(){
    const near=doorInReach(state);
    const t=state.returned?'巡了一圈，回到码头了。':state.inside?'值班室里，绕过桌子再回码头。':state.visited?'沿原路回码头。':state.arrived?'门在灯下。':'沿木桥去灯下的值班室。';
    const cue=state.tipTime?state.warning:near?(state.desired!==0?'E  关门':'E  开门'):'';
    const zone=state.inside?'02 / 值班室':'01 / 码头';const all=t+'|'+cue+'|'+zone;
    if(all!==cached){msg.textContent=t;prompt.textContent=cue;prompt.hidden=!cue;status.textContent=zone;cached=all;}
    const e=doc.querySelector('[data-key="KeyE"]');if(e)e.disabled=!near;
  }
  function down(e){
    if(!ALLOWED.has(e.code)||e.ctrlKey||e.altKey||e.metaKey)return;
    e.preventDefault();keys.add(e.code);if(!e.repeat)action(e.code);
  }
  function up(e){if(ALLOWED.has(e.code)){e.preventDefault();keys.delete(e.code);}}
  function clear(){keys.clear();touches.clear();}
  const onDown=e=>{
    if(e.button!==0&&e.button!==-1)return;
    const b=e.target.closest('[data-key]');if(!b||b.disabled)return;
    e.preventDefault();b.setPointerCapture?.(e.pointerId);
    touches.set(e.pointerId,b.dataset.key);action(b.dataset.key);
  };
  const onUp=e=>touches.delete(e.pointerId);
  const panel=doc.querySelector('#controls');
  panel.addEventListener('pointerdown',onDown);panel.addEventListener('pointerup',onUp);
  panel.addEventListener('pointercancel',onUp);panel.addEventListener('lostpointercapture',onUp);
  panel.addEventListener('click',e=>{if(e.detail===0){const b=e.target.closest('[data-key]');if(b&&!b.disabled)action(b.dataset.key);}});
  host.addEventListener('keydown',down);host.addEventListener('keyup',up);host.addEventListener('blur',clear);
  doc.addEventListener('visibilitychange',()=>{if(doc.hidden)clear();});
  renderer.domElement.addEventListener('webglcontextlost',e=>{
    e.preventDefault();hot=true;clear();fatal.hidden=false;fatal.textContent='图形上下文中断，等待浏览器恢复。';
  });
  renderer.domElement.addEventListener('webglcontextrestored',()=>{hot=false;fatal.hidden=true;});
  function loop(now){
    if(!alive)return;
    const dt=previous==null?0:(now-previous)/1000;previous=now;
    if(!hot){
      const all=touches.size?new Set([...keys,...touches.values()]):keys;
      advance(state,dt,...inputVector(all));world.pose(state);refresh();renderer.render(world.scene,camera);frames++;describe();
    }
    frameId=host.requestAnimationFrame(loop);
  }
  refresh(true);describe();frameId=host.requestAnimationFrame(loop);
  return {snapshot,dispose(){alive=false;host.cancelAnimationFrame(frameId);renderer.dispose();}};
}
if(typeof document!=='undefined'&&document.querySelector('[data-harbor-3d]')) boot();
