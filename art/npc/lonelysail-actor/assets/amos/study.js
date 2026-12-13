import {moods,express} from './film/expression.js';
import {direct} from './director.js';
import {sculpt} from './film/sculpt.js';
import {lightAt} from './film/light.js';
const $=id=>document.getElementById(id);
const view=$('pose').getContext('2d'),ref=$('left').getContext('2d');
const images=['__PHOTO04_DATA_URL__','__PREVIOUS_DATA_URL__'].map(src=>{const image=new Image();image.src=src;return image;});
let previous=false,clay=false,s=direct(4),timer=0,frame=96;
const rad=Math.PI/180;
function compare(){
 ref.imageSmoothingEnabled=false;
 if(previous)ref.drawImage(images[1],983,107,572,572,0,0,520,520);
 else ref.drawImage(images[0],930,174,260,260,0,0,520,520);
 $('which').textContent=previous?'早期版本 · 代码绘制':'原型 04';
 $('old').ariaPressed=String(previous);
 $('old').textContent=previous?'返回原型':'对照早期版本';
}
function render(){
 const g=view.createRadialGradient(249,188,55,260,249,382);
 g.addColorStop(0,'#493932');g.addColorStop(.67,'#211d20');g.addColorStop(1,'#101218');
 view.fillStyle=g;view.fillRect(0,0,520,520);
 view.save();view.translate(245,260);view.scale(3.56,3.56);
 s.light=lightAt(frame/24);s.clay=clay;
 sculpt(view,0,0,s);view.restore();
 $('what').textContent=clay?'无色形体 · 深度':'实时模型';
 $('frame').textContent='转角 '+Math.round(s.modelYaw/rad)+'°';
 for(const [id,n,suffix] of [['yaw',Math.round(s.modelYaw/rad),'°'],['pitch',Math.round(s.pitch/rad),'°'],['eyes',+s.gaze.toFixed(2),''],['lids',Math.round(s.blink*100),'%']]){
  $(id).value=n;$(id+'V').textContent=n+suffix;
 }
}
function stop(){cancelAnimationFrame(timer);timer=0;$('play').textContent='播放转身'}
function sample(f){
 frame=f;s=direct(f/24);s.modelYaw=s.yaw<0?s.yaw*1.36:s.yaw*1.28;
 s.pitch=.12*(1-s.snap)+.07*(s.lookRight||0);render();
}
function animate(length,tick){const start=performance.now();function loop(now){let t=Math.min(1,(now-start)/length);tick(t);if(t===1)stop();else timer=requestAnimationFrame(loop)}timer=requestAnimationFrame(loop)}
$('play').onclick=()=>{if(timer){stop();return}$('play').textContent='暂停';animate(4000,t=>sample(144+Math.floor(t*96)))};
$('blink').onclick=()=>{stop();const base=s.blink;animate(285,t=>{s.blink=base+(1-base)*Math.sin(Math.PI*t)**2;render()})};
for(const mood of Object.keys(moods))$(mood).onclick=()=>{
 stop();
 const pose={...direct(4),modelYaw:s.modelYaw,pitch:s.pitch,tilt:s.tilt};
 s=express(pose,mood);render();
};
$('hold').onclick=()=>{stop();sample(96)};
$('old').onclick=$('left').onclick=()=>{previous=!previous;compare()};
$('clay').onclick=()=>{clay=!clay;$('clay').ariaPressed=String(clay);render()};
for(const id of ['yaw','pitch','eyes','lids'])$(id).oninput=()=>{
 stop();s.modelYaw=+$('yaw').value*rad;s.pitch=+$('pitch').value*rad;s.gaze=+$('eyes').value;s.blink=+$('lids').value/100;render()
};
let startX=0,angle=0;
$('pose').onpointerdown=e=>{stop();startX=e.clientX;angle=s.modelYaw;$('pose').setPointerCapture(e.pointerId)};
$('pose').onpointermove=e=>{
 if(!$('pose').hasPointerCapture(e.pointerId))return;
 s.modelYaw=Math.min(74*rad,Math.max(-24*rad,angle+(e.clientX-startX)*2/$('pose').clientWidth));render();
};
Promise.all(images.map(image=>image.decode())).then(()=>{compare();sample(96)});
