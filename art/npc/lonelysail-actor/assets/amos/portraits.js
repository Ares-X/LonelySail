import {drawPortrait} from './film/film.js';
const c=[...document.querySelectorAll('canvas')],button=document.querySelector('button');
const bar=document.querySelector('input'),out=document.querySelector('output');
let timer,base,time=0,playing=false;
function draw(){
 c.forEach((canvas,i)=>drawPortrait(canvas,i,time/1000));
 bar.value=Math.floor(time);out.textContent=(time/1000).toFixed(2)+' s';
}
function loop(){
 time=(performance.now()-base)%8000;draw();
 timer=setTimeout(loop,66);
}
function pause(){
 clearTimeout(timer);playing=false;button.textContent='播放';
}
function play(){
 base=performance.now()-time;playing=true;button.textContent='暂停';loop();
}
button.onclick=()=>playing?pause():play();
bar.oninput=()=>{pause();time=Number(bar.value);draw()};
document.onvisibilitychange=()=>{if(document.hidden)pause()};
if(matchMedia('(prefers-reduced-motion: reduce)').matches){pause();draw()}else play();
