import {ledger} from './ledger.js';
import {lightAt,lamp,firelight} from './light.js';
import {rain,steam} from './air.js';
import {playTimeline} from './timeline.js';
import {walk,legs,boards} from './walk.js';
import {room} from './room.js';
import {guest} from './guest.js';
import {table} from './table.js';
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
  if(s.filled) {
  oval(p,0,1,48,8,'#b56426');
  for(let i=0;i<26;i++)oval(p,Math.sin(i*11)*34,r()*9-4,r()*6+1,1.2,i%4?'#ffbb56':'#8b8c4d');
  stroke(p,[[-50,-6],[-30,-12],[-10,-13]],'#c6dbed',2);
  stroke(p,[[17,9],[31,7],[46,4]],'#fff1b0',2);
  steam(p,t,0,0,s.stream?.48:1);
  }
  p.restore();
  if(s.stream)stroke(p,[[s.tx,s.ty],[x+2,y-12],[x,y]],'#f0a14b',3);
}

// Memoise expensive static brushwork on entry only. The scene has no image inputs.
function surface(draw) {
  const c=document.createElement('canvas');
  c.width=960;c.height=540;
  const p=c.getContext('2d');
  if(draw)draw(p);
  return p;
}
export function makeRenderer(canvas) {
  const p=surface(),wall=surface(room),foreground=surface(table),visitor=surface(ctx=>{ctx.scale(1.28,1.12);guest(ctx);});
  boards(wall);
  const view=canvas.getContext('2d',{alpha:false});
  view.imageSmoothingEnabled=false;
  return (s,t)=>{
    if(s.phase==='ledger'){
      ledger(p,s,t);
      const scale=s.zoom;
      view.drawImage(p.canvas,560*(1-1/scale),265*(1-1/scale),960/scale,540/scale,0,0,960,540);
      canvas.dataset.phase=s.phase;
      return;
    }
    p.drawImage(wall.canvas,0,0);
    weather(p,t,s);
    const light=lightAt(t);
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
      keeper(p,{...s,stick,hx:s.x+144+18*Math.sin(s.t*5.31),hy:s.y+226});
      p.restore();
      p.save();p.translate(s.bowlX,289);p.scale(.51,.51);
      ginger(p,{...s,bowlX:0,bowlY:-50},t);p.restore();
    } else {
      const cuff=keeper(p,s);
      p.restore();
      firelight(p,s,t,light);
      p.drawImage(foreground.canvas,0,0);lamp(p,light);
      if(s.bowl) {
        palm(p,s,cuff);
        ginger(p,s,t);
      }
      p.drawImage(visitor.canvas,0,0);
      const bead=(t*12)%38;
      oval(p,223+bead*.7,300+bead,1,1.8,'#c0dcfd85');
    }
    const z=s.zoom;
    view.drawImage(p.canvas,Math.round(646*(1-1/z)),Math.round(152*(1-1/z)),960/z,540/z,0,0,960,540);
    canvas.dataset.phase=s.phase;
  };
}

export function openHut(canvas,{reduced,sound}) {
  const render=makeRenderer(canvas);
  return playTimeline({
    script:score,reduced,sound,
    render(name,t,clock,offset){render(sample(name,t,clock,offset),clock);},
    dispose(){delete canvas.dataset.phase;canvas.width=960;}
  });
}

export function portraitActor(canvas,expression,reduced) {
  const p=canvas.getContext('2d');
  canvas.dataset.expression=expression;
  let timer;
  function frame() {
    const t=reduced?0:performance.now()/1000;
    const s=sample('amos_look',0,t);
    s.gaze=[0,4,-1][expression];
    s.gazeY=[.34,.86,1.5][expression];
    s.face.press=expression===1?.9:0;
    s.face.lower=expression===2?.85:0;
    s.tilt=[-.04,.13,-.22][expression]+Math.sin(t)*.012;
    if(expression===2)s.blink=Math.max(s.blink,.43);
    p.clearRect(0,0,192,256);
    p.save();
    p.translate(94-s.headX,-43);
    keeper(p,s);
    p.restore();
    if(!reduced)timer=setTimeout(frame,1000/15);
  }
  frame();
  return ()=>clearTimeout(timer);
}
