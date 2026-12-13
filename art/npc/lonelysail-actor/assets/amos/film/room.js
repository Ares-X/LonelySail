import {poly,stroke,oval,rect,path,seed,ramp} from './paint.js';

// Beacon Cape, before dawn. The thin sky behind the rocks is the only light outside.
export function room(p) {
  p.save();
  p.beginPath(); p.rect(0,0,960,375); p.clip();
  const rand=seed(3475), r=(a,b)=>a+(b-a)*rand(), pick=a=>a[Math.floor(rand()*a.length)];
  const box=(...a)=>rect(p,...a), face=(...a)=>poly(p,...a), egg=(...a)=>oval(p,...a);
  const edge=(...a)=>stroke(p,...a), line=(x,y,u,v,c,w)=>edge([[x,y],[u,v]],c,w);
  const grad=(...a)=>ramp(p,...a), shape=(...a)=>path(p,...a);
  function halo(x,y,d,c) {
    const g=p.createRadialGradient(x,y,0,x,y,d);
    g.addColorStop(0,c); g.addColorStop(1,c.slice(0,7)+'00'); box(x-d,y-d,d*2,d*2,g);
  }
  function ring(x,y,a,b,c,w=1) {
    p.beginPath(); p.ellipse(x,y,a,b,0,0,Math.PI*2); p.strokeStyle=c; p.lineWidth=w; p.stroke();
  }
  // Quarter-sawn boards. Splits bend around knots, then follow the grain again.
  function plank(x,y,w,h,c,shine) {
    box(x,y,w,h,c);
    const k=r(.1,.9)*h, m=r(.27,.74)*w;
    for(let i=0;i<w*1.55;i++) {
      const u=r(0,w), a=Math.floor(r(0,h)), n=r(7,90), points=[];
      for(let j=a;j<Math.min(a+n,h);j+=4) {
        const warp=2.4*Math.sign(u-m)*Math.exp(-((k-j)**2/169+(u-m)**2/64));
        points.push([x+u+warp+Math.sin(j*.058+u*.025)*.8+r(-.5,.5),y+j]);
      }
      if(points.length>1) edge(points,pick(['#0406107c','#0909139c','#90706524','#6d544429']),r(.55,2.1));
    }
    egg(x+m,y+k,1.8,4,'#060710ae',.1);
    for(let i=0;i<h*w/74;i++) box(x+r(1,w-2),y+r(0,h),r(.45,1.9),r(.7,4),pick(['#0709128c',shine]));
    box(x,y,2,h,'#0305108c'); box(x+3,y,1,h,shine);
  }
  box(0,0,960,375,'#0d0e15');
  for(let x=-13;x<960;) {
    const w=Math.floor(r(21,43));
    plank(x,0,w,380,grad(x,0,x+w,0,['#100e13',pick(['#231a19','#241c1c','#1f1b1c']),'#13131a']),'#6a51412b');
    x+=w;
  }
  box(0,0,960,375,grad(0,0,0,375,['#07081122','#120f1600','#080b11bd']));
  halo(526,148,175,'#6935172e');
  // A storm front in successive torn bands. The shape is coarser higher in the sky.
  p.save(); p.beginPath(); p.rect(110,-4,340,271); p.clip();
  box(109,-5,350,280,grad(0,0,0,176,['#0d1829','#223449','#354e6d','#7286a1']));
  for(let i=0;i<12;i++) {
    const base=6+i*11, coast=[];
    let drift=0;
    for(let x=108;x<456;x+=3) {
      drift=drift*.83+r(-3.4,3.4);
      coast.push([x,base+drift+7*Math.sin(i*2+x*.036)+3*Math.cos(x*.126+i)]);
    }
    face([...coast,[455,base-39],[108,base-39]],grad(0,base-24,0,base+4,['#19283e00',i%3?'#111f36a8':'#7089a14a']));
    for(let j=0;j<23;j++) {
      const [x,y]=pick(coast);
      egg(x,y-r(0,9),r(3,20),r(1,5),j%4?'#12274421':'#a5bed314',-.32);
    }
  }
  halo(388,118,79,'#a1c4e338');
  for(let row=0;row<3;row++) {
    const ridge=[];
    for(let x=108;x<454;x+=2) {
      const y=132+row*16+Math.sin(x*.039+row*2)*10+Math.sin(x*.095+1)*3+r(-2,2);
      ridge.push([x,y]);
    }
    face([...ridge,[455,189],[108,189]],['#415873','#304461','#1b3049'][row]);
  }
  const dark='#091522';
  // Unlit lantern room with open balustrade.
  face([[382,137],[386,104],[396,104],[401,137]],grad(382,0,399,0,['#112539','#182c42','#091524']));
  face([[383,103],[399,103],[396,108],[386,108]],dark);
  box(385,94,12,9,'#0b192a'); box(384,93,14,2,dark);
  face([[383,94],[391,87],[399,94]],'#0a1926');
  line(391,85,391,93,dark); egg(391,86,1.2,1.2,dark);
  for(let x=387;x<397;x+=3) box(x,95,1.6,5,'#21374b');
  for(let x=382;x<=400;x+=3) box(x,100,1,4,dark);
  box(382,100,18,1,dark); box(381,103,20,2,dark);
  for(let i=0;i<28;i++) box(386+r(0,8),r(109,132),r(.5,2),1,'#45536c42');
  for(const y of [110,119,129]) box(391,y,2,3,dark);
  box(376,128,10,7,dark); face([[373,129],[381,125],[388,129]],dark);
  const cliff=[];
  for(let x=263;x<=451;x+=2) {
    const y=133+Math.max(0,387-x)*.38+Math.max(0,x-402)*.09+Math.sin(x*.193)*2+r(-3.5,2.7);
    cliff.push([x,y]);
  }
  face([...cliff,[451,188],[263,188]],'#0c1c2e');
  for(let i=0;i<260;i++) {
    const [x,y]=pick(cliff), a=y+r(0,24);
    line(x,a,x-r(1,6),a+r(2,12),pick(['#364e6a70','#09122487','#4561804d']),r(.6,2.9));
  }
  box(109,174,345,98,grad(0,174,0,266,['#263d55','#0b2136','#1d3a56']));
  // Broken crests recede towards the horizon.
  for(let i=0;i<1750;i++) {
    const x=r(110,452), y=r(174,266), scale=(y-149)/85, n=r(2,20)*scale;
    edge([[x,y],[x+n*.42,y-r(0,2)*scale],[x+n,y-r(-1,3)*scale]],pick(['#688fb77a','#071526ba','#5d82a284','#06132480','#14395678']),scale*r(.55,2.3));
  }
  for(let i=0;i<25;i++) {
    const x=r(108,444), y=r(197,265), w=r(11,39);
    const crest=[[x,y+3],[x+w*.43,y-2],[x+w*.6,y],[x+w*.8,y-3],[x+w,y-3]];
    face([...crest,[x+w*.87,y+3],[x+w*.27,y+6]],'#091d32bd');
    edge(crest,'#91bde3a4',.9);
  }
  for(let i=0;i<165;i++) {
    const x=r(293,456), y=263-(x-308)*.35+Math.sin(.083*x)*4+r(-2,8);
    face([[x-11,y+14],[x-1,y],[x+5,y-3],[x+9,y+15]],pick(['#091728','#12243a','#0a1929']));
    line(x-8,y+10,x,y,'#526d8d8a',1.4);
  }
  for(let i=0;i<680;i++) {
    const x=r(297,454), y=262-(x-308)*.35+Math.sin(.083*x)*4-r(0,16)**2*.048;
    box(x,y,r(.45,3),r(.5,2.3),pick(['#a1c4e6b3','#80a6d2cc','#6b96c579']));
  }
  p.restore();
  // Wet sash. Sloped rails pick up blue light only along their upper edges.
  function rail(x,y,w,h,dy) {
    p.save(); p.translate(x,y); p.transform(1,dy/w,0,1,0,0);
    box(0,0,w,h,grad(0,0,0,h,['#354051','#161822','#0d0b12','#211614','#0b0b10']));
    for(let i=0;i<w*.85;i++) {
      const u=r(0,w), v=r(1,h);
      box(u,v,Math.min(w-u,r(1,10)),r(.5,1.7),pick(['#0c0a0fbd','#59392b45','#68748b32']));
      if(i%2===0) box(u,r(-1,1),r(.4,5),r(.5,1.35),pick(['#c6dbf3bb','#7599c590','#425f7b']));
    }
    p.restore();
  }
  for(const [x,w] of [[93,22],[172,9],[264,29],[356,9],[438,31]]) {
    plank(x,-6,w,287,grad(x,0,x+w,0,['#171f2e','#100e13','#1d1514','#0c0c12']),'#6383b342');
    for(let i=0;i<103;i++) box(x+pick([0,1,w-2]),r(0,269),1,r(1,5),pick(['#8faedb80','#3e608c91','#091528']));
  }
  rail(292,-6,150,13,9); rail(111,53,157,10,10); rail(290,64,156,10,9);
  rail(109,146,157,10,3); rail(291,150,158,9,3); rail(108,259,338,14,-4);
  box(82,277,399,35,grad(0,277,0,312,['#030711','#09090e00']));
  rail(77,277,405,22,-3);
  for(let i=0;i<275;i++) box(r(104,452),r(273,280),r(1,8),r(.4,1.8),pick(['#a6c3df80','#587da0c0','#17171d']));
  // Hemp strand shadows and the alternating light on the twist.
  function rope(cx,y,rx,ry,size) {
    const n=Math.ceil(Math.PI*ry);
    for(let i=0;i<n;i++) {
      const a=i/n*Math.PI, x=cx+rx*Math.cos(a), v=y+ry*Math.sin(a);
      const angle=Math.atan2(ry*Math.cos(a),-rx*Math.sin(a))-.72;
      egg(x,v,size,2.7,'#0b090d',angle);
      egg(x-.4,v-.8,size-.85,1.8,pick(['#38241d','#493026','#35231e']),angle);
      egg(x-1,v-1.1,size*.52,.57,i%4?'#80523ac4':'#af714979',angle);
    }
  }
  for(let i=0;i<4;i++) {
    rope(32+i*3,-23,18+i*5,121+i*14,6);
    rope(917+i*2,-27,45+i*6,74+i*11,5);
  }
  // The watch clock. Brass picks up thin arcs of orange, never full gold circles.
  const brass=grad(0,5,0,68,['#df9957','#402018','#864622','#22151b','#c57430','#352019']);
  egg(540,42,31,31,'#09090cc9'); ring(536,10,5,6,brass,2);
  for(const [a,c] of [[27,'#0a0a10'],[26,brass],[24,'#181115'],[21,'#472c21'],[19,grad(520,19,549,49,['#392924','#795541','#533328'])]]) egg(536,38,a,a,c);
  ring(536,38,20,20,'#a264304d');
  for(let i=0;i<60;i++) {
    const a=Math.PI*i/30, u=Math.cos(a), v=Math.sin(a), radius=i%5?16.6:14;
    line(536+18*u,38+18*v,536+radius*u,38+radius*v,'#140f16',i%5?.6:1.45);
    if(i%5===0) egg(536+22.5*u,38+22.5*v,.88,.88,'#9b6035');
  }
  edge([[526,31],[536,38],[548,27]],'#1c1112',1.75); line(536,24,536,43,'#2d1814');
  egg(536,38,2,2,'#180f12'); box(535,37,1,1,'#d18c53');
  for(const [x,y] of [[512,30],[518,21],[535,12],[556,50],[515,50]]) egg(x,y,1,1.5,'#eb953c',.4);
  // Water-stained predictions, two lunar cycles and four keys to the tower.
  p.save(); p.translate(486,73); p.rotate(.027);
  box(3,4,105,115,'#09090fb3');
  const torn=[];
  for(let x=0;x<=102;x+=2) torn.push([x,r(-1,2)]);
  torn.push([102,111]);
  for(let x=102;x>=0;x-=2) torn.push([x,110+r(-1,2)-(x>86?2:0)]);
  face(torn,grad(0,0,89,110,['#472f24','#71513c','#8b5b3c','#684332'])); p.clip();
  for(let i=0;i<895;i++) {
    const x=r(0,104), y=r(0,112);
    box(x,y,r(.6,2),r(.5,2.4),pick(['#180e1459','#c395654c','#36232252']));
    if(i%47===0) egg(x,y,r(2,6),r(2,9),'#44211d2e',r(0,3));
  }
  const ink='#291c1d', grid='#321c1ac2';
  for(let i=0;i<5;i++) {
    const x=16+i*17;
    egg(x,21,7.7,8,'#19161a');
    if(i!==2) {
      p.save(); p.clip(); egg(x+(i<2?-1:1)*(i%2?11:6),21,8,8,'#9c7759'); p.restore();
    }
  }
  line(6,10,96,10,grid); line(6,32,96,32,grid);
  for(let i=0;i<=10;i++) {
    const x=9+i*8.3;
    line(x,40,x,97,grid,.65);
    for(let n=0;n<3;n++) box(x+n*1.1,36,1,r(.75,2.4),grid);
  }
  for(let i=0;i<=7;i++) {
    const y=40+8*i;
    line(9,y,92,y,grid,.65); box(5,y-1,2,2,ink);
    for(let j=0;j<10;j++) {
      const x=11+j*8.3;
      box(x,y+2,r(1,3),.85,grid); box(x+2,y+3,1,r(.5,2),grid);
    }
  }
  for(let i=0;i<2;i++) {
    const points=[];
    for(let x=10;x<=91;x+=2) points.push([x,72+i*3+Math.sin(.116*x+1.68+i*.4)*(5+.086*x)-x*.085]);
    edge(points,i?'#4c2417':'#20161a',1.15);
  }
  p.restore();
  for(const [x,y] of [[492,79],[583,82],[490,177],[580,178]]) {
    egg(x+1,y+1,4,4,'#251519'); egg(x,y,2.5,2.5,'#88532a'); egg(x-1,y-1,.9,.9,'#ffc66e');
  }
  for(let i=0;i<4;i++) {
    const x=607+i*14, y=112+i%2, h=43+r(-2,3);
    egg(x+2,y+1,7,8,'#0b0a0fc9'); box(x,y,5,h+6,'#070a11b3');
    const metal=grad(x-2,0,x+2,0,['#503021','#e49846','#432215','#1d1213']);
    ring(x,y,6,7,grad(x-6,y-6,x+6,y+5,['#a3a1a4','#4c2920','#ca7426','#221314']),1.6);
    box(x-1,y-10,2,6,'#120e11'); box(x-1,y-10,2,1,'#898191');
    box(x-2,y+6,4,5,metal); box(x-1,y+10,2,h-8,metal);
    for(let k=0;k<3;k++) {
      const w=3+(i+k)%4;
      box(x-w,y+h-7+k*3,w,2,'#693815'); box(x-w,y+h-7+k*3,w-2,1,'#d18839');
    }
    box(x,y+13,1,6,'#d48d49'); box(x-5,y-4,1,2,'#ffd184');
  }

  // Scorched stonework. Each block has a chipped lower edge and a separate lit arris.
  function stone(x,y,w,h,tone,rim) {
    const seam=[[x+2,y+r(0,2)],[x+w-3,y],[x+w,y+3],[x+w-1,y+h-4],[x+w-3,y+h-2],
      [x+w*.55,y+h-1],[x+w*.43,y+h-2],[x+3,y+h-1],[x,y+h-4],[x+1,y+4]];
    face(seam,tone);
    p.save(); p.clip();
    for(let n=0;n<w*h/14;n++) {
      const a=x+r(0,w), b=y+r(0,h);
      box(a,b,r(.4,3.5),r(.61,3.3),pick(['#ffbf6b13','#0b0c1652','#1b101b39','#ffa7721f']));
    }
    if(rand()<.53) {
      const u=x+r(.26,.73)*w;
      edge([[u,y-1],[u-2,y+4],[u+2,y+7],[u-1,y+12],[u+1,y+14]],'#080a1475',1.1);
    }
    p.restore(); edge(seam.slice(3,8),rim,r(.8,1.65));
  }
  p.save(); p.translate(668,0); p.transform(1,-.055,0,1,0,0);
  box(0,82,246,314,'#0b0a0e');
  for(let row=0;row<13;row++) for(let col=0;col<8;col++) {
    const x=col*30+4,y=86+row*24;
    if(row>=2 && row<=9 && col>0 && col<6) continue;
    stone(x,y,30,24,pick(['#261d1e','#211b21','#2e2222','#261f25']),row===1&&col>0&&col<6?'#ad4920':'#442827');
  }
  p.restore();
  // Firebox has a recessed back and deep inward-facing returns.
  box(701,130,151,170,grad(0,132,0,300,['#09090c','#321c19','#782913']));
  for(let row=0;row<9;row++) for(let col=0;col<5;col++) {
    const y=130+row*19,x=703+col*28;
    stone(x,y,28,19,pick(['#1e1214','#251414','#331c17']),'#462421');
  }
  halo(791,273,151,'#ef5611cc');
  for(let i=0;i<7;i++) {
    const y=130+i*23;
    const glow=grad(701,y,731,y,['#522519','#c2511c','#522119']);
    stone(701,y,29,23,glow,'#3d1711');
    stone(833,y-6,19,24,grad(833,y,852,y,['#311617','#893419','#3b1b1d']),'#a54623');
    for(let j=0;j<17;j++) box(r(703,730),r(y,y+21),r(1,2.5),r(1,4),'#ff964333');
  }
  box(699,131,154,116,grad(0,131,0,243,['#08070cf2','#08080e6b','#1a101000']));
  // Lintel, mantel shelf and old contraband glass.
  p.save(); p.translate(662,67); p.transform(1,-.106,0,1,0,0);
  box(1,18,250,19,grad(0,18,0,37,['#070711','#0d0b1000']));
  box(0,0,253,21,grad(0,0,0,21,['#4d3730','#231d21','#2a1c1d','#0c0b12']));
  for(let i=0;i<640;i++) box(r(0,246),r(0,20),r(.5,8),r(.45,1.85),pick(['#77524068','#1a121485','#12101a9e']));
  for(let i=0;i<51;i++) box(r(9,232),r(18,21),r(.5,8),1,'#a4471c90');
  for(const [x,h,c] of [[49,48,'#1b2a28'],[81,36,'#301715']]) {
    p.save(); p.translate(x,-1);
    shape('M-13 0V-23Q-13 -28 -5 -30L-4 -'+h+'H4L5 -30Q13 -28 13 -23V0Z',
      grad(-13,0,13,0,['#081014',c,'#0b0a0d',c,'#110e12']),'#0c0c11');
    box(-5,-h,10,3,'#382626'); box(-4,-h,3,1,'#8d9496');
    line(-9,-24,-9,-4,'#8d9eb181',1.3); box(-8,-25,2,2,'#a1bad4');
    line(9,-21,9,-6,'#7c4726'); p.restore();
  }
  for(let i=0;i<3;i++) {
    const x=102+i*4,y=-12*(i+1);
    box(x,y,72,12,'#100c0f'); box(x+3,y+2,54,8,'#5d453b'); box(x+4,y,66,1,'#6e4331');
    for(let j=0;j<21;j++) box(x+r(3,43),y+r(2,9),r(2,15),.8,'#352729ac');
    box(x+59,y+2,12,8,'#291913');
  }
  p.restore();
  rope(925,-8,56,75,4.5);
  // Chain and black iron bail, against the darker masonry.
  for(let i=0;i<8;i++) {
    const x=798-Math.sin(i*.35)*3,y=119+i*5;
    ring(x,y,1+i%2,3.9,'#090a0f',2.2); line(x-1,y-2,x-2,y+1,i%2?'#6b4639':'#39303a');
    box(x,y+2,1,1,'#a7582d');
  }
  shape('M762 203 C762 143 828 145 827 203',null,'#0a090d',4);
  shape('M761 199 Q763 165 789 160 M808 162 Q827 170 828 196',null,'#975233',1.25);
  shape('M763 194 Q764 174 778 165',null,'#8b889b');
  const pot='M761 198 Q767 202 762 209 Q748 225 766 241 Q790 257 822 243 Q842 229 829 208 Q824 203 830 198 Z';
  shape(pot,grad(755,0,835,0,['#100e15','#291d1d','#17131a','#110e12','#281713','#150f11']),'#110b0c',2);
  p.save(); p.clip(new Path2D(pot));
  halo(777,210,14,'#70738466');
  box(751,223,90,30,grad(0,223,0,251,['#47211500','#532114','#eb6b1d','#ffd97a']));
  for(let i=0;i<832;i++) {
    const x=r(755,836),y=r(200,250);
    box(x,y,r(.5,2),r(.5,2),pick(['#cf88633b','#0a0a0d6b',y>238?'#ffaf59be':'#73696430']));
  }
  p.restore();
  shape('M758 223 Q761 249 796 249 Q818 250 831 235',null,'#df702c',1.6);
  shape('M777 247 Q800 252 818 245',null,'#ffc973',1);
  for(const x of [762,828]) { ring(x,203,4,5,'#0e0d11',3); box(x-3,201,1,4,'#7c5041'); }
  egg(795,199,36,4.3,'#100e13'); ring(795,198,35,3.55,'#704739');
  egg(795,198,32,2.6,'#271819'); egg(795,199,29,1.75,'#6d371c');
  box(778,198,9,1,'#bd7739'); box(802,199,5,1,'#c3844b'); box(767,196,7,1,'#879db8');
  // A bed of coals. The animated fire is painted separately.
  box(692,292,171,19,'#140d0e');
  halo(785,292,57,'#e84b12af');
  for(let i=0;i<365;i++) {
    const x=r(718,844),y=299-r(1,10)-Math.sin((x-710)*.023)*r(0,16);
    egg(x,y,r(1,6),r(.6,3),pick(['#1d1015','#fa6716','#6b1d0b','#340e0a','#ffbe43']),r(-.6,.6));
  }
  for(const [x,y,a,w] of [[731,285,-.15,62],[787,274,.21,50],[746,286,.02,87]]) {
    p.save(); p.translate(x,y); p.rotate(a);
    box(0,0,w,8,'#190f13');
    for(let i=0;i<88;i++) box(r(0,w),r(0,7),r(.5,6),r(.5,1.7),pick(['#371314','#70311c','#0f0c10']));
    for(let i=0;i<16;i++) box(r(0,w),r(-1,1),r(.5,4),1,'#fa7221');
    p.restore();
  }
  for(const x of [734,816]) {
    box(x,272,7,32,'#150d0f'); box(x+1,273,1,23,'#994225'); egg(x+3,272,4,2,'#44231a');
    line(x,271,x+5,271,'#de7135');
  }
  for(let i=0;i<7;i++) stone(658+i*35,301,35,25,'#281a1b','#171219');
  for(let i=0;i<96;i++) box(r(707,848),r(299,304),r(1,5),1,pick(['#ff8325ae','#6d210e','#341415']));
  box(661,326,243,49,grad(0,326,0,375,['#130f14','#0a0b10']));
  p.restore();
}
