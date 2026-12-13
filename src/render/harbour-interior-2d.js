// Read-only compositor for the one diagnostic harbour walk. The native game canvas stays
// the input surface and still renders. No extra input, frame loop, camera or save state.
const W=960,H=540, sceneKey='rain-watchroom', active=new WeakMap();
const approvedSources=[
  'f61c60e4dc6e48c5967648944acb6828aa5a97788ccc15da5ada11c643a97714',
  '49caeaeba397f2124f51cf152e0c432bb926b39755cc38693dd3152c355279bd',
];
// This is a registration of authored screen-space anchors, not the physical room layout.
const door={"sill":[717,400],"cap":[[575,82],[787,59],[787,398],[575,393]],"wood":[0.639,0.314,0.017,0.209],"jamb":[[785,57],[833,52],[831,420],[809,438],[783,430],[783,391]],"closedPanel":[[588,82],[787,59],[787,398],[588,394]],"openPanel":[[602,74],[664,113],[660,353],[605,386]],"openLeaf":[[598,69],[663,109],[665,185],[670,198],[669,267],[663,273],[663,354],[603,390],[594,382],[596,74]],"sillLip":[[573,393],[621,393],[786,397],[786,412],[573,410]]};
const plates={"pier":{"lamps":[[509,143],[771,245],[219,126]],"water":[[0,234],[306,240],[334,279],[320,306],[274,335],[205,369],[143,370],[50,368],[0,347]],"rain":[[0,0],[454,0],[395,75],[362,172],[339,280],[283,361],[194,415],[277,465],[606,474],[857,496],[960,485],[960,540],[0,540]],"foreground":[{"depth":504,"outline":[[25,454],[38,419],[52,396],[70,383],[100,375],[142,373],[167,381],[175,393],[180,405],[174,423],[167,429],[171,442],[187,452],[196,480],[230,490],[239,518],[235,540],[5,540],[0,504]]},{"depth":423,"outline":[[336,275],[365,268],[410,270],[424,293],[427,315],[462,319],[464,400],[440,409],[378,401],[327,395],[323,345],[328,315]]}],"heroLight":[509,454,235,0.025]},"room":{"lamps":[[721,227],[211,143]],"windows":[[[134,54],[252,83],[253,365],[134,390]],[[866,25],[955,15],[955,240],[874,237]]],"foreground":[{"depth":485,"outline":[[0,34],[55,38],[133,75],[138,415],[123,438],[95,455],[49,476],[0,488]]},{"depth":428,"outline":[[629,334],[700,330],[718,338],[714,355],[728,418],[705,422],[696,400],[677,398],[663,422],[623,422],[628,395],[628,357]]}],"heroLight":[721,460,240,0.135],"sillLip":[[134,403],[259,378],[275,385],[242,400],[137,425]]}};
const clamp=(x,min,max)=>Math.max(min,Math.min(max,x)),m=(a,b,f)=>a+(b-a)*f,px=Math.round;
function surface(doc,w,h){const q=doc.createElement("canvas");q.width=w;q.height=h;return q}
function path(ctx,p){ctx.beginPath();ctx.moveTo(...p[0]);for(let i=1;i<p.length;i++)ctx.lineTo(...p[i]);ctx.closePath()}
function poly(ctx,p,f){path(ctx,p);ctx.fillStyle=f;ctx.fill()}
function box(ctx,x,y,w,h,f){ctx.fillStyle=f;ctx.fillRect(px(x),px(y),px(w),px(h))}
function line(ctx,p,f,w=1){ctx.beginPath();ctx.moveTo(...p[0]);for(let i=1;i<p.length;i++)ctx.lineTo(...p[i]);ctx.strokeStyle=f;ctx.lineWidth=w;ctx.stroke()}
function rng(s){return()=>{s=(Math.imul(1664525,s)+1013904223)>>>0;return s/4294967296}}
function ellipse(ctx,x,y,a,b,f){ctx.beginPath();ctx.ellipse(px(x),px(y),a,b,0,0,Math.PI*2);ctx.fillStyle=f;ctx.fill()}

function size(image) {return [image.naturalWidth??image.width,image.naturalHeight??image.height];}
function compatible(media) {
  // The caller verifies the original source digests before decoding. A different painting
  // needs its own registration, not a fallback to these doorway and sill coordinates.
  return media && approvedSources.every((sha,i)=>media.sourceSha256?.[i]===sha) &&
    media.pier && media.room && size(media.pier).join('x')==='1681x936' && size(media.room).join('x')==='1672x941';
}

// Both authored cameras read the same local metre coordinate. The yard faces the door;
// the interior's camera looks back towards it, so +Z moves right and forward in that shot.
function project({x,z},inside) {
  if(!inside){
    const width=122+55*clamp(-z/3.32,0,1);
    return [717+width*x,400-21.14*z];
  }
  const depth=clamp(z,0,3.8), centre=208+216*depth-17.5*depth*depth;
  const span=x>=0?915-centre:centre-35;
  return [centre+186*x/(1+186*Math.abs(x)/span),423+17*z-4*x];
}
function mask(doc,image,pts) {
  const x=Math.floor(Math.min(...pts.map(p=>p[0]))), y=Math.floor(Math.min(...pts.map(p=>p[1])));
  const w=Math.ceil(Math.max(...pts.map(p=>p[0])))-x+1, h=Math.ceil(Math.max(...pts.map(p=>p[1])))-y+1;
  const layer=surface(doc,w,h), a=layer.getContext('2d');a.imageSmoothingEnabled=false;
  a.translate(-x,-y);path(a,pts);a.clip();a.drawImage(image,0,0,W,H);
  return {layer,x,y};
}
function pane(doc,image,exterior) {
  const p=exterior?plates.pier:plates.room;
  const stamps=p.foreground.map(f=>({...mask(doc,image,f.outline),depth:f.depth}));
  if (exterior) {
    stamps.push({...mask(doc,image,door.jamb),depth:416});
    stamps.push({...mask(doc,image,door.sillLip),depth:412});
  } else stamps.push({...mask(doc,image,p.sillLip),depth:426});
  return {image,lamps:p.lamps,light:p.heroLight,stamps:stamps.sort((a,b)=>a.depth-b.depth)};
}
function doorArt(doc,image) {
  const [bw,bh]=size(image), [u,v,q,s]=door.wood, w=214,h=314,r=rng(375), closed=surface(doc,w,h), a=closed.getContext('2d');
  a.imageSmoothingEnabled=false;box(a,0,0,w,h,'#241d19');
  for(let i=0;i<10;i++){
    const x=px(i*w/10),n=w/10+1;
    a.drawImage(image,px((u+(r()-.5)*.009)*bw),px((v+(r()-.5)*.039)*bh),px(q*bw),px(s*bh),x,0,n,h);
    box(a,x,0,1,h,'#201e20');box(a,x+1,0,1,h,'#8e5b36');
    a.globalAlpha=i%3===0?.19:.10;box(a,x+2,0,n-2,h,'#181c20');a.globalAlpha=1;
  }
  for(const y of [75,247]){
    a.drawImage(image,px(.600*bw),px(.104*bh),px(.22*bw),px(.033*bh),0,y,w,23);
    box(a,0,y,w,1,'#ab6a39');box(a,0,y+21,w,2,'#262121');
    for(const x of [10,48,99,159,199]){box(a,x,y+7,5,4,'#221f20');box(a,x,y+7,2,1,'#a18d7a');}
  }
  for(let i=0;i<185;i++){
    const x=px(r()*w),y=px(r()*h);a.globalAlpha=.20+r()*.26;box(a,x,y,1,1+r()*6,i%4?'#371f17':'#d89a60');
  }
  a.globalAlpha=1;box(a,181,150,9,23,'#302725');box(a,185,154,7,12,'#a76d3b');box(a,186,155,3,9,'#543d2c');
  // A small rim-masked cutout from the original shadow opens up the recess while the
  // approved photograph's pre-painted open leaf is hidden. There is only one visible leaf.
  const x=596,y=70,rw=76,rh=322, recess=surface(doc,rw,rh), b=recess.getContext('2d');
  b.imageSmoothingEnabled=false;b.translate(-x,-y);path(b,door.openLeaf);b.clip();
  b.drawImage(image,.701*bw,.172*bh,.027*bw,.438*bh,x,y,rw,rh-23);
  b.fillStyle='#1619198b';b.fillRect(x,y,rw,rh-24);
  b.drawImage(image,.710*bw,.663*bh,.058*bw,.057*bh,x,y+rh-29,rw,29);
  return {closed,recess,x,y};
}
function drawDoor(c,art,amount) {
  if(amount>=1)return; // End pose is already a registered part of the approved art.
  c.drawImage(art.recess,art.x,art.y);
  const t=amount*amount*(3-2*amount), q=door.closedPanel.map(([x,y],i)=>[m(x,door.openPanel[i][0],t),m(y,door.openPanel[i][1],t)]);
  const [a,b,e,f]=q, mix=(u,p,r)=>[m(p[0],r[0],u),m(p[1],r[1],u)], w=214/12;
  c.save();path(c,door.cap);c.clip();
  for(let i=0;i<12;i++){
    const lt=mix(i/12,a,b),rt=mix((i+1)/12,a,b),lb=mix(i/12,f,e),rb=mix((i+1)/12,f,e);
    c.save();path(c,[lt,[rt[0]+.28,rt[1]],[rb[0]+.28,rb[1]],lb]);c.clip();
    c.transform((rt[0]-lt[0])/w,(rt[1]-lt[1])/w,(lb[0]-lt[0])/314,(lb[1]-lt[1])/314,...lt);
    c.drawImage(art.closed,i*w,0,w+.4,314,0,0,w+.4,314);c.restore();
  }
  line(c,[b,e],'#271c1b',1.4);c.restore();
}

function gait(frame,stride=1){
 const theta=frame?((frame-1)/8)*Math.PI*2:0, sw=frame?Math.sin(theta):0, lift=frame?Math.cos(theta):0;
 return {sw,lift,stepA:px(stride*13*sw),stepB:px(stride*-13*sw),upA:frame?Math.max(0,px(stride*5*lift)):0,upB:frame?Math.max(0,-px(stride*5*lift)):0,j:frame?px(stride*Math.abs(sw)*2):0};
}
const deepOil={"#59676b":"#34484b","#75817b":"#485854","#536064":"#293b3f","#485b62":"#304547",
  "#526064":"#3a4a4b","#394b55":"#2a3d45","#687679":"#465d62","#586567":"#3f5a60",
  "#82938e":"#587277","#476371":"#354d5a","#718385":"#4a6067","#a68c62":"#645c49",
  "#a6ac9b":"#6e8179","#bdad80":"#8d836d","#a78864":"#7e6955","#b88d67":"#987b61",
  "#a58f66":"#807159","#6e694d":"#4d4c3c","#7a8274":"#55635b",
  "#536e73":"#344b52","#83958d":"#536c6d","#6c7e7d":"#4d666b","#768986":"#506565",
  "#c49b72":"#9b8168","#deae7c":"#a98a6e","#e0b37c":"#b39774","#ecb980":"#c19972",
  "#819291":"#526a69","#9f8b64":"#76664d","#493c31":"#3a3730"};
const fireEdge={"#59676b":"#444940","#75817b":"#646253","#536064":"#394139","#485b62":"#3c4840",
  "#526064":"#4e4a40","#394b55":"#344448","#687679":"#58635a","#586567":"#685e4b",
  "#82938e":"#8a7d64","#476371":"#4f5b5b","#718385":"#6f7768","#a68c62":"#917852",
  "#a6ac9b":"#a18e72","#bdad80":"#ae926b","#a78864":"#9d8060","#b88d67":"#bc865b",
  "#a58f66":"#aa8b60","#6e694d":"#6b5b42","#7a8274":"#786e56",
  "#536e73":"#505953","#83958d":"#8f7e63","#6c7e7d":"#686b60","#768986":"#777462",
  "#c49b72":"#c19467","#deae7c":"#d3a672","#e0b37c":"#d9a971","#ecb980":"#e3b378",
  "#819291":"#8a7f67","#9f8b64":"#9e865f"};
function paintHero(doc,frame,warm,stride){
 const dst=surface(doc,62,110), a=dst.getContext("2d"), tint=warm?fireEdge:deepOil;a.imageSmoothingEnabled=false;
 const color=f=>tint[f]??f;
 const q=(p,f)=>poly(a,p,color(f)), r=(x,y,w,h,f)=>box(a,x,y,w,h,color(f)), l=(p,f,w)=>line(a,p,color(f),w);
 const {sw,lift,stepA,stepB,upA,upB,j}=gait(frame,stride);
 // One hand-made 62 × 110 sprite atlas; every frame has the same fixed floor anchor.
 let a0=29+stepB,b0=33+stepA;
 q([[26,70-j],[41,75-j],[31+stepB*.55,93-upB],[a0+5,104-upB],[a0-4,105-upB],[27+stepB*.56,91-upB],[23,81-j]],"#203442");
 q([[a0-4,101-upB],[a0+5,101-upB],[a0+12,106-upB],[a0+11,108-upB],[a0-6,108-upB]],"#121f2b");
 r(a0-3,102-upB,7,1,"#526064");r(a0-4,108-upB,15,1,"#342b29");
 q([[22,71-j],[33,74-j],[33+stepA*.39,91-upA],[b0+4,102-upA],[b0-5,104-upA],[28+stepA*.57,94-upA],[24+stepA*.28,86-j]],"#394b55");
 l([[27,79-j],[30+stepA*.5,93-upA],[b0-2,100-upA]],"#687679",1);
 q([[b0-5,101-upA],[b0+5,100-upA],[b0+12,106-upA],[b0+14,107-upA],[b0+11,110-upA],[b0-7,110-upA]],"#182733");
 r(b0-5,104-upA,7,2,"#3b4e57");r(b0+2,107-upA,9,1,"#586567");
 a.save();a.translate(0,j);
 // Narrow, human-proportioned head above a high storm collar.
 q([[30,22],[38,24],[39,33],[35,37],[29,36],[26,31]],"#76604d");
 q([[34,24],[39,25],[38,29],[35,31],[32,30]],"#aa8266");
 a.save();a.translate(11.5,1);a.scale(.67,.69);
 q([[19,22],[23,15],[33,13],[43,17],[46,23],[45,28],[42,34],[34,38],[25,35],[20,31]],"#272c31");
 q([[28,19],[34,17],[41,18],[44,23],[46,25],[43,27],[44,30],[42,32],[42,35],[37,37],[32,34],[30,29],[27,28]],"#c49b72");
 q([[30,17],[40,17],[44,22],[43,24],[38,23],[36,24],[31,22],[28,24]],"#deae7c");
 q([[32,29],[33,32],[38,33],[43,30],[42,35],[38,37],[32,34]],"#885f4d");
 q([[24,19],[29,20],[30,27],[33,29],[32,33],[29,34],[26,30],[25,27],[22,27]],"#4d4038");
 r(38,23,3,1,"#282829");r(41,24,1,1,"#dbc99d");r(45,25,2,1,"#d1aa78");r(34,27,2,3,"#b78566");
 q([[16,19],[18,12],[22,10],[24,6],[30,4],[39,6],[45,11],[46,15],[50,17],[52,19],[46,22],[25,20],[20,22],[15,21]],"#263949");
 q([[18,17],[23,13],[23,8],[29,5],[37,6],[42,10],[44,14],[37,13],[29,14],[24,17]],"#476371");
 l([[17,20],[22,19],[32,18],[43,20],[49,18]],"#82938e",1);
 r(27,8,3,1,"#718385");r(31,7,7,1,"#576e78");r(24,13,5,1,"#536d74");
 r(39,29,2,1,"#e0b37c");r(31,25,2,2,"#a4775d");r(38,32,2,2,"#996a52");r(43,25,1,1,"#ecb980");
 a.restore();
 q([[24,35],[33,32],[40,34],[46,39],[45,51],[42,62],[42,72],[45,87],[36,86],[30,83],[20,86],[14,80],[18,68],[16,59],[14,49],[17,41]],"#293943");
 q([[18,40],[25,36],[34,36],[39,39],[43,42],[42,51],[39,62],[38,74],[42,85],[34,85],[29,81],[25,84],[16,82],[19,75],[22,65],[20,54],[17,49]],"#59676b");
 q([[22,40],[29,37],[39,41],[37,46],[29,46],[24,48],[21,54],[18,51],[18,46]],"#75817b");
 q([[31,42],[43,41],[41,54],[37,58],[37,68],[41,82],[34,85],[32,76],[32,68],[29,61],[32,55]],"#536064");
 q([[21,65],[25,62],[31,66],[29,72],[24,82],[17,82],[20,74]],"#485b62");
 a.save();
 path(a,[[18,41],[25,36],[36,37],[42,41],[41,52],[38,62],[39,74],[41,83],[34,83],[29,81],[20,84],[17,82],[19,72],[21,65],[18,52]]);
 a.clip();
 const stipple=rng(4525);
 for(let i=0;i<168;i++){
  const x=17+stipple()*26,y=37+stipple()*49,k=i%6;
  a.globalAlpha=(k===0?.44:.30)*(.65+stipple()*.35);
  r(x,y,1+(i%7===0),1+(i%19===0),["#a6ac9b","#263844","#748985","#393f45","#bdad80","#284453"][k]);
 }
 a.restore();
 l([[20,46],[21,54],[25,62],[25,71],[24,79]],"#819291",1);
 l([[15,77],[21,82],[27,81],[30,84],[37,85]],"#303d42",1);
 q([[25,32],[29,31],[33,32],[37,35],[43,36],[42,39],[36,43],[31,41],[27,43],[23,41],[22,36]],"#a68c62");
 q([[21,38],[24,39],[29,40],[32,38],[36,41],[32,45],[29,43],[25,44],[22,42]],"#5b5f53");
 const a1=px(sw*7), s1=px(lift*2);
 q([[19,42],[25,44],[25,50],[21-a1*.42,58],[20-a1,68-s1],[15-a1,71-s1],[12-a1,68-s1],[14-a1*.65,58],[15,48]],"#3a4c57");
 l([[17,46],[16-a1*.43,57],[16-a1,65-s1]],"#6c7e7d",1);
 q([[13-a1,66-s1],[19-a1,65-s1],[21-a1,69-s1],[19-a1,74-s1],[13-a1,74-s1],[11-a1,71-s1]],"#a78864");
 const a2=px(-sw*6);
 q([[38,40],[45,43],[46,49],[46+a2*.45,57],[45+a2,66+s1],[40+a2,69+s1],[37+a2,61],[39,57],[36,48]],"#536e73");
 l([[42,44],[44,52],[42+a2,64+s1]],"#83958d");
 q([[40+a2,65+s1],[46+a2,64+s1],[47+a2,69+s1],[45+a2,73+s1],[40+a2,73+s1],[39+a2,71+s1]],"#b88d67");
 l([[32,45],[29,54],[27,63],[29,72],[32,81]],"#354751",1);
 l([[16,46],[22,48],[28,55],[32,60],[38,62]],"#483c31",3);
 l([[17,45],[22,47],[29,54],[33,59],[38,61]],"#877454",1);
 q([[20,59],[28,61],[31,68],[26,78],[19,81],[10,78],[7,73],[10,64]],"#333c3b");
 q([[11,64],[18,60],[25,62],[28,67],[23,71],[9,71]],"#6e694d");
 q([[11,72],[23,71],[26,69],[25,76],[19,79],[11,77]],"#484c41");
 r(17,70,4,3,"#b29968");r(18,71,2,2,"#524b3d");
 l([[9,69],[11,72],[18,74],[23,73]],"#72705c",1);
 r(12,74,2,1,"#888063");r(22,75,1,2,"#2c3b38");r(14,77,3,1,"#827961");
 for(const [x,y,w,f] of [[24,58,3,"#768986"],[33,47,3,"#a58f66"],[34,53,2,"#9f8b64"],[34,60,2,"#917f5c"],[33,68,2,"#80775f"],[17,81,5,"#7a8274"],[37,84,4,"#7b7e70"],[27,77,3,"#425962"],[16,61,2,"#7a8a81"]])r(x,y,w,1,f);
 a.restore();return dst;
}

function avatar(doc) {
  const build=warm=>Array.from({length:17},(_,i)=>paintHero(doc,i<=8?i:i-8,warm,i>8?.48:1));
  return {cold:build(false),warm:build(true)};
}
function motion(state,local,tick,seconds) {
  const {x,z,yaw,moving}=local;
  if (state.tick!==tick) {
    const prev=state.local,d=prev?Math.hypot(x-prev.x,z-prev.z):0;
    // Repeated renders/reflections at the same tick must not animate the walker twice.
    if(prev&&moving&&d>.001){state.step+=d;if(Math.abs(x-prev.x)>.003)state.face=Math.sign(x-prev.x);}
    else if(!prev || !moving&&Math.abs(Math.sin(yaw))>.24)state.face=Math.sin(yaw)<0?-1:1;
    const dt=state.seconds===null?0:clamp(seconds-state.seconds,0,.05);
    state.pace=clamp(state.pace+dt*(moving&&d>.001?7.2:-6.7),0,1);
    state.dt=dt;state.seconds=seconds;state.tick=tick;state.local={x,z};
  }
}
function drawHero(c,state,[x,y],inside,p,openness,reduced) {
  const h=inside ? px(clamp(205+(y-436)*.64,180,231)) : px(clamp(207+(y-435)*.70,184,232));
  const p0=reduced?0:state.pace, frame=p0>.13?1+Math.floor(state.step/.0875)%8:0, stride=frame&&p0<.62?.48:1;
  const i=frame&&stride<1?frame+8:frame, z=h/110, {stepA,stepB,upA,upB}=gait(frame,stride), face=state.face;
  ellipse(c,x+2,y+1,17*z,3.6*z,'#09131c62');
  for(const [s,u] of [[stepA+6,upA],[stepB+3,upB]]){
    const fx=x+face*s*z,k=1-u*.083;ellipse(c,fx,y,5.2*z*k,1.9*z*k,u?'#101a2178':'#10151cc4');
    if(!u)box(c,fx-2*z,y-1,4*z,1,'#101317');
  }
  const [lightX,lightY,range,ambient]=p.light, [gateX,gateY]=door.sill;
  const rim=clamp(1-Math.hypot(x-lightX,(y-lightY)*1.75)/range,0,1);
  const spill=!inside?openness*Math.max(0,1-Math.hypot(x-gateX,(y-gateY)*1.4)/120)*.25:0;
  const tone=clamp(ambient+rim*(face*(lightX-x)>=0?.78:.52)+spill,0,.86);
  if(state.toneTick!==state.tick) {
    state.tone=state.tone===null?tone:m(state.tone,tone,Math.min(1,state.dt*13));state.toneTick=state.tick;
  }
  c.save();c.translate(px(x),px(y));c.scale(face,1);c.transform(1,0,-p0*.021,1,0,0);
  const w=px(h*62/110);c.drawImage(state.hero.cold[i],-px(w*.5),-h,w,h);
  if(state.tone>.03){c.globalAlpha=state.tone;c.drawImage(state.hero.warm[i],-px(w*.5),-h,w,h);}
  c.restore();
}
function light(c,[x,y],t) {
  const a=.67+.18*Math.sin(t*3.16+y)+.08*Math.sin(t*6.77+x);
  for(const [w,h,k,col] of [[19,12,.055,'#e9b85c'],[10,8,.07,'#e9b85c'],[5,5,.20,'#f5c677'],[2,3,.47,'#ffd292']]){
    c.globalAlpha=a*k;box(c,x-w/2,y-h/2,w,h,col);
  }
  c.globalAlpha=1;
}
function weather(c,s,inside,t) {
  if(!inside){
    c.save();path(c,plates.pier.water);c.clip();
    for(const [x,y,n,w] of s.wave){
      const u=Math.sin(x*.023+t*(1+n));c.globalAlpha=.025+Math.max(0,u)*.13;box(c,x+u*3,y,w,1,'#829e9e');
    }
    c.restore();
  }
  for(const p of inside?plates.room.windows:[plates.pier.rain]){
    c.save();path(c,p);c.clip();
    for(const [x,y,v,n] of s.rain){
      const b=px((y+v*t)%H),a=px((x+v*t*.17)%W);c.globalAlpha=.11+n*.035;box(c,a,b,1,n+1,'#adbcc1');
      if(n>1)box(c,a-1,b-2,1,2,'#8298a2');
    }
    c.restore();
  }
}
function makeViewport(canvas,media) {
  const doc=canvas.ownerDocument, layer=surface(doc,W,H), c=layer.getContext('2d',{alpha:false});
  if(!c)return {media,layer:null};
  layer.setAttribute('aria-hidden','true');layer.setAttribute('data-harbour-interior-2d','');
  layer.style.cssText='position:fixed;inset:0;width:100%;height:100%;object-fit:contain;image-rendering:pixelated;pointer-events:none;background:#10171b';
  const r=rng(874), hero=avatar(doc), outside=pane(doc,media.pier,true), inside=pane(doc,media.room,false), gate=doorArt(doc,media.pier);
  canvas.after(layer);
  return {layer,c,media,hero,outside,inside,gate,face:1,step:0,pace:0,dt:0,seconds:null,tick:null,local:null,tone:null,toneTick:null,
    rain:Array.from({length:82},()=>[r()*W,r()*H,62+r()*84,1+Math.floor(r()*3)]),
    wave:Array.from({length:62},()=>[r()*W,148+r()*259,.1+r()*.6,1+r()*13])};
}

// Call after the existing main scene's successful present. Assets are already decoded
// by the diagnostic entry; this module does not request a single byte of content.
export function paintHarbourInterior2D(snapshot,{canvas,media,seconds,reducedMotion=false}) {
  let state=active.get(canvas);
  const on=snapshot?.mode==='2d'&&snapshot?.sceneKey===sceneKey&&compatible(media);
  if(!on){if(state){state.layer?.remove();active.delete(canvas);}return false;}
  if(!state||state.media!==media){state?.layer?.remove();state=makeViewport(canvas,media);active.set(canvas,state);}
  if(!state.layer)return false;
  const inside=snapshot.phase==='inside', p=inside?state.inside:state.outside, f=project(snapshot.walkLocal,inside), t=reducedMotion?0:seconds;
  const c=state.c;c.imageSmoothingEnabled=false;c.drawImage(p.image,0,0,W,H);
  motion(state,snapshot.walkLocal,snapshot.tick,seconds);
  for(const point of p.lamps)light(c,point,t);
  if(!inside)drawDoor(c,state.gate,clamp(snapshot.door.openness,0,1));
  if(footInFrame(f)){drawHero(c,state,f,inside,p,snapshot.door.openness,reducedMotion);for(const stamp of p.stamps)if(stamp.depth>=f[1])c.drawImage(stamp.layer,stamp.x,stamp.y);}
  if(!reducedMotion)weather(c,state,inside,t);
  return true;
}
function footInFrame([x,y]) {return x>=-50&&x<=W+50&&y>=0&&y<=H+30;}

