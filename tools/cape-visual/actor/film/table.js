// The light pools and specular streaks are shaped by the grain of the boards.
// Draw once at native scale; the live lamp flame sits over the wick at (864,320).
import {poly,stroke,oval,rect,path,seed,ramp} from './paint.js';

function oak(p,r) {
  const cracks=[374,388,404,425,451,476];
  const brown=['#372425','#54322a','#825039','#b46c3c','#ec9b54'];
  const depth=['#0e101a','#1e1921','#342022','#442522','#633329'];
  const cool=['#232333','#323246','#414964','#5d7492','#a1b2ca'];
  const glint=['#773f29','#a5552e','#d9773a','#ffad52','#ffe39e'];
  const pool=(x,u,k)=>Math.exp(-((x-u)**2)/(k*k));
  rect(p,0,374,960,166,'#100f18');
  for (let y=374;y<511;y++) {
    const top=y<476;
    const edge=y===476||y===477;
    const f=cracks.indexOf(y);
    if (top) rect(p,0,y,960,1,ramp(p,170,y,960,y,[
      '#3b292b','#4b4252','#422929','#663925','#6b3929','#9c4f2c','#572e24']));
    else rect(p,0,y,960,1,edge?'#855039':y<505?'#26191d':'#16131a');
    // Split narrow, broken streaks around pools of reflected fire and rain.
    const variation=r()-.5;
    for (let x=0;x<960;) {
      const dx=1+Math.floor(16*r()**2);
      const night=pool(x,313,88), hot=pool(x,842+variation*50,50)+.43*pool(x,709,100);
      const reflection=pool(x,418+variation*27,20)*.54;
      const wet=top && r()<(.9*hot+reflection);
      const colors=!top&&!edge?depth:wet?glint:(r()<night*.9?cool:brown);
      let value=r()*.55+variation*.17+.13*r();
      if (f>=0) value=f===0?.48+r()*.45:.53+r()*.22;
      if (wet || edge) value+=.24*hot+.17*reflection;
      if (y>477) value-=.18*(y-477)/33;
      const i=Math.max(0,Math.min(4,Math.floor(5*value)));
      if (r()<.73||wet||edge||f>=0) rect(p,x,y,dx,1,colors[i]);
      x+=dx;
    }
  }
  for (const y of cracks.slice(1)) {
    for (let x=0;x<960;) {
      const w=10+Math.floor(90*r());
      const v=y-1+Math.round((x-480)*.002+r()*.9);
      rect(p,x,v,w,1,'#160f18cc');
      rect(p,x,v+1,Math.floor(w*.63),1,'#2c171b9e');
      for(let j=0;j<8;j++) rect(p,Math.floor(x+r()*w),v-1,1+Math.floor(5*r()),1,r()<.5?'#e0935355':'#100f1c66');
      x+=w+1;
    }
  }
  for(let i=0;i<205;i++){
    const x=260+Math.floor(692*r()),y=375+Math.floor(125*r());
    const dx=2+Math.floor(60*r()**2);
    const c=r()<.65?'#170f19a0':'#f090425c';
    stroke(p,[[x,y],[x+dx*.37,y-1],[x+dx,y+1]],c);
    if(i%5===0) stroke(p,[[x,y],[x-4,y+3],[x+1,y+2]],'#120e167d');
  }
  for (const [x,y] of [[362,395],[518,435],[645,414],[402,464],[735,382],[912,411]]) {
    for (let i=4;i>0;i--) {
      oval(p,x,y,i*6,i*.98,'#28182068',-.04);
      oval(p,x+1,y,i*5,i*.87,'#ba6e3838',-.03);
    }
    oval(p,x,y,6,1.8,'#25181b');rect(p,x-4,y+1,4,1,'#ae6b45');
  }
  for (const x of [320,553,925]) {
    oval(p,x,493,6,5,'#120e13');oval(p,x,492,4,3.5,'#30252c');
    rect(p,x-2,489,4,1,'#95593b');
  }
  for(let i=0;i<100;i++) {
    const x=280+Math.floor(680*r()), y=477+Math.floor(4*r());
    rect(p,x,y,1+Math.floor(r()*3),1+Math.floor(5*r()**2),r()<.54?'#0b0f1a':'#a05d334e');
  }
  // Moisture on the lip catches the window in fine, irregular points.
  for (const x of [343,476,488,572,574,592,630,782,816,857,873]) {
    const d=4+Math.floor(19*r());
    rect(p,x,478,3,d,'#0e0f19a8');rect(p,x,479,1,d-2,x<600?'#828da188':'#f8af6c8c');
    oval(p,x+1,478+d,1.65,2.5,'#131323');rect(p,x,478+d,1,2,'#cd9770');
  }
}

function cup(p,r) {
  const pewter=ramp(p,748,0,799,0,[
    '#171720','#443632','#25242c','#484149','#75675e','#ac8b6c','#594941','#423437',
    '#201e29','#292027','#614232','#d78b45','#473331']);
  oval(p,761,394,52,7,'#1b131bc4');
  oval(p,772,394,26,5,'#100e15');
  for (const [w,c] of [[7,'#161219'],[4,'#ad7344'],[2,'#503831']])
    path(p,'M794 359 Q820 354 812 375 Q810 384 796 385',null,c,w);
  stroke(p,[[799,356],[808,355],[812,357]],'#ffe6af',1.5);
  path(p,'M749 348 L751 391 Q770 398 796 391 L798 348Z',pewter,'#150f19',1.6);
  oval(p,773,349,26,5.5,'#9b7051');
  oval(p,773,348,26,5,'#e4af70');
  oval(p,773,348,24.5,3.7,ramp(p,750,0,797,0,['#845435','#2c1c21','#10111d','#49332c']));
  path(p,'M748 348 Q754 356 797 350',null,'#38272b',1.5);
  stroke(p,[[750,346],[756,345],[767,344]],'#bac4cc',1);
  rect(p,786,344,7,1,'#ffecc3');rect(p,766,352,5,1,'#ffe8c5');
  for(let i=0;i<64;i++) {
    const x=752+Math.floor(r()*43),y=355+Math.floor(r()*34);
    rect(p,x,y,1,1+Math.floor(r()*3),'#100e18ac');
    if(i%3===0) rect(p,x+1,y+1,1,1,x>778?'#f8aa58':'#d1ab85');
  }
  path(p,'M753 390 Q774 395 795 390',null,'#130f18',2);
  rect(p,793,355,1,22,'#ffbc74ac'); rect(p,794,382,1,6,'#f3a565');
}

export function lantern(p,r,raised=false) {
  p.save(); p.translate(864,320);
  const black='#100f17', pale='#ffe0a1';
  const brass=(w)=>ramp(p,-w,0,w,0,[
    [0,'#211924'],[.05,'#683c29'],[.12,'#231721'],[.22,'#7b4025'],[.27,'#e18b3c'],[.3,'#ffcc72'],
    [.324,'#a25128'],[.45,'#59301f'],[.64,'#261820'],[.79,'#17121b'],[.9,'#7b4328'],[.94,'#ba6529'],[1,'#302027']]);
  const rim=(y,w,h)=>{
    oval(p,0,y+h,w+1,3,black);
    rect(p,-w,y,w*2,h,brass(w));
    oval(p,0,y,w,3,'#a45e32');
    oval(p,.5,y-.5,w-1.3,2.4,'#382322');
    rect(p,Math.round(-w*.58),y+2,Math.round(w*.35),1,pale);
    rect(p,w-7,y,5,1,'#dd7d35');
  };
  if(!raised){oval(p,-13,71,71,10,'#190e13a0');oval(p,1,70,48,7,black);}
  // Bent wire bail, hanging loop and chimney collar.
  for(const [w,c] of [[5,black],[2,'#72452f']])
    path(p,'M-31 -77 L-31 -116 C-29 -157 28 -157 30 -116 L31 -79',null,c,w);
  path(p,'M-32 -105 Q-34 -136 -13 -144',null,'#de9555',1.25);
  stroke(p,[[-21,-140],[-16,-143],[-11,-144]],pale);
  for(const [w,c] of [[5,black],[2,'#af6a35']])
    path(p,'M-5 -107 C-19 -125 20 -125 5 -107',null,c,w);
  rect(p,-7,-120,6,1,pale);
  for (const side of [-1,1]) {
    p.save();p.scale(side,1);
    const pipe='M21 -79 Q45 -82 45 -63 L53 14 Q57 40 28 43';
    for(const [w,c] of [[16,black],[12,'#562a1b'],[8,'#945126'],[5,'#32191d']])
      path(p,pipe,null,c,w);
    path(p,'M29 -74 Q39 -73 39 -61 L47 14 Q50 32 28 36',null,'#ff9a39',2);
    path(p,'M47 -13 L49 15 Q50 29 35 34',null,pale,1);
    stroke(p,[[35,-84],[41,-81],[46,-75]],side<0?'#7692b8':'#ce7945',1.5);
    for (const [x,y] of [[45,-59],[53,18]]) {
      oval(p,x,y,8,3,'#24161a');rect(p,x-7,y-1,5,1,'#f79a3c');
    }
    p.restore();
  }
  path(p,'M-39 64 L-38 49 Q-38 42 -22 39 L-18 26 L18 26 L22 39 Q38 42 38 49 L39 64Z',brass(39),black,3);
  rim(61,43,6); rim(45,38,3); rim(32,22,4);
  for (const x of [-25,25]) {
    oval(p,x,39,5,4,black);oval(p,x,38,4,3,'#a75c2f');rect(p,x-2,37,4,1,pale);
  }
  const glass='M-25 -49 L25 -49 Q47 13 25 28 Q0 33 -25 28 Q-47 13 -25 -49Z';
  const fire=p.createRadialGradient(0,7,2,0,6,63);
  ['#ffcd6a','#e3882f','#99401a','#58271a','#331d1c','#231923'].forEach((c,i)=>fire.addColorStop(i/5,c));
  path(p,glass,fire,'#32191a',3);
  p.save();p.clip(new Path2D(glass));
  for(let i=0;i<190;i++) {
    const x=Math.floor(r()*72)-36,y=Math.floor(r()*72)-46;
    rect(p,x,y,1,1+Math.floor(3*r()**3),i%3?'#ffe6ab68':'#7b331c4c');
  }
  p.restore();
  path(p,'M-23 -45 Q-37 -1 -29 16',null,'#ffc575',2);
  path(p,'M-24 -40 L-27 -25 L-25 -26 L-22 -39Z','#ffeed4');
  path(p,'M24 -38 Q31 -14 31 -1',null,'#f79d40',2);
  rect(p,-12,17,24,12,'#8e391b');rect(p,-9,14,18,8,'#39171a');
  rect(p,-7,15,9,2,pale);rect(p,-3,8,6,9,'#783519');

  for(const side of [-1,1]){
    p.save();p.scale(side,1);
    path(p,'M-36 -13 C-24 -4 23 -8 34 23 L46 22',null,'#321818',2.6);
    path(p,'M-35 -14 Q-25 -8 -9 -7',null,'#f8a43e');
    p.restore();
  }
  rim(26,34,4);
  rect(p,-22,-96,44,46,brass(22));
  path(p,'M-31 -98 Q0 -117 31 -98Z',brass(31),black,2);
  rim(-98,30,4); rim(-85,26,3);rim(-63,31,4);rim(-52,27,4);
  for(let x=-19;x<22;x+=8) {
    rect(p,x,-92,4,6,black);rect(p,x,-92,4,1,'#6c4b33');
  }
  stroke(p,[[-27,-102],[-18,-105],[-9,-106]],'#9eb2c3');
  for(let i=0;i<95;i++) {
    const y=r()<.5?Math.floor(-80+r()*16):Math.floor(48+r()*13);
    const x=Math.floor((r()-.5)*(y<0?42:70));
    rect(p,x,y,1,1,i%3?'#30131d9e':'#ffca775e');
  }
  p.restore();
}

// Each thread changes direction where it folds over the rounded lip of the table.
function cloth(p,r) {
  const folds=u=>Math.sin(u*.16)+Math.cos(u*.43)*.48+Math.sin(u*.067)*.67;
  for(let u=0;u<122;u++) {
    const h=folds(u), drape=4*Math.sin(u*.08);
    const a=632+u, b=692+u, top=Math.floor(429+drape+u*.056+h+r()*3);
    const red=(u>25&&u<30)||(u>32&&u<44)||(u>47&&u<49);
    const warm=red?['#412025','#852e21','#cc5332']:['#775244','#b78660','#f9c88c'];
    const dim=red?['#25151c','#572422','#913020']:['#493337','#725044','#ae7452'];
    const i=h<-.55?0:h<.72?1:2;
    const coords=[[b,top],[a+18,462-3*h],[a+7,473-h],[a+3,483-h],[a-4,540]];
    stroke(p,coords,ramp(p,a,top,a,532,[[0,warm[i]],[.5,warm[i]],[.7,dim[i]],[1,dim[Math.max(0,i-1)]]]),2.2);
    for(let k=0;k<20;k++) {
      const j=Math.floor(r()*4),v=r();
      const x=coords[j][0]*(1-v)+coords[j+1][0]*v;
      const y=coords[j][1]*(1-v)+coords[j+1][1]*v;
      rect(p,Math.round(x),Math.round(y),1+Math.floor(r()*3),1+Math.floor(r()*3),k%3?'#180e193e':'#ffd59f50');
    }
    if(u%3===0) stroke(p,[[b,top],[b+2,top-2],[b+4,top-1]],warm[i]);
    if(u<5||u>118) stroke(p,[[a+4,480],[a-2,491],[a+3,499],[a-4,507+r()*12]],warm[i]);
  }
}

function ledger(p,r) {
  const shadow='#110e19', binding='#472225', leather='#6a3225';
  poly(p,[[774,484],[934,493],[960,484],[960,417],[834,432]],'#100e17a1');
  poly(p,[[789,444],[926,453],[924,482],[789,474]],binding);
  poly(p,[[924,450],[960,434],[960,471],[924,483]],'#80503a');
  for(let i=0;i<23;i++) {
    const x=925+r()*4;
    stroke(p,[[x,455+i],[950,446+i],[960,443+i]],i%3?'#d49c68':'#5c362e');
  }
  path(p,'M785 445 L918 454 Q911 463 917 482 L785 473 Q778 457 785 445Z',
    ramp(p,818,445,815,479,[leather,binding,'#271722',shadow]),shadow,2);
  poly(p,[[784,445],[903,407],[960,413],[960,441],[919,456]],
    ramp(p,855,421,863,452,['#a4562d','#683122','#381c20']));
  stroke(p,[[785,445],[919,456],[960,441]],'#d68443',2);
  for (let i=0;i<92;i++) {
    const u=Math.floor(113*r()),v=Math.floor(28*r());
    rect(p,794+u+3*v,444+Math.floor(.078*u)-v,1+Math.floor(6*r()),1,i%3?'#36192280':'#e4944779');
  }
  stroke(p,[[809,443],[910,412],[957,417]],'#c67c41');
  stroke(p,[[810,444],[914,451],[958,437]],'#9d5935');
  for (const x of [806,875]) {
    const y=Math.floor((x-785)*.08)+445;
    poly(p,[[x,y],[x+112,y-36],[x+126,y-35],[x+14,y+1]],'#362124');
    stroke(p,[[x,y],[x+110,y-36]],'#ea9944');
    path(p,'M'+x+' '+y+' q-6 13 -1 30 l14 1 q-4 -19 1 -30Z',shadow,'#773920');
    rect(p,x-3,y+9,17,12,'#b7662f');rect(p,x-1,y+11,13,8,shadow);
    rect(p,x-3,y+9,8,1,'#ffcb78');rect(p,x+5,y+10,2,8,'#cb814a');
  }
}

export function table(p,mobile=false) {
  p.save();
  const r=seed(459);
  oak(p,r);
  cup(p,r);
  if(!mobile)lantern(p,r);
  cloth(p,r);
  ledger(p,r);
  p.restore();
}
