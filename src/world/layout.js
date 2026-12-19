// Authored chart locations in metres: +X west, +Z north. The fixed chart datum
// is not a port or a new voyage's starting place, even where coordinates coincide.
// Distances from the fixed datum are metres; the equator sits south of the home port.
const worldDatum={x:-275712,z:54016,width:67200,south:39600,north:21600,equatorOffset:-14400};
// Uncharted water spans all longitudes without using any of the eight sea slots.
const northernFog={south:worldDatum.z+11_200,north:worldDatum.z+12_800,fade:500};
const fogChartless=z=>z>=northernFog.south && z<=northernFog.north;

function sea(id,name,dx,dz,inner,R,aspect,angle,phase,description,climate,ecology) {
  return {id,kind:'sea',offsetM:[dx,dz],name,inner,R,aspect,angle,phase,description,climate,ecology};
}
function landmark(kind,name,description,dx,dz,type,R,H,seed,terrainSeeds,anchorId) {
  return {id:'charted-'+kind,kind:'landmark',offsetM:[dx,dz],anchorId,name,description,landform:kind,type,R,H,seed,terrainSeeds};
}

// Fishing outside authored seas shares these two named definitions.
// Guide prose is read in the playable voyage, not by the scenery's shared place registry.
const fishingGroundHints={
  'coast': '礁边的沙蚕招牙鲆，石隙常藏菖鲉。活竹荚鱼守在散群外，可能引出龙趸。',
  'offshore': '浮沫下面有青花鲭和长鳍金枪鱼。把活竹荚鱼抛在挤紧的小鱼群外，留意蓝鳍金枪鱼。',
  'cloud-mirror': '晨光下针鱼排成长列，米诺贴外缘容易招花鲈。活竹荚鱼还会引来巡游的高体鰤。',
  'rose-swell': '夕涌下铁板能探到真鲷和红娘鱼。黄昏在受惊的鱼群外放活竹荚鱼，等高体鰤或剑鱼。',
  'star-tide': '夜间带鱼沿亮潮排开，星点鲹追亮片。把活竹荚鱼挂在外缘，深水里有大眼金枪鱼和剑鱼。',
  'flying-fish': '暖流托起飞鱼和纺锤鰤，鬼头刀紧随其后。黑枪鱼围群时，将活竹荚鱼投在长浪外侧。',
  'lantern-gyre': '夜间发光鲷沿水母暖涡上浮，星点鲹在光暗交界巡游。把活竹荚鱼放在紧缩鱼群的外侧，可等蛇鲭或剑鱼。',
  'squall-passage': '风墙间的鲱群和青花鲭随浪列队，鲣鱼也来追食。清晨或白昼遇阴云或大风，可把活竹荚鱼抛向鱼群外缘，留意蓝鳍金枪鱼。',
  'verdant-atoll': '蓝黄梅鲷在藻带和深湾间成群，虾与铁板适合探石斑、真鲷。猎食的浪人鲹会沿外礁扑向活竹荚鱼。',
  'polar-drift': '冰带外侧可见毛鳞鱼与青花鲭。冰下深槽藏大比目鱼，活竹荚鱼或停沉的铁板能引它离底。',
};

const nearReefEdge={groundId:'coast',maxShoreDistanceMExclusive:170};
const genericFishingGrounds={
  coast: {name:'近岸礁缘', berth:'cape', forage:['scad','sardine'], hunters:['giant-grouper']},
  offshore: {name:'近海潮线', berth:'tide-line', reefEdge:nearReefEdge, forage:['mackerel','scad','sardine'], hunters:['bluefin']}
};

// Each part keeps its terrain seed. Coordinates are already authored for this layout;
// moving a mainland here has no hidden production offset in the terrain generator.
const landGroup=(id,name,description,kind,parts,label=true)=>({id,name,description,kind,parts,label});
const worldLandGroups=[
  landGroup('west-fells','沉铜大陆','铜色断崖自西向东分岔，海船沿岬底的深水折向南湾。','continent',[
    [-21100,-20700,6120,540,1,8121,[.31,.16,.095,.045]],[-23900,-23100,4440,395,0,8127],
    [-17600,-18880,3780,390,1,8131],[-15900,-19500,1920,210,1,8136],[-24900,-19250,2040,141,0,8139]]),
  landGroup('north-reach','白脊大陆','花岗岩山脊向北伸进极岸，西岸由海峡割开。','continent',[
    [-21800,8500,4590.2,675,0,9112,[.34,.14,.065,.048]],[-24500,10000,4023.8,475,1,9122],
    [-19800,11250,4672.8,590,0,9129],[-25960,7900,1593,260,1,9132]]),
  landGroup('red-coast','赤湾大陆','红褐色的岩岸围出一处背风的长湾，再往南是雨林。','continent',[
    [3800,-10400,4773.6,490,1,7130,[.33,.17,.09,.045]],[7600,-10300,3564,390,0,7132],
    [10000,-12050,2872.8,305,1,7138],[-540,-9900,1717.2,150,1,7142]]),
  landGroup('rain','赤湾雨林','','continent',[
    [3300,-15400,3700,260,1,8301],[-700,-14000,2500,180,0,8302],
    [7300,-15200,2700,200,1,8303],[1600,-18300,2300,160,0,8304]],false),
  landGroup('east-cape','千岬大陆','深湾和背风列岛从西侧洋面延至换日线航道。','continent',[
    [24500,2450,4755.4,590,0,6550,[.30,.13,.09,.05]],[26700,0,4035.6,420,1,6558],
    [28400,-2250,3197.8,253,0,6561],[31800,-2870,2006,160,1,6564]]),
  landGroup('south-land','南境大陆','风从东岸林地翻过低山，到了内陆只剩干草。','continent',[
    [22000,-21800,5400,420,1,8401,[.30,.13,.09,.05]],[26400,-20300,4200,330,0,8402],
    [18700,-24600,3360,260,1,8403],[24600,-25800,3240,240,0,8404]]),
  landGroup('basalt-chain','弦月列岛','一列火山残岛向北弯曲，各岛之间留有深水槽。','islands',[
    [9200,6100,740,187,0,5212],[10300,6900,490,140,3,5217],[11200,7660,345,67,1,5221],
    [12550,8100,410,84,3,5224],[13700,8380,260,53,1,5228]]),
  landGroup('wind-chain','听风群岛','分散的小山岛在东南信风带围出一条宽水道。','islands',[
    [-13100,-5000,790,163,0,3913],[-11700,-4300,470,90,1,3915],[-10000,-3090,325,66,2,3919],
    // This outlier is part of the already sounded home approach.
    [-7180,1770,225,58,3,3922]]),
  landGroup('verdant-grove','浮翠林岛','树岛从浅礁上升起，林根下的海湾有东南深水口。','grove',[
    [-19005,120,173,30,1,7242,[.25,.14,.10,.055]],[-18730,330,125,22,1,7247],
    [-18478,250,99,19,2,7251],[-18285,40,88,16,1,7257],[-19220,-90,107,17,1,7260],[-19288,-270,61,12,2,7264]]),
  landGroup('reef','珊瑚群岛','','grove',[
    [10600,-19600,360,20,1,8501],[11600,-20400,300,18,1,8502],[9700,-20700,260,16,2,8503],
    [12300,-19100,240,15,1,8504],[7800,-21600,280,16,1,8505],[6000,-22600,240,15,2,8506]],false),
  landGroup('far-arc','远弧列岛','','islands',[
    [31800,-9200,620,120,0,8601],[33200,-12400,480,90,1,8602],[-32000,-15600,420,70,3,8603],
    [-30800,-6800,460,80,1,8604],[-30400,-3000,360,60,1,8605],[-31200,1200,400,70,2,8606]],false),
  landGroup('south-arc','风吼群岛','','islands',[
    [3800,-28600,640,150,0,8701],[1600,-29500,420,90,1,8702],[-1200,-29000,360,70,3,8703],
    [12800,-29900,420,80,1,8704],[-8600,-30200,400,70,0,8705],[-31000,-28600,460,90,1,8706],
    [29600,-31000,440,80,0,8707],[-19000,-31200,420,70,1,8708]],false),
  landGroup('stray','散岛','','islands',[
    [3400,4700,320,40,2,9301],[-4600,4600,400,60,0,9302],[-9200,3400,330,35,1,9303],[5600,6600,380,70,0,9304],
    [2300,-4500,340,45,2,9305],[14600,-3000,380,60,1,9306],[-3600,-5600,320,40,0,9307],[-12700,3100,380,60,1,9308],
    [-7000,8600,400,80,1,9309],[-11800,7200,320,40,2,9311],[28800,8200,460,70,0,9312],[-28600,4600,480,70,1,9313],
    [26500,-14600,420,60,0,9314],[-24500,-9200,430,60,1,9315],[-18600,-12800,380,50,2,9316],[-4800,-19400,380,50,0,9317],
    [-6400,-24800,400,60,1,9318],[4200,-25600,360,50,2,9319],[-32800,8800,420,60,0,9320],[15600,-9200,360,50,1,9321],
    [21500,-12200,340,45,2,9322],[-31800,-22600,420,60,1,9323]],false),
];

// Preserve the surveyed five-by-four cell sheet covering both home approaches.
// The original seed still generates exact shape, surface, marks and light in its six occupied cells.
const homeIslandSurvey={firstColumn:-89,lastColumn:-85,firstRow:15,lastRow:18,warm:{
  '-89,15':.9618964633671506,'-87,16':.998791546955857,'-87,18':.9457997510575946,
  '-86,15':.98096,'-86,17':1,'-85,17':.9983586043503252
}};
const openWaterClearings=[
  {anchorId:'lantern-gyre',offsetM:[-10000,-4400],radiusX:9400,radiusZ:3900},
  {anchorId:'squall-passage',offsetM:[2900,-3700],radiusX:5600,radiusZ:3700},
];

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
    {risk:{level:2,stormSeed:6},fairWeatherTargets:{calm:.72,swellNoise:.13,windNoise:.27},
      fairWeatherSky:{weight:.58,cloudTarget:.34}},
    {reefEdge:nearReefEdge, forage:['halfbeak','scad','sardine'], hunters:['greater-amberjack']}),
  sea('rose-swell','回帆海盆',11800,-4600,2450,7400,.64,.32,1.43,'外洋的长涌穿过宽阔海盆。傍晚面向西边，浪峰接到金光，波谷仍是紫蓝色。',
    {risk:{level:2,stormSeed:7},fairWeatherTargets:{swellNoise:.70},
      fairWeatherSky:{weight:.46,cloudTarget:.38}},
    {forage:['mackerel','yellowtail','scad'], hunters:['greater-amberjack','swordfish']}),
  sea('star-tide','星潮海',14200,2300,1900,5600,.78,-.39,2.26,'晴夜可见银河倒影。鳐群翻身，或船尾划开海水时，深处便泛起幽蓝微光。',
    {risk:{level:2,stormSeed:8},fairWeatherSky:{weight:.83,cloudTarget:.11},wetSeason:{weight:.60,fade:[.3572222222222222,.6372222222222222]}},
    {forage:['star-trevally','scad','cutlassfish'], hunters:['bigeye-tuna','swordfish']}),
  sea('flying-fish','长屿水道',-13300,-2700,1800,6200,.56,.40,-.76,'赤道暖流沿岛链流过，透亮的青蓝水上有贴浪滑翔的飞鱼，落点留下串串水圈。',
    {risk:{level:2,stormSeed:9},fairWeatherSky:{weight:.55,cloudTarget:.22},wetSeason:{weight:.73,fade:[.33,.61]}},
    {guideLast:true,forage:['flying-fish','rainbow-runner','sardine'], hunters:['black-marlin']}),
  sea('lantern-gyre','南回海盆',-9600,-8800,1600,6200,.78,-.55,1.83,'暖涡聚起透明水母，入夜能看清伞盖里的微光，有时鲸会在磷光间跃出。',
    {risk:{level:2,stormSeed:10}},
    {forage:['lanternbelly','star-trevally','sardine'], hunters:['oilfish','swordfish']}),
  sea('squall-passage','风暴海峡',15500,8700,2800,7600,.57,-.32,2.89,'这里很少有平静的日子。西风将雨幕推过岬角；即使出了海峡，外洋的长涌仍会追上一程。',
    {risk:{level:3,stormSeed:11}},
    {forage:['atlantic-herring','mackerel','scad'], hunters:['bluefin']}),
  sea('verdant-atoll','浮翠环礁',-18600,-300,1150,4200,.74,.64,-1.6,'暖流汇入岛环，藻毯聚在翠水表面，红树林露出水根。林岛之间留有可航的深湾。',
    {risk:{level:2,stormSeed:12},wetSeason:{weight:1,fade:[.30583333333333335,.5858333333333333]}},
    {forage:['fusilier','rainbow-runner','scad'], hunters:['giant-trevally']}),
  sea('polar-drift','北冕外海',-3600,15600,2150,7400,.50,.14,.72,'浮冰在长夜里缓缓漂移。沿水道向西北是双脊冰川，晴朗的夜晚，极光会照亮浪间的冰影。',
    {risk:{level:3,stormSeed:13}},
    {forage:['capelin','mackerel'], hunters:['pacific-halibut']}),

  // Southern chart places use the old appearance families but keep their own
  // names, climate and chart identity. Names are provisional.
  ...[
    ['verdant-atoll',sea('south-coral','南珊瑚海（暂名）',10600,-20560,1100,3500,.72,.25,1.8,
      '暖水绕过浅珊瑚礁，明亮的水色到外缘才转深。',
      {risk:{level:2,stormSeed:14},wetSeason:{weight:.72,fade:[.30,.60]}})],
    ['cloud-mirror',sea('copper-current','铜岸寒流（暂名）',-12600,-20840,1500,4000,.68,1.32,.6,
      '凉水沿沉铜大陆西岸北上，晨雾下常有成片饵鱼。',
      {risk:{level:2,stormSeed:15},marineFog:.68})],
    ['squall-passage',sea('roaring-westerlies','咆哮西风带（暂名）',6800,-29240,2100,6000,.51,.08,2.7,
      '西风沿着开阔水面吹过，浪头退下，背后还有从远洋来的长涌。',
      {risk:{level:3,stormSeed:16},longSwell:.78})],
    ['polar-drift',sea('south-polar-drift','南冠浮冰海（暂名）',1500,-34560,1750,4500,.67,.06,.9,
      '南极光浮在长夜里，海面能看到被风缓缓推开的平顶冰。',
      {risk:{level:3,stormSeed:17}})]
  ].map(([appearance,place])=>({...place,appearance,symbol:appearance})),

  // The headland is across the bay; its berth and Moon Gate keep their offsets.
  landmark('lighthouse', '鸬鹚灯岬', '红白灯塔立在层叠的岬角上，入夜可循闪光辨向。', -2180, 1260, 1, 70, 24, 16),
  landmark('arch', '月门岩', '海风在浅色岩台上凿出一扇石门，近岸可透过拱洞望海。', 528, 372, 2, 63, 4.8, 31, undefined, 'charted-lighthouse'),
  landmark('needles', '三针礁', '同一片暗礁上，最高的玄武岩柱夹在一座断台与一道薄刃之间。', -570, 36, 3, 87, 70, 59, [2.734, 0.397, 3.814, 4.1]),
  landmark('pines', '风剪松岛', '岛上的松树常年朝背风处倾斜。低岸露出灰白沙滩，林间有一块适合生火的空地。', 480, -300, 0, 85, 30, 74),
  landmark('rlyeh', '拉莱耶断城', '晴时海面只有低礁，浓雾压来时，礁石后隐约露出高过桅杆的灰影。远航归来的水手说，雨幕合拢前，那灰影曾缓缓低头。', -1190, 12000, 2, 120, 9, 519),
  landmark('dagon', '达贡碑礁', '旧海图将这里记作碑礁。渔民很少在附近过夜。暴雨中，礁外偶有弯曲的背脊露出，其间透得过远方的天光。', -650, 270, 2, 55, 4, 721, undefined, 'flying-fish'),
  landmark('dagon-tablet', '深渊独石', '漆黑的独石立在海中。斜光擦过潮痕，露出一头鲸；靠近才看清，鲸旁的手指之间连着蹼。', -780, -620, 2, 34, 2.4, 731, undefined, 'lantern-gyre'),
  {id:'charted-setsail',kind:'point',anchorId:'home',offsetM:[0,-195]},
  {id:'south-light-skerry',kind:'point',offsetM:[-944,-309]},
  {id:'south-ice-vantage',kind:'point',offsetM:[849,-worldDatum.south+3643]},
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

export {fishingGroundHints,fogChartless,genericFishingGrounds,homeIslandSurvey,northernFog,openWaterClearings,placePoint,places,weatherRiskOverlays,worldDatum,worldLandGroups};
