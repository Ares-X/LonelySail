import { TAU, bearingDeg, clamp, mulberry32, smooth } from '../core/math.js';

// The charted group lies in the warm, open water used for departure.
const DEPARTURE = { x: -275712, z: 54016 };
// The keeper's headland stands across Cloud Mirror, 2.4 km east-north-east of the
// departure quay (#732). The offshore breeze from the south shore puts the crossing
// on a reach both ways. Its berth and Moon Gate keep their old offsets from it.
const CAPE = {x:DEPARTURE.x-2180, z:DEPARTURE.z+1260};
// Centres are navigable water alongside each berth, also used for trading and pilotage.
const HARBOURS = [
  {id:'home', name:'起航港', x:DEPARTURE.x, z:DEPARTURE.z, description:'离港锚地，船具铺与沿岸饭馆在此收货。'},
  {id:'cape', name:'灯岬港', x:CAPE.x+88, z:CAPE.z-74, description:'栈桥内侧水浅。大船可在灯塔外的航标处交接。'}
].map(port=>({...port, kind:'harbour', R:8, radius:40}));

// The shallow pier is on the beach; the separate berth leaves ample room for the frigate.
const homeBayShore={x:DEPARTURE.x-1712,z:DEPARTURE.z+6320};
const homeBayBerth={id:'home-bay',kind:'sounding',symbol:'lighthouse',name:'归帆湾',
  x:homeBayShore.x-24,z:homeBayShore.z-6,R:18,radius:12,
  description:'白沙浅湾外有一处砂底泊位。沿南边木栈桥望见塔屋；入夜若见两次短闪，便知归帆湾就在眼前。'};

// The navigation chart is an equidistant cylinder at game scale. The
// simulation keeps continuous metres on deck; chart longitudes repeat.
const Globe = {
  width:76800, pole:19200,
  dx(delta){return delta-this.width*Math.floor(delta/this.width+.5);},
  xNear(x,reference){return reference+this.dx(x-reference);},
  latitude(z){return clamp((z-DEPARTURE.z)/this.pole,-1,1);}
};
function chartedSea(id,name,dx,dz,inner,radius,aspect,angle,phase,description,sailing){
  return {id,name,kind:'sea',x:DEPARTURE.x+dx,z:DEPARTURE.z+dz,inner,R:radius,aspect,angle,phase,
    cos:Math.cos(angle),sin:Math.sin(angle),description,sailing};
}
// Each shoal, front or gyre has its own extent across and along the current.
// The two harmonics below describe the same boundary on the chart and on the water.
const SeaRegions = {
  places:[
    // The home sea (#732): the departure quay, the cape across the bay, Moon Gate, the
    // Needles and Wind-Pine Isle lie inside; the temple waits in the fog past the north rim.
    chartedSea('cloud-mirror','云镜海',-800,1800,970,2550,.70,2.4,.58,'风停时，云影仿佛沉到了水底。背风的海湾平静如镜，起风后，水面才泛起细纹。',
      {hour:8.15,course:270,orbit:23,distance:16,pitch:.115,frameX:-.23,speed:1.6}),
    chartedSea('rose-swell','回帆海盆',-17600,-3500,2450,8100,.64,.32,1.43,'外洋的长涌穿过宽阔海盆。傍晚面向西边，浪峰接到金光，波谷仍是紫蓝色。',
      {dx:2200,dz:600,hour:17.74,course:255,orbit:4,distance:16,pitch:.12,frameX:.27,speed:2.7}),
    chartedSea('star-tide','星潮海',-9700,6800,1900,4700,.78,-.39,2.26,'晴夜可见银河倒影。鳐群翻身，或船尾划开海水时，深处便泛起幽蓝微光。',
      {hour:.80,course:76,orbit:50,distance:11,pitch:.15,frameX:.15,speed:3.4}),
    chartedSea('flying-fish','长屿水道',7000,1500,1800,5200,.56,.40,-.76,'赤道暖流沿岛链流过，透亮的青蓝水上有贴浪滑翔的飞鱼，落点留下串串水圈。',
      {dx:1400,dz:900,hour:14.40,course:92,orbit:35,distance:13,pitch:.13,frameX:.18,speed:3.0}),
    chartedSea('lantern-gyre','南回海盆',15200,-7300,1600,4700,.78,-.55,1.83,'暖涡聚起透明水母，入夜能看清伞盖里的微光，有时鲸会在磷光间跃出。',
      {hour:23.40,course:85,orbit:42,distance:13,pitch:.12,frameX:.24,speed:2.3}),
    chartedSea('squall-passage','风暴海峡',-26000,10000,2800,6950,.57,-.32,2.89,'这里很少有平静的日子。西风将雨幕推过岬角；即使出了海峡，外洋的长涌仍会追上一程。',
      {hour:14.20,course:322,orbit:3,distance:14,pitch:.23,frameX:.19,speed:2.7}),
    chartedSea('verdant-atoll','浮翠环礁',20000,4900,1150,3350,.74,.64,-1.6,'暖流汇入岛环，藻毯聚在翠水表面，红树林露出水根。林岛之间留有可航的深湾。',
      {hour:15.60,course:35,orbit:18,distance:14,pitch:.14,frameX:.24,speed:2.1}),
    chartedSea('polar-drift','北冕外海',29200,14000,2150,6300,.50,.14,.72,'浮冰在长夜里缓缓漂移。沿水道向西北是双脊冰川，晴朗的夜晚，极光会照亮浪间的冰影。',
      {hour:9.60,course:316,orbit:27,distance:15,pitch:.13,frameX:.20,speed:2.1})
  ],
  weights:new Float32Array(8), bounds:new Float32Array(32), shapes:new Float32Array(32),
  edge(a,theta){return 1+.12*Math.sin(2*theta+a.phase)+.07*Math.sin(3*theta-a.phase);},
  metric(a,x,z){
    const dx=Globe.dx(x-a.x), dz=z-a.z;
    const along=a.cos*dx+a.sin*dz, across=(-a.sin*dx+a.cos*dz)/a.aspect;
    return Math.hypot(along,across)/this.edge(a,Math.atan2(across,along));
  },
  rim(a,theta){
    const radius=a.R*this.edge(a,theta), along=radius*Math.cos(theta), across=radius*a.aspect*Math.sin(theta);
    return {x:a.x+along*a.cos-across*a.sin,z:a.z+along*a.sin+across*a.cos};
  },
  at(x,z){
    let nearest=null,ratio=1;
    for(const a of this.places){
      const r=this.metric(a,x,z)/a.R;
      if(r<ratio){nearest=a;ratio=r;}
    }
    return nearest;
  },
  sample(x,z,weights=this.weights){
    for(const [i,a] of this.places.entries()){
      const m=this.metric(a,x,z);
      weights[i]=1-smooth(a.inner*a.inner,a.R*a.R,m*m);
    }
    return weights;
  },
  relativeBounds(originX,originZ){
    for(const [i,a] of this.places.entries()){
      this.bounds[i*4]=Globe.dx(a.x-originX);this.bounds[i*4+1]=a.z-originZ;
    }
  }
};
for(const [i,a] of SeaRegions.places.entries()){
  SeaRegions.bounds.set([0,0,a.inner*a.inner,a.R*a.R],i*4);
  SeaRegions.shapes.set([a.cos,a.sin,1/a.aspect,a.phase],i*4);
}
const nearSeaWeights=SeaRegions.weights.subarray(0,4), distantSeaWeights=SeaRegions.weights.subarray(4);
const nearSeaBounds=SeaRegions.bounds.subarray(0,16), distantSeaBounds=SeaRegions.bounds.subarray(16);
const turtleHabitat={x:DEPARTURE.x+20275,z:DEPARTURE.z+5100};
const inkSeaMark={
  x:DEPARTURE.x-23900,z:DEPARTURE.z+4900,name:'弦月列岛北槽',radius:90,
  description:'弦月列岛北侧的深水槽。俯看船边，波谷呈墨蓝；迎向天际，薄浪脊仍映着云和月光。',
  along:2100,across:820
};
const coastalBedrock={
  shale:[.235,.245,.215], sandstone:[.37,.298,.204],
  'west-fells':[.34,.235,.14], 'red-coast':[.342,.174,.095],
  'north-reach':[.35,.354,.327], 'east-cape':[.217,.258,.233],
  'basalt-chain':[.158,.166,.165], 'wind-chain':[.34,.302,.213],
};
function chartedIsland(kind, name, description, dx, dz, type, R, H, seed, terrainSeeds) {
  const r = mulberry32(seed);
  return {
    id: 'charted-' + kind, kind, name, description, type, R, H,
    silt: ['dagon','rlyeh','dagon-tablet','devil-reef'].includes(kind),
    bedrock: kind==='lighthouse'?coastalBedrock.sandstone:null,
    x: DEPARTURE.x + dx, z: DEPARTURE.z + dz,
    a: [0.18, 0.12, 0.075, 0.035], p: Array.from({ length: 4 }, () => r() * TAU),
    s: terrainSeeds || Array.from({ length: 4 }, () => r() * TAU),
    warm: kind === 'pines' || kind === 'needles' ? 0.22 : 0.76,
    light: null,
  };
}
// Parts overlap at headlands and polar capes. Each part has the same actual
// coastline in the chart, the terrain mesh, the keel survey and the breakers.
function buildWorldLand() {
  const parts=[];
  function group(id,name,description,kind,rows) {
    rows.forEach(([x,z,r,h,type,seed,amp],index)=>{
      const I=chartedIsland(id+'-'+index,name,description,x,z,type,r,h,seed);
      I.landGroup=id; I.labelLand=index===0;
      if(coastalBedrock[id]) I.bedrock=coastalBedrock[id];
      if(amp) I.a=amp;
      I.iceCap=kind==='ice'; I.grove=kind==='grove';
      I.warm=I.iceCap?.04:I.grove?.98:clamp(.83-.65*Math.abs(z)/Globe.pole,.12,.85);
      parts.push(I);
    });
  }
  group('west-fells','沉铜大陆','铜色断崖自西向东分岔，海船沿岬底的深水折向南湾。','continent',[
    [-32600,-8300,5100,540,1,8121,[.31,.16,.095,.045]],[-35400,-10700,3700,395,0,8127],
    [-29100,-6480,3150,390,1,8131],[-27400,-7100,1600,210,1,8136],[-36400,-6850,1700,141,0,8139]]);
  group('north-reach','白脊大陆','花岗岩山脊向北伸进极岸，西岸由海峡割开。','continent',[
    [-13200,12400,3890,675,0,9112,[.34,.14,.065,.048]],[-15900,13900,3410,475,1,9122],
    [-11200,15150,3960,590,0,9129],[-17360,11800,1350,260,1,9132]]);
  group('red-coast','赤湾大陆','红褐色的岩岸围出一处背风的长湾，南面通往极地航道。','continent',[
    [4700,-12700,4420,490,1,7130,[.33,.17,.09,.045]],[8500,-12600,3300,390,0,7132],
    [10900,-14350,2660,305,1,7138],[360,-12200,1590,150,1,7142]]);
  group('east-cape','千岬大陆','深湾和背风列岛从东端一直延至零经航道。','continent',[
    [33800,2850,4030,590,0,6550,[.30,.13,.09,.05]],[36000,400,3420,420,1,6558],
    [37700,-1850,2710,253,0,6561],[-37100,-2470,1700,160,1,6564]]);
  group('basalt-chain','弦月列岛','一列火山残岛向北弯曲，各岛之间留有深水槽。','islands',[
    [-25700,2100,740,187,0,5212],[-24600,2900,490,140,3,5217],[-23700,3660,345,67,1,5221],
    [-22350,4100,410,84,3,5224],[-21200,4380,260,53,1,5228]]);
  group('wind-chain','听风群岛','分散的小山岛在东南信风带围出一条宽水道。','islands',[
    [23400,-11800,790,163,0,3913],[24800,-11100,470,90,1,3915],[26500,-9890,325,66,2,3919],
    [27220,-9330,225,58,3,3922]]);
  group('verdant-grove','浮翠林岛','树岛从浅礁上升起，林根下的海湾有东南深水口。','grove',[
    [19595,5320,173,30,1,7242,[.25,.14,.10,.055]],[19870,5530,125,22,1,7247],
    [20122,5450,99,19,2,7251],[20315,5240,88,16,1,7257],[19380,5110,107,17,1,7260],
    [19312,4930,61,12,2,7264]]);
  const outlet=chartedIsland('twin-ridge-glacier','双脊冰川',
    '北冕冰原的两道冰流在这里汇合，冰舌尽头是一道临海的蓝冰断崖。',29950,15920,1,1200,345,43671);
  Object.assign(outlet,{iceCap:true,glacier:true,warm:.035,landGroup:'twin-ridge-glacier',labelLand:true,
    a:[.365,.042,.034,.021],p:[-Math.PI*.5,.48,2.25,4.1]});
  parts.push(outlet);
  for(const side of [-1,1]){
    const rows=[];
    for(let i=0;i<16;i++){
      const x=(i-8)*Globe.width/16, polarBay=side===1 && Math.abs(x-29200)<6400;
      const z=side*(Globe.pole+1530+410*Math.sin(i*1.71+side));
      const r=polarBay?4220:4750+410*Math.sin(i*1.37);
      rows.push([x,z,r,180+105*(1+Math.sin(i*2.58+side)),i%3===0?0:1,13102+i+(side+1)*119,
        [.115,.076,.040,.023]]);
    }
    group(side>0?'north-ice':'south-ice',side>0?'北冕冰原':'南冠极陆',
      '厚实的极地冰架横在海尽头，冰岬间能避风，没法再往里开。','ice',rows);
  }
  return parts;
}

const chartedLandmarks=[
    chartedIsland('lighthouse', '鸬鹚灯岬', '红白灯塔立在层叠的岬角上，入夜可循闪光辨向。', CAPE.x-DEPARTURE.x, CAPE.z-DEPARTURE.z, 1, 70, 24, 16),
    chartedIsland('arch', '月门岩', '海风在浅色岩台上凿出一扇石门，近岸可透过拱洞望海。', CAPE.x-DEPARTURE.x+528, CAPE.z-DEPARTURE.z+372, 2, 63, 4.8, 31),
    chartedIsland('needles', '三针礁', '同一片暗礁上，最高的玄武岩柱夹在一座断台与一道薄刃之间。', -570, 36, 3, 87, 70, 59, [2.734, 0.397, 3.814, 4.1]),
    chartedIsland('pines', '风剪松岛', '岛上的松树常年朝背风处倾斜。低岸露出灰白沙滩，林间有一块适合生火的空地。', 480, -300, 0, 85, 30, 74),
    chartedIsland('rlyeh', '拉莱耶断城', '晴时海面只有低礁，浓雾压来时，礁石后隐约露出高过桅杆的灰影。远航归来的水手说，雨幕合拢前，那灰影曾缓缓低头。', -1190, -785, 2, 120, 9, 519),
    chartedIsland('dagon', '达贡碑礁', '旧海图将这里记作碑礁。渔民很少在附近过夜。暴雨中，礁外偶有弯曲的背脊露出，其间透得过远方的天光。', 860, -1030, 2, 55, 4, 721),
    chartedIsland('dagon-tablet', '深渊独石', '漆黑的独石立在海中。斜光擦过潮痕，露出一头鲸；靠近才看清，鲸旁的手指之间连着蹼。', 3800, -3300, 2, 34, 2.4, 731),
    chartedIsland('devil-reef', '魔鬼礁', '老水手入夜绕开这道黑礁。月下有几道水痕横穿波列，一前一后向礁外游去。', -4200, -2000, 2, 28, 3.0, 733),
  ];
const chartedWorldLand=buildWorldLand();

const elderBanks = chartedLandmarks.filter(i=>i.kind==='dagon' || i.kind==='rlyeh').map(island=>{
  const sleeper=island.kind==='rlyeh', yaw=sleeper?.64:2.36;
  return { sleeper, yaw, cos:Math.cos(yaw), sin:Math.sin(yaw), scale:sleeper?270:200,
    phase:sleeper?8:39, x:island.x+(sleeper?-155:110), z:island.z+(sleeper?-190:-162) };
});
const sleeperBank=elderBanks.find(site=>site.sleeper);

const tabletSite=chartedLandmarks.find(i=>i.kind==='dagon-tablet');
const devilReef=chartedLandmarks.find(i=>i.kind==='devil-reef');
const pineIsland=chartedLandmarks.find(site=>site.kind==='pines');

const moonGateIsland=chartedLandmarks.find(site=>site.kind==='arch');
const moonGateSight = {angle:.49, u:14, v:-40};

const pineLandingWater={x:-275107.4,z:53682.6};

// A submerged chart mark has no shoreline or collision surface. It lies in the
// first water north of the cape that its beam no longer reaches (#732).
const templeSite = {
  kind: 'temple', id: 'sunken-temple', name: '沉没神殿',
  description: '灯岬的灯照到这里就尽了。旧神殿埋入泥沙，海床只留一道斜裂。潜望时看向断层深处，大雨过境时，裂口的微光有时会被截断。',
  x: CAPE.x + 250, z: CAPE.z + 2480, R: 65,
};

// Range and true bearing from one point to another, taking the short way round the world.
function chartLeg(x,z,toX,toZ) {
  const dx=Globe.dx(toX-x), dz=toZ-z;
  return {x:x+dx,z:toZ,range:Math.hypot(dx,dz),bearing:bearingDeg(Math.atan2(-dx,dz))};
}
// The harbour whose berth holds this point, if any.
const harbourNear=(x,z)=>HARBOURS.find(p=>chartLeg(x,z,p.x,p.z).range<=p.radius) || null;

export {
  DEPARTURE, Globe, HARBOURS, SeaRegions, chartedIsland, chartedLandmarks, chartLeg, chartedWorldLand, harbourNear,
  coastalBedrock, devilReef, distantSeaBounds, distantSeaWeights, elderBanks, homeBayBerth,
  homeBayShore, inkSeaMark, moonGateIsland, moonGateSight, nearSeaBounds, nearSeaWeights,
  pineIsland, pineLandingWater, sleeperBank, tabletSite, turtleHabitat, templeSite
};
