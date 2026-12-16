// Authored chart locations in metres: +X west, +Z north. The fixed chart datum
// is not a port or a new voyage's starting place, even where coordinates coincide.
// Keep the latitude scale and southern edge; only the navigable north extends.
const worldDatum={x:-275712,z:54016,width:76800,pole:19200,north:36000};
// Uncharted water spans all longitudes without using any of the eight sea slots.
const northernFog={south:worldDatum.z+21_200,north:worldDatum.z+22_800,fade:500};
const fogChartless=z=>z>=northernFog.south && z<=northernFog.north;

function sea(id,name,dx,dz,inner,R,aspect,angle,phase,description,sailing,climate,ecology) {
  return {id,kind:'sea',offsetM:[dx,dz],name,inner,R,aspect,angle,phase,description,sailing,climate,ecology};
}
function landmark(kind,name,description,dx,dz,type,R,H,seed,terrainSeeds,anchorId) {
  return {id:'charted-'+kind,kind:'landmark',offsetM:[dx,dz],anchorId,name,description,landform:kind,type,R,H,seed,terrainSeeds};
}

// Fishing outside authored seas shares these two named definitions.
const nearReefEdge={groundId:'coast',maxShoreDistanceMExclusive:170};
const genericFishingGrounds={
  coast: {name:'近岸礁缘', berth:'cape', forage:['scad','sardine'], hunters:['giant-grouper'],
    hint:'礁边的沙蚕招牙鲆，石隙常藏菖鲉。活竹荚鱼守在散群外，可能引出龙趸。'},
  offshore: {name:'近海潮线', berth:'tide-line', reefEdge:nearReefEdge, forage:['mackerel','scad','sardine'], hunters:['bluefin'],
    hint:'浮沫下面有青花鲭和长鳍金枪鱼。把活竹荚鱼抛在挤紧的小鱼群外，留意蓝鳍金枪鱼。'}
};

// The lamp is on surveyed land. Its chart mark is a sound approach, not the foot.
const capeRotationSeconds=12;
const flashWords={S:'短闪',L:'长闪'};
function lighthouseMark({sea,name,water:[x,z],signal,period,state}) {
  const light=Array.from(signal,flash=>flashWords[flash]).join('、')+'（'+period+' 秒一组）';
  const description=(state==='ruin'?'废墟不发光。旧灯质：':state==='unlit'?'目前未点亮。灯质：':'灯质：')+light+'。航标在塔外水面。';
  return {id:sea+'-lighthouse',kind:'sounding',symbol:'lighthouse',beacon:true,x,z,R:8,radius:12,name,description};
}
const ancientLighthouses=[
  {sea:'cloud-mirror',owner:'charted-lighthouse',period:capeRotationSeconds,state:'legacy'},
  {sea:'rose-swell',owner:'charted-red-coast-0',name:'回帆海盆灯塔',x:-270445,z:45621,water:[-270570,45921],signal:'S',period:6,state:'lit'},
  {sea:'star-tide',owner:'charted-basalt-chain-0',name:'星潮海灯塔',x:-272027,z:64838,water:[-272011,64588],signal:'SL',period:8,state:'lit'},
  {sea:'squall-passage',owner:'charted-basalt-chain-4',name:'风暴海峡灯塔废墟',x:-267708,z:67657,water:[-267828,67607],signal:'LSS',period:11,state:'ruin'},
  {sea:'lantern-gyre',owner:'charted-wind-chain-1',name:'南回海盆灯塔',x:-285476,z:53732,water:[-285476,53527],signal:'LS',period:8,state:'lit'},
  {sea:'flying-fish',owner:'charted-wind-chain-0',name:'长屿水道灯塔',x:-286720,z:53940,water:[-286723,54130],signal:'SSL',period:10,state:'lit'},
  {sea:'verdant-atoll',owner:'charted-verdant-grove-0',name:'浮翠环礁灯塔',x:-292608,z:62172,water:[-292557,62324],signal:'SSSS',period:11,state:'lit'},
  {sea:'polar-drift',owner:'charted-north-ice-8',name:'北冕冰缘灯塔',x:-274504,z:87387,water:[-274470,87262],signal:'SS',period:9,state:'unlit'},
];

// The dark interval resets the flash group. Fade each edge just enough to see the shutter.
function towerFlash(tower,time) {
  if(tower.state!=='lit') return 0;
  let remaining=time%tower.period;
  for(const flash of tower.signal) {
    const duration=flash==='S'?.65:1.85;
    if(remaining<duration) return Math.min(1,remaining/.1,(duration-remaining)/.1);
    remaining-=duration+.60;
    if(remaining<0) return 0;
  }
  return 0;
}

// With no anchorId, the offset is from the datum. Otherwise it is measured in
// the same world axes from the named place, not from a ship or along its heading.
const places=[
  // These two points are navigable water alongside the quays, not their land.
  {id:'home',kind:'harbour',offsetM:[0,0],name:'起航港',description:'离港锚地，船具铺与沿岸饭馆在此收货。'},
  {id:'cape',kind:'harbour',anchorId:'charted-lighthouse',offsetM:[88,-74],name:'灯岬港',
    description:'栈桥内侧水浅。大船可在灯塔外的航标处交接。'},
  // The shallow pier and frigate berth are separate points.
  {id:'home-bay-shore',kind:'point',offsetM:[-1712,6320]},
  {id:'home-bay',kind:'sounding',anchorId:'home-bay-shore',offsetM:[-24,-6],symbol:'lighthouse',name:'归帆湾',
    R:18,radius:12,description:'白沙浅湾外有一处砂底泊位。沿南边木栈桥望见塔屋；入夜若见两次短闪，便知归帆湾就在眼前。'},

  // Keep the sea order: this is also the order of the renderer's two vec4s.
  // The home sea (#732): the departure quay, the cape across the bay, Moon Gate, the
  // Needles and Wind-Pine Isle lie inside; the temple waits in the fog past the north rim.
  sea('cloud-mirror','云镜海',-800,1800,970,2550,.70,2.4,.58,'风停时，云影仿佛沉到了水底。背风的海湾平静如镜，起风后，水面才泛起细纹。',
    {hour:8.15,course:270,orbit:23,distance:16,pitch:.115,frameX:-.23,speed:1.6},
    {risk:{level:2,stormSeed:6},fairWeatherTargets:{calm:.72,swellNoise:.13,windNoise:.27},
      fairWeatherSky:{weight:.58,cloudTarget:.34}},
    {reefEdge:nearReefEdge, forage:['halfbeak','scad','sardine'], hunters:['greater-amberjack'],
      hint:'晨光下针鱼排成长列，米诺贴外缘容易招花鲈。活竹荚鱼还会引来巡游的高体鰤。'}),
  sea('rose-swell','回帆海盆',7600,-6500,2450,8100,.64,.32,1.43,'外洋的长涌穿过宽阔海盆。傍晚面向西边，浪峰接到金光，波谷仍是紫蓝色。',
    {dx:2200,dz:600,hour:17.74,course:255,orbit:4,distance:16,pitch:.12,frameX:.27,speed:2.7},
    {risk:{level:2,stormSeed:7},fairWeatherTargets:{swellNoise:.70},
      fairWeatherSky:{weight:.46,cloudTarget:.38}},
    {forage:['mackerel','yellowtail','scad'], hunters:['greater-amberjack','swordfish'],
      hint:'夕涌下铁板能探到真鲷和红娘鱼。黄昏在受惊的鱼群外放活竹荚鱼，等高体鰤或剑鱼。'}),
  sea('star-tide','星潮海',5700,8000,1900,4700,.78,-.39,2.26,'晴夜可见银河倒影。鳐群翻身，或船尾划开海水时，深处便泛起幽蓝微光。',
    {hour:.80,course:76,orbit:50,distance:11,pitch:.15,frameX:.15,speed:3.4},
    {risk:{level:2,stormSeed:8},fairWeatherSky:{weight:.83,cloudTarget:.11}},
    {forage:['star-trevally','scad','cutlassfish'], hunters:['bigeye-tuna','swordfish'],
      hint:'夜间带鱼沿亮潮排开，星点鲹追亮片。把活竹荚鱼挂在外缘，深水里有大眼金枪鱼和剑鱼。'}),
  sea('flying-fish','长屿水道',-11200,1600,1800,5200,.56,.40,-.76,'赤道暖流沿岛链流过，透亮的青蓝水上有贴浪滑翔的飞鱼，落点留下串串水圈。',
    {dx:1400,dz:900,hour:14.40,course:92,orbit:35,distance:13,pitch:.13,frameX:.18,speed:3.0},
    {risk:{level:2,stormSeed:9},fairWeatherSky:{weight:.55,cloudTarget:.22}},
    {guideLast:true,forage:['flying-fish','rainbow-runner','sardine'], hunters:['black-marlin'],
      hint:'暖流托起飞鱼和纺锤鰤，鬼头刀紧随其后。黑枪鱼围群时，将活竹荚鱼投在长浪外侧。'}),
  sea('lantern-gyre','南回海盆',-6500,-2300,1600,4700,.78,-.55,1.83,'暖涡聚起透明水母，入夜能看清伞盖里的微光，有时鲸会在磷光间跃出。',
    {hour:23.40,course:85,orbit:42,distance:13,pitch:.12,frameX:.24,speed:2.3},
    {risk:{level:2,stormSeed:10}},
    {forage:['lanternbelly','star-trevally','sardine'], hunters:['oilfish','swordfish'],
      hint:'夜间发光鲷沿水母暖涡上浮，星点鲹在光暗交界巡游。把活竹荚鱼放在紧缩鱼群的外侧，可等蛇鲭或剑鱼。'}),
  sea('squall-passage','风暴海峡',9600,14000,2800,6950,.57,-.32,2.89,'这里很少有平静的日子。西风将雨幕推过岬角；即使出了海峡，外洋的长涌仍会追上一程。',
    {hour:14.20,course:322,orbit:3,distance:14,pitch:.23,frameX:.19,speed:2.7},
    {risk:{level:3,stormSeed:11}},
    {forage:['atlantic-herring','mackerel','scad'], hunters:['yellowfin'],
      hint:'风墙间的鲱群和青花鲭随浪列队。晴隙中若有鲣鱼和黄鳍金枪鱼逼群，把活竹荚鱼抛在鱼群前方。'}),
  sea('verdant-atoll','浮翠环礁',-16500,7600,1150,3350,.74,.64,-1.6,'暖流汇入岛环，藻毯聚在翠水表面，红树林露出水根。林岛之间留有可航的深湾。',
    {hour:15.60,course:35,orbit:18,distance:14,pitch:.14,frameX:.24,speed:2.1},
    {risk:{level:2,stormSeed:12}},
    {forage:['fusilier','rainbow-runner','scad'], hunters:['giant-trevally'],
      hint:'蓝黄梅鲷在藻带和深湾间成群，虾与铁板适合探石斑、真鲷。猎食的浪人鲹会沿外礁扑向活竹荚鱼。'}),
  sea('polar-drift','北冕外海',-2400,30000,2150,6300,.50,.14,.72,'浮冰在长夜里缓缓漂移。沿水道向西北是双脊冰川，晴朗的夜晚，极光会照亮浪间的冰影。',
    {hour:9.60,course:316,orbit:27,distance:15,pitch:.13,frameX:.20,speed:2.1},
    {risk:{level:3,stormSeed:13}},
    {forage:['capelin','mackerel','sardine'], hunters:['pacific-halibut'],
      hint:'冰带外侧可见毛鳞鱼与青花鲭。冰下深槽藏大比目鱼，活竹荚鱼或停沉的铁板能引它离底。'}),

  // The headland is across the bay; its berth and Moon Gate keep their offsets.
  landmark('lighthouse', '鸬鹚灯岬', '红白灯塔立在层叠的岬角上。两束旋光每 '+capeRotationSeconds+' 秒转一周。', -2180, 1260, 1, 70, 24, 16),
  landmark('arch', '月门岩', '海风在浅色岩台上凿出一扇石门，近岸可透过拱洞望海。', 528, 372, 2, 63, 4.8, 31, undefined, 'charted-lighthouse'),
  landmark('needles', '三针礁', '同一片暗礁上，最高的玄武岩柱夹在一座断台与一道薄刃之间。', -570, 36, 3, 87, 70, 59, [2.734, 0.397, 3.814, 4.1]),
  landmark('pines', '风剪松岛', '岛上的松树常年朝背风处倾斜。低岸露出灰白沙滩，林间有一块适合生火的空地。', 480, -300, 0, 85, 30, 74),
  landmark('rlyeh', '拉莱耶断城', '晴时海面只有低礁，浓雾压来时，礁石后隐约露出高过桅杆的灰影。远航归来的水手说，雨幕合拢前，那灰影曾缓缓低头。', -1190, 22000, 2, 120, 9, 519),
  landmark('dagon', '达贡碑礁', '旧海图将这里记作碑礁。渔民很少在附近过夜。暴雨中，礁外偶有弯曲的背脊露出，其间透得过远方的天光。', -650, 270, 2, 55, 4, 721, undefined, 'flying-fish'),
  landmark('dagon-tablet', '深渊独石', '漆黑的独石立在海中。斜光擦过潮痕，露出一头鲸；靠近才看清，鲸旁的手指之间连着蹼。', -780, -620, 2, 34, 2.4, 731, undefined, 'lantern-gyre'),
  {id:'charted-setsail',kind:'point',anchorId:'home',offsetM:[0,-195]},
  landmark('devil-reef', '魔鬼礁', '老水手入夜绕开这道黑礁。月下有几道水痕横穿波列，一前一后向礁外游去。', 500, 1530, 2, 28, 3.0, 733, undefined, 'squall-passage'),

  {id:'mail-search-mirror',kind:'point',anchorId:'cloud-mirror',offsetM:[-20,-1340]},
  {id:'mail-search-squall',kind:'point',anchorId:'squall-passage',offsetM:[0,-2600]},
  {id:'turtle-habitat',kind:'point',anchorId:'verdant-atoll',offsetM:[275,200]},
  {id:'turtle-reef',kind:'point',anchorId:'turtle-habitat',offsetM:[0,-5]},
  {id:'ink-sea',kind:'point',anchorId:'squall-passage',offsetM:[-4000,200],name:'弦月列岛北槽',radius:90,
    description:'弦月列岛北侧的深水槽。俯看船边，波谷呈墨蓝；迎向天际，薄浪脊仍映着云和月光。',along:2100,across:820},
  {id:'pine-landing-water',kind:'point',anchorId:'charted-pines',offsetM:[124.6,-33.4]},
  // This chart mark denotes a submerged site, not a shore or collision surface.
  {id:'sunken-temple',kind:'temple',anchorId:'charted-lighthouse',offsetM:[250,2480],name:'沉没神殿',
    description:'灯岬的灯照到这里就尽了。旧神殿埋入泥沙，海床只留一道斜裂。潜望时看向断层深处，大雨过境时，裂口的微光有时会被截断。',R:65}
];
const byId=new Map(places.map(place=>[place.id,place]));
function placePoint(id) {
  const {anchorId,offsetM:[dx,dz]}=byId.get(id);
  const {x,z}=anchorId ? placePoint(anchorId) : worldDatum;
  return {x:x+dx,z:z+dz};
}

// Risk overlays precede the eight sea regions. Within a risk level this
// authored order breaks overlaps; storm seeds are independent of that order.
const weatherRiskOverlays=[
  {id:'inner-harbour',name:'两港内湾',crossing:['home','cape'],endPadding:375,halfWidth:800,level:1,stormSeed:1},
  {id:'mirror-lee',name:'云镜海背风区',innerSea:'cloud-mirror',level:1,stormSeed:2,calmFloor:.47},
  {id:'glass-lee',name:'白沙浅湾',anchorId:'home-bay-shore',radius:425,level:1,stormSeed:3,calmFloor:.47},
  {id:'abyss',name:'拉莱耶雾海',anchorId:'sleeper-bank',radius:1150,level:4,stormSeed:4},
  {id:'ink-channel',anchorId:'ink-sea',level:3,stormSeed:5}
];

export {ancientLighthouses,capeRotationSeconds,fogChartless,genericFishingGrounds,lighthouseMark,northernFog,placePoint,places,towerFlash,weatherRiskOverlays,worldDatum};
