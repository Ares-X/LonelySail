import {direct} from './director.js';
import {makeRenderer} from './film/film.js';
const $=id=>document.getElementById(id);
const c=$('stage'),sound=$('audio'),btn=$('play'),seek=$('seek');
if(screen.width*devicePixelRatio<1220){c.width=1280;c.height=720;}
const paint=makeRenderer(c,null,true);
let frame=-1,timer=0;
function draw(f) {
  if(f===frame)return;
  frame=f;
  const t=f/24;
  const s=direct(t);
  paint(s,t);
  $('time').textContent=(14+t).toFixed(2).padStart(5,'0')+' / 24.00';
  seek.value=f;
  $('label').textContent=({raise:'提灯',recognise:'辨认',hold:'停手',lower:'移开视线',return:'回身拨火'})[s.phase];
}
function tick(){
  draw(Math.min(240,Math.floor(sound.currentTime*24)));
  if(!sound.paused)timer=requestAnimationFrame(tick);
}
function seekTo(f) {
  sound.pause();f=Math.max(0,Math.min(240,f));
  sound.currentTime=f/24;draw(f);
}
function toggle(){
  if(!sound.paused){sound.pause();return;}
  if(frame>=240)sound.currentTime=0;
  sound.play().catch(e=>{if(e.name!=='AbortError')$('label').textContent='请点击播放';});
}
btn.onclick=c.onclick=toggle;
sound.onplaying=()=>{btn.textContent='暂停';cancelAnimationFrame(timer);tick()};
sound.onpause=()=>{cancelAnimationFrame(timer);btn.textContent='播放'};
sound.onended=()=>{draw(240);btn.textContent='重播'};
seek.oninput=()=>seekTo(+seek.value);
$('rate').onchange=e=>sound.playbackRate=+e.target.value;
$('mute').onclick=()=>{sound.muted=!sound.muted;$('mute').textContent=sound.muted?'开声音':'静音'};
for(const b of document.querySelectorAll('[data-frame]'))b.onclick=()=>seekTo(+b.dataset.frame);
window.addEventListener('keydown',e=>{
 if(e.target.tagName==='SELECT')return;
 if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();seekTo(frame+(e.key==='ArrowLeft'?-1:1))}
 if(e.code==='Space'&&e.target.tagName!=='BUTTON'){e.preventDefault();toggle()}
});
document.addEventListener('visibilitychange',()=>{if(document.hidden)sound.pause()});
draw(0);
