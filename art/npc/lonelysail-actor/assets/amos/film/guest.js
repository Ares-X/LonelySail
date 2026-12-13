// Wakefield, seen over his right shoulder. All measurements in native scene pixels.
import {poly,stroke,oval,rect,path,seed,ramp} from './paint.js';

export function guest(p,shoulderOnly=false) {
  p.save();
  const rand=seed(71621), jitter=a=>(rand()*2-1)*a;
  const pick=list=>list[Math.floor(rand()*list.length)];
  const fill=(d,c)=>path(p,d,c);
  const line=(d,c,w=1)=>path(p,d,null,c,w);
  const grad=(x,y,u,v,...colors)=>ramp(p,x,y,u,v,colors);
  const clip=(shape,draw)=>{
    p.save();
    p.clip(new Path2D(shape));
    draw();
    p.restore();
  };
  const fleck=(x,y,c,w=1,h=1)=>rect(p,Math.round(x),Math.round(y),w,h,c);

  // Cubic brush with a tapered tip. A signed offset moves a stroke along the
  // normal to the curve, so seams, hair and light can follow the same fold.
  function sample([x0,y0,x1,y1,x2,y2,x3,y3],t) {
    const s=1-t, a=s*s, b=2*s*t, c=t*t;
    const x=a*s*x0+3*a*t*x1+3*c*s*x2+c*t*x3;
    const y=a*s*y0+3*a*t*y1+3*c*s*y2+c*t*y3;
    const vx=a*(x1-x0)+b*(x2-x1)+c*(x3-x2);
    const vy=a*(y1-y0)+b*(y2-y1)+c*(y3-y2);
    const n=Math.hypot(vx,vy)||1;
    return [x,y,-vy/n,vx/n];
  }
  function brush(curve,width,color,offset=0,lo=0,hi=1,rough=0) {
    const left=[],right=[];
    const steps=Math.ceil(32*(hi-lo))+4;
    for(let j=0;j<=steps;j++){
      const u=j/steps, t=lo+u*(hi-lo);
      const [x,y,nx,ny]=sample(curve,t);
      const radius=width*.5*Math.pow(Math.sin(u*Math.PI),.63);
      const shift=offset+jitter(rough);
      left.push([x+nx*(shift+radius),y+ny*(shift+radius)]);
      right.push([x+nx*(shift-radius),y+ny*(shift-radius)]);
    }
    poly(p,left.concat(right.reverse()),color);
  }
  function grains(x,y,w,h,n,colors){
    for(let i=0;i<n;i++){
      const u=x+rand()*w,v=y+rand()*h,c=pick(colors);
      fleck(u,v,c,rand()<.3?2:1,rand()<.16?2:1);
      if(rand()<.33)fleck(u+1,v-1,c);
    }
  }
  const rain=['#a9c9e9','#7398c3','#a8c2e3','#546d91','#c0d8f4'];
  function wet(curve,count,spread,light=rain){
    for(let i=0;i<count;i++){
      const [x,y,nx,ny]=sample(curve,rand());
      const h=jitter(spread),u=x+nx*h,v=y+ny*h;
      const r=.4+rand()**3*1.4;
      oval(p,u,v+.9,r+.6,r*1.25,'#050911bb');
      fleck(u,v,pick(light),r>1.35?2:1);
      if(r>1.1) fleck(u+.8,v+2,'#536686');
    }
  }
  function drop(x,y,length,warm=false){
    const glow=warm?'#ffca81':'#adcee8';
    stroke(p,[[x,y],[x,y+length]],'#11131a',2);
    stroke(p,[[x+.6,y+1],[x+.6,y+length]],warm?'#ba7850':'#53657e',.8);
    oval(p,x,y+length,2,3,'#0e131f');
    oval(p,x,y+length,1.3,2,warm?'#9b684e':'#536882');
    fleck(x,y+length+1,glow);
    fleck(x-1,y+length-1,'#eacba0');
  }

  if(!shoulderOnly){
  // Neck, cheek and the sliver of nose visible past the cheekbone.
  const skin='M98 215 Q116 200 121 161 Q174 123 209 153 C221 166 225 194 219 207 L222 215 L218 220 Q218 229 229 239 L228 243 L220 246 L216 255 Q216 260 210 261 Q211 276 198 281 L175 292 L156 308 L93 282 Z';
  fill(skin,grad(138,230,226,221,'#20161e','#432226','#663530','#ad5635'));
  clip(skin,()=>{
    fill('M103 194 L216 151 L223 206 L215 201 L212 221 L198 240 L193 265 L178 272 L164 260 L137 269 Z','#321d22');
    fill('M170 218 Q180 241 176 255 L171 267 L152 245 L145 217 Z','#67342b');
    fill('M204 219 L213 214 L221 217 L216 224 L214 239 L207 244 L207 232 L201 238 Z','#82422e');
    fill('M216 223 L224 241 L220 244 L213 244 L212 237 Z','#54292a');
    fill('M210 246 L219 246 L221 253 L213 250 Z','#48252a');
    line('M205 227 Q213 222 218 222 M205 231 L213 228 M211 219 L217 216','#452025',1);
    brush([216,226,218,231,224,236,229,239],3,'#f39b58');
    line('M220 245 L223 241 L226 242','#1c141b',1.6);
    brush([203,246,196,260,181,263,169,269],8,'#2d1c23');
    grains(145,190,90,90,570,['#130e1930','#eba06330','#180f1640']);
  });
  line('M220 207 L222 214 L218 220 M220 231 Q224 236 229 239 L228 242 M217 248 L216 253','#f5a968',1.1);

  // Grizzled beard. Shorter hairs at the cheek give way to longer wet locks below.
  fill('M207 212 L204 229 Q199 238 202 243 L213 236 L211 248 L217 245 L213 254 L217 261 L213 262 L214 278 L208 275 L205 286 L199 283 L195 289 L180 278 L182 250 L192 236 L197 213 Z','#30232a');
  for(let j=0;j<235;j++){
    const x=184+rand()*31, y=251-(x-184)*.55+rand()*24;
    const length=5+rand()*12, edge=x>206;
    brush([x,y,x-2,y+4,x-4,y+length*.56,x+jitter(4),y+length],
      .6+rand()*1.7,pick(edge?['#7b5447','#d18a59','#ab7050','#443036','#db9965']:['#271f29','#463640','#75544c','#63525a','#302933']));
  }
  for(let i=0;i<38;i++){
    const x=197+rand()*9,y=211+rand()*24;
    brush([x,y,x,y+4,x-3,y+8,x-1,y+12],1.4,pick(['#35262c','#866158','#a4765a','#57414a']));
  }
  line('M216 251 Q221 258 216 264 M215 260 Q219 265 215 273 M213 268 Q217 281 211 284 M206 280 L207 287','#efad71',.9);

  // The ear sits in the shadow under the temple locks.
  fill('M183 229 C176 214 185 197 195 194 C202 192 205 203 201 213 Q197 220 197 229 Q195 241 189 239 Q183 239 183 229Z','#24161d');
  fill('M184 225 C181 210 188 196 196 196 C201 196 202 203 200 209 Q194 220 196 229 C196 238 188 241 186 231Z',grad(182,213,200,222,'#54232a','#a75033','#5c2d26'));
  fill('M186 218 Q186 200 197 199 Q202 203 196 210 L191 219 L193 223 L191 228 L187 226Z','#35191e');
  brush([186,216,187,202,197,192,200,202],2.8,'#e0824d');
  brush([189,221,193,216,189,211,197,205],2,'#944029');
  brush([193,224,194,230,191,235,190,236],2,'#be6b45');

  // Crown: irregular masses of steel grey with a very dark undercut at the nape.
  fill('M43 231 C30 208 37 177 53 151 C67 120 102 101 128 104 C162 95 198 113 210 136 C227 152 230 174 222 191 L214 203 L202 216 Q208 191 195 192 Q175 202 180 229 L169 249 L156 244 L157 258 L119 244 Z',
    grad(132,103,103,241,'#303343','#25222b','#13131b','#0f1018'));
  function lock(curve,size,metal,light){
    brush(curve,size+3,'#101016',0,0,1,.9);
    brush(curve,size,metal,0,0,.97,.55);
    const n=Math.round(size*.85);
    for(let k=0;k<n;k++){
      const h=jitter(size*.44),u=rand()*.37;
      brush(curve,.7+rand()*2.1,pick(['#14131ac2','#0b0b1466',light,metal]),h,u,.65+rand()*.34,.34);
    }
    brush(curve,1.3,light,size*.18,.29,.69,.32);
  }
  const shadows=[
    [119,161,87,173,57,194,61,229],[149,169,97,194,84,190,90,240],
    [165,169,129,191,98,206,112,243],[181,179,148,193,114,229,130,248],
    [192,167,186,200,136,210,150,251],[192,187,177,198,154,232,167,250],
    [191,191,179,203,168,226,178,233]
  ];
  for(const c of shadows)lock(c,16,'#26202b','#514148');
  const wool=[
    [142,112,92,90,47,147,37,200],[149,110,89,110,41,159,64,224],
    [133,111,100,119,39,168,50,198],[131,112,95,138,56,156,75,209],
    [156,112,105,131,62,165,75,198],[161,118,129,126,92,141,88,183],
    [176,121,146,141,93,164,70,206],[185,127,171,169,86,172,82,220],
    [187,126,187,174,122,181,100,213],[187,140,183,183,122,195,119,226],
    [197,153,191,181,146,191,141,219],[201,145,199,174,176,188,163,193]
  ];
  wool.forEach((c,i)=>lock(c,18+(i%4)*2,pick(['#34323d','#302c37','#39343f','#2e2b38']),i<4?'#59596a':'#746064'));
  for(const c of [
    [186,123,216,124,241,157,232,188],[183,125,215,134,235,170,217,206],
    [175,120,211,126,227,163,208,209],[184,121,214,134,213,181,199,194],
    [194,138,204,167,203,182,191,195]
  ])lock(c,11,'#43343a','#856c68');
  // Part and crown catch the cold light from the casement.
  for(const c of [
    [122,119,120,100,157,93,178,125],[98,125,117,103,155,100,178,124],
    [168,118,170,100,199,114,215,144],[118,129,145,106,166,108,186,133],
    [94,152,103,120,147,110,161,112]
  ])lock(c,11,'#42404b','#736675');
  for(let i=0;i<18;i++) {
    const x=88+rand()*99, y=101+.0045*(x-141)**2+jitter(4);
    brush([x-16,y+14,x-7,y-6,x+11,y-7,x+29,y+9],.7+rand()*.9,pick(['#373747','#8f9abb','#646478','#526483']),0,0,1,.25);
  }
  for(let i=0;i<26;i++) {
    const q=rand(),x=204+q*20,y=119+q*55;
    brush([x-16,y+4,x+6,y-7,x+27,y+39,x+6+jitter(10),y+57+jitter(9)],.9+rand()*.8,pick(['#978782','#536582','#7c7685','#564247','#965434']),0,0,1,.35);
  }
  for(const d of [
    'M122 111 C130 85 161 103 168 113','M82 129 Q111 90 137 111',
    'M165 110 C194 91 200 126 215 130 Q234 134 232 144',
    'M185 114 C215 106 218 152 239 148 Q248 147 242 140',
    'M206 132 Q247 147 235 199 Q234 210 246 208',
    'M213 151 C239 171 222 195 233 211',
    'M174 122 C162 159 133 160 115 177',
    'M192 155 C181 189 155 184 139 208'
  ])line(d,'#8395ac',.95);
  for(const d of [
    'M97 111 Q58 124 59 147 C57 166 37 159 42 177',
    'M80 125 C47 136 64 155 36 166 Q26 172 36 179',
    'M49 161 Q36 174 34 192 Q32 201 25 193',
    'M50 165 C52 184 22 182 32 203 Q39 217 28 219',
    'M49 180 Q30 195 42 211 Q45 219 38 222',
    'M228 175 Q236 207 224 215'
  ])line(d,'#d68a50',1.15);
  wet([94,116,150,90,193,115,225,138],26,7);
  wet([194,147,198,169,184,175,160,186],11,6);

  }
  const weave=['#0c101958','#0d0f17a6','#4e455041','#92796832','#3e475b65'];
  function fold(c,w,base,shine) {
    brush(c,w+6,'#080a10a6',-4,0,1,1.2);
    brush(c,w,base,0,0,1,1.4);
    brush(c,w*.29,shine,w*.22,.04,.93,.93);
    for(let i=0;i<8;i++){
      const t=rand()*.6;
      brush(c,1+rand()*2,pick(weave),jitter(w*.4),t,t+.34,.72);
    }
  }

  // The heavier wool sleeve emerges below the torn edge of the oilskin.
  const coat='M-8 270 Q8 266 24 246 Q59 230 116 239 C173 259 229 299 249 349 Q268 383 271 397 Q282 406 286 426 Q288 437 300 448 Q307 449 309 458 L318 482 Q333 486 334 501 L352 540 L-8 540Z';
  fill(coat,grad(109,490,296,393,'#10121c','#151722','#312c32','#191821','#4a3330'));
  clip(coat,()=>{
    fold([92,521,180,445,143,380,219,320],39,'#171923','#28262d');
    fold([147,540,193,469,198,414,219,368],32,'#1f1f26','#2b292d');
    fold([179,504,245,440,217,403,234,355],28,'#29262e','#393237');
    fold([238,372,228,433,260,450,214,507],25,'#27232b','#383032');
    fold([249,384,245,402,274,417,269,453],20,'#31292d','#4f3a37');
    fold([107,542,167,520,241,492,286,423],29,'#1e1d26','#393138');
    fold([168,544,217,525,260,492,301,444],18,'#30282e','#50403e');
    fold([216,557,282,521,290,454,302,462],26,'#241e28','#493634');
    fold([293,450,313,462,309,504,242,555],20,'#28232a','#463537');
    fold([291,550,330,522,311,495,308,467],37,'#25212a','#3b3035');
    brush([308,461,308,484,327,498,322,535],8,'#925331',1,0,.85,1);
    grains(0,253,360,290,13600,weave);
    line('M203 446 Q269 411 283 430 M284 439 Q232 500 180 514','#0d0e17',2);
  });
  line('M276 407 Q286 418 286 426 Q288 437 300 448 Q307 449 309 458 L318 482 Q333 486 334 501 L352 537','#b56337',1.7);
  brush([278,411,286,433,294,448,309,453],2.3,'#ffb664',1,.08,.95,.85);
  brush([314,481,338,482,335,512,347,525],2,'#dd8b51',1,.08,.95,.9);

  // Upturned collar, rolled and double stitched. A near-black valley separates
  // the neck from the hood lying on the upper back.
  const collar='M-8 282 Q5 263 13 243 Q26 217 65 218 Q126 204 179 258 Q207 278 215 324 L-8 364Z';
  fill(collar,grad(109,209,94,289,'#43424a','#302b32','#151721','#090c14','#242730'));
  clip(collar,()=>{
    fold([3,269,42,201,156,221,208,312],23,'#24212a','#423a3d');
    fold([15,260,41,231,113,211,177,290],10,'#18171e','#383239');
    fold([-5,286,52,242,124,246,166,304],27,'#10131b','#282632');
    grains(0,205,215,105,5100,weave);
    for(let i=0;i<75;i++){
      const [x,y,nx,ny]=sample([10,254,57,191,153,217,199,290],i/75);
      stroke(p,[[x,y],[x-ny*2,y+nx*2]],pick(['#6a5150','#71615b','#362e32']),1);
    }
  });
  brush([7,254,25,217,39,220,63,218],3,'#d18a51',0,0,.92,.9);
  brush([98,214,154,218,194,251,214,314],3,'#667b9b',0,.31,.93,.65);
  wet([31,235,72,198,162,222,208,304],79,6);

  // A short storm cape. Its unravelled hem casts a heavy shadow over the arm.
  const edge=[107,481,147,421,220,391,271,401];
  brush(edge,26,'#060711d4',6,0,1,2);
  const cape='M-10 267 Q42 243 97 260 Q133 278 145 278 C197 289 228 307 242 328 Q256 345 261 364 L269 384 L278 400 L272 405 C215 390 151 425 108 484 L90 550 L-10 550Z';
  fill(cape,grad(134,270,80,443,'#262b38','#131721','#25242c','#10111a','#171922'));
  clip(cape,()=>{
    fold([-11,287,23,252,88,246,144,284],19,'#30303a','#404551');
    fold([-11,305,44,257,79,256,142,277],18,'#1c202c','#313746');
    fold([-16,332,63,240,143,273,193,299],22,'#22242d','#3a3a45');
    fold([-24,367,6,318,113,278,179,290],26,'#181b26','#313441');
    fold([151,287,84,319,55,392,-25,433],33,'#20232e','#383a44');
    fold([204,301,137,291,56,398,28,495],41,'#252632','#3a3a44');
    fold([200,303,129,328,74,424,72,510],28,'#191923','#302f39');
    fold([221,309,147,312,115,408,78,529],29,'#20202b','#373842');
    fold([228,314,180,319,128,394,117,476],17,'#242531','#41414c');
    fold([233,322,200,316,169,363,155,421],35,'#20212b','#373845');
    fold([224,321,219,341,172,366,186,450],19,'#2b2b35','#393743');
    fold([223,318,243,344,199,370,211,420],31,'#23242d','#3b3840');
    fold([226,314,250,344,234,376,249,413],22,'#23212a','#4a3940');
    brush([221,311,260,323,250,375,274,402],9,'#774934',1,.1,1,1);
    grains(0,250,280,243,11200,weave);
    for(let i=0;i<110;i++){
      const [x,y]=sample(edge,i/110);
      const h=rand()*9;
      fleck(x,y-h,pick(['#705144','#080b12','#48373c']),2,2);
    }
  });
  for(let i=0;i<117;i++){
    const [x,y]=sample(edge,rand()),l=1+rand()**4*13;
    brush([x,y-4,x+2,y,x-1,y+l/2,x+jitter(2),y+l],1+rand()*2,pick(['#12121b','#323038','#473b3c','#5d4640']));
  }
  const shoulder=[123,278,181,289,237,302,253,353];
  brush(shoulder,3.2,'#6983a4',0,.03,.84,.75);
  wet(shoulder,111,6);
  wet([5,285,31,256,90,252,136,278],53,6);
  wet([85,421,97,373,164,291,218,315],58,6);
  wet([135,409,143,376,185,317,226,322],51,10);
  wet([201,325,226,331,232,354,243,390],23,8);
  wet([246,338,269,377,267,405,278,404],24,4,['#cc7a3e','#e89652','#ffce8e']);
  line('M250 341 Q262 356 261 364 L269 384 L278 400 L274 405','#e89450',1.5);
  drop(142,339,18);drop(168,419,8);drop(232,399,6,true);

  // Leather strap, recessed stitching and tarnished brass tongue.
  p.save();
  p.clip(new Path2D(cape));
  const belt=[-21,440,45,359,107,258,193,283];
  function band(width,offset,color) {
    const a=[],b=[];
    for(let j=0;j<=70;j++){
      const [x,y,nx,ny]=sample(belt,j/70);
      a.push([x+nx*(offset-width/2),y+ny*(offset-width/2)]);
      b.push([x+nx*(offset+width/2),y+ny*(offset+width/2)]);
    }
    poly(p,a.concat(b.reverse()),color);
  }
  band(35,3,'#070911ae');
  band(31,0,'#17141b');
  band(27,-1,grad(30,390,128,280,'#381e1c','#472526','#603129','#412428','#241823'));
  band(2,-14,'#70524a');band(1,11,'#825139');
  for(let i=0;i<1600;i++){
    const [x,y,nx,ny]=sample(belt,rand()),u=jitter(13);
    fleck(x+u*nx,y+u*ny,pick(['#190e1544','#b1825840','#10101870']));
  }
  for(const off of [-11,9]){
    for(let i=0;i<50;i++){
      const [x,y,nx,ny]=sample(belt,i/50),u=x+nx*off,v=y+ny*off;
      stroke(p,[[u,v],[u+2*ny,v-2*nx]],pick(['#bb7955','#8f6555','#2a1f22']),1);
    }
  }
  wet(belt,36,11);
  p.restore();
  const [bx,by,nx,ny]=sample(belt,.462);
  p.save();p.translate(bx,by);p.rotate(Math.atan2(-nx,ny));
  const buckle='M-13 -17 L11 -17 Q15 -17 15 -12 L15 13 Q15 17 11 17 L-13 17 Q-17 17 -17 12 L-17 -12 Q-17 -17 -13 -17Z';
  line(buckle,'#0e0d15',7);
  line(buckle,grad(-16,-18,10,18,'#95aac1','#6e4936','#a8754c','#442629','#926446'),4);
  line('M-16 11 L-16 -13 L-13 -16 L11 -16 M14 11 L14 14 L10 16 L3 16','#c89a72',1.3);
  line('M-16 -12 L-15 -16 L-8 -16 M2 -16 L6 -16','#c3e2ff',1.5);
  for(let i=-44;i<30;i+=14) oval(p,i,0,2.3,1.9,'#17131a');
  line('M-15 2 L-7 0 L13 0 Q17 0 17 3','#1e1416',5);
  line('M-15 1 L-7 -1 L13 -1 Q17 -1 17 2','#ac8158',2.5);
  line('M3 -2 L14 -2','#ead4ae',1);
  p.restore();drop(bx+5,by+18,9);

  // Near edge of the chair, polished smooth where hands have turned it.
  const chair='M-6 436 Q54 434 103 442 Q135 445 141 478 L149 548 L95 548 L90 492 Q89 484 78 484 L-6 480 Z';
  fill(chair,grad(20,437,18,482,'#77503e','#352027','#23171b','#321d1c','#100e16'));
  clip(chair,()=>{
    for(let i=0;i<44;i++){
      const h=rand()*45;
      brush([-18,436+h,105,436+h,130-h,435+h,143-h,540],rand()*2.3,pick(['#0c0911aa','#73402d66','#98604944','#1a1219']));
    }
    brush([-5,438,65,438,119,433,137,467],6,'#926045',1,0,1,1);
    brush([104,444,141,444,140,487,145,551],9,'#79402b',1,0,.97,.7);
    brush([116,447,139,453,141,488,143,511],3,'#d47f42');
    grains(0,434,151,109,980,weave);
  });
  brush([-5,439,61,436,108,441,125,451],2,'#6880a3',1,.01,.83,.4);
  brush([95,442,130,442,137,460,140,487],2,'#f1a55d',0,.04,.96,.4);
  p.restore();
}
