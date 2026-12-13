// Amos's outer oilskin, storm cape and knitted inner layers, in torso space.
// Front and back share the waist and neck so that a turn keeps the same volume.
import {path,stroke,rect,oval,ramp,seed} from './paint.js';

const pitch='#100e16';
const wool=['#171620','#302934','#514445','#352d32','#18151e'];
const leather=['#22161c','#4a3026','#2a1b1d','#171218','#36211d'];
const wax=['#18202e','#33313a','#4c3829','#805023','#432b1e','#26191b'];
const cold=['#748da8','#92b2c5','#566f92','#4a607b'];
const amber=['#cc8536','#8f5526','#ffc473','#9b6429'];
const wear=['#0c0b167c','#0a091457','#28131a68','#ce8e434c','#89492e61','#fcd08c27'];
const yarn=['#0d0b15a6','#17132085','#a588702f','#c6ac8d59','#8e776b51'];

// Group the fibres by pigment inside the current clipping path. The paths
// contain just geometric strokes, independent of screen resolution or pose.
const fibres=new Map();
function tailor(p,n) {
  const rand=seed(n), choose=a=>a[Math.floor(rand()*a.length)];
  const paint=(d,color,c,w)=>path(p,d,color,c,w);
  const ink=(d,c,w=1)=>path(p,d,null,c,w);
  const sheen=(a,b,c,d,colors)=>ramp(p,a,b,c,d,colors);
  function cut(d,gradient,work) {
    paint(d,gradient,pitch,1.5);
    p.save(); p.clip(new Path2D(d));
    work(); p.restore();
  }
  // Flecks clump along the warp. Highlights on exposed ridge lines are broken,
  // never an uninterrupted line around a piece of cloth.
  function texture(x,y,w,h,count,colors=wear) {
    const key=[n,x,y,w,h,count].join('/');
    let layers=fibres.get(key);
    if(!layers){
      const noise=seed(n+count);
      layers=colors.map(()=>new Path2D());
      for(let i=0;i<count;i++){
        const u=Math.round(x+noise()*w),v=Math.round(y+noise()*h);
        const g=layers[Math.floor(noise()*colors.length)];
        g.rect(u,v,noise()<.45?2:1,noise()<.38?2:1);
        if(i%3===0)g.rect(u-1,v+1,1,2);
        if(i%6===0)g.rect(u-2,v+3,2,1);
      }
      fibres.set(key,layers);
    }
    layers.forEach((g,i)=>{p.fillStyle=colors[i];p.fill(g);});
  }
  // Cubic path for a rolled edge, a lapel or draped wool. Normal offsets keep
  // threads parallel where an edge turns back on itself.
  function edge(a,colors,n,scatter=2,stitch=false) {
    for(let i=0;i<n;i++){
      const t=stitch?i/n:rand(),s=1-t;
      const at=k=>s*s*s*a[k]+3*s*s*t*a[k+2]+3*s*t*t*a[k+4]+t*t*t*a[k+6];
      const d=k=>s*s*(a[k+2]-a[k])+2*s*t*(a[k+4]-a[k+2])+t*t*(a[k+6]-a[k+4]);
      const dx=d(0),dy=d(1),len=Math.hypot(dx,dy)||1;
      const off=(rand()*2-1)*scatter;
      const x=Math.round(at(0)+dy*off/len),y=Math.round(at(1)-dx*off/len);
      const color=choose(colors);
      if(stitch)stroke(p,[[x,y],[x+dx/len*2.1,y+dy/len*2.1]],color,1.1);
      else {
        rect(p,x,y,rand()<.44?2:1,rand()<.3?2:1,color);
        if(i%4===0)rect(p,x+1,y-1,1,1,color);
      }
    }
  }
  function stud(x,y,r=5) {
    oval(p,x+1,y+2,r+2,r+2,'#100d15bd');
    oval(p,x,y,r,r+1,sheen(x-r,y-r,x+r,y+r,['#e5af64','#573621','#a36834','#251921']));
    oval(p,x+.3,y+.5,r*.7,r*.81,'#4e3023');
    oval(p,x-.8,y-1,r*.57,r*.48,'#95602f');
    rect(p,x-2,y-3,2,2,'#ffdc94');rect(p,x+2,y+2,1.5,1,'#c38a46');
    rect(p,x-1,y,1,1,'#29131d');rect(p,x+1,y+1,1,1,'#29131d');
  }
  return {paint,ink,sheen,cut,texture,edge,stud};
}

export function overcoat(p,back) {
  p.save();
  const {paint,ink,sheen,cut,texture,edge,stud}=tailor(p,841);
  const torso='M-110 314 Q-99 262 -99 219 Q-101 195 -96 173 Q-98 148 -113 135 L-125 84 Q-127 25 -92 11 C-68 -4 -53 -34 -7 -39 C32 -42 55 -23 84 -9 Q110 -2 119 26 Q130 57 110 70 Q98 74 91 110 Q86 142 89 169 Q96 187 93 203 Q96 249 119 310 Q62 320 20 316 Q-7 319 -34 315 Q-81 319 -110 314Z';
  cut(torso,sheen(-86,99,95,112,back?wax:['#29222b','#14141e','#2f2628','#1d1721','#24171c']),()=>{
    if(back){
      // Deep, unequal folds opening below the back yoke.
      paint('M-123 61 Q-64 84 57 81 L114 69 L102 132 Q56 131 28 158 L33 139 Q-40 163 -103 141Z','#0c0d17ae');
      paint('M-70 75 Q-57 158 -63 186 Q-72 223 -100 308 Q-92 255 -97 237 Q-62 163 -90 116Z','#5d4538');
      paint('M-73 151 L-71 204 L-91 295 L-90 244Z','#25222a');
      paint('M-48 128 C-15 218 -66 231 -54 331 C-54 288 -28 254 -34 230 Q-19 164 -48 128Z','#29202a');
      paint('M-23 127 Q-16 166 -23 246 L-41 313 L-27 251 Q-23 187 -30 154 Z','#8e5e3085');
      paint('M12 130 Q-9 192 8 253 L17 310 Q7 206 19 187Z','#352424');
      paint('M45 105 Q31 161 49 265 L54 313 Q61 264 49 220 Q42 156 58 126Z','#8a522a');
      paint('M70 89 Q54 176 79 201 Q77 182 86 159 L99 287 L70 233 Q75 267 85 321 L98 320 L114 138Z','#201720');
      ink('M-4 129 C-12 175 -2 270 -4 315','#161520',3);
      edge([-6,131,-14,175,-4,270,-6,315],amber,48,.6,true);
      ink('M-109 305 Q-3 317 110 301','#23191c',6);
      edge([-94,302,-45,308,49,308,108,299],amber,51,1,true);
    } else {
      // Loosely crossing layers of the jerkin under the open coat.
      paint('M-47 47 Q-43 93 14 145 Q-6 162 -37 173 L-62 144Z',sheen(-52,155,9,109,wool));
      paint('M-44 52 Q-39 99 8 150 C-8 122 -16 87 -26 57Z','#0d0d16');
      paint('M59 14 C22 103 16 147 -38 177 Q34 164 70 73Z',sheen(1,123,40,152,wool));
      paint('M45 55 Q30 130 -9 160 L7 148 L15 147 Q33 128 45 55Z','#766053');
      ink('M-27 159 Q34 127 37 57','#080912',5);
      edge([42,44,30,116,7,151,-20,163],yarn,162,5);
      paint('M-44 185 L-7 196 Q32 210 74 169 Q33 212 3 211 L-18 213 L-4 245 L-29 211Z','#0e0d17');
      paint('M-10 201 Q8 235 -11 291 C5 261 16 226 -10 201Z','#544037');
      paint('M45 193 L24 227 L38 217 L24 250 L11 279 Q36 258 49 216Z','#473533');
      ink('M18 158 Q16 215 -8 306','#120e16',3);
      edge([21,161,17,223,10,258,-6,305],['#835440','#352529','#694735'],36,.5,true);
      stud(21,121,3.2);stud(17,148,3);stud(8,224,3);stud(0,258,3);
    }
    texture(-116,60,236,268,5250,back?wear:yarn);
    // A saddle leather belt, rubbed smooth where it bends through the keeper.
    const sash='M-111 162 C-73 174 -5 176 103 150 L105 181 Q-49 215 -112 192Z';
    ink(sash,'#080912a6',8);
    cut(sash,sheen(-4,165,1,199,leather),()=>{
      ink('M-98 168 C-53 181 37 168 95 156','#764631',2);
      ink('M-98 189 Q-12 202 98 176','#130f15',3);
      edge([-92,171,-33,183,54,166,98,159],['#795138','#603422','#362128'],53,.6,true);
      for(let i=0;i<8;i++) oval(p,27+i*10,181-i*2,1.7,2,'#0c0b10');
      texture(-106,150,208,47,775);
    });
    if(!back) {
      p.save();p.translate(12,181);p.rotate(-.14);
      const buckle='M-12 -13 Q-14 -13 -14 -9 L-14 9 Q-14 13 -10 13 L11 13 Q14 13 14 9 L14 -10 Q14 -13 11 -13 Z';
      ink(buckle,'#100c13',6);
      ink(buckle,sheen(-14,-13,13,12,['#cc9859','#62402e','#925a33','#382028','#bc8040']),3);
      ink('M-10 -12 L-3 -12 M13 3 L13 9 Q13 12 10 12','#ecb56d',1);
      ink('M-15 1 L13 -1','#22121a',5);
      ink('M-15 0 L13 -2','#ab6f3a',2);
      rect(p,8,-3,5,1,'#ffce79');p.restore();
    }
    for(const x of [-71,55]){
      const y=x>0?159:171;
      p.save(); p.translate(x,y);p.rotate(-x*.003);
      paint('M-6 -2 L6 -2 L8 33 L-6 34 Q-10 9 -6 -2Z',sheen(-8,0,6,0,leather),pitch,2);
      ink('M-5 1 L-5 31','#8a5431',1);stud(0,2,2.6);p.restore();
    }
    if(back)return;

    // Two separate edges of the open oilskin. The window grazes the near one.
    const near='M-113 25 L-58 34 Q-43 76 -28 90 C-15 122 -30 176 -19 201 C-19 229 -43 276 -47 332 L-141 322Z';
    cut(near,sheen(-104,127,-20,142,wax),()=>{
      paint('M-100 55 Q-39 94 -49 166 Q-47 121 -62 124 L-88 120Z','#1a151bd6');
      paint('M-54 82 C-34 152 -47 170 -78 218 L-53 208 Q-28 146 -54 82Z','#1f161b');
      paint('M-34 111 Q-53 177 -44 211 Q-42 224 -77 313 L-59 304 L-28 211Z','#a26527');
      paint('M-85 167 Q-89 200 -108 305 L-94 319 Q-83 278 -76 247 Q-85 265 -89 263Z','#221c25');
      ink('M-31 103 C-14 161 -40 239 -56 310','#2a191a',5);
      edge([-33,114,-14,173,-42,245,-54,307],amber,55,.7,true);
      texture(-106,71,109,241,3050);
    });
    edge([-26,112,-18,146,-23,163,-23,196],amber,41,1);
    edge([-22,205,-27,246,-47,266,-45,305],amber,65,2);
    for(const [x,y] of [[-32,116],[-30,194],[-41,244]])stud(x,y);
    cut('M76 15 C38 79 61 115 49 165 C63 215 41 267 39 319 L129 321 L113 48Z',sheen(46,164,102,157,['#754623','#452b1f','#20171d','#543120','#7e4724']),()=>{
      paint('M48 42 Q72 75 58 164 Q65 216 46 301 Q80 246 68 193 Q66 99 92 66Z','#15141cc4');
      paint('M63 138 Q86 194 88 282 L104 295 Q79 164 94 112 L82 132Z','#22171a');
      ink('M54 96 C43 135 72 235 44 289','#b87236',2);
      edge([58,106,48,148,75,227,49,293],amber,48,.7,true);
      texture(44,50,74,270,1890);
    });
  });
  p.restore();
}

// The top piece falls over the moving sleeve; its lower edge curls away from
// the body. Leave the far forearm and the grip on the walking stick exposed.
export function collar(p,back) {
  p.save();
  const {paint,ink,sheen,cut,texture,edge,stud}=tailor(p,3324);
  if(back){
    const cape='M-161 97 C-154 62 -136 33 -106 17 Q-84 -9 -59 -19 Q-3 -49 53 -25 C93 -16 133 11 146 42 Q155 60 162 86 Q139 75 122 86 L105 101 Q87 97 75 108 C48 110 41 135 8 128 Q-26 137 -64 121 Q-101 110 -116 101 Q-130 85 -161 97Z';
    ink(cape,'#0c0d177e',13);
    cut(cape,sheen(-10,-14,13,121,['#3d4453','#33282a','#261c21','#503522','#6d4527','#3b261e']),()=>{
      paint('M-135 62 C-109 25 -57 16 -8 2 Q-97 41 -115 90 L-128 73 L-157 91Z','#73502f');
      paint('M-97 112 C-103 81 -60 42 -50 23 L-105 56 Q-117 69 -120 101Z','#1b1821');
      paint('M-71 109 Q-47 51 -21 38 Q-40 64 -43 85 Q-46 81 -71 109Z','#8a5426');
      paint('M-38 136 Q-18 98 -19 48 L-10 89 L-14 84 L-14 110 L-26 141Z','#2a1f21');
      paint('M8 29 Q11 76 54 109 Q38 79 46 78 Q26 67 8 29Z','#312223');
      paint('M36 30 Q73 81 66 117 L95 109 Q56 80 36 30Z','#251a1e');
      paint('M69 25 Q94 37 114 88 L99 80 L91 93 Q104 72 69 25Z','#804f27');
      ink('M-8 24 Q-16 67 2 130','#19131e',3);
      edge([-6,25,-13,56,-8,84,4,129],amber,29,.45,true);
      ink(cape,'#24171a',10);ink(cape,'#a4632f',4);
      texture(-162,-22,327,160,5310);
      texture(-143,10,63,84,288,['#6f839237','#748da83f','#49567853']);
    });
    edge([-160,94,-149,38,-99,8,-75,-5],cold,129,4);
    edge([58,-21,116,-6,152,39,161,83],amber,75,2);
    cut('M-98 13 Q-78 -25 -27 -39 Q26 -50 72 -25 Q105 -17 118 9 Q85 1 77 22 Q46 47 3 52 Q-38 44 -61 34 Q-66 17 -98 13Z',sheen(8,-29,7,53,['#445068','#252331','#513b30','#66442a','#23191f']),()=>{
      paint('M-82 9 C-37 -20 9 39 99 -8 C60 21 45 26 2 33 C-12 12 -39 5 -82 9Z','#16151e');
      ink('M-79 12 Q-33 -10 6 28 Q31 30 79 14','#80512d',4);
      texture(-99,-39,228,99,2180);
    });
    edge([-92,9,-69,-34,-24,-40,18,-39],cold,89,3);
    p.restore();return;
  }

  // Wool cowl, bunched around the neck and sagging to one side. The underside
  // of each roll is darker than the knotted threads gathering along its lip.
  const scarf='M-71 -6 Q-34 8 13 4 Q44 4 52 -16 Q70 37 41 81 Q33 109 8 123 Q-22 105 -29 87 Q-69 48 -71 -6Z';
  cut(scarf,sheen(-55,1,45,52,wool),()=>{
    paint('M-62 13 C-18 42 27 26 55 9 Q41 39 14 48 Q-14 50 -62 13Z','#16121d');
    paint('M-49 41 Q-21 42 -14 57 Q26 76 48 27 C25 86 10 83 -12 74 Q-35 59 -49 41Z','#0c0d16');
    paint('M-31 54 C-3 65 16 78 43 38 Q18 76 7 68 Q-15 69 -31 54Z','#83705e');
    paint('M-30 77 Q-10 102 13 96 Q38 72 52 32 Q38 94 10 110Z','#16121c');
    paint('M-17 81 Q1 90 13 84 Q33 79 52 26 Q21 84 5 79Z','#65534a');
    ink('M44 28 Q50 46 21 83 Q13 92 4 90','#2e252a',3);
    ink('M-50 24 Q-16 47 6 39 Q21 33 21 28','#1c1921',6);
    ink('M-45 36 Q-17 57 9 53 Q25 51 40 26','#211c23',5);
    edge([-35,48,-9,63,16,75,38,39],yarn,235,4);
    edge([-30,64,-1,97,28,83,40,46],yarn,204,4);
    edge([-8,80,13,110,29,82,41,60],yarn,133,4);
    edge([-12,98,12,132,27,107,41,80],yarn,101,5);
    texture(-66,0,124,121,1950,yarn);
  });
  // Far shoulder and upturned lapel; warm reflected light at the rolled rim.
  const right='M34 -35 C74 -28 106 -14 129 5 L126 14 Q146 36 151 53 Q134 44 115 49 Q105 54 93 77 L87 86 Q75 90 58 115 Q53 78 59 59 Q66 25 34 -35Z';
  cut(right,sheen(55,-5,144,51,['#2a2027','#5e4028','#322320','#16131a','#473328','#815126']),()=>{
    paint('M59 -17 Q91 15 84 58 Q98 26 132 9 L113 -7Z','#73502c');
    paint('M92 54 Q108 24 130 8 L117 28 L118 35 L143 42 L120 42Z','#291e1c');
    paint('M67 12 Q84 50 76 69 L86 55 L80 79 L58 118 L56 18Z','#21181d');
    paint('M58 64 Q74 55 85 49 L80 69 L93 81 Q78 84 59 112 L54 91Z',sheen(54,98,87,57,['#9c612b','#6e4423','#38241a']));
    ink('M59 62 L72 54 L86 77 M58 111 Q72 89 89 83','#b97a3b',2);
    ink('M91 56 Q121 26 150 51','#45281d',6);
    texture(40,-32,111,152,2300);
  });
  edge([35,-34,65,-30,109,-13,128,6],cold,55,3);
  edge([149,50,120,35,100,54,91,79],amber,44,1.4);
  edge([58,113,60,78,67,17,40,-27],['#291d22','#ad6a34','#db9446'],62,1.3);
  stud(74,85,3.9);

  // Near shoulder: windward edge blue, cracked wax catching lamplight below.
  const left='M-162 105 Q-161 88 -154 81 L-139 64 Q-133 53 -133 40 Q-130 31 -118 23 Q-113 2 -97 -6 Q-80 -22 -44 -35 Q-59 -17 -58 8 Q-52 15 -48 31 Q-39 55 -18 92 Q-40 72 -55 80 Q-61 88 -55 123 Q-73 116 -91 101 Q-113 80 -133 82 Q-151 85 -162 105Z';
  ink('M-159 102 Q-134 60 -91 103 L-58 125 L-53 83 L-18 91','#110d16bd',10);
  cut(left,sheen(-143,30,-68,103,['#35445c','#544131','#463229','#855625','#51311f','#764221']),()=>{
    paint('M-133 36 Q-92 7 -69 74 C-107 34 -117 34 -136 61Z','#14141dbc');
    paint('M-129 41 L-113 27 Q-115 11 -94 8 Q-71 14 -68 43 Q-92 25 -100 24Z','#704829');
    paint('M-90 7 Q-83 8 -76 36 Q-70 44 -66 79 Q-74 53 -84 34 L-104 21Z','#21181c');
    paint('M-113 43 Q-118 63 -148 76 Q-131 43 -113 43Z','#6a7480');
    paint('M-126 69 Q-100 46 -75 63 Q-88 58 -103 75 L-127 79Z','#4e3427');
    paint('M-89 56 Q-65 83 -61 107 C-76 79 -99 85 -115 78 Q-88 70 -89 56Z','#a56a2b');
    paint('M-67 18 Q-78 49 -66 78 L-53 82 L-21 89 Q-31 41 -67 18Z','#362725');
    paint('M-59 36 L-59 63 Q-45 51 -30 74 L-19 89 Q-44 73 -66 80 Q-72 59 -59 36Z','#80512a');
    ink('M-66 11 Q-73 49 -66 79 Q-48 67 -23 86','#17141c',4);
    ink('M-65 11 Q-69 53 -66 78 Q-44 66 -23 86','#bd8541',1.2);
    ink('M-167 102 Q-140 54 -93 96 Q-77 110 -57 119','#ab6929',4);
    texture(-167,-34,145,161,2880);
    edge([-152,76,-132,55,-125,53,-115,36],cold,92,6);
    edge([-120,21,-103,11,-77,-17,-53,-25],cold,61,5);
  });
  edge([-161,100,-147,72,-134,71,-126,36],cold,72,2);
  edge([-122,25,-114,2,-87,-18,-47,-33],cold,64,1);
  edge([-157,94,-129,58,-103,94,-57,121],amber,109,2.8);
  edge([-65,79,-46,70,-38,74,-19,88],amber,35,1.3);
  stud(-58,68,3.5);
  p.restore();
}

// The side seam passes underneath the near sleeve. Each panel shortens
// towards its vanishing edge while the central folds follow the shoulder.
export function turnCoat(p,draw,facing,right=false) {
  const mantle=draw===collar;
  const span=mantle?167:129;
  const angle=Math.PI*facing;
  const dir=right?-1:1;
  const seam=-dir*span*Math.cos(angle);
  const shell=mantle?'M-162 103Q-142 8 -48 -29Q-6 -48 39 -33Q146 -8 160 88Q103 68 47 110Q-13 135 -76 107Q-114 78 -162 103Z':
    'M-102 314L-95 172 -119 77Q-114 -23 0 -33Q120 -17 118 61L85 164 109 314Z';
  p.save();p.clip(new Path2D(shell));
  const cloth=tailor(p,1443);
  cloth.cut(shell,ramp(p,-130,25,114,81,wax),()=>{
    cloth.texture(-163,-43,330,355,5550,wear);
    if(!mantle) {
      cloth.ink('M-124 172Q-10 205 120 164','#18151d',29);
      cloth.ink('M-102 162Q-10 190 109 152','#875235',2);
    }
  });
  for(const back of [true,false]){
    const side=back?dir:-dir;
    const width=span-side*seam;
    if(width<.1)continue;
    p.save();
    p.beginPath();p.rect(seam-side,-65,side*(width+3),440);p.clip();
    p.translate(side*(2*span-width)*.295,0);
    p.scale(.68+.32*width/(span*2),1);
    draw(p,back);
    p.restore();
  }
  p.restore();
  if(!mantle||facing<=0||facing>=1)return;
  const depth=Math.sin(angle);
  p.save();p.translate(seam*.71,12);p.scale(depth*1.12,depth*.53+.47);
  const {cut,sheen,texture,ink,paint}=tailor(p,1928);
  const flap='M-75 84Q-65 28 -32 -3Q-10 -18 22 -15Q55 -8 72 79Q41 66 8 83L-29 99Q-46 82 -75 84Z';
  cut(flap,sheen(-68,60,55,42,wax),()=>{
    paint('M-69 78Q-51 31 -17 13L-50 69Z','#58412f');
    paint('M-15 83Q27 45 17 -26L49 30 55 78 24 79Z','#43281f');
    ink('M-62 77Q-44 12 -3 -10','#8d7967',2);
    ink('M-69 82Q-41 76 -29 94Q36 57 67 73','#cb8b4a',2);
    texture(-76,-18,156,120,1450,wear);
  });
  p.restore();
}
