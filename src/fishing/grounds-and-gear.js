import { DEPARTURE, Globe, SeaRegions } from '../world/geography.js';
import { TAU, angWrap, clamp, lerp, mulberry32, smooth } from '../core/math.js';
import { Waves } from '../world/waves.js';
import { Weather } from '../world/weather.js';
import { Islands } from '../world/coastlines.js';
import { Fishing } from './angling.js';
import { S } from '../voyage/simulation.js';

/* ---------- 船钓 · feeding grounds, tackle and line ---------- */
const fishingGrounds = {
  coast: {name:'近岸礁缘', berth:'cape', forage:['scad','sardine'], hunters:['giant-grouper'],
    hint:'礁边的沙蚕招牙鲆，石隙常藏菖鲉。活竹荚鱼守在散群外，可能引出龙趸。'},
  offshore: {name:'近海潮线', berth:'home', forage:['mackerel','scad','sardine'], hunters:['bluefin'],
    hint:'浮沫下面有青花鲭和长鳍金枪鱼。把活竹荚鱼抛在挤紧的小鱼群外，留意蓝鳍金枪鱼。'},
  'cloud-mirror': {name:'云镜海', forage:['halfbeak','scad','sardine'], hunters:['greater-amberjack'],
    hint:'晨光下针鱼排成长列，米诺贴外缘容易招花鲈。活竹荚鱼还会引来巡游的高体鰤。'},
  'rose-swell': {name:'回帆海盆', forage:['mackerel','yellowtail','scad'], hunters:['greater-amberjack','swordfish'],
    hint:'夕涌下铁板能探到真鲷和红娘鱼。黄昏在受惊的鱼群外放活竹荚鱼，等高体鰤或剑鱼。'},
  'star-tide': {name:'星潮海', forage:['star-trevally','scad','cutlassfish'], hunters:['bigeye-tuna','swordfish'],
    hint:'夜间带鱼沿亮潮排开，星点鲹追亮片。把活竹荚鱼挂在外缘，深水里有大眼金枪鱼和剑鱼。'},
  'lantern-gyre': {name:'南回海盆', forage:['lanternbelly','star-trevally','sardine'], hunters:['oilfish','swordfish'],
    hint:'夜间发光鲷沿水母暖涡上浮，星点鲹在光暗交界巡游。把活竹荚鱼放在紧缩鱼群的外侧，可等蛇鲭或剑鱼。'},
  'squall-passage': {name:'风暴海峡', forage:['atlantic-herring','mackerel','scad'], hunters:['yellowfin'],
    hint:'风墙间的鲱群和青花鲭随浪列队。晴隙中若有鲣鱼和黄鳍金枪鱼逼群，把活竹荚鱼抛在鱼群前方。'},
  'verdant-atoll': {name:'浮翠环礁', forage:['fusilier','rainbow-runner','scad'], hunters:['giant-trevally'],
    hint:'蓝黄梅鲷在藻带和深湾间成群，虾与铁板适合探石斑、真鲷。猎食的浪人鲹会沿外礁扑向活竹荚鱼。'},
  'polar-drift': {name:'北冕外海', forage:['capelin','mackerel','sardine'], hunters:['pacific-halibut'],
    hint:'冰带外侧可见毛鳞鱼与青花鲭。冰下深槽藏大比目鱼，活竹荚鱼或停沉的铁板能引它离底。'},
  'flying-fish': {name:'长屿水道', forage:['flying-fish','rainbow-runner','sardine'], hunters:['black-marlin'],
    hint:'暖流托起飞鱼和纺锤鰤，鬼头刀紧随其后。黑枪鱼围群时，将活竹荚鱼投在长浪外侧。'}
};
const fishingRarities = {common:'常见', uncommon:'少见', rare:'稀有'};
const fishingPeriods = {dawn:'清晨', day:'白昼', dusk:'黄昏', night:'夜间'};
const fishingHours = {dawn:'05–08时', day:'08–17时', dusk:'17–20时', night:'20–05时'};
const fishingWeathers = {clear:'晴静', cloud:'阴云', wind:'大风', rain:'降雨', fog:'海雾', storm:'风暴'};
const fishingSpecies = [
  // Lengths are fork-length metres. The mass coefficient and fight are specific to the body plan.
  {id:'sardine',layer:'surface',name:'沙丁鱼',shape:'silver',color:'#5c878c',belly:'#e3e8d8',grounds:{coast:2,offshore:3,'cloud-mirror':3,'flying-fish':1,'lantern-gyre':2,'polar-drift':2},habitat:'近海潮线、静水与暖流',food:['shrimp','worm','spoon','feather'],length:[.18,.29],mass:11,fight:'school',rarity:'common',periods:['dawn','day'],weather:['clear','cloud']},
  {id:'scad',name:'竹荚鱼',shape:'silver',color:'#4c7773',belly:'#ece0b7',grounds:{coast:2,offshore:4,'cloud-mirror':3,'star-tide':2,'rose-swell':1,'squall-passage':2,'verdant-atoll':2},habitat:'近岸与清水潮线',food:['shrimp','worm','minnow','spoon','feather'],length:[.22,.42],mass:13,fight:'school',rarity:'common',periods:['dawn','dusk'],weather:['cloud','wind']},
  {id:'black-bream',substrate:'rock',layer:'bottom',name:'黑鲷',shape:'bream',color:'#4c626a',belly:'#d1cec5',grounds:{coast:5,'cloud-mirror':1,'rose-swell':1},habitat:'岛礁边缘、镜海浅水',food:['shrimp','worm','jig','clam'],length:[.26,.54],mass:23,fight:'dive',rarity:'common',periods:['dawn','dusk'],weather:['cloud','rain']},
  {id:'spotted-bass',name:'花鲈',shape:'bass',color:'#637e6f',belly:'#d8d8b8',grounds:{coast:3,offshore:1,'cloud-mirror':4,'rose-swell':1},habitat:'岬角回水、云镜海',food:['shrimp','sardine','minnow','jig','live-scad','popper'],length:[.35,.79],mass:12,fight:'jump',rarity:'uncommon',periods:['dawn','dusk'],weather:['cloud','rain','wind']},
  {id:'mackerel',name:'青花鲭',shape:'mackerel',color:'#26796f',belly:'#dce7db',grounds:{offshore:4,'cloud-mirror':2,'rose-swell':2,'flying-fish':2,'polar-drift':5,'squall-passage':3},habitat:'近海潮线与暖流边界',food:['shrimp','sardine','spoon','minnow','feather'],length:[.28,.49],mass:13,fight:'dash',rarity:'common',periods:['day','dusk'],weather:['clear','wind']},
  {id:'grouper',substrate:'rock',behaviour:'reef',layer:'bottom',name:'赤点石斑',shape:'grouper',color:'#a3684c',belly:'#dcc3a0',grounds:{coast:3,'verdant-atoll':5},habitat:'岛岸岩礁',food:['shrimp','sardine','jig','squid'],length:[.28,.64],mass:20,fight:'dive',rarity:'common',periods:['dusk','night'],weather:['cloud','clear']},
  {id:'red-bream',substrate:'rock',layer:'bottom',name:'真鲷',shape:'bream',color:'#c57f73',belly:'#ebd6bd',grounds:{coast:1,'rose-swell':5,'star-tide':1,'verdant-atoll':2},habitat:'回帆海盆与礁缘',food:['shrimp','worm','jig','clam','squid'],length:[.34,.69],mass:20,fight:'dive',rarity:'common',periods:['dawn','dusk'],weather:['clear','cloud']},
  {id:'skipjack',name:'鲣鱼',shape:'tuna',color:'#335c76',belly:'#c5d8d9',grounds:{offshore:1,'rose-swell':3,'flying-fish':3,'squall-passage':4,'lantern-gyre':1},habitat:'外海长涌、长屿水道',food:['sardine','minnow','spoon','jig','live-scad','feather'],length:[.46,.84],mass:18,fight:'dash',rarity:'common',periods:['day'],weather:['clear','wind']},
  {id:'mahi',layer:'surface',name:'鬼头刀',shape:'mahi',color:'#328c89',belly:'#e4c553',grounds:{'flying-fish':4,'rose-swell':1},habitat:'长屿水道暖流',food:['sardine','minnow','spoon','live-scad','popper'],length:[.61,1.22],mass:8.1,fight:'jump',rarity:'uncommon',periods:['dawn','day'],weather:['clear','wind']},
  {id:'flying-fish',layer:'surface',name:'斑鳍飞鱼',shape:'flying',color:'#527b9f',belly:'#e0e8dd',grounds:{'flying-fish':5},habitat:'长屿水道表层',food:['shrimp','worm','spoon','feather'],length:[.22,.39],mass:10,fight:'jump',rarity:'common',periods:['day','dusk'],weather:['clear','wind']},
  {id:'star-trevally',name:'星点鲹',shape:'mackerel',color:'#315c75',belly:'#a4d6d0',grounds:{'star-tide':6,'lantern-gyre':5},habitat:'星潮海夜间的亮潮',food:['shrimp','sardine','spoon','jig','feather'],length:[.34,.67],mass:16,fight:'dash',rarity:'common',periods:['dusk','night'],weather:['clear','cloud']},
  {id:'marbled-rockfish',substrate:'rock',behaviour:'reef',layer:'bottom',name:'褐菖鲉',shape:'grouper',color:'#744e42',belly:'#d8b993',grounds:{coast:4},habitat:'礁壁阴面，晨昏贴底',food:['worm','shrimp','jig','squid'],length:[.18,.36],mass:21,fight:'dive',rarity:'common',periods:['dusk','night'],weather:['cloud','fog']},
  {id:'japanese-flounder',substrate:'sand',layer:'bottom',name:'牙鲆',shape:'flatfish',color:'#777054',belly:'#dcdacc',grounds:{coast:4},habitat:'礁脚与沙底交界',food:['worm','shrimp','sardine','jig','squid'],length:[.31,.84],mass:12,fight:'dive',rarity:'uncommon',periods:['dawn','day'],weather:['cloud','wind']},
  {id:'giant-grouper',substrate:'rock',behaviour:'reef',layer:'deep',name:'龙趸',shape:'grouper',color:'#6f6653',belly:'#bdb294',grounds:{coast:1},habitat:'近岸深礁，大鱼守在饵鱼群下',food:['live-scad','sardine','jig','squid'],length:[1.22,2.47],mass:22,fight:'dive',rarity:'rare',periods:['dawn','dusk'],weather:['cloud','rain'],trophy:true},
  {id:'albacore',layer:'deep',name:'长鳍金枪鱼',shape:'tuna',color:'#2c536a',belly:'#cfdae1',grounds:{offshore:3,'squall-passage':2},habitat:'外海潮线的凉水一侧',food:['sardine','spoon','jig','live-scad','feather'],length:[.66,1.18],mass:17,fight:'dash',rarity:'uncommon',periods:['dawn','day'],weather:['wind','cloud']},
  {id:'bluefin',name:'蓝鳍金枪鱼',shape:'tuna',color:'#264361',belly:'#c4d1cf',grounds:{offshore:1},habitat:'外海潮线，沙丁鱼群外围',food:['live-scad','sardine','jig','squid'],length:[1.5,2.96],mass:17,fight:'dash',rarity:'rare',periods:['dawn','day'],weather:['cloud','wind'],trophy:true},
  {id:'yellowtail',name:'黄尾鰤',shape:'mackerel',color:'#466d72',belly:'#d8d6ab',grounds:{'cloud-mirror':3,'rose-swell':3},habitat:'云镜海与回帆海盆相接的潮头',food:['sardine','spoon','minnow','live-scad','popper'],length:[.46,1.08],mass:16,fight:'dash',rarity:'common',periods:['dawn','day'],weather:['clear','wind']},
  {id:'halfbeak',layer:'surface',name:'银针鱼',shape:'needle',color:'#6c969b',belly:'#dce6db',grounds:{'cloud-mirror':5},habitat:'云镜海的静水表层',food:['shrimp','worm','spoon','feather'],length:[.21,.40],mass:4.8,fight:'jump',rarity:'common',periods:['dawn','day'],weather:['clear','fog']},
  {id:'japanese-barracuda',name:'魣鱼',shape:'pike',color:'#668681',belly:'#d4d9c6',grounds:{'cloud-mirror':3},habitat:'云镜海的静水和小鱼外缘',food:['sardine','minnow','spoon','live-scad','feather'],length:[.36,.79],mass:6.8,fight:'dash',rarity:'uncommon',periods:['dawn','dusk'],weather:['cloud','fog']},
  {id:'gurnard',substrate:'sand',layer:'bottom',name:'红娘鱼',shape:'gurnard',color:'#b26c55',belly:'#e7c1a3',grounds:{'rose-swell':4},habitat:'回帆海盆的沙砾底',food:['shrimp','worm','jig','clam'],length:[.20,.47],mass:15,fight:'dive',rarity:'common',periods:['dawn','day'],weather:['clear','cloud']},
  {id:'greater-amberjack',layer:'deep',name:'高体鰤',shape:'tuna',color:'#52635d',belly:'#d2c7a4',grounds:{'cloud-mirror':1,'rose-swell':2},habitat:'云镜清水和晚霞长涌的深侧',food:['live-scad','sardine','jig','squid'],length:[1.05,1.92],mass:15,fight:'dive',rarity:'rare',periods:['dawn','dusk'],weather:['wind','cloud'],trophy:true},
  {id:'wahoo',layer:'surface',name:'刺鲅',shape:'pike',color:'#386d89',belly:'#c1d2cf',grounds:{'rose-swell':3,'flying-fish':2},habitat:'暖水的长涌与浪峰外缘',food:['sardine','spoon','minnow','live-scad','popper'],length:[.86,1.63],mass:7.9,fight:'dash',rarity:'uncommon',periods:['dawn','day'],weather:['clear','wind']},
  {id:'cutlassfish',layer:'surface',name:'带鱼',shape:'ribbon',color:'#7693a3',belly:'#dfdfdf',grounds:{'star-tide':5,'lantern-gyre':2},habitat:'星潮海，入夜后浮到表层',food:['sardine','spoon','shrimp','jig','squid'],length:[.61,1.25],mass:1.3,fight:'dive',rarity:'common',periods:['dusk','night'],weather:['cloud','fog']},
  {id:'bigeye-tuna',layer:'deep',name:'大眼金枪鱼',shape:'tuna',color:'#304b62',belly:'#b6c9d0',grounds:{'star-tide':2},habitat:'星潮海深水，入夜随鱼群上浮',food:['live-scad','sardine','jig','squid'],length:[1.22,2.16],mass:17,fight:'dive',rarity:'rare',periods:['dusk','night'],weather:['cloud','clear'],trophy:true},
  {id:'swordfish',layer:'deep',name:'剑鱼',shape:'swordfish',color:'#3c5465',belly:'#c3c6bd',grounds:{'rose-swell':1,'star-tide':2,'lantern-gyre':1},habitat:'回帆海盆的暮色与星潮海夜间的鱼群外缘',food:['live-scad','sardine','jig','squid'],length:[1.65,3.15],mass:8.4,fight:'dash',rarity:'rare',periods:['dusk','night'],weather:['clear','wind'],trophy:true},
  {id:'rainbow-runner',layer:'surface',name:'纺锤鰤',shape:'mackerel',color:'#457f85',belly:'#d8d9a6',grounds:{'flying-fish':4,'verdant-atoll':2},habitat:'长屿水道暖流表层',food:['shrimp','sardine','spoon','minnow','feather'],length:[.32,.78],mass:13,fight:'dash',rarity:'common',periods:['day','dusk'],weather:['clear','wind']},
  {id:'black-marlin',layer:'deep',name:'黑枪鱼',shape:'marlin',color:'#2b5266',belly:'#bbcbd4',grounds:{'flying-fish':1},habitat:'长屿水道的暖流深侧，追猎受惊的小鱼',food:['live-scad','sardine','minnow','popper'],length:[2.08,3.72],mass:6.4,fight:'jump',rarity:'rare',periods:['day','dusk'],weather:['clear','wind'],trophy:true},
  {id:'lanternbelly',layer:'surface',name:'发光鲷',shape:'bream',color:'#9b7b73',belly:'#e8d3bd',grounds:{'lantern-gyre':5},habitat:'南回海盆，环流之夜的浮游生物层',food:['shrimp','worm','spoon'],length:[.11,.23],mass:18,fight:'school',rarity:'common',periods:['dusk','night'],weather:['fog','cloud']},
  {id:'oilfish',layer:'deep',name:'棘鳞蛇鲭',shape:'pike',color:'#514e54',belly:'#b1aca6',grounds:{'lantern-gyre':2},habitat:'南回海盆暖涡深处，夜间升到鱼群下方',food:['live-scad','sardine','jig','squid'],length:[1.12,2.3],mass:7.2,fight:'dive',rarity:'rare',periods:['night'],weather:['fog','cloud'],trophy:true},
  {id:'atlantic-herring',name:'大西洋鲱',shape:'silver',color:'#557b89',belly:'#dbded5',grounds:{'squall-passage':5},habitat:'风暴海峡，长涌穿过海岬的流带',food:['shrimp','worm','spoon','feather'],length:[.21,.39],mass:11,fight:'school',rarity:'common',periods:['dawn','day'],weather:['cloud','wind']},
  {id:'yellowfin',name:'黄鳍金枪鱼',shape:'tuna',color:'#285c73',belly:'#d4cb85',grounds:{'squall-passage':2},habitat:'风暴海峡，雨墙之外的鲱群外缘',food:['live-scad','sardine','jig','popper'],length:[1.22,2.28],mass:17,fight:'dash',rarity:'rare',periods:['dawn','day'],weather:['wind','clear'],trophy:true},
  {id:'fusilier',name:'蓝黄梅鲷',shape:'silver',color:'#578dad',belly:'#dddca2',grounds:{'verdant-atoll':6},habitat:'浮翠环礁，外礁上方的水层',food:['shrimp','worm','spoon','feather'],length:[.17,.34],mass:13,fight:'school',rarity:'common',periods:['day'],weather:['clear','cloud']},
  {id:'giant-trevally',name:'浪人鲹',shape:'tuna',color:'#526c73',belly:'#ced3bd',grounds:{'verdant-atoll':2},habitat:'浮翠环礁外礁，梅鲷和纺锤鰤群外围',food:['live-scad','sardine','minnow','jig','popper'],length:[1.04,1.70],mass:16,fight:'dash',rarity:'rare',periods:['dawn','dusk'],weather:['wind','rain'],trophy:true},
  {id:'capelin',layer:'surface',name:'毛鳞鱼',shape:'silver',color:'#708c75',belly:'#d1d9c0',grounds:{'polar-drift':6},habitat:'北冕外海，薄冰外侧的冷水',food:['shrimp','worm','spoon','feather'],length:[.13,.24],mass:8,fight:'school',rarity:'common',periods:['dawn','day'],weather:['cloud','fog']},
  {id:'pacific-halibut',substrate:'sand',layer:'bottom',name:'太平洋大比目鱼',shape:'flatfish',color:'#696c56',belly:'#dddcd0',grounds:{'polar-drift':2},habitat:'北冕外海，冰间水道的深槽',food:['live-scad','sardine','jig','squid'],length:[1.20,2.68],mass:15,fight:'dive',rarity:'rare',periods:['dawn','day'],weather:['fog','cloud'],trophy:true},
// 近岸礁缘
  {id:'sand-whiting',substrate:'sand',layer:'bottom',name:'多鳞鱚',shape:'silver',color:'#aa9c78',belly:'#eee5c7',grounds:{coast:5,'cloud-mirror':2},habitat:'浪花退去后，在礁脚外的白沙滩拱食小虫',food:['worm','shrimp'],length:[0.14,0.32],mass:8.8,fight:'dash',rarity:'common',periods:['dawn','day'],weather:['clear','cloud']},
  {id:'fat-greenling',substrate:'rock',behaviour:'reef',layer:'bottom',name:'大泷六线鱼',shape:'bass',color:'#756a45',belly:'#cabd88',grounds:{coast:4},habitat:'贴着褐藻根游动，伏在石缝口等小虾',food:['shrimp','worm','jig'],length:[0.2,0.52],mass:13,fight:'dive',rarity:'common',periods:['dawn','dusk'],weather:['cloud','wind']},
  {id:'yellowfin-seabream',substrate:'sand',layer:'bottom',name:'黄鳍鲷',shape:'bream',color:'#a49563',belly:'#eee0aa',grounds:{coast:4,'verdant-atoll':2},habitat:'在碎贝滩翻找贝肉，黄鳍掠过潮沟边',food:['clam','shrimp','worm'],length:[0.21,0.48],mass:23,fight:'dive',rarity:'common',periods:['day','dusk'],weather:['clear','rain']},
  {id:'sand-lance',behaviour:'glide',name:'玉筋鱼',shape:'needle',color:'#769277',belly:'#e2e3cb',grounds:{coast:4,offshore:2},habitat:'晴光下从细沙里钻出，结成细长鱼带',food:['feather','shrimp'],length:[0.11,0.22],mass:3.7,fight:'school',rarity:'common',periods:['dawn','day'],weather:['clear','cloud']},
  {id:'black-rockfish',substrate:'rock',behaviour:'reef',layer:'bottom',name:'许氏平鲉',shape:'grouper',color:'#4d5249',belly:'#a9ad96',grounds:{coast:3},habitat:'礁石背阳侧的暗缝，常从缝口短促扑饵',food:['squid','sardine','jig'],length:[0.23,0.55],mass:17,fight:'dive',rarity:'uncommon',periods:['dusk','night'],weather:['cloud','fog']},
  {id:'shortsnout-tonguesole',substrate:'silt',layer:'bottom',name:'短吻红舌鳎',shape:'flatfish',color:'#9b715b',belly:'#ead4ba',grounds:{coast:3,'rose-swell':1},habitat:'淤泥覆着碎贝的浅坪，贴底沿沟觅食',food:['worm','clam'],length:[0.22,0.48],mass:6.1,fight:'dive',rarity:'uncommon',periods:['dusk','night'],weather:['cloud','rain']},
  {id:'crescent-sweetlips',substrate:'sand',layer:'bottom',name:'花尾胡椒鲷',shape:'bream',color:'#858477',belly:'#e2d6ae',grounds:{coast:2,'verdant-atoll':1},habitat:'日落后从石壁下游到砂砾带找虾蟹',food:['shrimp','clam','squid'],length:[0.28,0.65],mass:17,fight:'dive',rarity:'uncommon',periods:['dusk','night'],weather:['cloud','clear']},
  {id:'striped-knifejaw',substrate:'rock',behaviour:'reef',layer:'bottom',name:'条石鲷',shape:'bream',color:'#7d8791',belly:'#d8dce0',grounds:{coast:2},habitat:'沿浪脚的藤壶带啃硬壳，粗黑横纹在清水中格外醒目',food:['clam'],length:[0.34,0.7],mass:24,fight:'dive',rarity:'rare',periods:['dawn','day'],weather:['clear']},
  {id:'asian-sheepshead-wrasse',substrate:'rock',behaviour:'reef',layer:'bottom',name:'瘤鲷',shape:'bass',color:'#794c4b',belly:'#d99a81',grounds:{coast:1},habitat:'老礁的陡坎下有碎壳堆，大鱼在此咬碎贝类',food:['clam','shrimp'],length:[0.62,1.24],mass:17,fight:'dive',rarity:'rare',periods:['day','dusk'],weather:['cloud','wind']},
  // 近海潮线
  {id:'pacific-saury',behaviour:'glide',layer:'surface',name:'秋刀鱼',shape:'needle',color:'#526f84',belly:'#d6dfdf',grounds:{offshore:5,'rose-swell':2},habitat:'潮线冷水一侧，细长鱼身贴着浮屑追食',food:['feather','shrimp'],length:[0.22,0.36],mass:4.8,fight:'school',rarity:'common',periods:['dawn','night'],weather:['clear','cloud']},
  {id:'round-scad',behaviour:'run',name:'蓝圆鲹',shape:'mackerel',color:'#587e8a',belly:'#dddcc9',grounds:{offshore:5,'flying-fish':1},habitat:'群游在两股水色的交界，常抢食细小拟饵',food:['feather','shrimp','spoon'],length:[0.19,0.38],mass:12,fight:'school',rarity:'common',periods:['day','dusk'],weather:['cloud','wind']},
  {id:'japanese-anchovy',layer:'surface',name:'日本鳀',shape:'silver',color:'#637e84',belly:'#d9e1d0',grounds:{offshore:4,'cloud-mirror':2},habitat:'聚在漂沫下方吃小虾，受惊时整群急转',food:['shrimp','feather'],length:[0.09,0.16],mass:6,fight:'school',rarity:'common',periods:['dawn','dusk'],weather:['clear','cloud']},
  {id:'silver-pomfret',behaviour:'glide',name:'银鲳',shape:'bream',color:'#98a4a6',belly:'#e0dfd3',grounds:{offshore:3,'rose-swell':1},habitat:'暖流边缘随水母和微小虾群缓游',food:['shrimp','squid'],length:[0.18,0.39],mass:23,fight:'dash',rarity:'common',periods:['day','dusk'],weather:['cloud','fog']},
  {id:'oriental-bonito',name:'东方狐鲣',shape:'tuna',color:'#415f75',belly:'#cbd5cb',grounds:{offshore:3,'squall-passage':1},habitat:'浪线外追逐银色小鱼，咬饵后常沿潮横走',food:['feather','minnow','sardine'],length:[0.35,0.74],mass:14,fight:'dash',rarity:'uncommon',periods:['dawn','day'],weather:['wind','clear']},
  {id:'japanese-spanish-mackerel',name:'蓝点马鲛',shape:'pike',color:'#517b88',belly:'#c8d9d6',grounds:{offshore:3,'rose-swell':2},habitat:'沿岬外急潮斜切饵鱼群，身侧散布青黑小点',food:['sardine','minnow','spoon'],length:[0.48,1.2],mass:6.5,fight:'dash',rarity:'uncommon',periods:['dawn','dusk'],weather:['wind','cloud']},
  {id:'pacific-pomfret',layer:'deep',name:'日本乌鲂',shape:'bream',color:'#535e6c',belly:'#aeb7bb',grounds:{offshore:2,'star-tide':1},habitat:'暮色里由深处接近潮线，跟着鱿鱼走',food:['squid','jig'],length:[0.29,0.61],mass:23,fight:'dash',rarity:'uncommon',periods:['dusk','night'],weather:['cloud','fog']},
  {id:'longtail-tuna',name:'长尾金枪鱼',shape:'tuna',color:'#365467',belly:'#ccd2ce',grounds:{offshore:2},habitat:'沿外海水色锋面折返扑饵，尾柄窄而有力',food:['live-scad','feather'],length:[0.65,1.36],mass:15,fight:'dash',rarity:'rare',periods:['dawn','day'],weather:['clear','cloud']},
  {id:'striped-marlin',layer:'surface',name:'条纹枪鱼',shape:'marlin',color:'#415f86',belly:'#cad4d9',grounds:{offshore:1},habitat:'浮木外侧有小鱼被赶出水面，枪吻紧随鱼群扫过',food:['live-scad','popper'],length:[1.72,3.28],mass:6.2,fight:'jump',rarity:'rare',periods:['day','dusk'],weather:['wind'],trophy:true},
  // 云镜海
  {id:'flathead-mullet',substrate:'silt',layer:'bottom',name:'鲻鱼',shape:'silver',color:'#787e71',belly:'#d6d5b4',grounds:{'cloud-mirror':5,coast:2},habitat:'云影下的小湾口，成群沿泥质浅滩缓慢觅食',food:['worm','shrimp'],length:[0.26,0.65],mass:13,fight:'jump',rarity:'common',periods:['dawn','day'],weather:['clear','fog']},
  {id:'gizzard-shad',layer:'surface',name:'斑鰶',shape:'silver',color:'#718b91',belly:'#d6d9c7',grounds:{'cloud-mirror':5,offshore:1},habitat:'湾口回水里，成群在水面附近拣食',food:['shrimp','feather'],length:[0.16,0.29],mass:12,fight:'school',rarity:'common',periods:['dawn','day'],weather:['cloud','rain']},
  {id:'japanese-silver-biddy',substrate:'silt',layer:'bottom',name:'日本银鲈',shape:'bream',color:'#9b9c89',belly:'#ebe5c5',grounds:{'cloud-mirror':4,coast:1},habitat:'清浅沙泥上伸嘴吸食，用细虫饵顺流探底',food:['worm','shrimp','clam'],length:[0.13,0.27],mass:16,fight:'dive',rarity:'common',periods:['day','dusk'],weather:['clear','fog']},
  {id:'spear-goby',substrate:'silt',layer:'bottom',name:'矛尾复虾虎鱼',shape:'bass',color:'#847655',belly:'#d4c697',grounds:{'cloud-mirror':4},habitat:'软泥潮沟的洞口，会贴底短冲叼住虫饵',food:['worm','shrimp'],length:[0.15,0.36],mass:9,fight:'dive',rarity:'common',periods:['dusk','night'],weather:['cloud','rain']},
  {id:'silver-stripe-round-herring',behaviour:'glide',layer:'surface',name:'银带圆腹鲱',shape:'silver',color:'#668798',belly:'#e1e0cc',grounds:{'cloud-mirror':3,'verdant-atoll':1},habitat:'水面平静时在背风侧汇成亮带',food:['feather','shrimp'],length:[0.075,0.14],mass:7,fight:'school',rarity:'uncommon',periods:['dawn','day'],weather:['clear','fog']},
  {id:'bartail-flathead',substrate:'sand',layer:'bottom',name:'斑尾鲬',shape:'gurnard',color:'#857b59',belly:'#d2c59a',grounds:{'cloud-mirror':3},habitat:'伏在浅沙坡上只露双眼，伏击擦底而过的小鱼',food:['sardine','minnow','jig'],length:[0.27,0.72],mass:8,fight:'dive',rarity:'uncommon',periods:['dawn','dusk'],weather:['clear','cloud']},
  {id:'threeline-grunt',name:'三线矶鲈',shape:'bass',color:'#898360',belly:'#e2d7ad',grounds:{'cloud-mirror':3,coast:2},habitat:'从水下岩脊背后成群绕出，在背流处找小虾',food:['shrimp','squid','feather'],length:[0.21,0.44],mass:15,fight:'dash',rarity:'uncommon',periods:['dawn','dusk'],weather:['cloud','wind']},
  {id:'miiuy-croaker',layer:'deep',name:'鮸鱼',shape:'bass',color:'#736f65',belly:'#dcd0ac',grounds:{'cloud-mirror':2},habitat:'混水与清水交汇的深沟口，暮色中顺潮觅食',food:['squid','sardine'],length:[0.45,1.04],mass:12,fight:'dive',rarity:'rare',periods:['dusk','night'],weather:['cloud','rain']},
  {id:'striped-bass',name:'条纹狼鲈',shape:'bass',color:'#697d73',belly:'#e3e2c7',grounds:{'cloud-mirror':1},habitat:'水道交汇处逆潮埋伏，顺流掠过的水面饵会引它上冲',food:['popper','live-scad'],length:[0.55,1.3],mass:14,fight:'jump',rarity:'rare',periods:['dawn','dusk'],weather:['fog','wind']},
  // 回帆海盆
  {id:'threadfin-bream',substrate:'sand',layer:'bottom',name:'日本金线鱼',shape:'bream',color:'#c48179',belly:'#efd7a9',grounds:{'rose-swell':5},habitat:'涌浪下的砂底有小群金线鱼，用虾守住缓坡',food:['shrimp','worm'],length:[0.15,0.31],mass:15,fight:'dive',rarity:'common',periods:['day','dusk'],weather:['clear','cloud']},
  {id:'yellowback-seabream',substrate:'sand',layer:'bottom',name:'黄背牙鲷',shape:'bream',color:'#b99475',belly:'#e7d8c8',grounds:{'rose-swell':4},habitat:'斜阳照到的砾石坡，沿坡肩寻虾和小鱼',food:['shrimp','sardine','squid'],length:[0.21,0.45],mass:20,fight:'dash',rarity:'common',periods:['day','dusk'],weather:['cloud','wind']},
  {id:'european-plaice',substrate:'sand',layer:'bottom',name:'欧洲鲽',shape:'flatfish',color:'#877253',belly:'#e4dfc9',grounds:{'rose-swell':4,'polar-drift':1},habitat:'砾沙交界的暗斑里潜伏，口小，常贴底吸贝',food:['clam','worm'],length:[0.25,0.67],mass:10.7,fight:'dive',rarity:'common',periods:['day','dusk'],weather:['cloud','wind']},
  {id:'japanese-goatfish',substrate:'sand',behaviour:'bottom',layer:'bottom',name:'日本绯鲤',shape:'silver',color:'#b77c63',belly:'#e7ceab',grounds:{'rose-swell':4},habitat:'沙纹之间用须拨出小虫，鱼群会一路拱向缓坡',food:['worm','shrimp'],length:[0.13,0.24],mass:14,fight:'school',rarity:'common',periods:['dawn','day'],weather:['clear','cloud']},
  {id:'red-tilefish',substrate:'silt',layer:'bottom',name:'日本方头鱼',shape:'bass',color:'#b77676',belly:'#e5c2ab',grounds:{'rose-swell':3},habitat:'砂泥斜坡的小洞外，停下的鱿鱼条容易被衔走',food:['squid','shrimp','jig'],length:[0.23,0.49],mass:13,fight:'dive',rarity:'uncommon',periods:['dawn','dusk'],weather:['clear','cloud']},
  {id:'threadfin-porgy',substrate:'sand',layer:'bottom',name:'二长棘犁齿鲷',shape:'bream',color:'#b87b70',belly:'#e5d7b7',grounds:{'rose-swell':3,coast:1},habitat:'在砂砾与岩块之间巡游，沿着碎壳印找食',food:['clam','shrimp','jig'],length:[0.18,0.35],mass:21,fight:'dive',rarity:'uncommon',periods:['day','dusk'],weather:['clear','wind']},
  {id:'filefish',behaviour:'shoal',layer:'surface',name:'绿鳍马面鲀',shape:'bream',color:'#767f72',belly:'#c6c3a2',grounds:{'rose-swell':3,offshore:1},habitat:'徘徊在漂浮藻束旁，常小口啄取钩尖的软饵',food:['clam','squid','shrimp'],length:[0.2,0.39],mass:16,fight:'dash',rarity:'uncommon',periods:['day','dusk'],weather:['clear','cloud']},
  {id:'common-dentex',substrate:'rock',layer:'bottom',name:'犬齿鲷',shape:'bream',color:'#a18e90',belly:'#d7c7bd',grounds:{'rose-swell':1},habitat:'落潮的岩坎顶端守着小鱼，长牙会从侧面截住活饵',food:['live-scad','jig'],length:[0.46,0.92],mass:18,fight:'dash',rarity:'rare',periods:['dawn','dusk'],weather:['wind','clear']},
  {id:'white-croaker',substrate:'silt',layer:'bottom',name:'白姑鱼',shape:'bass',color:'#95937d',belly:'#e9e0ba',grounds:{'rose-swell':2},habitat:'浑水翻过缓坡后成群出沟，跟着沉降的虾或鱿鱼条',food:['shrimp','squid'],length:[0.23,0.46],mass:14,fight:'dive',rarity:'rare',periods:['dusk','night'],weather:['rain','storm']},
  // 星潮海
  {id:'red-bigeye',layer:'deep',name:'短尾大眼鲷',shape:'bream',color:'#b9625c',belly:'#edb4a0',grounds:{'star-tide':5,'lantern-gyre':1},habitat:'从暗礁外侧上浮，大眼在弱光里寻找细虾',food:['shrimp','squid'],length:[0.14,0.29],mass:20,fight:'dash',rarity:'common',periods:['dusk','night'],weather:['cloud','clear']},
  {id:'crimson-snapper',name:'红鳍笛鲷',shape:'bream',color:'#b25e59',belly:'#ebbdad',grounds:{'star-tide':4,'verdant-atoll':1},habitat:'暮色中离开礁洞，在亮潮与暗水的接缝找饵',food:['shrimp','sardine','jig'],length:[0.25,0.65],mass:20,fight:'dive',rarity:'common',periods:['dusk','night'],weather:['clear','wind']},
  {id:'striped-cardinalfish',substrate:'silt',layer:'bottom',name:'宽条天竺鲷',shape:'silver',color:'#956f62',belly:'#dfbcab',grounds:{'star-tide':4},habitat:'贴着暗礁外围的沙泥觅食，细虫和小虾最合口',food:['worm','shrimp'],length:[0.065,0.1],mass:17,fight:'school',rarity:'common',periods:['dusk','night'],weather:['cloud','fog']},
  {id:'european-hake',layer:'deep',name:'欧洲无须鳕',shape:'pike',color:'#737b81',belly:'#d4d8d7',grounds:{'star-tide':3,offshore:1},habitat:'天暗后从陆架斜坡上游，沿途追鱼和鱿鱼',food:['sardine','squid','jig'],length:[0.35,0.92],mass:9.3,fight:'dive',rarity:'common',periods:['dusk','night'],weather:['cloud','wind']},
  {id:'daggertooth-pike-conger',substrate:'silt',layer:'bottom',name:'海鳗',shape:'eel',color:'#697078',belly:'#d0c9b5',grounds:{'star-tide':3,coast:1},habitat:'夜里游出泥底洞穴，在潮沟口咬住鱼片',food:['sardine','squid'],length:[0.55,1.55],mass:1.9,fight:'dive',rarity:'uncommon',periods:['night'],weather:['cloud','rain']},
  {id:'striped-eel-catfish',substrate:'rock',behaviour:'bottom',layer:'bottom',name:'线纹鳗鲶',shape:'eel',color:'#665851',belly:'#d7ba88',grounds:{'star-tide':3,'verdant-atoll':1},habitat:'沿石脚的小群紧贴海底，循着虫饵和贝肉找食',food:['worm','clam','shrimp'],length:[0.14,0.29],mass:8.5,fight:'school',rarity:'uncommon',periods:['dusk','night'],weather:['cloud','clear']},
  {id:'splendid-alfonsino',layer:'deep',name:'红金眼鲷',shape:'bream',color:'#bb645f',belly:'#eeb8ac',grounds:{'star-tide':2,'lantern-gyre':1},habitat:'在海山外壁上方随虾群上浮，金色大眼迎着微光',food:['shrimp','squid','jig'],length:[0.23,0.47],mass:22,fight:'dive',rarity:'uncommon',periods:['dusk','night'],weather:['fog','cloud']},
  {id:'pineconefish',substrate:'rock',behaviour:'reef',layer:'bottom',name:'日本松球鱼',shape:'bream',color:'#a28b48',belly:'#ddc784',grounds:{'star-tide':2},habitat:'礁洞外的黑水里追小虾，颌下微光时隐时现',food:['shrimp'],length:[0.09,0.16],mass:25,fight:'dive',rarity:'rare',periods:['night'],weather:['clear','fog']},
  {id:'european-conger',substrate:'rock',behaviour:'reef',layer:'bottom',name:'欧洲康吉鳗',shape:'eel',color:'#585c66',belly:'#bdc1b8',grounds:{'star-tide':1},habitat:'沉船骨架旁的礁孔，暗下来后大鱼才离洞觅食',food:['squid','sardine'],length:[1.05,2.36],mass:3.2,fight:'dive',rarity:'rare',periods:['night'],weather:['rain','cloud']},
// 南回海盆：暖涡汇拢饵群，入夜后上层出现追小鱼和鱿鱼的猎手。
  {id:'bigeye-scad',layer:'surface',name:'大眼圆鲹',shape:'silver',color:'#537f82',belly:'#e2e1bc',grounds:{'lantern-gyre':5,'flying-fish':2},habitat:'暖涡的明暗交界，天色暗时成群靠近水面',food:['shrimp','feather'],length:[.16,.32],mass:14,fight:'school',rarity:'common',periods:['dusk','night'],weather:['clear','cloud']},
  {id:'mackerel-scad',layer:'surface',name:'鲭圆鲹',shape:'mackerel',color:'#3c778a',belly:'#dce5d9',grounds:{'lantern-gyre':4,offshore:2},habitat:'涡流外圈的迎流面，鱼群擦着浪脊穿行',food:['shrimp','feather','spoon'],length:[.22,.39],mass:11,fight:'school',rarity:'common',periods:['dawn','day'],weather:['wind','cloud']},
  {id:'oceanic-triggerfish',behaviour:'shoal',layer:'surface',name:'粗鳞鳞鲀',shape:'bream',color:'#596d78',belly:'#b5c4bf',grounds:{'lantern-gyre':4,'verdant-atoll':1},habitat:'漂木和漂藻的阴影里，绕着碎屑啄食',food:['shrimp','clam','squid'],length:[.21,.48],mass:25,fight:'dive',rarity:'common',periods:['day'],weather:['clear','cloud']},
  {id:'pilotfish',behaviour:'glide',layer:'surface',name:'舟鰤',shape:'mackerel',color:'#3f6977',belly:'#c7d8d1',grounds:{'lantern-gyre':3,'flying-fish':1},habitat:'随大鱼和漂浮物巡游，在尾流里拣食',food:['shrimp','sardine','feather'],length:[.21,.52],mass:14,fight:'dash',rarity:'common',periods:['dawn','day'],weather:['clear','wind']},
  {id:'bigeye-trevally',name:'六带鲹',shape:'tuna',color:'#4b6462',belly:'#d4d1a8',grounds:{'lantern-gyre':3,'verdant-atoll':2},habitat:'暖涡靠外礁的一侧，傍晚离群追逐小鱼',food:['sardine','live-scad','minnow'],length:[.39,.91],mass:18,fight:'dash',rarity:'uncommon',periods:['dusk','night'],weather:['rain','cloud']},
  {id:'atlantic-pomfret',layer:'deep',name:'大西洋乌鲂',shape:'bream',color:'#5a6376',belly:'#bac9ce',grounds:{'lantern-gyre':3,offshore:1},habitat:'暖涡外较凉的一层，随小鱿鱼群向上追食',food:['squid','jig','sardine'],length:[.31,.69],mass:20,fight:'dive',rarity:'uncommon',periods:['dusk','night'],weather:['wind','cloud']},
  {id:'almaco-jack',behaviour:'run',layer:'deep',name:'高鳍鰤',shape:'tuna',color:'#526451',belly:'#cfceb1',grounds:{'lantern-gyre':2,'flying-fish':1},habitat:'潮线漂木下的深侧，突然加速穿过饵群',food:['live-scad','jig','squid'],length:[.50,1.27],mass:17,fight:'dive',rarity:'uncommon',periods:['dawn','day'],weather:['wind','clear']},
  {id:'escolar',layer:'deep',name:'异鳞蛇鲭',shape:'pike',color:'#423d4b',belly:'#827f86',grounds:{'lantern-gyre':2},habitat:'涡心外的暗水，夜里随鱿鱼上浮',food:['squid','live-scad'],length:[.73,1.70],mass:14,fight:'dive',rarity:'rare',periods:['night'],weather:['cloud','fog']},
  {id:'longnose-lancetfish',layer:'deep',name:'长吻帆蜥鱼',shape:'pike',color:'#577b98',belly:'#c7dce4',grounds:{'lantern-gyre':1,'star-tide':1},habitat:'深水暖涡的外缘，夜里会浮近失群的饵鱼',food:['squid','sardine'],length:[.76,1.63],mass:4.6,fight:'dash',rarity:'rare',periods:['night'],weather:['rain','wind']},

  // 风暴海峡：过峡的鱼群与背风沙槽里的底栖鱼分食不同钓饵。
  {id:'atlantic-mackerel',behaviour:'run',layer:'surface',name:'大西洋鲭',shape:'mackerel',color:'#377b80',belly:'#ccdce0',grounds:{'squall-passage':5,offshore:2},habitat:'峡口浪脊的碎白水下，一整列鱼掠过潮头',food:['feather','spoon','sardine'],length:[.23,.46],mass:12,fight:'school',rarity:'common',periods:['dawn','day'],weather:['wind','cloud']},
  {id:'haddock',substrate:'sand',layer:'bottom',name:'黑线鳕',shape:'cod',color:'#79758a',belly:'#cdd2ce',grounds:{'squall-passage':4,'polar-drift':1},habitat:'背风岬的沙砾底，在石缝间寻贝和蠕虫',food:['clam','worm','shrimp'],length:[.29,.69],mass:12,fight:'dive',rarity:'common',periods:['day','dusk'],weather:['cloud','fog']},
  {id:'grey-gurnard',substrate:'sand',layer:'bottom',name:'灰鲂鮄',shape:'gurnard',color:'#8a7968',belly:'#d5c6ae',grounds:{'squall-passage':4,coast:1},habitat:'岬角回水的细砂，胸鳍探过沙里的小虾',food:['shrimp','worm','jig'],length:[.19,.44],mass:11,fight:'dive',rarity:'common',periods:['day','dusk'],weather:['cloud','wind']},
  {id:'whiting',substrate:'silt',behaviour:'bottom',layer:'bottom',name:'牙鳕',shape:'cod',color:'#8d8674',belly:'#e4d9c4',grounds:{'squall-passage':4},habitat:'两道涌浪之间的软底槽，常在小虾附近结群',food:['shrimp','worm','squid'],length:[.21,.48],mass:10,fight:'school',rarity:'common',periods:['dusk','night'],weather:['rain','cloud']},
  {id:'bluefish',name:'跳鲈',shape:'bass',color:'#416f77',belly:'#ccd8ce',grounds:{'squall-passage':3,'rose-swell':1},habitat:'碎浪外侧的饵鱼群，从下方撞进队列',food:['sardine','minnow','popper'],length:[.35,.94],mass:12,fight:'jump',rarity:'uncommon',periods:['dawn','dusk'],weather:['wind','rain']},
  {id:'atlantic-bonito',name:'大西洋狐鲣',shape:'tuna',color:'#385a7a',belly:'#d0d3ce',grounds:{'squall-passage':3,offshore:1},habitat:'侧流与长浪交叉处，追逐被水流挤紧的鲱群',food:['live-scad','jig','feather'],length:[.42,.88],mass:15,fight:'dash',rarity:'uncommon',periods:['dawn','day'],weather:['wind','clear']},
  {id:'saithe',name:'青鳕',shape:'cod',color:'#424f57',belly:'#c3c9bb',grounds:{'squall-passage':3,'polar-drift':1},habitat:'风口外的暗礁，上升流把饵鱼推过石脊',food:['minnow','jig','sardine'],length:[.38,1.01],mass:11,fight:'dive',rarity:'uncommon',periods:['day','dusk'],weather:['wind','storm']},
  {id:'wreckfish',substrate:'rock',behaviour:'reef',layer:'deep',name:'大西洋多锯鲈',shape:'grouper',color:'#5f5d57',belly:'#a49682',grounds:{'squall-passage':2},habitat:'峡口的陡峭石坎，幼鱼也会随大块漂木活动',food:['squid','live-scad','jig'],length:[.79,1.68],mass:21,fight:'dive',rarity:'rare',periods:['dawn','dusk'],weather:['fog','cloud'],trophy:true},
  {id:'meagre',name:'大西洋石首鱼',shape:'bass',color:'#6b7377',belly:'#cebd9a',grounds:{'squall-passage':2},habitat:'岬后浑水与清潮相接处，天暗时截食鲱鱼',food:['live-scad','squid','minnow'],length:[.81,1.78],mass:13,fight:'dash',rarity:'rare',periods:['dusk','night'],weather:['rain','storm'],trophy:true},

  // 浮翠环礁：潮沟、藻毯和环礁外坡各有不同的摄食鱼。
  {id:'bluestripe-snapper',name:'四线笛鲷',shape:'bream',color:'#c4a444',belly:'#ead9a2',grounds:{'verdant-atoll':5},habitat:'环礁外的珊瑚枝上，黄蓝色的小群沿礁边移动',food:['shrimp','squid','feather'],length:[.17,.32],mass:17,fight:'school',rarity:'common',periods:['dusk','night'],weather:['clear','cloud']},
  {id:'striped-goatfish',substrate:'sand',layer:'bottom',name:'条尾绯鲤',shape:'gurnard',color:'#888251',belly:'#e1caba',grounds:{'verdant-atoll':4,'cloud-mirror':1},habitat:'藻毯旁的浅沙，低头用须在沙里翻找小蟹',food:['shrimp','worm','clam'],length:[.16,.31],mass:13,fight:'dive',rarity:'common',periods:['dawn','day'],weather:['clear','cloud']},
  {id:'thumbprint-emperor',substrate:'sand',layer:'bottom',name:'指印裸颊鲷',shape:'bream',color:'#988959',belly:'#dfd2ad',grounds:{'verdant-atoll':5},habitat:'泻湖浅礁的沙窝，啄开沙里的小贝',food:['clam','shrimp','worm'],length:[.20,.45],mass:19,fight:'dive',rarity:'common',periods:['day','dusk'],weather:['clear','rain']},
  {id:'honeycomb-grouper',substrate:'rock',behaviour:'reef',layer:'bottom',name:'蜂巢石斑鱼',shape:'grouper',color:'#a3875b',belly:'#d8c79e',grounds:{'verdant-atoll':4,coast:1},habitat:'礁坪的洞口，守候游过的小鱼和虾',food:['shrimp','sardine','jig'],length:[.17,.31],mass:24,fight:'dive',rarity:'common',periods:['dawn','dusk'],weather:['clear','cloud']},
  {id:'mangrove-snapper',substrate:'silt',behaviour:'reef',name:'紫红笛鲷',shape:'bass',color:'#99645c',belly:'#dbad93',grounds:{'verdant-atoll':3},habitat:'红树气根后的小水道，天暗时伏击小鱼',food:['sardine','squid','minnow'],length:[.31,.79],mass:19,fight:'dive',rarity:'uncommon',periods:['dusk','night'],weather:['rain','cloud']},
  {id:'bluefin-trevally',name:'蓝鳍鲹',shape:'tuna',color:'#3c818a',belly:'#d0d5ae',grounds:{'verdant-atoll':3,'flying-fish':1},habitat:'环礁缺口的急潮，沿礁坡扑向漂开的饵鱼',food:['popper','live-scad','spoon'],length:[.37,.93],mass:16,fight:'dash',rarity:'uncommon',periods:['dawn','day'],weather:['wind','clear']},
  {id:'bonefish',substrate:'sand',layer:'bottom',name:'狐鰛',shape:'silver',color:'#869b94',belly:'#e2e6d9',grounds:{'verdant-atoll':3},habitat:'浅滩边缘的沙沟，小群沿沟底找沙虫',food:['shrimp','worm','clam'],length:[.32,.74],mass:10,fight:'dash',rarity:'uncommon',periods:['dawn','dusk'],weather:['clear','cloud']},
  {id:'leopard-coralgrouper',substrate:'rock',behaviour:'reef',layer:'bottom',name:'豹纹鳃棘鲈',shape:'grouper',color:'#b85946',belly:'#e3ab82',grounds:{'verdant-atoll':2},habitat:'深湾外的珊瑚断崖，从岩棚下猛冲后钻回礁穴',food:['live-scad','jig'],length:[.56,1.08],mass:19,fight:'dive',rarity:'rare',periods:['dawn'],weather:['clear','cloud']},
  {id:'red-bass',substrate:'rock',behaviour:'reef',layer:'deep',name:'双斑笛鲷',shape:'bass',color:'#9b514a',belly:'#dfae91',grounds:{'verdant-atoll':2},habitat:'外礁贴着暗水的坡脚，黄昏后沿坡向上觅食',food:['squid','live-scad'],length:[.49,.89],mass:22,fight:'dive',rarity:'rare',periods:['dusk','night'],weather:['rain','wind']},

  // 北冕外海：冰缘饵鱼、冷水洄游鱼和深沟底鱼。
  {id:'polar-cod',layer:'surface',name:'极鳕',shape:'cod',color:'#7d8275',belly:'#d1cab8',grounds:{'polar-drift':5},habitat:'薄冰下的阴影里，随水流拣食小虾',food:['shrimp','feather'],length:[.14,.30],mass:10,fight:'school',rarity:'common',periods:['day','dusk'],weather:['fog','cloud']},
  {id:'shorthorn-sculpin',substrate:'rock',layer:'bottom',name:'短角杜父鱼',shape:'gurnard',color:'#6f6556',belly:'#bda986',grounds:{'polar-drift':4},habitat:'冰岸的砾石缝，伏在底部伺机吞食',food:['shrimp','sardine','jig'],length:[.19,.45],mass:17,fight:'dive',rarity:'common',periods:['day','night'],weather:['cloud','fog']},
  {id:'arctic-flounder',substrate:'silt',layer:'bottom',name:'北极鲽',shape:'flatfish',color:'#7b785f',belly:'#d6d5c5',grounds:{'polar-drift':5},habitat:'河口冷水汇入海岸的泥底，沿底拾取小虫',food:['worm','clam','shrimp'],length:[.18,.39],mass:13,fight:'dive',rarity:'common',periods:['dawn','day'],weather:['cloud','rain']},
  {id:'rock-sole',substrate:'sand',layer:'bottom',name:'岩鲽',shape:'flatfish',color:'#86816b',belly:'#d6d3c3',grounds:{'polar-drift':4,'squall-passage':1},habitat:'冷流边缘的砂砾坡，把身子埋进碎石里',food:['clam','worm','squid'],length:[.23,.48],mass:15,fight:'dive',rarity:'common',periods:['day','dusk'],weather:['fog','clear']},
  {id:'arctic-char',layer:'surface',name:'北极红点鲑',shape:'mackerel',color:'#59766b',belly:'#cb926e',grounds:{'polar-drift':3},habitat:'冰湾浅层，入海索饵的鱼群贴岸巡游',food:['spoon','feather','minnow'],length:[.32,.76],mass:12,fight:'jump',rarity:'uncommon',periods:['dawn','dusk'],weather:['cloud','clear']},
  {id:'greenland-cod',substrate:'rock',layer:'bottom',name:'格陵兰鳕',shape:'cod',color:'#766f59',belly:'#c5b998',grounds:{'polar-drift':3},habitat:'冷水湾的碎石斜坡，沿坡追赶小鱼',food:['sardine','jig','squid'],length:[.34,.71],mass:13,fight:'dive',rarity:'uncommon',periods:['day','dusk'],weather:['wind','cloud']},
  {id:'atlantic-wolffish',substrate:'rock',behaviour:'reef',layer:'bottom',name:'大西洋狼鱼',shape:'grouper',color:'#5b626c',belly:'#a79f91',grounds:{'polar-drift':2,'squall-passage':1},habitat:'寒流冲刷的岩洞，咬碎洞口的厚壳贝',food:['clam','squid'],length:[.56,1.24],mass:12,fight:'dive',rarity:'uncommon',periods:['dawn','night'],weather:['fog','wind']},
  {id:'greenland-halibut',substrate:'silt',layer:'deep',name:'格陵兰庸鲽',shape:'flatfish',color:'#585e59',belly:'#969f98',grounds:{'polar-drift':2},habitat:'冰间水道的深沟，夜里离底跟随饵鱼',food:['squid','jig'],length:[.58,1.21],mass:14,fight:'dive',rarity:'rare',periods:['night'],weather:['fog','cloud']},
  {id:'sablefish',layer:'deep',name:'裸盖鱼',shape:'bass',color:'#494d50',belly:'#a6a9a6',grounds:{'polar-drift':2},habitat:'冷流绕过陡坡的暗水，守在深层饵鱼的下方',food:['sardine','squid','jig'],length:[.48,.96],mass:13,fight:'dive',rarity:'rare',periods:['dawn','dusk'],weather:['wind','rain']},

  // 长屿水道：漂木阴影栖有小群鱼，暖流明线巡行着大型猎手。
  {id:'frigate-tuna',layer:'surface',name:'扁舵鲣',shape:'tuna',color:'#385f78',belly:'#c3d0cb',grounds:{'flying-fish':5,offshore:2},habitat:'暖流表层的小鱼群旁，沿水面短促冲刺',food:['feather','jig','sardine'],length:[.29,.58],mass:15,fight:'dash',rarity:'common',periods:['dawn','day'],weather:['wind','clear']},
  {id:'redtail-scad',layer:'surface',name:'红尾圆鲹',shape:'mackerel',color:'#597982',belly:'#decebd',grounds:{'flying-fish':5,'lantern-gyre':1},habitat:'岛链外的暖流，成群贴着浮沫觅食',food:['shrimp','feather','spoon'],length:[.18,.36],mass:12,fight:'school',rarity:'common',periods:['dawn','dusk'],weather:['cloud','clear']},
  {id:'banded-needlefish',layer:'surface',name:'横带扁颌针鱼',shape:'needle',color:'#448075',belly:'#cfdfc9',grounds:{'flying-fish':4,'cloud-mirror':1},habitat:'浪面与空气相接的薄层，侧身截住小鱼',food:['sardine','minnow','spoon'],length:[.42,1.05],mass:2.8,fight:'jump',rarity:'common',periods:['day','dusk'],weather:['clear','cloud']},
  {id:'pompano-dolphinfish',layer:'surface',name:'小鲯鳅',shape:'mahi',color:'#448872',belly:'#dcc853',grounds:{'flying-fish':4},habitat:'小型漂物背光处，游离阴影追逐飞鱼',food:['squid','sardine','feather'],length:[.31,.71],mass:11,fight:'jump',rarity:'common',periods:['day'],weather:['clear','wind']},
  {id:'cobia',name:'军曹鱼',shape:'pike',color:'#575849',belly:'#c6c0a3',grounds:{'flying-fish':3,'verdant-atoll':1},habitat:'大型漂木与海龟投下的阴影旁，来回寻蟹和鱼',food:['squid','live-scad','jig'],length:[.56,1.55],mass:9,fight:'dash',rarity:'uncommon',periods:['dawn','day'],weather:['cloud','wind']},
  {id:'tripletail',layer:'surface',name:'三尾松鲷',shape:'grouper',color:'#695c48',belly:'#bcaf87',grounds:{'flying-fish':3,'verdant-atoll':1},habitat:'浮藻与漂木旁，侧躺得像落叶，静候虾游过',food:['shrimp','sardine','minnow'],length:[.32,.74],mass:24,fight:'jump',rarity:'uncommon',periods:['day'],weather:['clear','cloud']},
  {id:'great-barracuda',name:'大魣',shape:'pike',color:'#526f73',belly:'#d3d9cf',grounds:{'flying-fish':3,'verdant-atoll':2},habitat:'岛礁外缘的透亮水层，突然加速追咬小鱼',food:['popper','minnow','live-scad'],length:[.68,1.58],mass:6.7,fight:'dash',rarity:'uncommon',periods:['dawn','dusk'],weather:['clear','wind']},
  {id:'sailfish',name:'平鳍旗鱼',shape:'marlin',color:'#385f86',belly:'#c4d1d1',grounds:{'flying-fish':2},habitat:'暖流与岛坡相交处，展开背帆包围飞鱼群',food:['feather','live-scad'],length:[1.54,2.85],mass:3.7,fight:'jump',rarity:'rare',periods:['dawn','day'],weather:['wind'],trophy:true},
  {id:'blue-marlin',name:'蓝枪鱼',shape:'marlin',color:'#204e75',belly:'#c7cfda',grounds:{'flying-fish':1},habitat:'深蓝暖流外侧，沿浪壁追逐落水的飞鱼',food:['live-scad','squid'],length:[2.03,3.68],mass:6.4,fight:'jump',rarity:'rare',periods:['day'],weather:['clear','cloud'],trophy:true},
];
const FLOAT_TRIM=.038, FLOAT_HOOK_DROP=.347; // Float centre above water and hook below the flying float, in metres.
// Body motion drives the swim animation. A species can feed and escape differently
// from others with the same swimming stroke (for example a scad and a saury).
const defaultFishBehaviour={school:'shoal',dash:'run',dive:'bottom',jump:'leap'};
function fishBehaviour(fish) { return fish.behaviour || defaultFishBehaviour[fish.fight]; }
const fishBehaviourNotes={
  shoal:{takeName:'连续点饵',takeTime:1.65,strikeWindow:2.52,tip:'漂尖连续轻点时让它吃稳。鱼折回船边，及时卷走松线。',rodTip:'竿尖细碎连点时先等一等。遛鱼时它一折回，及时卷走松线。'},
  glide:{takeName:'衔饵横走',takeTime:1.30,strikeWindow:2.35,tip:'留意漂尖横着走、钓线偏向一边。中鱼后顺着线看它换向。',rodTip:'钓线横移时留意竿尖，等鱼持续带线再扬竿。'},
  reef:{takeName:'向下重顿',takeTime:1.56,strikeWindow:2.00,tip:'竿尖往下拗时留意礁坡。它贴向哪边，就把竿低低带向另一边。'},
  leap:{takeName:'掠饵回咬',takeTime:.95,strikeWindow:1.88,tip:'鱼往上冲时压低竿尖，给它跃水的余地。落水后收起松线。'},
  run:{takeName:'追饵拉线',takeTime:1.10,strikeWindow:2.08,tip:'吃饵会把钓线迅速拉直。第一阵冲势强时让线，缓下来再收。'},
  bottom:{takeName:'衔饵上托',takeTime:1.80,strikeWindow:2.65,tip:'衔饵上抬时漂尖会升起来。鱼往深处扎时稳住竿，趁它歇劲再牵。',rodTip:'鱼托起钩饵时，压弯的竿尖会回直。等竿梢重新持续吃重再扬竿。'}
};
// Feeding layers describe where the fish intercepts a bait, independent of how it fights.
const fishingLayers={
  surface:'贴浪觅食，先试水面至水下半米。',
  midwater:'在水层中巡游，先从漂下 1.5 至 3 米试起。',
  deep:'守在饵鱼群下方，先探水下 3 至 6 米。',
  bottom:'靠近海床觅食，选能把饵送到沙底或礁脚的浅坡。'
};
function fishingLayerWeight(species,depth,column) {
  const upper=1-smooth(.5,1.5,depth), lower=smooth(1.5,5,depth);
  switch (species.layer) {
    case 'surface': return 1+1.15*upper-.70*lower;
    case 'deep': return 1-.62*upper+1.40*lower;
    case 'bottom': return 1-.70*upper+.65*lower+1.65*(1-smooth(.25,1.65,column-depth));
    default: return 1-.32*upper-.40*smooth(3,6,depth);
  }
}
const fishingBedNames={sand:'砂砾底',rock:'岩礁底',silt:'软泥底',deep:'未触底',dry:'岸石'};
function fishingBedAt(point, surface=Waves.height(point.x-Waves.originX,point.z-Waves.originZ)) {
  // The highest overlapping terrain surface carries both the seabed and the sounding lead.
  const bed={};
  const y=Islands.chartDepth(point.x,point.z,bed);
  const depth=Math.max(0,surface-y);
  let kind='deep';
  if (y>=-.38) kind='dry';
  else if (bed.site) {
    const site=bed.site, rocky=site.type===1 || site.type===3 || site.outerSkerry;
    // Exposed rock gives way to the gravel apron further down the same bank.
    if (site.silt && !site.outerSkerry) kind='silt';
    else if (rocky && y>=-clamp(site.H*.095,2.2,5.4)) kind='rock';
    else kind='sand';
  }
  return {depth,kind};
}
function fishingBottomWeight(fish,kind) {
  if (!fish.substrate || !kind || kind==='dry' || kind==='deep') return 0;
  if (fish.substrate===kind) return 2.8;
  // Sand borders both soft mud and rock. The two extremes share fewer foragers.
  return fish.substrate==='sand' || kind==='sand' ? .74 : .18;
}
function fishingGroundAt(point) {
  let id=SeaRegions.at(point.x,point.z)?.id || 'offshore';
  if (id === 'offshore' && Islands.nearestShore(point.x-Waves.originX,point.z-Waves.originZ).d < 170) id = 'coast';
  return {id, ...fishingGrounds[id]};
}
// The ship clock already follows longitude. Read the water's current weather even
// during a passing front or a gradual transition between weather presets.
function fishingConditions(hour=Weather.hour, water=Weather.cur) {
  const period=hour<5 || hour>=20 ? 'night' : hour<8 ? 'dawn' : hour<17 ? 'day' : 'dusk';
  let weather='clear';
  if (water.storm>=.77 || (water.storm>=.54 && water.wind>=14)) weather='storm';
  else if (water.rain>=.09) weather='rain';
  else if (water.fogA>=.48) weather='fog';
  else if (water.wind>=11) weather='wind';
  else if (water.cloud>=.58) weather='cloud';
  return {period,weather};
}
function feedingWeight(species, ground, conditions=fishingConditions()) {
  const home=species.grounds[ground];
  if (!home) return 0;
  const active=species.periods.includes(conditions.period), suited=species.weather.includes(conditions.weather);
  if (!active && species.rarity!=='common') return 0;
  if (!suited && species.rarity==='rare') return 0;
  const abundance=species.rarity==='rare' ? .26 : species.rarity==='uncommon' ? .61 : 1;
  return home*abundance*(active?1:.47)*(suited?1:.62);
}
// Feeding guilds respond differently to the same moving lure. These preferences
// shape a cast within its eligible pool; they never open a closed feeding window.
const lurePresentations={
  minnow:{school:'swim',dash:'swim',jump:'twitch',dive:'pause'},
  spoon:{school:'pause',dash:'swim',jump:'twitch',dive:'pause'},
  jig:{school:'twitch',dash:'twitch',jump:'twitch',dive:'pause'},
  popper:{school:'twitch',dash:'twitch',jump:'pause',dive:'twitch'},
  feather:{school:'twitch',dash:'swim',jump:'twitch',dive:'pause'}
};
function fishRetrieveHint(fish,baitId) {
  const motion=lurePresentations[baitId]?.[fish.fight];
  if (!motion || !fish.food.includes(baitId)) return '';
  const bait=Fishing.baits.find(b=>b.id===baitId).name;
  if (motion==='swim') return bait+'连续匀收，让它追上移动的饵。';
  if (motion==='twitch') return bait+'停半拍再短收，它爱追突然蹿动的饵。';
  if (baitId==='popper' || baitId==='minnow') return bait+'收一截再停半拍，它常趁拟饵停游时下口。';
  return bait+'收一截再松手，它常在拟饵飘落时截口。';
}
function pickFeedingFish(weight, random, pool=fishingSpecies) {
  const weights=pool.map(weight), total=weights.reduce((sum,n)=>sum+n,0);
  if (total<=0) return null;
  let roll=random()*total;
  for (let i=0;i<weights.length;i++) if ((roll-=weights[i])<0) return pool[i];
  for (let i=weights.length-1;i>=0;i--) if (weights[i]>0) return pool[i];
}
function feedingCell(x,z,cellSize=1) {
  // Hash the same fishing ground after a circumnavigation, while positions stay continuous on this lap.
  const column=Globe.xNear(x*cellSize,DEPARTURE.x)/cellSize;
  return Math.imul(column,73856093)^Math.imul(z,19349663)^0x9e3779b9;
}
function feedingFishLength(school,index) {
  const [small,large]=school.species.length;
  return Math.min(.72,lerp(small,large,.30+.66*((index*7+3)%11)/10));
}
function schoolProfile(ground, seed, hunting, scatter=false) {
  const random=mulberry32(seed), water=fishingGrounds[ground];
  const conditions=fishingConditions();
  const forage=fishingSpecies.filter(f=>water.forage.includes(f.id) ||
    (f.grounds[ground] && f.fight==='school' && f.length[1]<.85));
  const species=pickFeedingFish(f=>feedingWeight(f,ground,conditions),random,forage);
  let predator=null;
  if (hunting) {
    const hunters=fishingSpecies.filter(f=>water.hunters.includes(f.id) || (f.trophy && f.grounds[ground]));
    predator=pickFeedingFish(f=>feedingWeight(f,ground,conditions),random,hunters);
    if (!predator) {
      // Resident predators can still work the bait ball outside the trophy hunters' feeding windows.
      predator=pickFeedingFish(f=>f!==species && f.length[1]>.55 && (f.food.includes('sardine') || f.food.includes('squid'))
        ? feedingWeight(f,ground,conditions) : 0,random);
    }
  }
  const formation=predator ? 'ball' : scatter ? 'scatter' : 'ribbon';
  const count=formation==='ball' ? 10 : formation==='ribbon' ? 7 : 5;
  return {species,predator,formation,count,seed:random()*TAU,heading:random()*TAU,pressure:0};
}
function feedingTurn(school,index,time,r=school.radius) {
  const length=feedingFishLength(school,index), rank=(index+.5)/school.count;
  const key=school.seed+index*2.39996, variation=.5+.5*Math.sin(key*1.41);
  const source=school.source || school, traveling=source.R!==undefined;
  const ribbon=school.formation==='ribbon', ball=school.formation==='ball';
  const leaper=school.species.shape==='flying' || school.species.shape==='needle';
  const turnRate=source.turnRate||0, boatAlarm=source.boatAlarm||0;
  const sweep=.24+.19*school.species.length[1], pace=1.13+.29*variation;
  const stroke=pace*time+key, effort=smooth(-.30,.82,Math.sin(stroke));
  const flurry=school.scatter;
  // Sample the same piece of track for position and for the direction of travel.
  // A trailing fish traces an earlier bend; it does not yaw in place with the leader.
  const track=offset=>{
    const t=time+offset;
    const seek=school.seed+t*sweep+.19*Math.sin(.53*t+school.seed);
    let along,across;
    if(ball){
      const angle=seek+key+.16*Math.sin(t*.62+key), ring=r*(.32+.49*rank);
      along=ring*Math.cos(angle);
      across=.84*ring*Math.sin(angle);
    }else if(ribbon && traveling){
      along=r*(1.06-2.12*rank+.09*Math.sin(key))+.16*Math.sin(.56*t+key);
      across=r*(.25*Math.sin(key)+.15*Math.sin(.50*t+school.seed-1.7*rank));
    }else if(ribbon){
      const angle=seek-2.20*rank+.09*Math.sin(key), lane=.11*r*Math.sin(key);
      along=(1.02*r+lane)*Math.sin(angle);
      across=(.49*r+lane)*Math.cos(angle)+.075*Math.sin(t*.66+key);
    }else{
      const station=index*TAU/school.count+school.seed;
      const angle=seek*(1+.24*variation)+key;
      along=r*(.59*Math.cos(station)+.39*Math.cos(angle));
      across=r*(.52*Math.sin(station)+.32*Math.sin(angle));
    }
    let h=school.heading+turnRate*offset;
    if(ribbon && traveling && source.trailHeading!==undefined){
      const rear=source.trailHeading+source.trailRate*offset;
      h+=rank*angWrap(rear-h);
    }
    let x=along*Math.sin(h)+across*Math.cos(h),z=along*Math.cos(h)-across*Math.sin(h),startle=0;
    if(flurry){
      const dx=x-(flurry.splashX||0),dz=z-(flurry.splashZ||0),distance=Math.hypot(dx,dz);
      const age=flurry.age+t-S.t-.05-.42*Math.min(1,distance/(2*r))-.06*variation;
      startle=flurry.strength*smooth(0,.86,age)*(1-smooth(4.5,12,age));
      const reach=r*.65*startle/(distance+.35);
      x+=dx*reach;z+=dz*reach;
    }
    const feeding=smooth(.57,.98,Math.sin(t*(.59+.14*variation)+key));
    const lift=feeding*(.42+.58*smooth(-.35,.82,Math.sin(t*.27-key)));
    const beneath=.17+.38*variation+.13*Math.sin(.64*t+key)+.10*rank;
    const depth=length*(lerp(beneath,leaper?-.34:.008,lift)+.67*startle+.74*boatAlarm);
    return {x,z,depth,startle,lift};
  };
  const step=.035, here=track(0), prev=track(-step);
  const dx=here.x-prev.x+(school.vx||0)*step, dz=here.z-prev.z+(school.vz||0)*step;
  const yaw=Math.atan2(dx,dz),pitch=clamp(Math.atan2(here.depth-prev.depth,Math.hypot(dx,dz)),-.72,.72);
  const alarm=Math.max(here.startle,boatAlarm);
  const roll=clamp(.09*Math.sin(stroke)+.20*Math.sin(.55*time+key)+
    .32*turnRate+.46*here.lift*Math.cos(key),-.85,.85);
  // The tail slows and the stroke narrows through a glide. Shorter fish beat faster.
  const swim=time*(9.1+2.2*variation-2.1*length)-1.8*Math.cos(stroke)+key+2.4*alarm;
  const amplitude=.045+.145*effort+.10*alarm;
  return {x:school.x+here.x,z:school.z+here.z,yaw,pitch,depth:here.depth,roll,swim,amplitude,length};
}

export {
  FLOAT_HOOK_DROP, FLOAT_TRIM, feedingCell, feedingTurn, feedingWeight, fishBehaviour,
  fishBehaviourNotes, fishRetrieveHint, fishingBedAt, fishingBedNames, fishingBottomWeight,
  fishingConditions, fishingGroundAt, fishingGrounds, fishingHours, fishingLayerWeight, fishingLayers,
  fishingPeriods, fishingRarities, fishingSpecies, fishingWeathers, lurePresentations, pickFeedingFish,
  schoolProfile
};
