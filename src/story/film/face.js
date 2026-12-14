import {projection,hair} from './profile.js';
import {path,poly,ramp,oval,rect,stroke,seed} from './paint.js';
import {wave,ash,salt} from './wave.js';

function eye(p,x,y,dir,s) {
  if(Math.abs(dir)<.025)return;
  p.save();p.translate(x,y);p.scale(dir,1);
  const {alert,lower,press,avoid}=s.face,near=dir>0;
  const lift=alert*(near?2.34:1.2)-press*(near?1:.32)-avoid*.65;
  const blink=Math.min(1,s.blink*(near?1:1.13));
  const top=1-(1-blink)*(6.1+alert*3-lower*.8);
  const base=1+(1-blink)*(3.8-1.65*lower);
  path(p,'M-6 -1L-2 -10 11 -12 24 -7 20 1 16 5 8 8 2 5Z',
    ramp(p,5,-9,9,8,['#3b2227','#542a27','#974f37']));
  path(p,'M-2 3Q7 9 18 2L24 -1Q14 13 7 10Z','#643128');
  path(p,'M3 6Q12 11 22 2Q17 11 9 11Z','#a25c43');
  stroke(p,[[6,11],[12,12],[19,9],[24,4]],'#67362a',1.3);
  stroke(p,[[7,12],[12,13],[19,10]],'#d78255',1.05);
  const opening='M0 1Q7 '+top+' 18 0Q9 '+base+' 0 1Z';
  p.save();p.clip(new Path2D(opening));
  rect(p,-1,-7,22,15,'#ad7c5c');
  const u=8+Math.sign(dir)*s.gaze*.93,v=s.gazeY+.84;
  oval(p,u,v,4.25,4.4,'#2b191d');
  oval(p,u,v+.38,3.25,3.7,'#6b4634');
  oval(p,u,v-.48,2.42,3.36,'#100f18');
  rect(p,u+.95,v-1.04,1.26,1.31,'#ffe9c8');
  rect(p,u-2,v+1,1,.8,'#dfa573');
  p.restore();
  path(p,'M0 1Q7 '+top+' 18 0L21 -1',null,'#28151d',1.58);
  path(p,'M1 1Q9 '+base+' 18 0',null,'#582827',1.07);
  path(p,'M4 3Q11 '+(base+1.72)+' 16 2',null,'#ed9869',1.14);
  path(p,'M1 -2Q7 '+(top-2.9)+' 18 -2',null,'#a56648',1);
  for(let i=0;i<3;i++) {
    stroke(p,[[17+i,1],[22,2*i-2],[27+i,4*i-5]],'#562924',1.15);
    stroke(p,[[20,2*i],[25+i,4*i-3]],'#d78459',.84);
  }
  p.translate(-.68*press,-lift+.6+1.22*press);p.rotate((near?.04:.09)-.066*press);
  path(p,'M-4 -10L2 -9 13 -12 21 -10 26 -5 16 -8 6 -5 -2 -6Z','#321d24');
  path(p,'M-4 -13Q4 -11 10 -15L20 -13',null,'#c58058',1.36);
  const r=seed(533);
  for(let i=0;i<47;i++){
    const a=r()*22-3,b=-6-Math.sin(a*.18)*3-r()*2;
    stroke(p,[[a,b],[a+3,b-2+r()*2]],ash[i%6],1.4);
  }
  p.restore();
}

function mouth(p,s) {
  const {press,swallow,alert}=s.face;
  p.save();p.translate(-21,35-press*.87+swallow*1.32);
  p.scale(1+.12*press,1-.24*press);
  const corner=1.58+press*2.14-alert*.83;
  path(p,'M-16 2L-12 -4 -3 -6 7 -5 14 3 5 5 -6 6Z','#713930');
  path(p,'M-15 2Q-11 0 -5 -.3L-1 0Q7 -.7 15 '+corner+'Q4 1 -1 '+(.92+alert*.91-press*.8)+'L-9 1Z','#230f19');
  stroke(p,[[-9,2],[-3,3.3+alert],[4,2.7],[9,2]],'#d78864',1.27);
  stroke(p,[[12,corner],[16,corner+2],[17,5]],'#49242a',1.4);
  p.restore();
}

function features(p,r,s,{centre,side,far,nose}) {
  p.save();p.translate(centre,0);
  const edge=-47+side*20-8*s.snap;
  const skin='M'+edge+' -28Q-37 -65 6 -60Q52 -51 46 5L32 41 -11 60 '+(edge+4)+' 35 '+edge+' 7Z';
  p.save();p.clip(new Path2D(skin));
  path(p,skin,
    ramp(p,-47,-25,39,12,['#5c3940','#934e35','#bd7150','#874434','#553135']),'#281c25',2);
  path(p,'M-44 -28L-36 -38 -16 -44 14 -44 9 -25 -11 -19 -29 -23Z','#b57150');
  path(p,'M-46 -19L-40 -12 -37 4 -44 11 -33 27 -48 18Z','#76414a');
  path(p,'M8 -33L32 -36 34 -6 14 -7 9 -17 26 -25Z','#764039');
  path(p,'M1 10L18 4 29 11 17 13 10 24 -5 17Z','#ad6245');
  path(p,'M5 19L27 10 22 28 5 37 -4 21Z','#7a4030');
  // Unequal creases are pulled higher by the near brow.
  const lift=s.face.alert;
  const lines=[
    [[-38,-35],[-30,-33],[-21,-34],[-16,-32],[-9,-33],[2,-37]],
    [[-36,-30],[-31,-28],[-28,-29],[-21,-26],[-17,-27],[-11,-26],[-4,-28],[3,-28],[11,-34]],
    [[-33,-24],[-25,-23],[-21,-21],[-16,-22]],
    [[-12,-20],[-6,-21],[1,-23],[5,-22],[12,-27]]];
  for(const line of lines) {
    const a=line.map(([x,y])=>[x,y-lift*(1.6+x*.026)]);
    stroke(p,a.map(([x,v])=>[x,v+1.4]),'#db8e5d',1.02);
    stroke(p,a,'#7b3931',1.27);
  }
  path(p,'M-31 -21L-27 -15 -26 -8 -20 -5 -23 -16 -21 -20 -19 -9 -15 -14 -14 -22 -9 -15 -13 -5 -20 3 -29 -7Z','#764032');
  stroke(p,[[-25,-20],[-24,-11],[-21,-8]],'#e49867',1.4);
  for(let j=0;j<512;j++){
    const u=r()*64-40,v=r()*57-39;
    rect(p,u,v,r()*1.5+.5,1.1,j%3?'#33162345':'#f9b38051');
  }
  path(p,'M-7 16L10 9 22 7 12 13 3 21Z','#d18156');
  path(p,'M10 13L22 10 13 17 8 25 1 26Z','#814032');
  stroke(p,[[2,18],[12,14],[18,11]],'#efa872',1.25);
  stroke(p,[[-5,23],[4,31],[6,37]],'#572825',1.45);
  // Cool window edge across the far cheek. The ridge of the nose
  // screens the other side from the low lamp.
  path(p,'M-47 -31L-33 -41 -38 -25 -40 -17 -37 -6 -43 2 -36 12 -34 27 -49 18Z','#3b293d9c');
  path(p,'M-46 -28L-38 -36 -42 -24 -43 -12 -46 -5Z','#b8b2cb69');
  path(p,'M-32 5L-28 1 -30 14 -37 21 -40 18Z','#50242698');
  path(p,'M9 -42L35 -32 31 15 15 26 20 10 13 6 18 -3 12 -9 17 -14 6 -16 13 -25Z','#32182968');
  path(p,'M-6 16L3 14 9 17 1 20 -4 23Z','#b66649');
  stroke(p,[[-6,16],[-2,19],[4,17]],'#d18556',1.15);
  stroke(p,[[1,25],[7,30],[8,35]],'#e5986194',1);
  stroke(p,[[-9,-13],[-3,-18],[6,-17]],'#f1ad76',1.25);
  eye(p,-27+6*side,0,-(.82+.09*s.snap)*far,s);
  eye(p,-13-4*side,-1,.98-.24*side,s);
  p.restore();
  p.save();p.translate(nose-centre+34,0);p.scale(1-.19*side,1);
  path(p,'M-24 -5L-27 3 -31 14 -36 19Q-37 23 -31 24L-21 25 -12 22 -13 18 -18 4Z',
    ramp(p,-32,11,-15,15,['#602e2c','#ba6746','#d68459','#6a3027']));
  poly(p,[[-26,0],[-27,11],[-34,19],[-30,20],[-24,14],[-21,7]],'#8d4b3b');
  stroke(p,[[-24,7],[-25,13],[-30,18],[-29,20]],'#f1a671',1.36);
  stroke(p,[[-26,3],[-28,11],[-33,17]],'#d69768',1.3);
  path(p,'M-35 21Q-31 25 -26 22Q-19 17 -13 22Q-17 23 -21 23L-26 26Z','#422328');
  stroke(p,[[-13,21],[-7,24],[0,35]],'#5c3028',2);
  stroke(p,[[-11,20],[-6,22],[3,32]],'#e89664',1.1);
  p.restore();
  for(let i=0;i<90;i++){
    const x=r()*64-40,y=r()*18+11;
    if(x<edge||x>-36&&x<-10)continue;
    rect(p,x,y,r()*2+.5,1,i%3?'#431e243e':'#ffcd8640');
  }
  p.save();p.translate(-4*side-2*s.snap,0);p.scale(1-.18*side,1);
  path(p,'M-42 15L-30 29 -18 33 3 31 22 18 31 4 31 30 21 49 0 60 -21 63 -36 52 -40 36Z','#583834');
  for(let i=0;i<132;i++){
    const a=r()*69-40,u=(a+15)/42,b=36+r()*8-Math.max(0,a)*.85;
    const end=58-25*u*u+r()*7+s.face.swallow;
    const length=Math.max(6,end-b),drift=r()*9-9;
    wave(p,r,[a,b,a+4,b+length*.33,a+drift-4,b+length*.65,a+drift,b+length],r()*2+.6,a>3?ash:salt,r()*1.8-.21);
  }
  for(let i=0;i<50;i++){
    const x=r()*13+17,y=r()*22+1;
    wave(p,r,[x,y,x-4,y+2,x+1,y+8,x-8,y+11],1.3,ash,.6);
  }
  path(p,'M4 33L22 19 15 42 -1 58 -20 61 0 47Z','#2a1a285c');
  mouth(p,s);
  const moustache=seed(142);
  for(let i=0;i<45;i++){
    const a=r()*19-33,y=24+r()*4,f=a<-22?-1:1;
    const z=y+8+r()*4-s.face.press*.91+s.face.swallow;
    wave(p,seed(i+57),[a,y,a+f*4,y-2,a+f*10,y+2,a+f*12,z],1.6,salt,.74);
    stroke(p,[[a,y],[a+f*6,y+1],[a+f*10,z-1]],moustache()>.35?'#f8cc9d91':'#784d42a0',.94);
  }
  for(let i=0;i<19;i++){
    const a=-30+r()*18,y=40+r()*4;
    wave(p,r,[a,y,a+2,y+4,a-4,y+6,a+r()*4-2,y+13],1.7,salt,1);
  }
  p.restore();p.restore();
}

export function head(p,x,y,s) {
  const pose=projection(s.headTurn,s.snap);
  p.save();p.translate(x,y);p.rotate(s.tilt);
  p.scale(.97-.04*s.turn,1.045);
  const r=seed(834);
  path(p,'M-53 -21Q-50 -66 -8 -65Q42 -70 52 -30L57 5 48 32 13 37 -41 23 -53 6Z','#29212a');
  // Face emerges around the skull. Occlusion, including the chin, moves with yaw.
  if(pose.rear<1) {
    p.save();
    const boundary=70-144*pose.rear;
    p.clip(new Path2D('M-90 -80H'+boundary+'q-9 66 0 100q-4 23 -23 43l-35 8H-90Z'));
    features(p,r,s,pose);
    p.restore();
  }
  hair(p,pose);
  p.restore();
}
