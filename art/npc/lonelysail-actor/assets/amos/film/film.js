import {express} from './expression.js';
import {ledger} from './ledger.js';
import {lightAt,lamp,firelight} from './light.js';
import {rain,steam} from './air.js';
import {playTimeline} from './timeline.js';
import {walk,legs,boards} from './walk.js';
import {room} from './room.js';
import {guest} from './guest.js';
import {carryHand} from './hands.js';
import {table,lantern} from './table.js';
import {keeper,palm} from './keeper.js';
import {path,oval,ramp,rect,stroke,seed,halo} from './paint.js';
import {score,sample} from './score.js';

function weather(p,t,s) {
  const r=seed(1523);
  rain(p,t);
  const flare=Math.sin(t*7)+.45*Math.sin(t*17);
  halo(p,782,275,109+flare*9,'#ff701634');
  for(let i=0;i<37;i++){
    const x=731+r()*93,base=276+r()*9,h=(11+r()*28)*(1+.18*Math.sin(t*(7+r()*8)+i));
    const lean=Math.sin(i*3+t*10)*6;
    path(p,`M${x} ${base}q-6 -6 ${lean} ${-h}q0 8 4 ${h}Z`,i%2?'#ff7728ab':'#ffb450b9');
    rect(p,x,base-3,2,3,'#ffdd7f');
  }
  for(let i=0;i<18;i++){
    const y=(t*26+i*19)%66;
    rect(p,725+i*6+Math.sin(i+t*8)*4,277-y,1.2,1.6,s.fire?'#ffdc75':'#ffc1578a');
  }
}
function ginger(p,s,t) {
  const {bowlX:x,bowlY:y}=s,r=seed(73);
  p.save();p.translate(x,y);
  if(y>346)oval(p,-14,51,61,9,'#160e18a0');
  oval(p,0,45,32,7,'#191218');
  oval(p,0,44,29,5,'#79503b');
  path(p,'M-53 1Q-48 37 -23 45Q-5 49 21 45Q46 36 53 0Z',
    ramp(p,-52,0,53,2,['#6d7383','#353542','#292329','#443330','#8a5e43','#e59857']),'#171620',2);
  p.save();p.clip(new Path2D('M-53 1Q-48 37 -23 45Q-5 49 21 45Q46 36 53 0Z'));
  for(let i=0;i<580;i++)rect(p,r()*102-51,r()*44,1+r()*2,1+r()*2,i%3?'#190e185f':'#f9b97552');
  p.restore();
  oval(p,0,0,54,12,'#bf8555');oval(p,0,-2,54,12,'#ebc895');
  oval(p,0,-2,52,11,ramp(p,-50,0,50,0,['#332634','#995031','#351d22']));
  const fill=s.bowlFill??1,depth=4.5*(1-fill);
  if(s.filled&&fill>0) {
    const radius=Math.sqrt(fill);
    p.save();p.translate(0,depth);p.scale(radius,radius);
    oval(p,0,1,48,8,'#b56426');
    for(let i=0;i<26;i++)oval(p,Math.sin(i*11)*34,r()*9-4,r()*6+1,1.2,i%4?'#ffbb56':'#8b8c4d');
    p.restore();
    p.save();p.globalAlpha=fill;
    stroke(p,[[-50,-6],[-30,-12],[-10,-13]],'#c6dbed',2);
    stroke(p,[[17,9],[31,7],[46,4]],'#fff1b0',2);
    p.restore();
    steam(p,t,0,depth,(s.stream?.48:1)*fill);
  }
  p.restore();
  if(s.stream)stroke(p,[[s.tx,s.ty],[x+2,y-12],[x,y+depth]],'#f0a14b',3);
}

// Memoise expensive static brushwork on entry only. The scene has no image inputs.
function surface(draw) {
  const c=document.createElement('canvas');
  c.width=960;c.height=540;
  const p=c.getContext('2d');
  if(draw)draw(p);
  return p;
}
export function makeRenderer(canvas,actor,mobile=false) {
  const wall=surface(room),foreground=surface(ctx=>table(ctx,mobile)),visitor=surface(ctx=>{if(mobile)ctx.translate(-66,-31);ctx.scale(1.28,1.12);guest(ctx,mobile);});
  boards(wall);
  const p=canvas.getContext('2d',{alpha:false});
  p.imageSmoothingEnabled=false;
  const scale=canvas.width/960;
  return (s,t)=>{
    const book=s.phase==='ledger',z=s.zoom;
    // Project the paths once, at the destination's actual sample density.
    p.setTransform(scale*z,0,0,scale*z,Math.round(scale*(book?560:646)*(1-z)),Math.round(scale*(book?265:152)*(1-z)));
    if(s.close){
      p.setTransform(scale*z,0,0,scale*z,Math.round(scale*(480-z*518)),Math.round(scale*(270-z*152)));
    }
    canvas.dataset.phase=s.phase;
    if(book){ledger(p,s,t);return;}
    p.drawImage(wall.canvas,0,0);
    weather(p,t,s);
    const light=lightAt(t);
    if(s.lift) {
      const h=(187-s.lampY)/120;
      p.save();p.globalCompositeOperation='multiply';
      p.globalAlpha=.48-.16*light.power;
      const shift=light.lean*.53;
      p.translate(s.headX+105+shift,s.y+20-114*h);p.rotate(-.13);
      const shadow='M-194 295Q-166 86 -111 66L-48 44Q-85 -22 -48 -65Q-34 -89 16 -81Q65 -76 74 -34L71 5 58 18 67 38 98 50Q179 71 190 242Z';
      for(let i=0;i<5;i++) {
        p.translate(3,1);p.globalAlpha=.095-.038*light.power;
        path(p,shadow,'#160d24');
      }
      p.restore();
    }
    p.save();p.beginPath();p.rect(0,0,960,374);p.clip();
    // Oak stove shelf under the bowl before the transfer.
    rect(p,650,289,128,12,'#24171c');
    rect(p,650,289,128,3,'#9e6039');
    stroke(p,[[664,299],[754,295],[773,299]],'#4e3021',1.5);
    if(s.walk) {
      p.restore();
      const body=walk(s.t,s.walk);
      legs(p,body);
      p.save();p.translate(body.x,body.y);p.scale(.49,.49);p.translate(-s.x,-s.y);
      const stick=[s.x+(body.gripX-body.x)/.49+7,s.y+(body.gripY-body.y)/.49];
      keeper(p,{...s,actor,stick,hx:s.x+144+18*Math.sin(s.t*5.31),hy:s.y+226});
      p.restore();
      p.save();p.translate(s.bowlX,289);p.scale(.51,.51);
      ginger(p,{...s,bowlX:0,bowlY:-50},t);p.restore();
    } else {
      const cuff=keeper(p,{...s,actor,light});
      p.restore();
      firelight(p,s,t,light);
      if(s.lift) {
        p.save();p.globalCompositeOperation='screen';
        p.globalAlpha=.36+.57*light.power;
        halo(p,s.lampX+15+light.lean,s.lampY+132,242,'#ff8f292e');
        p.restore();
      }
      p.drawImage(foreground.canvas,0,0);
      if(s.lift) {
        const {lampX:x,lampY:y}=s,h=(187-y)/120;
        oval(p,423-37*h,405,62+32*h,8+6*h,'rgba(11,7,13,'+(.89-.58*h)+')');
        halo(p,x+light.lean,392,92+92*h,'rgba(250,137,45,'+(.24-.13*h)*light.power+')');
        p.save();p.translate(x,y);p.rotate(s.swing);p.translate(-864,-174);
        lantern(p,seed(459),true);lamp(p,light,true);p.restore();
        if(s.lift.weight<=.2)carryHand(p,s);
      } else lamp(p,light);
      if(s.lift) {
        const level=(187-s.lampY)/120;
        p.save();p.globalAlpha=.48+.12*level-.24*light.power;
        oval(p,589+70*level+light.lean*2,423,96+44*level,11,'#0c0810',-.018-.057*level);
        p.restore();
      }
      if(s.bowl) {
        palm(p,s,cuff);
        ginger(p,s,t);
      }
      p.drawImage(visitor.canvas,0,0);
      if(s.lift) {
        // Soft falloff at the frame edge keeps the brightest area by the eyes.
        p.save();p.setTransform(scale,0,0,scale,0,0);
        const falloff=p.createRadialGradient(530,214,156,512,246,592);
        falloff.addColorStop(0,'#0d0a1500');falloff.addColorStop(.63,'#0d091515');falloff.addColorStop(1,'#07061287');
        rect(p,0,0,960,540,falloff);p.restore();
        return;
      }
      const bead=(t*12)%38;
      oval(p,223+bead*.7,300+bead,1,1.8,'#c0dcfd85');
    }
  };
}

export function openHut(canvas,{reduced,sound}) {
  const density=window.innerWidth*window.devicePixelRatio>1152?2:1;
  canvas.width=960*density;canvas.height=540*density;
  const render=makeRenderer(canvas);
  return playTimeline({
    script:score,reduced,sound,
    render(name,t,clock,offset){render(sample(name,t,clock,offset),clock);},
    dispose(){delete canvas.dataset.phase;canvas.width=960;canvas.height=540;}
  });
}

export function drawPortrait(canvas,expression,t=0) {
  const i=typeof expression==='number'?expression:['calm','avert','tired'].indexOf(expression);
  const mood=['calm','avert','tired'][i]??'calm';
  const p=canvas.getContext('2d'),u=t+i*.63;
  const s=express(sample('amos_look',0,u),mood);
  const breath=Math.sin(u*1.78),dodge=mood==='avert',weary=mood==='tired';
  s.light=lightAt(t);s.lampY=92;
  s.modelYaw=(dodge?.17:weary?-.125:-.055)+Math.sin(u*1.31)*.018;
  s.tilt=(weary?.205:dodge?.052:.105)+.009*breath;
  s.pitch=(weary?.125:dodge?.06:.005)+.009*breath;
  s.gaze+=.18*Math.sin(u*2.22);
  s.neck=.6*breath;
  p.save();p.resetTransform();p.clearRect(0,0,canvas.width,canvas.height);
  p.scale(canvas.width/192,canvas.height/256);
  p.translate(96-s.headX,-40);
  keeper(p,s);p.restore();
}
export function portraitActor(canvas,expression,reduced=false){
  canvas.width=384;canvas.height=512;canvas.dataset.expression=expression;
  const start=performance.now();
  let timer;
  function frame(){
    drawPortrait(canvas,expression,reduced?0:(performance.now()-start)/1000);
    if(!reduced)timer=setTimeout(frame,1000/15);
  }
  frame();
  return ()=>clearTimeout(timer);
}
