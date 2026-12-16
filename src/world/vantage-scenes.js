import {
  DEPARTURE, SeaRegions, chartedLandmarks, chartedWorldLand, devilReef, inkSeaMark,
  pineLandingWater, sleeperBank, tabletSite, templeSite
} from './geography.js';
import { placePoint, worldDatum } from './layout.js';

/* ============================================================
   main: renderer, systems, input, HUD, loop
   ============================================================ */
// Coordinates are metres from a chart mark (or the departure point). Courses
// are compass degrees, clockwise from north; orbit is relative to the hull.
// The cape scenes look at the lighthouse from the bay, south-east of the tower.
const southIceVantage={kind:'south-ice-vantage',...placePoint('south-ice-vantage')};
const capeCourse = { site:'lighthouse', dx:192, dz:-140, hour:14.25, course:94, orbit:22, distance:15 };
const glassLagoon = {
  ...placePoint('home-bay-shore'), name:'白沙浅湾', radius:25,
  description:'航标在湾外六米多深的水道。朝南侧白沙滩靠近，俯看可见帆影落在沙上。'
};
const campRoadstead = {
  ...pineLandingWater, name:'风剪松岛 · 林边锚地', symbol:'pines', radius:15,
  description:'松林下的背风沙底。收帆减速，抛锚后可从这里登岸，沿小径走到火塘。'
};
const turtleReef = {
  ...placePoint('turtle-reef'), name:'浮翠环礁 · 海龟浅沟',symbol:'verdant-atoll',radius:14,
  description:'林岛外的浅沟。收帆减速，留意水面换气的绿海龟，用望远镜观察，把所见记入手记。'
};
const sceneCatalog = [
  {id:'turtle-reef',title:turtleReef.name,waterMark:turtleReef,weather:'微风',hour:15.50,course:326,
    view:2,deckEye:[.72,1.55,1.15],deckFov:51,orbit:-5,pitch:.030,speed:0,area:0},
  { id:'pine-camp', title:campRoadstead.name, waterMark:campRoadstead, dx:4, dz:-3,
    weather:'微风', hour:16.6, course:75, orbit:-24, distance:10, pitch:.13, speed:.35, area:0 },
  { id:'glass-lagoon', title:glassLagoon.name, waterMark:glassLagoon, dx:6,dz:-17, weather:'微风', hour:13.30,
    course:297.5,orbit:40,distance:13,pitch:.36,speed:1.25,frameY:.06 },
  { id:'01', title:'灯岬 · 晴朗', ...capeCourse, course:20, orbit:-42, minFrameAspect:1.65, weather:'晴朗' },
  { id:'02', title:'灯岬 · 无风', ...capeCourse, weather:'无风', speed:.55 },
  { id:'03', title:'灯岬 · 阴天', ...capeCourse, course:119, orbit:60, minFrameAspect:1.65, weather:'阴天' },
  { id:'04', title:'灯岬 · 暴雨', ...capeCourse, orbit:37, minFrameAspect:1.65, weather:'暴雨', area:.40 },
  { id:'05', title:'灯岬 · 浓雾', ...capeCourse, weather:'浓雾', speed:1.1 },
  { id:'06', title:'月门岩 · 石拱落日', site:'arch', dx:99, dz:114, ship:'junk', weather:'晴朗', hour:17.96, course:127, orbit:32, distance:11, pitch:.05, frameX:.40, frameY:.21, minFrameAspect:16/9 },
  { id:'07', title:'三针礁 · 阴浪过礁', site:'needles', dx:220, dz:-30, ship:'corsair', weather:'阴天', hour:7.14, course:39, orbit:40, view:1, vistaRange:58, frameX:.52, frameY:.28, minFrameAspect:16/9 },
  { id:'08', title:'风剪松岛 · 晨航', site:'pines', dx:171, dz:-57, weather:'晨间薄雾', hour:6.41, course:7, orbit:-120, distance:10.6, pitch:.04, frameY:.14, minFrameAspect:1.52, frameX:-.52 },
  { id:'09', title:'鸬鹚灯岬 · 夜航', site:'lighthouse', dx:120, dz:180, weather:'晴朗', hour:23, course:116, view:2, orbit:-9, minFrameAspect:1.52 },
  { id:'10', title:'阵雨边缘 · 背日淡虹', dx:-5730, dz:-4170, ship:'junk', hour:16.25, course:17, orbit:-27, pitch:-.008, distance:13, frameX:-.30, frameY:.03, minFrameAspect:1.15 },
  { id:'11', title:'渡星 · 横风快航', dx:2100, dz:-380, ship:'catamaran', weather:'晴朗', hour:14.3, course:87, orbit:32, distance:12, speed:4.3 },
  { id:'12', title:'夜鸦 · 黄昏顺风', dx:-700, dz:1280, ship:'corsair', weather:'晴朗', hour:17.73, course:25, orbit:37, distance:11.35, pitch:-.043, frameX:-.31, frameY:.255, minFrameAspect:1.30 },
  { id:'13', title:'月光 · 外海夜航', dx:-181, dz:-6306, weather:'晴朗', hour:3.8, course:130, orbit:0, view:1, vistaRange:69, frameX:.38 },
  { id:'14', title:'夜光 · 荧光尾流', region:SeaRegions.places.find(sea=>sea.id==='star-tide'), weather:'晴朗', hour:3.8, course:94, orbit:55, pitch:.07, distance:7.4, speed:4.3, frameX:.06 },
  { id:'15', title:'鲸息 · 甲板相遇', dx:1700, dz:2500, weather:'微风', hour:6.28, course:110, view:2, orbit:57, pitch:-.03, minFrameAspect:1.04 },
  { id:'16', title:'晨航 · 海鸟掠帆', dx:8260, dz:-7914, ship:'junk', weather:'晴朗', hour:5.86, course:148, orbit:143, view:1, vistaRange:36, vistaEye:4.2, frameX:.08 },
  { id:'17', title:'拉莱耶 · 雾后的灰影', site:'sleeper', dx:591, dz:782, weather:'雾中长涌', hour:7.45, course:205, orbit:156, view:1, vistaRange:19, vistaEye:3.3, frameX:.55, frameY:-.02, minFrameAspect:16/9 },
  { id:'18', title:'达贡碑礁 · 雨里的背脊', site:'dagon', dx:395, dz:-450, ship:'junk', weather:'暴雨', hour:13.5, course:12, orbit:-12, view:2, deckEye:[-1.58,2.78,-4.85], pitch:.15, area:.72, minFrameAspect:1.4 },
  { id:'19', title:'沉没神殿 · 晴光斜照', site:'temple', dx:3, dz:16, weather:'晴朗', hour:12.6 },
  { id:'20', title:'沉没神殿 · 暴雨昏光', site:'temple', dx:3, dz:16, weather:'暴雨', hour:12.6 },
  { id:'fishing-ledge', title:'灯岬 · 礁坡船钓', site:'lighthouse', dx:9, dz:103, course:271, orbit:80, distance:10, pitch:.025, weather:'晴朗', hour:7.18, speed:0, area:0 },
  { id:'north-ice-approach', title:'北冕冰原 · 冰岬进岸', dx:-4034, dz:worldDatum.north-3529, weather:'晴朗', hour:12.0, course:68.07, orbit:12, distance:17, pitch:-.035 },
  { id:'ink-sea', title:inkSeaMark.name, waterMark:inkSeaMark, weather:'阴天', hour:12.8, course:153, orbit:23, distance:14.5, pitch:.12, frameX:.09, speed:2.7, minFrameAspect:1.32 },
  { id:'south-ice-approach', title:'南冠极陆 · 陆架进岸', site:'south-ice-vantage', weather:'晴朗', hour:11.4, course:111.93, orbit:12, distance:17, pitch:-.035 },
  { id:'glacier-approach', title:'双脊冰川 · 冰舌进岸', site:'twin-ridge-glacier', dx:-3177, dz:-2330, weather:'晴朗', hour:12.8, course:296.93, orbit:-12, distance:17, pitch:-.035 },
  { id:tabletSite.kind, mythSite:tabletSite, title:'深渊独石 · 潮痕上的浮雕', dx:18, dz:117, weather:'阴天', hour:6.32, course:114, orbit:27, area:.32, speed:1.3, view:1, vistaRange:22, vistaEye:1.85, frameX:.25, frameY:.055, minFrameAspect:1.45 },
  { id:devilReef.kind, mythSite:devilReef, title:'魔鬼礁 · 夜航遇泅群', dx:16, dz:73, weather:'阴天', hour:5.54, course:85, orbit:-79, speed:.9, view:2, deckEye:[-1.06,1.45,-2.6], deckFov:48, pitch:.085, minFrameAspect:.60 },
];
const glacierOutlet=chartedWorldLand.find(I=>I.glacier);
const sceneSites=[...chartedLandmarks,glacierOutlet,southIceVantage];
// These starting views are for the game's chart and practice mode.
const regionalViews={
  'cloud-mirror':{hour:8.15,course:270,orbit:23,distance:16,pitch:.115,frameX:-.23,speed:1.6},
  'rose-swell':{dx:2200,dz:600,hour:17.74,course:255,orbit:4,distance:16,pitch:.12,frameX:.27,speed:2.7},
  'star-tide':{hour:.80,course:76,orbit:50,distance:11,pitch:.15,frameX:.15,speed:3.4},
  'flying-fish':{dx:1400,dz:900,hour:14.40,course:92,orbit:35,distance:13,pitch:.13,frameX:.18,speed:3.0},
  'lantern-gyre':{hour:23.40,course:85,orbit:42,distance:13,pitch:.12,frameX:.24,speed:2.3},
  'squall-passage':{hour:14.20,course:322,orbit:3,distance:14,pitch:.23,frameX:.19,speed:2.7},
  'verdant-atoll':{hour:15.60,course:35,orbit:18,distance:14,pitch:.14,frameX:.24,speed:2.1},
  'polar-drift':{hour:9.60,course:316,orbit:27,distance:15,pitch:.13,frameX:.20,speed:2.1},
  'south-coral':{hour:10.2,course:215,orbit:34,distance:15,pitch:.13,frameX:.20,speed:2.6},
  'copper-current':{hour:7.6,course:340,orbit:43,distance:16,pitch:.15,frameX:.19,speed:2.6},
  'roaring-westerlies':{hour:14.2,course:275,orbit:43,distance:16,pitch:.12,frameX:.23,speed:2.9},
  'south-polar-drift':{hour:21,course:180,orbit:33,distance:15,pitch:.16,frameX:.19,speed:2.5}
};
for (const region of SeaRegions.places) {
  sceneCatalog.push({id:region.id, title:region.name, region, ...regionalViews[region.id]});
  if(region.id==='polar-drift'){
    sceneCatalog.push({id:'polar-night',title:'双脊冰川 · 极光夜航',region,weather:'晴朗',hour:23.05,
      dx:glacierOutlet.x-region.x-275,dz:glacierOutlet.z-region.z-2345,
      course:335,orbit:-25,distance:15,pitch:-.075,frameX:.37,speed:1.8});
  }
}
// This origin is used by the real voyage and by the shell's far-entry shortlist.
function sceneOrigin(voyage) {
  const station = voyage?.site === 'temple' ? templeSite : voyage?.site === 'sleeper' ? sleeperBank :
    voyage?.waterMark || voyage?.mythSite || voyage?.region || sceneSites.find(i => i.kind === voyage?.site) || DEPARTURE;
  return {x:station.x + (voyage?.dx || 0), z:station.z + (voyage?.dz || 0)};
}

export { capeCourse, glassLagoon, sceneCatalog, sceneOrigin };
